(function (global) {
  'use strict';

  const C = global.FL_CONSTANTS;

  class PhysicsWorld {
    constructor() {
      this.platforms = [];
      this.hazards = [];
      this.goal = { x: 0, y: 0, radius: 24 };
      this.ball = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: C.BALL_RADIUS,
        mass: C.BALL_MASS_KG,
        angle: 0,
        omega: 0,
        sliding: false
      };
      this.time = 0;
      this.telemetry = {
        surfaceId: 'none',
        surfaceName: 'READY',
        mu: 0,
        normalForce: 0,
        frictionForce: 0,
        speedMps: 0,
        inContact: false
      };
      this.onBounce = null;
      this.onHazard = null;
      this.onGoal = null;
    }

    loadLevel(levelDef) {
      this.time = 0;
      this.platforms = levelDef.platforms.map((p, idx) => ({
        index: idx,
        baseX: p.x,
        baseY: p.y,
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        w: p.w,
        h: p.h || 20,
        angleDeg: p.angle || 0,
        angle: ((p.angle || 0) * Math.PI) / 180,
        material: p.material || 'wood',
        locked: !!p.locked,
        move: p.move ? { ...p.move } : null
      }));

      this.hazards = (levelDef.hazards || []).map((h) => ({ ...h }));
      this.goal = {
        x: levelDef.goal.x,
        y: levelDef.goal.y,
        radius: levelDef.goal.radius || 24
      };

      this.resetBall(levelDef.start);
    }

    resetBall(start) {
      this.time = 0;
      this._updateMovingPlatforms(0, 1 / 60);
      this.ball.x = start.x;
      this.ball.y = start.y;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.angle = 0;
      this.ball.omega = 0;
      this.ball.sliding = false;

      this.telemetry = {
        surfaceId: 'none',
        surfaceName: 'READY',
        mu: 0,
        normalForce: 0,
        frictionForce: 0,
        speedMps: 0,
        inContact: false
      };
    }

    _updateMovingPlatforms(simTime, dt) {
      for (let i = 0; i < this.platforms.length; i++) {
        const p = this.platforms[i];
        if (!p.move) {
          p.vx = 0;
          p.vy = 0;
          continue;
        }
        const prevX = p.x;
        const prevY = p.y;
        const dx = p.move.dx || 0;
        const dy = p.move.dy || 0;
        const period = p.move.period || 3.2;
        const phase = p.move.phase || 0;
        // Smooth sinusoidal ping-pong in [0, 1]
        const s = 0.5 - 0.5 * Math.cos((2 * Math.PI * simTime) / period + phase);
        p.x = p.baseX + dx * s;
        p.y = p.baseY + dy * s;
        if (dt > 0) {
          p.vx = (p.x - prevX) / dt;
          p.vy = (p.y - prevY) / dt;
        }
      }
    }

    step(frameDt) {
      const substeps = 4;
      const dt = Math.min(frameDt, 1 / 30) / substeps;

      let contactPlatform = null;
      let accumJn = 0;
      let accumFrictionForce = 0;
      let contactSamples = 0;
      let anySliding = false;

      for (let s = 0; s < substeps; s++) {
        this.time += dt;
        this._updateMovingPlatforms(this.time, dt);

        // Apply gravity
        this.ball.vy += C.GRAVITY_PX * dt;

        // Integrate position
        this.ball.x += this.ball.vx * dt;
        this.ball.y += this.ball.vy * dt;

        // Soft arena left/right wall containment
        if (this.ball.x - this.ball.radius < 6) {
          this.ball.x = 6 + this.ball.radius;
          if (this.ball.vx < 0) {
            const impact = Math.abs(this.ball.vx);
            this.ball.vx = -this.ball.vx * 0.45;
            if (impact > 45 && this.onBounce) this.onBounce(impact, 'steel', this.ball.x, this.ball.y);
          }
        } else if (this.ball.x + this.ball.radius > C.WORLD_WIDTH - 6) {
          this.ball.x = C.WORLD_WIDTH - 6 - this.ball.radius;
          if (this.ball.vx > 0) {
            const impact = Math.abs(this.ball.vx);
            this.ball.vx = -this.ball.vx * 0.45;
            if (impact > 45 && this.onBounce) this.onBounce(impact, 'steel', this.ball.x, this.ball.y);
          }
        }

        // Resolve circle-vs-OBB collisions
        for (let i = 0; i < this.platforms.length; i++) {
          const p = this.platforms[i];
          const hit = this._resolveCircleOBB(p, dt);
          if (hit) {
            contactPlatform = p;
            accumJn += hit.normalForceN;
            accumFrictionForce += hit.frictionForceN;
            contactSamples++;
            if (hit.isSliding) anySliding = true;
          }
        }

        // Update ball spin
        if (contactPlatform) {
          const mat = C.MATERIALS[contactPlatform.material];
          const tx = Math.cos(contactPlatform.angle);
          const ty = Math.sin(contactPlatform.angle);
          const vRelT = (this.ball.vx - contactPlatform.vx) * tx + (this.ball.vy - contactPlatform.vy) * ty;
          const targetOmega = vRelT / this.ball.radius;
          // High friction rolls cleanly; Ice slips/skids
          const gripFactor = mat.id === 'ice' ? 0.08 : mat.id === 'wood' ? 0.45 : 0.85;
          this.ball.omega += (targetOmega - this.ball.omega) * gripFactor;
        } else {
          this.ball.omega *= 0.997;
        }
        this.ball.angle += this.ball.omega * dt;

        // Check hazards
        if (this._checkHazards()) {
          if (this.onHazard) this.onHazard('hazard');
          return 'hazard';
        }

        // Check out of bounds (bottom abyss)
        if (this.ball.y - this.ball.radius > C.WORLD_HEIGHT + 30) {
          if (this.onHazard) this.onHazard('fall');
          return 'fall';
        }

        // Check goal portal
        const dxG = this.goal.x - this.ball.x;
        const dyG = this.goal.y - this.ball.y;
        const distG = Math.hypot(dxG, dyG);
        if (distG < this.goal.radius + this.ball.radius * 0.45) {
          if (this.onGoal) this.onGoal();
          return 'goal';
        } else if (distG < this.goal.radius + 22) {
          // Subtle portal capture pull when hovering right over goal mouth
          const pull = 280 / Math.max(12, distG);
          this.ball.vx += (dxG / distG) * pull * dt;
          this.ball.vy += (dyG / distG) * pull * dt;
        }
      }

      this.ball.sliding = anySliding;

      // Update live telemetry
      const speedPx = Math.hypot(this.ball.vx, this.ball.vy);
      const speedMps = speedPx / C.PIXELS_PER_METER;
      if (contactPlatform && contactSamples > 0) {
        const mat = C.MATERIALS[contactPlatform.material];
        this.telemetry.surfaceId = mat.id;
        this.telemetry.surfaceName = mat.name;
        this.telemetry.mu = mat.mu;
        this.telemetry.normalForce = accumJn / contactSamples;
        this.telemetry.frictionForce = accumFrictionForce / contactSamples;
        this.telemetry.inContact = true;
      } else {
        this.telemetry.surfaceId = 'air';
        this.telemetry.surfaceName = 'AIRBORNE';
        this.telemetry.mu = 0;
        this.telemetry.normalForce = 0;
        this.telemetry.frictionForce = 0;
        this.telemetry.inContact = false;
      }
      this.telemetry.speedMps = speedMps;

      return 'running';
    }

    _resolveCircleOBB(p, dt) {
      const cos = Math.cos(-p.angle);
      const sin = Math.sin(-p.angle);
      const relX = this.ball.x - p.x;
      const relY = this.ball.y - p.y;

      // Ball center in platform's local coordinates
      const lx = relX * cos - relY * sin;
      const ly = relX * sin + relY * cos;

      const hw = p.w * 0.5;
      const hh = p.h * 0.5;

      const cx = Math.max(-hw, Math.min(hw, lx));
      const cy = Math.max(-hh, Math.min(hh, ly));

      let dx = lx - cx;
      let dy = ly - cy;
      const distSq = dx * dx + dy * dy;

      if (distSq >= this.ball.radius * this.ball.radius) {
        return null;
      }

      let nxLocal = 0;
      let nyLocal = -1;
      let penetration = 0;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        nxLocal = dx / dist;
        nyLocal = dy / dist;
        penetration = this.ball.radius - dist;
      } else {
        // Center is inside box; push out along minimum penetration axis
        const penX = hw - Math.abs(lx);
        const penY = hh - Math.abs(ly);
        if (penX < penY) {
          nxLocal = lx >= 0 ? 1 : -1;
          nyLocal = 0;
          penetration = penX + this.ball.radius;
        } else {
          nxLocal = 0;
          nyLocal = ly >= 0 ? 1 : -1;
          penetration = penY + this.ball.radius;
        }
      }

      // Transform local normal back to world space
      const cosW = Math.cos(p.angle);
      const sinW = Math.sin(p.angle);
      const nx = nxLocal * cosW - nyLocal * sinW;
      const ny = nxLocal * sinW + nyLocal * cosW;

      // Positional correction
      this.ball.x += nx * penetration;
      this.ball.y += ny * penetration;

      // Relative velocity at contact
      const rvx = this.ball.vx - p.vx;
      const rvy = this.ball.vy - p.vy;
      const vn = rvx * nx + rvy * ny;

      const mat = C.MATERIALS[p.material];
      let jnPx = 0;

      if (vn < 0) {
        const bounceThreshold = 42; // px/s below which ball rests cleanly
        const e = Math.abs(vn) > bounceThreshold ? mat.restitution : 0;
        jnPx = -(1 + e) * vn;
        this.ball.vx += jnPx * nx;
        this.ball.vy += jnPx * ny;

        if (Math.abs(vn) > 65 && this.onBounce) {
          this.onBounce(Math.abs(vn), p.material, this.ball.x - nx * this.ball.radius, this.ball.y - ny * this.ball.radius);
        }
      }

      // Compute steady normal force in Newtons for Coulomb friction & telemetry
      // Note: gravity pressing into surface gives N = m * g * max(0, -ny)
      const gravIntoSurface = Math.max(0, -ny) * C.GRAVITY_PX;
      const effectiveJnPx = Math.max(jnPx, gravIntoSurface * dt);
      const normalForceN = (this.ball.mass * (effectiveJnPx / dt)) / C.PIXELS_PER_METER;

      // Tangential axis perpendicular to normal
      const tx = -ny;
      const ty = nx;
      const vt = (this.ball.vx - p.vx) * tx + (this.ball.vy - p.vy) * ty;

      // Apply Coulomb friction along tangent
      const maxKineticDeltaV = mat.mu * effectiveJnPx;
      const maxStaticDeltaV = mat.muStatic * effectiveJnPx;

      let frictionForceN = 0;
      let isSliding = false;

      if (Math.abs(vt) <= maxStaticDeltaV && Math.abs(vt) < 16) {
        // Static friction holds relative tangential speed at zero
        this.ball.vx -= vt * tx;
        this.ball.vy -= vt * ty;
        // Static friction matches tangential gravity component
        const gravTangential = C.GRAVITY_MPS2 * tx;
        frictionForceN = Math.min(mat.muStatic * normalForceN, Math.abs(this.ball.mass * gravTangential));
      } else if (Math.abs(vt) > 0.001) {
        const sign = vt > 0 ? 1 : -1;
        const deltaV = Math.min(Math.abs(vt), maxKineticDeltaV);
        this.ball.vx -= sign * deltaV * tx;
        this.ball.vy -= sign * deltaV * ty;
        frictionForceN = mat.mu * normalForceN;
        if (mat.id === 'ice' && Math.abs(vt) > 25) isSliding = true;
      }

      return {
        normalForceN,
        frictionForceN,
        isSliding
      };
    }

    _checkHazards() {
      const r = this.ball.radius - 2;
      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        const angle = ((h.angle || 0) * Math.PI) / 180;
        const cos = Math.cos(-angle);
        const sin = Math.sin(-angle);
        const rx = this.ball.x - h.x;
        const ry = this.ball.y - h.y;
        const lx = rx * cos - ry * sin;
        const ly = rx * sin + ry * cos;
        const hw = h.w * 0.5;
        const hh = h.h * 0.5;
        const cx = Math.max(-hw, Math.min(hw, lx));
        const cy = Math.max(-hh, Math.min(hh, ly));
        const dx = lx - cx;
        const dy = ly - cy;
        if (dx * dx + dy * dy < r * r) {
          return true;
        }
      }
      return false;
    }

    findPlatformAt(worldX, worldY, hitPadding) {
      const pad = hitPadding || 16;
      for (let i = this.platforms.length - 1; i >= 0; i--) {
        const p = this.platforms[i];
        if (p.locked) continue;
        const cos = Math.cos(-p.angle);
        const sin = Math.sin(-p.angle);
        const rx = worldX - p.x;
        const ry = worldY - p.y;
        const lx = rx * cos - ry * sin;
        const ly = rx * sin + ry * cos;
        if (Math.abs(lx) <= p.w * 0.5 + pad && Math.abs(ly) <= p.h * 0.5 + pad) {
          return p;
        }
      }
      return null;
    }
  }

  global.FL_PHYSICS = PhysicsWorld;
})(window);
