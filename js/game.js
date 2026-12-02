(function (global) {
  'use strict';

  const C = global.FL_CONSTANTS;
  const LEVELS = global.FL_LEVELS;
  const AUDIO = global.FL_AUDIO;
  const PhysicsWorld = global.FL_PHYSICS;
  const LabRenderer = global.FL_RENDERER;

  const STORAGE_KEY = 'friction_lab_g0411_save_v1';

  class FrictionLabGame {
    constructor() {
      this.save = this._loadSave();
      this.currentLevelIdx = 0;
      this.activeMaterial = 'ice';
      this.state = 'menu'; // 'menu' | 'ready' | 'running' | 'paused' | 'complete' | 'failed'
      this.lastScreen = 'menu';

      this.world = new PhysicsWorld();
      this.canvas = document.getElementById('game-canvas');
      this.stage = document.getElementById('canvas-stage');
      this.renderer = new LabRenderer(this.canvas);

      this.elapsed = 0;
      this.runTime = 0;
      this.editCount = 0;
      this.stallTimer = 0;
      this.factIndex = 0;
      this.factTimer = 0;
      this.showingHint = false;
      this.resetConfirmArmed = false;

      // Pointer / Touch tracking
      this.pointerMode = null; // 'swipe-launch' | 'paint'
      this.pointerStart = null;
      this.lastPaintedPlatform = null;
      this.aimVx = null;
      this.aimVy = null;

      this._bindDOM();
      this._bindPhysicsCallbacks();
      this._syncSettingsUI();
      this._refreshMenuStats();
      this._handleResize();

      window.addEventListener('resize', () => this._handleResize());
      if (typeof ResizeObserver !== 'undefined' && this.stage) {
        this._resizeObserver = new ResizeObserver(() => this._handleResize());
        this._resizeObserver.observe(this.stage);
      }
      this._lastFrame = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _defaultSave() {
      return {
        unlockedLevel: 1,
        stars: {},
        bestTimes: {},
        settings: {
          sfx: true,
          bgm: true,
          telemetry: true,
          hints: true
        }
      };
    }

    _loadSave() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return this._defaultSave();
        const parsed = JSON.parse(raw);
        return {
          ...this._defaultSave(),
          ...parsed,
          settings: { ...this._defaultSave().settings, ...(parsed.settings || {}) }
        };
      } catch (e) {
        return this._defaultSave();
      }
    }

    _writeSave() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.save));
      } catch (e) {
        // Ignore storage errors in restricted modes
      }
    }

    _bindDOM() {
      this.screens = {
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        howto: document.getElementById('screen-howto'),
        concepts: document.getElementById('screen-concepts'),
        settings: document.getElementById('screen-settings'),
        game: document.getElementById('screen-game')
      };

      this.modals = {
        pause: document.getElementById('modal-pause'),
        complete: document.getElementById('modal-complete')
      };

      // Menu buttons
      document.getElementById('btn-play').addEventListener('click', () => {
        AUDIO.playClick();
        const targetIdx = Math.min(LEVELS.length - 1, Math.max(0, this.save.unlockedLevel - 1));
        this.startLevel(targetIdx);
      });

      document.getElementById('btn-levels').addEventListener('click', () => {
        AUDIO.playClick();
        this._renderLevelsGrid();
        this.showScreen('levels');
      });

      document.getElementById('btn-how-to-play').addEventListener('click', () => {
        AUDIO.playClick();
        this.lastScreen = 'menu';
        this.showScreen('howto');
      });

      document.getElementById('btn-concepts').addEventListener('click', () => {
        AUDIO.playClick();
        this.lastScreen = 'menu';
        this.showScreen('concepts');
      });

      document.getElementById('btn-settings').addEventListener('click', () => {
        AUDIO.playClick();
        this.resetConfirmArmed = false;
        document.getElementById('btn-reset-progress').textContent = 'Reset All Progress';
        this.showScreen('settings');
      });

      // Sub-screen backs
      document.getElementById('btn-levels-back').addEventListener('click', () => {
        AUDIO.playClick();
        this.showScreen('menu');
      });

      document.getElementById('btn-howto-back').addEventListener('click', () => {
        AUDIO.playClick();
        if (this.lastScreen === 'game') {
          this.showScreen('game');
          this.openPauseModal();
        } else {
          this.showScreen('menu');
        }
      });

      document.getElementById('btn-concepts-back').addEventListener('click', () => {
        AUDIO.playClick();
        this.showScreen('menu');
      });

      document.getElementById('btn-settings-back').addEventListener('click', () => {
        AUDIO.playClick();
        this.showScreen('menu');
      });

      // Settings toggles
      document.getElementById('toggle-sfx').addEventListener('change', (e) => {
        this.save.settings.sfx = e.target.checked;
        AUDIO.setSfxEnabled(e.target.checked);
        AUDIO.playClick();
        this._writeSave();
      });

      document.getElementById('toggle-bgm').addEventListener('change', (e) => {
        this.save.settings.bgm = e.target.checked;
        AUDIO.setBgmEnabled(e.target.checked);
        AUDIO.playClick();
        this._writeSave();
      });

      document.getElementById('toggle-telemetry').addEventListener('change', (e) => {
        this.save.settings.telemetry = e.target.checked;
        AUDIO.playClick();
        this._syncSettingsUI();
        this._writeSave();
      });

      document.getElementById('toggle-hints').addEventListener('change', (e) => {
        this.save.settings.hints = e.target.checked;
        AUDIO.playClick();
        this._syncSettingsUI();
        this._writeSave();
      });

      document.getElementById('btn-reset-progress').addEventListener('click', (e) => {
        AUDIO.playClick();
        if (!this.resetConfirmArmed) {
          this.resetConfirmArmed = true;
          e.target.textContent = 'Tap Again to Confirm Reset';
          return;
        }
        const keepSettings = { ...this.save.settings };
        this.save = this._defaultSave();
        this.save.settings = keepSettings;
        this._writeSave();
        this.resetConfirmArmed = false;
        e.target.textContent = 'Progress Reset!';
        this._refreshMenuStats();
      });

      // Gameplay HUD buttons
      document.getElementById('btn-pause').addEventListener('click', () => {
        AUDIO.playClick();
        if (this.state === 'running' || this.state === 'ready' || this.state === 'failed') {
          this.openPauseModal();
        }
      });

      document.getElementById('btn-restart').addEventListener('click', () => {
        AUDIO.playClick();
        this.restartAttempt(true);
      });

      document.getElementById('btn-mute-quick').addEventListener('click', () => {
        AUDIO.init();
        const nextMute = !AUDIO.muted;
        AUDIO.setMuted(nextMute);
        document.getElementById('btn-mute-quick').textContent = nextMute ? '🔇' : '🔊';
        if (!nextMute) AUDIO.playClick();
      });

      // Material selector buttons
      const matButtons = document.querySelectorAll('.mat-btn');
      matButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          AUDIO.playClick();
          this.setActiveMaterial(btn.dataset.material);
        });
      });

      // Hint toggle button
      document.getElementById('btn-hint-toggle').addEventListener('click', () => {
        AUDIO.playClick();
        const lvl = LEVELS[this.currentLevelIdx];
        this.showingHint = !this.showingHint;
        const banner = document.getElementById('fact-banner');
        const tag = banner.querySelector('.fact-tag');
        const text = document.getElementById('fact-text');
        if (this.showingHint) {
          tag.textContent = 'LAB HINT';
          text.textContent = lvl.hint;
          banner.classList.remove('hidden');
        } else {
          tag.textContent = 'PHYSICS TIP';
          text.textContent = C.PHYSICS_FACTS[this.factIndex % C.PHYSICS_FACTS.length];
        }
      });

      // Launch / Retry primary action button
      document.getElementById('btn-launch').addEventListener('click', () => {
        AUDIO.init();
        if (this.state === 'ready') {
          this.launchBall();
        } else if (this.state === 'running' || this.state === 'failed') {
          AUDIO.playClick();
          this.restartAttempt(false);
        }
      });

      // Pause modal buttons
      document.getElementById('btn-resume').addEventListener('click', () => {
        AUDIO.playClick();
        this.closePauseModal();
      });

      document.getElementById('btn-pause-restart').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.pause.classList.add('hidden');
        this.restartAttempt(true);
      });

      document.getElementById('btn-pause-howto').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.pause.classList.add('hidden');
        this.lastScreen = 'game';
        this.showScreen('howto');
      });

      document.getElementById('btn-pause-levels').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.pause.classList.add('hidden');
        this.state = 'menu';
        AUDIO.stopMotionSounds();
        this._renderLevelsGrid();
        this.showScreen('levels');
      });

      document.getElementById('btn-pause-menu').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.pause.classList.add('hidden');
        this.state = 'menu';
        AUDIO.stopMotionSounds();
        this._refreshMenuStats();
        this.showScreen('menu');
      });

      // Complete modal buttons
      document.getElementById('btn-next-level').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.complete.classList.add('hidden');
        if (this.currentLevelIdx + 1 < LEVELS.length) {
          this.startLevel(this.currentLevelIdx + 1);
        } else {
          this._renderLevelsGrid();
          this.showScreen('levels');
        }
      });

      document.getElementById('btn-complete-replay').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.complete.classList.add('hidden');
        this.restartAttempt(true);
      });

      document.getElementById('btn-complete-levels').addEventListener('click', () => {
        AUDIO.playClick();
        this.modals.complete.classList.add('hidden');
        this.state = 'menu';
        this._renderLevelsGrid();
        this.showScreen('levels');
      });

      // Canvas Touch & Pointer Interactions (no keyboard dependency)
      this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
      this.canvas.addEventListener('pointermove', (e) => this._onPointerMove(e));
      this.canvas.addEventListener('pointerup', (e) => this._onPointerUp(e));
      this.canvas.addEventListener('pointercancel', (e) => this._onPointerUp(e));
    }

    _bindPhysicsCallbacks() {
      this.world.onBounce = (impact, materialId, bx, by) => {
        AUDIO.playBounce(impact, materialId);
        const mat = C.MATERIALS[materialId] || C.MATERIALS.wood;
        this.renderer.spawnParticles(bx, by, mat.particleColor, 6, 0.7);
      };

      this.world.onHazard = (reason) => {
        AUDIO.stopMotionSounds();
        AUDIO.playHazard();
        this.state = 'failed';
        this.renderer.spawnParticles(this.world.ball.x, this.world.ball.y, '#fb7185', 18, 1.3);
        const msg = reason === 'fall' ? 'Fell into Lab Abyss! Adjust friction & Retry.' : 'Plasma Laser Hit! Adjust friction & Retry.';
        this._showToast(msg);
        this._updateLaunchButton();
      };

      this.world.onGoal = () => {
        AUDIO.stopMotionSounds();
        AUDIO.playComplete();
        this.state = 'complete';
        this.renderer.spawnParticles(this.world.goal.x, this.world.goal.y, '#5eead4', 28, 1.5);
        this.renderer.spawnParticles(this.world.goal.x, this.world.goal.y, '#facc15', 16, 1.3);
        this._handleLevelComplete();
      };
    }

    _syncSettingsUI() {
      document.getElementById('toggle-sfx').checked = this.save.settings.sfx;
      document.getElementById('toggle-bgm').checked = this.save.settings.bgm;
      document.getElementById('toggle-telemetry').checked = this.save.settings.telemetry;
      document.getElementById('toggle-hints').checked = this.save.settings.hints;

      AUDIO.setSfxEnabled(this.save.settings.sfx);
      AUDIO.setBgmEnabled(this.save.settings.bgm);

      document.getElementById('telemetry-panel').classList.toggle('hidden', !this.save.settings.telemetry);
      document.getElementById('fact-banner').classList.toggle('hidden', !this.save.settings.hints);
    }

    _refreshMenuStats() {
      const totalStars = Object.values(this.save.stars).reduce((acc, s) => acc + s, 0);
      document.getElementById('menu-total-stars').textContent = totalStars;
      document.getElementById('menu-unlocked-level').textContent = this.save.unlockedLevel;
    }

    _renderLevelsGrid() {
      const grid = document.getElementById('levels-grid');
      grid.innerHTML = '';
      const totalStars = Object.values(this.save.stars).reduce((acc, s) => acc + s, 0);
      document.getElementById('levels-total-stars').textContent = totalStars;

      LEVELS.forEach((lvl, idx) => {
        const unlocked = lvl.id <= this.save.unlockedLevel;
        const stars = this.save.stars[lvl.id] || 0;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `level-tile ${unlocked ? 'unlocked' : 'locked'} ${stars > 0 ? 'completed' : ''}`;
        tile.disabled = !unlocked;

        let starHtml = '';
        for (let s = 1; s <= 3; s++) {
          starHtml += `<span class="${s <= stars ? 'lit' : ''}">★</span>`;
        }

        tile.innerHTML = `
          <div class="tile-top">
            <span class="tile-num">LVL ${String(lvl.id).padStart(2, '0')}</span>
            <span class="tile-stars">${unlocked ? starHtml : '🔒'}</span>
          </div>
          <div class="tile-title">${lvl.title}</div>
          <div class="tile-concept">${lvl.concept}</div>
        `;

        if (unlocked) {
          tile.addEventListener('click', () => {
            AUDIO.playClick();
            this.startLevel(idx);
          });
        }
        grid.appendChild(tile);
      });
    }

    showScreen(name) {
      Object.keys(this.screens).forEach((key) => {
        this.screens[key].classList.toggle('active', key === name);
      });
      if (name === 'game') {
        this._handleResize();
        requestAnimationFrame(() => this._handleResize());
      }
    }

    setActiveMaterial(matId) {
      this.activeMaterial = matId;
      document.querySelectorAll('.mat-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.material === matId);
      });
    }

    startLevel(idx) {
      this.currentLevelIdx = idx;
      const lvl = LEVELS[idx];
      this.world.loadLevel(lvl);
      this.renderer.clearEffects();
      this.showScreen('game');

      this.state = 'ready';
      this.runTime = 0;
      this.editCount = 0;
      this.stallTimer = 0;
      this.showingHint = false;
      this.aimVx = null;
      this.aimVy = null;
      this._hideToast();

      document.getElementById('hud-level-num').textContent = `LVL ${lvl.id}/${LEVELS.length}`;
      document.getElementById('hud-level-title').textContent = lvl.title;
      document.getElementById('hud-timer').textContent = '0.0s';
      document.getElementById('hud-progress-fill').style.width = '0%';

      const banner = document.getElementById('fact-banner');
      banner.querySelector('.fact-tag').textContent = 'PHYSICS TIP';
      document.getElementById('fact-text').textContent = lvl.hint;
      banner.classList.toggle('hidden', !this.save.settings.hints);

      this._updateTelemetryUI();
      this._updateLaunchButton();
    }

    restartAttempt(resetMaterials) {
      const lvl = LEVELS[this.currentLevelIdx];
      AUDIO.stopMotionSounds();
      if (resetMaterials) {
        this.world.loadLevel(lvl);
        this.editCount = 0;
      } else {
        this.world.resetBall(lvl.start);
      }
      this.renderer.clearEffects();
      this.state = 'ready';
      this.runTime = 0;
      this.stallTimer = 0;
      this.aimVx = null;
      this.aimVy = null;
      this._hideToast();
      document.getElementById('hud-timer').textContent = '0.0s';
      document.getElementById('hud-progress-fill').style.width = '0%';
      this._updateTelemetryUI();
      this._updateLaunchButton();
    }

    launchBall(customVx, customVy) {
      if (this.state !== 'ready') return;
      const lvl = LEVELS[this.currentLevelIdx];
      this.world.ball.vx = customVx !== undefined ? customVx : lvl.start.vx;
      this.world.ball.vy = customVy !== undefined ? customVy : lvl.start.vy;
      this.aimVx = null;
      this.aimVy = null;
      this.state = 'running';
      this.runTime = 0;
      this.stallTimer = 0;
      this._hideToast();
      AUDIO.playLaunch();
      this.renderer.spawnParticles(this.world.ball.x, this.world.ball.y, '#4ade80', 10, 0.9);
      this._updateLaunchButton();
    }

    _updateLaunchButton() {
      const btn = document.getElementById('btn-launch');
      const icon = document.getElementById('launch-icon');
      const label = document.getElementById('launch-label');

      if (this.state === 'ready') {
        btn.classList.remove('running');
        icon.textContent = '▶';
        label.textContent = 'LAUNCH';
      } else {
        btn.classList.add('running');
        icon.textContent = '↻';
        label.textContent = 'RETRY';
      }
    }

    openPauseModal() {
      if (this.state === 'running' || this.state === 'ready' || this.state === 'failed') {
        this._stateBeforePause = this.state;
        this.state = 'paused';
        AUDIO.stopMotionSounds();
        const lvl = LEVELS[this.currentLevelIdx];
        document.getElementById('pause-level-name').textContent = `Level ${lvl.id} · ${lvl.title}`;
        this.modals.pause.classList.remove('hidden');
      }
    }

    closePauseModal() {
      this.modals.pause.classList.add('hidden');
      this.state = this._stateBeforePause || 'ready';
    }

    _handleLevelComplete() {
      const lvl = LEVELS[this.currentLevelIdx];
      let stars = 1;
      if (this.runTime <= lvl.parTime) stars = 2;
      if (this.runTime <= lvl.goldTime && this.editCount <= lvl.optimalEdits + 2) stars = 3;

      const prevStars = this.save.stars[lvl.id] || 0;
      if (stars > prevStars) this.save.stars[lvl.id] = stars;
      if (lvl.id >= this.save.unlockedLevel && lvl.id < LEVELS.length) {
        this.save.unlockedLevel = lvl.id + 1;
      }
      this._writeSave();
      this._refreshMenuStats();

      document.getElementById('complete-title').textContent = `Level ${lvl.id}: ${lvl.title}`;
      document.getElementById('complete-time').textContent = this.runTime.toFixed(2) + 's';
      document.getElementById('complete-edits').textContent = String(this.editCount);
      document.getElementById('complete-rating').textContent = stars === 3 ? 'GENIUS!' : stars === 2 ? 'GREAT!' : 'CLEARED';
      document.getElementById('complete-fact').textContent = lvl.fact;

      const nextBtn = document.getElementById('btn-next-level');
      nextBtn.textContent = this.currentLevelIdx + 1 < LEVELS.length ? 'Next Level ▶' : 'All Levels Complete ★';

      const starEls = document.querySelectorAll('#complete-stars .star');
      starEls.forEach((el) => el.classList.remove('earned'));
      this.modals.complete.classList.remove('hidden');

      starEls.forEach((el, idx) => {
        if (idx < stars) {
          setTimeout(() => el.classList.add('earned'), 160 * (idx + 1));
        }
      });
    }

    _applyMaterialToPlatform(platform, isDragPaint) {
      if (!platform || platform.locked) return;
      let nextMat = this.activeMaterial;
      if (!isDragPaint && platform.material === this.activeMaterial) {
        // Cycle seamlessly if user taps platform already matching active brush
        const idx = C.MATERIAL_ORDER.indexOf(platform.material);
        nextMat = C.MATERIAL_ORDER[(idx + 1) % C.MATERIAL_ORDER.length];
        this.setActiveMaterial(nextMat);
      }
      if (platform.material !== nextMat) {
        platform.material = nextMat;
        this.editCount++;
        AUDIO.playSurfaceChange(nextMat);
        const mat = C.MATERIALS[nextMat];
        this.renderer.addRipple(platform.x, platform.y, mat.bodyColor);
        this.renderer.spawnParticles(platform.x, platform.y, mat.particleColor, 8, 0.8);
      }
    }

    _onPointerDown(e) {
      if (this.state !== 'ready' && this.state !== 'running') return;
      AUDIO.init();
      this.canvas.setPointerCapture(e.pointerId);
      const pt = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.pointerStart = pt;

      // Check if swipe-launch started near the ball in ready mode
      if (this.state === 'ready') {
        const distBall = Math.hypot(pt.x - this.world.ball.x, pt.y - this.world.ball.y);
        if (distBall <= C.BALL_RADIUS * 2.4) {
          this.pointerMode = 'swipe-launch';
          return;
        }
      }

      // Otherwise platform tap / drag-paint
      this.pointerMode = 'paint';
      const hitPlat = this.world.findPlatformAt(pt.x, pt.y, 18);
      if (hitPlat) {
        this._applyMaterialToPlatform(hitPlat, false);
        this.lastPaintedPlatform = hitPlat;
      } else {
        this.lastPaintedPlatform = null;
      }
    }

    _onPointerMove(e) {
      if (!this.pointerMode) return;
      const pt = this.renderer.screenToWorld(e.clientX, e.clientY);

      if (this.pointerMode === 'swipe-launch' && this.state === 'ready') {
        const dx = pt.x - this.pointerStart.x;
        const dy = pt.y - this.pointerStart.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          const speed = Math.min(280, Math.max(90, dist * 3.0));
          this.aimVx = (dx / dist) * speed;
          this.aimVy = (dy / dist) * speed * 0.45;
        }
      } else if (this.pointerMode === 'paint') {
        const hitPlat = this.world.findPlatformAt(pt.x, pt.y, 14);
        if (hitPlat && hitPlat !== this.lastPaintedPlatform) {
          this._applyMaterialToPlatform(hitPlat, true);
          this.lastPaintedPlatform = hitPlat;
        }
      }
    }

    _onPointerUp(e) {
      if (this.pointerMode === 'swipe-launch' && this.state === 'ready') {
        const pt = this.renderer.screenToWorld(e.clientX, e.clientY);
        const dx = pt.x - this.pointerStart.x;
        const dy = pt.y - this.pointerStart.y;
        if (Math.hypot(dx, dy) > 18 && this.aimVx !== null) {
          this.launchBall(this.aimVx, this.aimVy);
        }
        this.aimVx = null;
        this.aimVy = null;
      }
      this.pointerMode = null;
      this.pointerStart = null;
      this.lastPaintedPlatform = null;
    }

    _showToast(msg) {
      const toast = document.getElementById('status-toast');
      toast.textContent = msg;
      toast.classList.remove('hidden');
    }

    _hideToast() {
      document.getElementById('status-toast').classList.add('hidden');
    }

    _updateTelemetryUI() {
      const t = this.world.telemetry;
      const surfEl = document.getElementById('tel-surface');
      surfEl.textContent = t.surfaceName;
      surfEl.className = `tel-value surface-badge ${t.surfaceId}`;
      document.getElementById('tel-mu').textContent = t.mu.toFixed(2);
      document.getElementById('tel-force').textContent = t.frictionForce.toFixed(1) + ' N';
      document.getElementById('tel-speed').textContent = t.speedMps.toFixed(2) + ' m/s';
    }

    _handleResize() {
      if (!this.stage) return;
      const rect = this.stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.renderer.resize(rect.width - 8, rect.height - 8);
      }
    }

    _loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;

      if (this.screens.game.classList.contains('active')) {
        const lvl = LEVELS[this.currentLevelIdx];
        if (this.state !== 'paused') {
          this.elapsed += dt;
        }

        if (this.state === 'running') {
          this.runTime += dt;
          const result = this.world.step(dt);

          document.getElementById('hud-timer').textContent = this.runTime.toFixed(1) + 's';

          // Progress indicator based on distance to goal
          const startDist = Math.max(1, Math.hypot(lvl.goal.x - lvl.start.x, lvl.goal.y - lvl.start.y));
          const curDist = Math.hypot(lvl.goal.x - this.world.ball.x, lvl.goal.y - this.world.ball.y);
          const pct = Math.max(0, Math.min(100, (1 - curDist / startDist) * 100));
          document.getElementById('hud-progress-fill').style.width = pct.toFixed(0) + '%';

          AUDIO.updateMotionSound(
            this.world.telemetry.inContact,
            this.world.telemetry.speedMps,
            this.world.telemetry.surfaceId
          );

          // Gentle stall tip if ball stopped completely away from goal
          if (this.world.telemetry.speedMps < 0.08 && result === 'running') {
            this.stallTimer += dt;
            if (this.stallTimer > 1.8) {
              this._showToast('Ball stopped! Lower friction or tap Retry.');
            }
          } else {
            this.stallTimer = 0;
          }

          // Rotate physics tips periodically if hint isn't pinned
          if (!this.showingHint && this.save.settings.hints) {
            this.factTimer += dt;
            if (this.factTimer > 8) {
              this.factTimer = 0;
              this.factIndex = (this.factIndex + 1) % C.PHYSICS_FACTS.length;
              document.getElementById('fact-text').textContent = C.PHYSICS_FACTS[this.factIndex];
            }
          }
        } else {
          AUDIO.stopMotionSounds();
        }

        if (this.state !== 'paused') {
          this.renderer.updateEffects(dt, this.world, this.state);
        }

        this._updateTelemetryUI();
        this.renderer.render(this.world, lvl, {
          state: this.state,
          elapsed: this.elapsed,
          aimVx: this.aimVx,
          aimVy: this.aimVy
        });
      }

      requestAnimationFrame((ts) => this._loop(ts));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    global.FL_GAME = new FrictionLabGame();
  });
})(window);
