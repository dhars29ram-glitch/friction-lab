(function (global) {
  'use strict';

  const C = global.FL_CONSTANTS;

  class LabRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scale = 1;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.particles = [];
      this.trail = [];
      this.bgBubbles = [];
      for (let i = 0; i < 12; i++) {
        this.bgBubbles.push({
          x: 34 + (i % 4) * 95 + Math.random() * 20,
          y: 420 + Math.random() * 190,
          r: 2 + Math.random() * 3.5,
          speed: 14 + Math.random() * 18,
          phase: Math.random() * Math.PI * 2
        });
      }
      this.tapRipples = [];
    }

    resize(availWidth, availHeight) {
      const aspect = C.WORLD_WIDTH / C.WORLD_HEIGHT;
      let cssW = availWidth;
      let cssH = cssW / aspect;
      if (cssH > availHeight) {
        cssH = availHeight;
        cssW = cssH * aspect;
      }
      cssW = Math.max(240, Math.floor(cssW));
      cssH = Math.max(320, Math.floor(cssH));

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';
      this.canvas.width = Math.round(cssW * this.dpr);
      this.canvas.height = Math.round(cssH * this.dpr);
      this.scale = cssW / C.WORLD_WIDTH;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * C.WORLD_WIDTH;
      const y = ((clientY - rect.top) / rect.height) * C.WORLD_HEIGHT;
      return { x, y };
    }

    addRipple(x, y, color) {
      this.tapRipples.push({ x, y, color, r: 8, alpha: 0.9 });
    }

    spawnParticles(x, y, color, count, speedScale) {
      const s = speedScale || 1;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (35 + Math.random() * 95) * s;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 20,
          r: 2.2 + Math.random() * 3.2,
          color,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7
        });
      }
    }

    clearEffects() {
      this.particles = [];
      this.trail = [];
      this.tapRipples = [];
    }

    updateEffects(dt, world, state) {
      // Update bubbles
      for (let i = 0; i < this.bgBubbles.length; i++) {
        const b = this.bgBubbles[i];
        b.y -= b.speed * dt;
        if (b.y < 380) {
          b.y = 610;
        }
      }

      // Ball trail & friction sparks
      if (state === 'running') {
        const speed = Math.hypot(world.ball.vx, world.ball.vy);
        if (speed > 25) {
          this.trail.push({
            x: world.ball.x,
            y: world.ball.y,
            alpha: 0.45
          });
          if (this.trail.length > 14) this.trail.shift();
        }
        if (world.telemetry.inContact && speed > 55 && Math.random() < 0.45) {
          const mat = C.MATERIALS[world.telemetry.surfaceId] || C.MATERIALS.wood;
          this.particles.push({
            x: world.ball.x + (Math.random() - 0.5) * 10,
            y: world.ball.y + world.ball.radius - 2,
            vx: -world.ball.vx * 0.18 + (Math.random() - 0.5) * 28,
            vy: -12 - Math.random() * 26,
            r: mat.id === 'ice' ? 2.6 : 2.1,
            color: mat.particleColor,
            life: 0.25 + Math.random() * 0.2,
            maxLife: 0.45
          });
        }
      }

      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].alpha -= dt * 1.6;
        if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.tapRipples.length - 1; i >= 0; i--) {
        const r = this.tapRipples[i];
        r.r += 90 * dt;
        r.alpha -= 2.2 * dt;
        if (r.alpha <= 0) this.tapRipples.splice(i, 1);
      }
    }

    render(world, levelDef, uiState) {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr * this.scale, this.dpr * this.scale);

      this._drawLabBackground(ctx, uiState.elapsed);
      this._drawMovingRails(ctx, world.platforms);
      this._drawGoalPortal(ctx, world.goal, uiState.elapsed);
      this._drawHazards(ctx, world.hazards, uiState.elapsed);
      this._drawPlatforms(ctx, world.platforms, uiState.elapsed);
      this._drawLaunchPad(ctx, levelDef.start, uiState);
      this._drawTrail(ctx);
      this._drawBall(ctx, world.ball, world.telemetry);
      this._drawParticles(ctx);
      this._drawRipples(ctx);

      ctx.restore();
    }

    _drawLabBackground(ctx, t) {
      // Gradient sky/wall
      const bgGrad = ctx.createLinearGradient(0, 0, 0, C.WORLD_HEIGHT);
      bgGrad.addColorStop(0, '#0f1d42');
      bgGrad.addColorStop(0.55, '#13244f');
      bgGrad.addColorStop(1, '#0b1634');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, C.WORLD_WIDTH, C.WORLD_HEIGHT);

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= C.WORLD_WIDTH; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, C.WORLD_HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y <= C.WORLD_HEIGHT; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(C.WORLD_WIDTH, y);
        ctx.stroke();
      }

      // Cartoon Lab Wall Shelf & Equipment Silhouettes (low contrast backdrop)
      ctx.save();
      ctx.globalAlpha = 0.28;

      // Overhead lab monitor / oscilloscope
      ctx.fillStyle = '#1e3a6e';
      this._roundRect(ctx, 275, 58, 118, 56, 10);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Sine wave inside monitor
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const wx = 285 + i * 2.4;
        const wy = 86 + Math.sin(i * 0.45 + t * 3.5) * 11;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Lab bench flasks at bottom corners
      this._drawFlask(ctx, 42, 608, 34, 44, '#38bdf8');
      this._drawFlask(ctx, 378, 608, 30, 40, '#2dd4bf');

      // Test tube rack
      ctx.fillStyle = '#334155';
      ctx.fillRect(160, 605, 86, 8);
      const tubeColors = ['#38bdf8', '#f59e0b', '#fb7185', '#2dd4bf'];
      for (let i = 0; i < 4; i++) {
        const tx = 172 + i * 19;
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        this._roundRect(ctx, tx, 568, 10, 42, 5);
        ctx.fill();
        ctx.fillStyle = tubeColors[i];
        this._roundRect(ctx, tx + 1.5, 584, 7, 24, 3);
        ctx.fill();
      }

      // Floating lab bubbles
      ctx.fillStyle = '#7dd3fc';
      for (let i = 0; i < this.bgBubbles.length; i++) {
        const b = this.bgBubbles[i];
        ctx.beginPath();
        ctx.arc(b.x + Math.sin(t * 2 + b.phase) * 3, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Outer subtle lab containment frame
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, C.WORLD_WIDTH - 4, C.WORLD_HEIGHT - 4);
    }

    _drawFlask(ctx, cx, baseY, w, h, liquidColor) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 7, baseY - h);
      ctx.lineTo(cx + 7, baseY - h);
      ctx.lineTo(cx + 7, baseY - h * 0.62);
      ctx.lineTo(cx + w * 0.5, baseY);
      ctx.lineTo(cx - w * 0.5, baseY);
      ctx.lineTo(cx - 7, baseY - h * 0.62);
      ctx.closePath();
      ctx.fillStyle = 'rgba(224, 242, 254, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx - w * 0.36, baseY - h * 0.32);
      ctx.lineTo(cx + w * 0.36, baseY - h * 0.32);
      ctx.lineTo(cx + w * 0.46, baseY - 2);
      ctx.lineTo(cx - w * 0.46, baseY - 2);
      ctx.closePath();
      ctx.fillStyle = liquidColor;
      ctx.fill();
      ctx.restore();
    }

    _drawMovingRails(ctx, platforms) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (!p.move) continue;
        const x1 = p.baseX;
        const y1 = p.baseY;
        const x2 = p.baseX + (p.move.dx || 0);
        const y2 = p.baseY + (p.move.dy || 0);

        ctx.save();
        ctx.strokeStyle = 'rgba(148, 184, 255, 0.35)';
        ctx.lineWidth = 4;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(x1, y1, 4.5, 0, Math.PI * 2);
        ctx.arc(x2, y2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawPlatforms(ctx, platforms, t) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        const mat = C.MATERIALS[p.material];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        const hw = p.w * 0.5;
        const hh = p.h * 0.5;

        // Soft drop shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        this._roundRect(ctx, -hw + 2, -hh + 5, p.w, p.h, 8);
        ctx.fill();

        // Interactive outer aura
        if (!p.locked) {
          const pulse = 0.4 + 0.25 * Math.sin(t * 4 + i);
          ctx.strokeStyle = mat.glowColor;
          ctx.lineWidth = 4;
          ctx.globalAlpha = pulse;
          this._roundRect(ctx, -hw - 2, -hh - 2, p.w + 4, p.h + 4, 10);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Main body gradient
        const grad = ctx.createLinearGradient(0, -hh, 0, hh);
        grad.addColorStop(0, mat.bodyColor);
        grad.addColorStop(1, mat.darkColor);
        ctx.fillStyle = grad;
        this._roundRect(ctx, -hw, -hh, p.w, p.h, 7);
        ctx.fill();

        // Material-specific texture overlay
        ctx.save();
        this._roundRect(ctx, -hw, -hh, p.w, p.h, 7);
        ctx.clip();

        if (mat.id === 'ice') {
          // Glossy diagonal ice streaks
          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          for (let sx = -hw - 20; sx < hw + 20; sx += 26) {
            ctx.beginPath();
            ctx.moveTo(sx, -hh);
            ctx.lineTo(sx + 10, -hh);
            ctx.lineTo(sx - 2, hh);
            ctx.lineTo(sx - 12, hh);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#f0f9ff';
          ctx.fillRect(-hw, -hh, p.w, 4);
        } else if (mat.id === 'wood') {
          // Wood grain & plank joints
          ctx.strokeStyle = 'rgba(120, 53, 15, 0.45)';
          ctx.lineWidth = 1.5;
          for (let gx = -hw + 28; gx < hw; gx += 34) {
            ctx.beginPath();
            ctx.moveTo(gx, -hh);
            ctx.lineTo(gx, hh);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(-hw, 0);
          ctx.lineTo(hw, 0);
          ctx.stroke();
          ctx.fillStyle = 'rgba(253, 230, 138, 0.35)';
          ctx.fillRect(-hw, -hh, p.w, 3);
        } else if (mat.id === 'rubber') {
          // High-grip rubber tread notches
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          for (let rx = -hw + 6; rx < hw - 6; rx += 12) {
            ctx.fillRect(rx, -hh, 6, 4);
          }
          ctx.strokeStyle = 'rgba(76, 5, 25, 0.5)';
          ctx.lineWidth = 2;
          for (let rx = -hw + 8; rx < hw; rx += 18) {
            ctx.beginPath();
            ctx.moveTo(rx, -hh + 5);
            ctx.lineTo(rx + 6, hh - 3);
            ctx.stroke();
          }
        } else {
          // Steel rivets
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(-hw + 8, 0, 2.5, 0, Math.PI * 2);
          ctx.arc(hw - 8, 0, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Crisp border
        ctx.strokeStyle = mat.borderColor;
        ctx.lineWidth = 1.8;
        this._roundRect(ctx, -hw, -hh, p.w, p.h, 7);
        ctx.stroke();

        // Compact material label on interactive horizontal-ish platforms
        if (!p.locked && p.w >= 70) {
          ctx.fillStyle = 'rgba(9, 17, 38, 0.72)';
          const tagW = 46;
          this._roundRect(ctx, -tagW * 0.5, -7, tagW, 14, 5);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(mat.name, 0, 0.5);
        }

        ctx.restore();
      }
    }

    _drawHazards(ctx, hazards, t) {
      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(((h.angle || 0) * Math.PI) / 180);

        const hw = h.w * 0.5;
        const hh = h.h * 0.5;
        const pulse = 0.7 + 0.3 * Math.sin(t * 10 + i);

        // Outer glow
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 14 * pulse;
        ctx.fillStyle = '#e11d48';
        this._roundRect(ctx, -hw, -hh, h.w, h.h, 6);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Inner plasma core
        ctx.fillStyle = '#fecdd3';
        this._roundRect(ctx, -hw + 3, -hh + 3, Math.max(4, h.w - 6), Math.max(4, h.h - 6), 4);
        ctx.fill();

        // Hazard stripes
        ctx.strokeStyle = 'rgba(136, 19, 55, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-hw + 5, 0);
        ctx.lineTo(hw - 5, 0);
        ctx.stroke();

        ctx.restore();
      }
    }

    _drawGoalPortal(ctx, goal, t) {
      ctx.save();
      ctx.translate(goal.x, goal.y);

      const r = goal.radius;
      // Outer aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
      aura.addColorStop(0, 'rgba(45, 212, 191, 0.65)');
      aura.addColorStop(0.6, 'rgba(56, 189, 248, 0.28)');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed ring
      ctx.save();
      ctx.rotate(t * 2.2);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Counter-rotating inner ring
      ctx.save();
      ctx.rotate(-t * 3.1);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Core
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ccfbf1';
      ctx.font = '900 8px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GOAL', 0, 0.5);

      ctx.restore();
    }

    _drawLaunchPad(ctx, start, uiState) {
      if (uiState.state !== 'ready') return;
      const vx = uiState.aimVx !== null ? uiState.aimVx : start.vx;
      const vy = uiState.aimVy !== null ? uiState.aimVy : start.vy;
      const speed = Math.hypot(vx, vy);

      ctx.save();
      // Pulsing ring around start position
      const pulse = 1 + 0.12 * Math.sin(uiState.elapsed * 5);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(start.x, start.y, C.BALL_RADIUS * 1.45 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      // Direction arrow if launch has velocity
      if (speed > 15) {
        const len = Math.min(72, Math.max(30, speed * 0.25));
        const ux = vx / speed;
        const uy = vy / speed;
        const sx = start.x + ux * (C.BALL_RADIUS + 6);
        const sy = start.y + uy * (C.BALL_RADIUS + 6);
        const ex = sx + ux * len;
        const ey = sy + uy * len;

        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        // Arrowhead
        const ang = Math.atan2(uy, ux);
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(ang) * 7, ey + Math.sin(ang) * 7);
        ctx.lineTo(ex + Math.cos(ang + 2.5) * 8, ey + Math.sin(ang + 2.5) * 8);
        ctx.lineTo(ex + Math.cos(ang - 2.5) * 8, ey + Math.sin(ang - 2.5) * 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawTrail(ctx) {
      for (let i = 0; i < this.trail.length; i++) {
        const pt = this.trail[i];
        const frac = (i + 1) / this.trail.length;
        ctx.fillStyle = `rgba(103, 232, 249, ${Math.max(0, pt.alpha * 0.35)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, C.BALL_RADIUS * 0.65 * frac, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawBall(ctx, ball, telemetry) {
      ctx.save();
      ctx.translate(ball.x, ball.y);

      // Soft ambient shadow when touching a surface
      if (telemetry.inContact) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        ctx.ellipse(0, ball.radius + 1, ball.radius * 0.85, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rotating inner body
      ctx.save();
      ctx.rotate(ball.angle);

      const grad = ctx.createRadialGradient(-4, -5, 2, 0, 0, ball.radius);
      grad.addColorStop(0, '#a5f3fc');
      grad.addColorStop(0.55, '#0ea5e9');
      grad.addColorStop(1, '#0369a1');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      // Core rotation stripe so rolling vs sliding is visibly obvious!
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius * 0.68, -0.5, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius * 0.68, Math.PI - 0.5, Math.PI + 0.9);
      ctx.stroke();

      ctx.restore();

      // Glossy rim
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Expressive cartoon eyes looking slightly toward velocity
      const lookX = Math.max(-3, Math.min(3, ball.vx * 0.015));
      const lookY = Math.max(-2.5, Math.min(2.5, ball.vy * 0.015));

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(-4.2 + lookX, -1 + lookY, 2.2, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(4.2 + lookX, -1 + lookY, 2.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eye highlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4.7 + lookX, -2 + lookY, 0.9, 0, Math.PI * 2);
      ctx.arc(3.7 + lookX, -2 + lookY, 0.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawParticles(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawRipples(ctx) {
      for (let i = 0; i < this.tapRipples.length; i++) {
        const r = this.tapRipples[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }

  global.FL_RENDERER = LabRenderer;
})(window);
