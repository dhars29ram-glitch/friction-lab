(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.sfxEnabled = true;
      this.bgmEnabled = true;
      this.muted = false;

      // Continuous rolling/sliding nodes
      this.rollGain = null;
      this.rollFilter = null;
      this.slideGain = null;
      this.slideFilter = null;

      // Ambient BGM scheduler
      this.bgmTimer = null;
      this.bgmStep = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.75;
        this.masterGain.connect(this.ctx.destination);

        this._setupContinuousChannels();
        if (this.bgmEnabled && !this.muted) {
          this.startBgm();
        }
      } catch (e) {
        this.ctx = null;
      }
    }

    _setupContinuousChannels() {
      if (!this.ctx) return;

      // Create reusable 2-second filtered noise buffer
      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      const buffer = this.ctx.createBuffer(1, len, sr);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 3.2;
      }

      // Rolling rumble (wood / rubber)
      const rollSrc = this.ctx.createBufferSource();
      rollSrc.buffer = buffer;
      rollSrc.loop = true;

      this.rollFilter = this.ctx.createBiquadFilter();
      this.rollFilter.type = 'bandpass';
      this.rollFilter.frequency.value = 180;
      this.rollFilter.Q.value = 1.4;

      this.rollGain = this.ctx.createGain();
      this.rollGain.gain.value = 0;

      rollSrc.connect(this.rollFilter);
      this.rollFilter.connect(this.rollGain);
      this.rollGain.connect(this.masterGain);
      rollSrc.start();

      // Sliding hiss (ice)
      const slideSrc = this.ctx.createBufferSource();
      slideSrc.buffer = buffer;
      slideSrc.loop = true;

      this.slideFilter = this.ctx.createBiquadFilter();
      this.slideFilter.type = 'highpass';
      this.slideFilter.frequency.value = 1400;

      this.slideGain = this.ctx.createGain();
      this.slideGain.gain.value = 0;

      slideSrc.connect(this.slideFilter);
      this.slideFilter.connect(this.slideGain);
      this.slideGain.connect(this.masterGain);
      slideSrc.start();
    }

    setSfxEnabled(val) {
      this.sfxEnabled = !!val;
      if (!this.sfxEnabled) this.stopMotionSounds();
    }

    setBgmEnabled(val) {
      this.bgmEnabled = !!val;
      if (this.bgmEnabled && !this.muted && this.ctx) {
        this.startBgm();
      } else {
        this.stopBgm();
      }
    }

    setMuted(val) {
      this.muted = !!val;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.75, this.ctx.currentTime, 0.03);
      }
      if (this.muted) {
        this.stopMotionSounds();
      } else if (this.bgmEnabled && this.ctx) {
        this.startBgm();
      }
    }

    updateMotionSound(isContact, speedMps, materialId) {
      if (!this.ctx || !this.rollGain || !this.slideGain) return;
      const now = this.ctx.currentTime;

      if (!this.sfxEnabled || this.muted || !isContact || speedMps < 0.25) {
        this.rollGain.gain.setTargetAtTime(0, now, 0.05);
        this.slideGain.gain.setTargetAtTime(0, now, 0.05);
        return;
      }

      const normSpeed = Math.min(1, speedMps / 6.0);
      if (materialId === 'ice') {
        this.rollGain.gain.setTargetAtTime(0.015 * normSpeed, now, 0.05);
        this.slideGain.gain.setTargetAtTime(0.11 * normSpeed, now, 0.05);
        this.slideFilter.frequency.setTargetAtTime(1100 + normSpeed * 1200, now, 0.05);
      } else if (materialId === 'rubber') {
        this.rollGain.gain.setTargetAtTime(0.14 * normSpeed, now, 0.04);
        this.rollFilter.frequency.setTargetAtTime(140 + normSpeed * 180, now, 0.05);
        this.slideGain.gain.setTargetAtTime(0.01 * normSpeed, now, 0.05);
      } else {
        this.rollGain.gain.setTargetAtTime(0.10 * normSpeed, now, 0.05);
        this.rollFilter.frequency.setTargetAtTime(200 + normSpeed * 260, now, 0.05);
        this.slideGain.gain.setTargetAtTime(0.0, now, 0.05);
      }
    }

    stopMotionSounds() {
      if (!this.ctx || !this.rollGain || !this.slideGain) return;
      const now = this.ctx.currentTime;
      this.rollGain.gain.setTargetAtTime(0, now, 0.03);
      this.slideGain.gain.setTargetAtTime(0, now, 0.03);
    }

    playClick() {
      this.init();
      if (!this.ctx || !this.sfxEnabled || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.055);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playSurfaceChange(materialId) {
      this.init();
      if (!this.ctx || !this.sfxEnabled || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      if (materialId === 'ice') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.11);
        g.gain.setValueAtTime(0.14, now);
      } else if (materialId === 'wood') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.08);
        g.gain.setValueAtTime(0.18, now);
      } else {
        osc.type = 'square';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
        g.gain.setValueAtTime(0.08, now);
      }
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    playLaunch() {
      this.init();
      if (!this.ctx || !this.sfxEnabled || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.16);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    playBounce(impactSpeedPx, materialId) {
      if (!this.ctx || !this.sfxEnabled || this.muted) return;
      const strength = Math.min(1, Math.max(0.12, impactSpeedPx / 320));
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      if (materialId === 'steel') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
      } else if (materialId === 'ice') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
      } else if (materialId === 'rubber') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(85, now + 0.08);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
      }

      g.gain.setValueAtTime(0.16 * strength, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playHazard() {
      this.init();
      if (!this.ctx || !this.sfxEnabled || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.linearRampToValueAtTime(95, now + 0.25);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    playComplete() {
      this.init();
      if (!this.ctx || !this.sfxEnabled || this.muted) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = this.ctx.currentTime;
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t = now + idx * 0.085;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }

    startBgm() {
      if (this.bgmTimer || !this.ctx || !this.bgmEnabled) return;
      const scale = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 392.0];
      this.bgmTimer = global.setInterval(() => {
        if (!this.ctx || !this.bgmEnabled || this.muted || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const freq = scale[this.bgmStep % scale.length];
        this.bgmStep++;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.5, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.032, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.65);
      }, 650);
    }

    stopBgm() {
      if (this.bgmTimer) {
        global.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }
  }

  global.FL_AUDIO = new SoundEngine();
})(window);
