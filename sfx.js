// NEON DRIFT v6.3.14 — Web Audio Synthesizer & Shatter/Explosion FX (sfx.js)
(() => {
  const ND = window.ND = window.ND || {};
  ND.parts = ND.parts || [];
  ND.chunks = ND.chunks || [];

  class Sound {
    constructor() {
      this.ctx = null;
      this.vol = 0.85;
    }
    init() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (e) {}
    }
    tone(f1, f2, dur, type = 'square', gainVal = 0.08, delay = 0) {
      if (!this.ctx || this.vol <= 0.01) return;
      try {
        const t = this.ctx.currentTime + delay;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(Math.max(20, f1), t);
        if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
        g.gain.setValueAtTime(gainVal * this.vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur);
      } catch (e) {}
    }
    pew(h) { this.tone(h ? 250 : 650, h ? 55 : 145, h ? 0.14 : 0.085, h ? 'sawtooth' : 'triangle', 0.075); }
    boom(b) { this.tone(b ? 115 : 210, 28, b ? 0.44 : 0.2, 'sawtooth', b ? 0.18 : 0.1); }
    shatter() {
      this.tone(1150, 360, 0.16, 'sine', 0.12);
      this.tone(1600, 620, 0.12, 'triangle', 0.1, 0.04);
    }
    power() { [440, 587, 880].forEach((f, i) => this.tone(f, f * 1.05, 0.12, 'triangle', 0.09, i * 0.05)); }
    hit() { this.tone(160, 45, 0.26, 'sawtooth', 0.18); }
    dash() { this.tone(240, 820, 0.14, 'sine', 0.11); }
    lunge() { this.tone(560, 180, 0.16, 'sawtooth', 0.11); }
    zap() { this.tone(760, 410, 0.05, 'sawtooth', 0.045); }
    shieldPing() { this.tone(920, 1320, 0.06, 'sine', 0.06); }
    railHum() { this.tone(190, 95, 0.08, 'sawtooth', 0.06); }
    abductBeam() { this.tone(150, 640, 1.5, 'sawtooth', 0.14); }
  }

  const sfx = new Sound();
  window.sfx = sfx;
  ND.sfx = sfx;

  function spawnShieldShatter(x, y, rad, baseAng, fullCircle) {
    sfx.shatter();
    for (let i = 0; i < 14; i++) {
      const span = fullCircle ? Math.PI * 2 : Math.PI;
      const a = (fullCircle ? 0 : baseAng - Math.PI * 0.5) + (i / 14) * span + (Math.random() - 0.5) * 0.2;
      const spd = 80 + Math.random() * 125;
      ND.chunks.push({
        kind: 'SHIELD',
        x: x + Math.cos(a) * rad,
        y: y + Math.sin(a) * rad,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        ang: a,
        vAng: (Math.random() - 0.5) * 14,
        len: 7 + Math.random() * 6,
        col: i % 2 === 0 ? '#00f3ff' : '#e0f2fe',
        life: 0.55 + Math.random() * 0.25,
        max: 0.8
      });
    }
    ND.parts.push({ kind: 'RING', x, y, r: rad * 0.8, maxR: rad * 1.85, col: '#00f3ff', life: 0.26, max: 0.26 });
  }

  function spawnHullBreakup(x, y, spr, col, isBig) {
    sfx.boom(isBig);
    ND.parts.push({ kind: 'RING', x, y, r: 6, maxR: isBig ? 130 : 46, col, life: isBig ? 0.48 : 0.28, max: isBig ? 0.48 : 0.28 });
    if (spr) {
      const hw = spr.width / 2, hh = spr.height / 2;
      [[0, 0, -1, -1], [hw, 0, 1, -1], [0, hh, -1, 1], [hw, hh, 1, 1]].forEach(([sx, sy, qx, qy]) => {
        const spd = (isBig ? 92 : 64) + Math.random() * 70;
        ND.chunks.push({
          kind: 'HULL',
          spr, sx, sy, sw: hw, sh: hh, x, y,
          vx: qx * spd + (Math.random() - 0.5) * 35,
          vy: qy * spd + (Math.random() - 0.5) * 35,
          ang: Math.random() * 6,
          vAng: (Math.random() - 0.5) * 9,
          life: isBig ? 1.1 : 0.68,
          max: isBig ? 1.1 : 0.68
        });
      });
    }
    for (let i = 0; i < (isBig ? 26 : 11); i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * (isBig ? 200 : 115);
      ND.parts.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        col: i % 3 === 0 ? '#fff' : (i % 2 ? col : '#ffbe0b'),
        sz: isBig ? 5 : 3,
        life: 0.45 + Math.random() * 0.3,
        max: 0.75
      });
    }
  }

  ND.spawnShieldShatter = spawnShieldShatter;
  ND.spawnHullBreakup = spawnHullBreakup;
  window.spawnShieldShatter = spawnShieldShatter;
  window.spawnHullBreakup = spawnHullBreakup;
})();
