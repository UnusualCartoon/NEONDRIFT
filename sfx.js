// NEON DRIFT v6.6.0 — Web Audio Synthesizer, Music Manager & Shatter/Explosion FX (sfx.js)
(() => {
  const ND = window.ND = window.ND || {};
  ND.parts = ND.parts || [];
  ND.chunks = ND.chunks || [];

  const TRACK_FILES = {
    MENU: '(Soft Loop For Dialogues, Pause or Other Things) 9.mp3',
    RESCUE: 'Shooter Synthwave 3.mp3',
    RAID: 'Shooter Synthwave 5.mp3',
    BOSS_ALT: 'Shooter Synthwave 1.mp3',
    BOSS_MAIN: 'screen-20261206-104719-1796582646379.mp3'
  };

  const PATROL_TRACKS = [
    'Shooter Synthwave 2.mp3',
    'Shooter Synthwave 4.mp3',
    'Shooter Synthwave 6.mp3',
    'Shooter Synthwave 7.mp3',
    'Shooter Synthwave 8.mp3'
  ];

  const MAIN_BOSSES = new Set(['OBSIDIAN', 'LEVIATHAN', 'BASTION', 'WARDEN', 'OVERLORD']);
  const VALID_CATS = new Set(['MENU', 'PATROL', 'RESCUE', 'RAID', 'BOSS_ALT', 'BOSS_MAIN']);

  class MusicManager {
    constructor() {
      this.mVol = 0.70;
      this.ducked = false;
      this.unlocked = false;
      this.cat = null;
      this.current = null;
      this.cache = {};
      this.fadingOut = [];
      this.patrolDeck = [];
      this.lastPatrol = null;
      this._fadeTimer = null;
    }

    _targetVol() {
      return Math.max(0, Math.min(1, this.mVol * (this.ducked ? 0.45 : 1)));
    }

    _setAudioVol(a, v) {
      if (!a) return;
      const clamped = Math.max(0, Math.min(1, v));
      try {
        a.muted = clamped <= 0.002;
        a.volume = clamped;
      } catch (e) {}
    }

    _getAudioVol(a) {
      try {
        return typeof a.volume === 'number' ? a.volume : this._targetVol();
      } catch (e) {
        return this._targetVol();
      }
    }

    _safePlay(a) {
      if (!a || a._failed || this.mVol <= 0.002) return;
      try {
        a.muted = false;
        const p = a.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    }

    _getAudio(filename, loop) {
      if (this.cache[filename]) {
        this.cache[filename].loop = !!loop;
        return this.cache[filename];
      }
      let a = null;
      try {
        a = new Audio();
        a.preload = 'auto';
        a.loop = !!loop;
        a._file = filename;
        a._triedRoot = false;
        a._failed = false;

        a.addEventListener('error', () => {
          if (!a._triedRoot) {
            a._triedRoot = true;
            try {
              a.src = encodeURI(filename);
              a.load();
            } catch (e) {}
            if (this.current === a && this.unlocked && this.mVol > 0.002) {
              this._safePlay(a);
            }
          } else {
            a._failed = true;
          }
        });

        if (!loop) {
          a.addEventListener('ended', () => {
            if (this.cat === 'PATROL' && this.current === a) {
              this._advancePatrol();
            }
          });
        }

        a.src = 'music/' + encodeURI(filename);
        this.cache[filename] = a;
      } catch (e) {}
      return a;
    }

    _nextPatrolFile() {
      if (this.patrolDeck.length === 0) {
        const deck = PATROL_TRACKS.slice();
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = deck[i];
          deck[i] = deck[j];
          deck[j] = tmp;
        }
        if (this.lastPatrol && deck.length > 1 && deck[0] === this.lastPatrol) {
          const swapIdx = 1 + Math.floor(Math.random() * (deck.length - 1));
          const tmp = deck[0];
          deck[0] = deck[swapIdx];
          deck[swapIdx] = tmp;
        }
        this.patrolDeck = deck;
      }
      const next = this.patrolDeck.shift();
      this.lastPatrol = next;
      return next;
    }

    _advancePatrol() {
      const nextFile = this._nextPatrolFile();
      const nextAudio = this._getAudio(nextFile, false);
      this._transitionTo(nextAudio, true);
    }

    _transitionTo(nextAudio, resetTime) {
      if (!nextAudio) return;
      const prev = this.current;
      const fadeIdx = this.fadingOut.indexOf(nextAudio);
      if (fadeIdx !== -1) this.fadingOut.splice(fadeIdx, 1);

      if (prev && prev !== nextAudio) {
        if (this.fadingOut.indexOf(prev) === -1) this.fadingOut.push(prev);
      }

      this.current = nextAudio;
      if (resetTime && prev !== nextAudio) {
        try { nextAudio.currentTime = 0; } catch (e) {}
      }

      const tgt = this._targetVol();
      if (prev && prev !== nextAudio) {
        this._setAudioVol(nextAudio, Math.min(tgt, 0.04));
      } else {
        this._setAudioVol(nextAudio, tgt);
      }

      if (this.mVol > 0.002) {
        this._safePlay(nextAudio);
      }
      this._ensureTicker();
    }

    _playCategory(cat) {
      this.cat = cat;
      if (cat === 'PATROL') {
        const file = this._nextPatrolFile();
        const a = this._getAudio(file, false);
        this._transitionTo(a, true);
      } else {
        const file = TRACK_FILES[cat] || TRACK_FILES.MENU;
        const a = this._getAudio(file, true);
        this._transitionTo(a, cat !== 'MENU');
      }
    }

    _ensureTicker() {
      if (this._fadeTimer) return;
      this._fadeTimer = setInterval(() => {
        let activeWork = false;
        const tgt = this._targetVol();

        if (this.current) {
          if (tgt <= 0.002) {
            this._setAudioVol(this.current, 0);
          } else {
            const curV = this._getAudioVol(this.current);
            const diff = tgt - curV;
            if (Math.abs(diff) > 0.015) {
              const step = diff > 0 ? Math.min(diff, 0.055) : Math.max(diff, -0.065);
              this._setAudioVol(this.current, curV + step);
              activeWork = true;
            } else {
              this._setAudioVol(this.current, tgt);
            }
          }
        }

        for (let i = this.fadingOut.length - 1; i >= 0; i--) {
          const fa = this.fadingOut[i];
          if (!fa || fa === this.current) {
            this.fadingOut.splice(i, 1);
            continue;
          }
          const fv = this._getAudioVol(fa);
          if (fv > 0.03) {
            this._setAudioVol(fa, fv - 0.075);
            activeWork = true;
          } else {
            this._setAudioVol(fa, 0);
            try { fa.pause(); } catch (e) {}
            this.fadingOut.splice(i, 1);
          }
        }

        if (!activeWork && this.fadingOut.length === 0) {
          clearInterval(this._fadeTimer);
          this._fadeTimer = null;
        }
      }, 40);
    }

    unlock() {
      this.unlocked = true;
      try {
        if (!this.cat) {
          const st = ND.state || 'TITLE';
          this.sync(st, ND.mode || 'PATROL', ND.bosses || null);
        } else if (this.current && this.current.paused && !this.current._failed && this.mVol > 0.002) {
          this._safePlay(this.current);
          this._ensureTicker();
        }
      } catch (e) {}
    }

    setVol(v) {
      let num = Number(v);
      if (Number.isNaN(num)) num = 0.70;
      if (num > 1.001) num = num / 100;
      this.mVol = Math.max(0, Math.min(1, num));
      if (this.current) {
        if (this.mVol > 0.002 && this.unlocked && this.current.paused && !this.current._failed) {
          this._safePlay(this.current);
        } else if (this.mVol <= 0.002) {
          this._setAudioVol(this.current, 0);
        }
        this._ensureTicker();
      }
    }

    duck(isDucked) {
      const next = !!isDucked;
      if (this.ducked === next) return;
      this.ducked = next;
      this._ensureTicker();
    }

    sync(state, mode, bosses) {
      const bossSource = Array.isArray(bosses) ? bosses : (Array.isArray(ND.bosses) ? ND.bosses : []);
      const liveBosses = Array.isArray(bossSource) ? bossSource.filter(b => b && (b.hp > 0 || b.dying > 0)) : [];
      let target = 'PATROL';
      if (state === 'TITLE') {
        target = 'MENU';
      } else if (liveBosses.length > 0) {
        const hasMain = liveBosses.some(b => MAIN_BOSSES.has(b.kind));
        target = hasMain ? 'BOSS_MAIN' : 'BOSS_ALT';
      } else if (mode === 'RESCUE') {
        target = 'RESCUE';
      } else if (mode === 'RAID') {
        target = 'RAID';
      }
      if (target !== this.cat) {
        this._playCategory(target);
      } else if (this.current && this.current.paused && !this.current._failed && this.unlocked && this.mVol > 0.002) {
        this._safePlay(this.current);
      }
    }

    setContext(catOrState, mode, bosses) {
      if (VALID_CATS.has(catOrState) && arguments.length === 1) {
        if (catOrState !== this.cat) this._playCategory(catOrState);
      } else {
        this.sync(catOrState, mode, bosses);
      }
    }
  }

  const music = new MusicManager();
  window.music = music;
  ND.music = music;

  class Sound {
    constructor() {
      this.ctx = null;
      this.vol = 0.85;
      this.lastCue = {};
    }
    canCue(k, ms = 140) {
      try {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (now - (this.lastCue[k] || 0) < ms) return false;
        this.lastCue[k] = now;
        return true;
      } catch (e) {
        return true;
      }
    }
    init() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        if (ND.music) ND.music.unlock();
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
    logoBlip(step = 1) {
      try {
        this.init();
        const s = Math.max(1, Math.min(8, Number(step) || 1));
        const base = 540 + (s - 1) * 70;
        this.tone(base * 0.5, base, 0.03, 'sawtooth', 0.045, 0);
        this.tone(base, base * 1.45, 0.09, 'triangle', 0.095, 0.01);
        this.tone(base * 2, base * 2.6, 0.11, 'sine', 0.075, 0.03);
      } catch (e) {}
    }
    logoParty() {
      try {
        this.init();
        const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
        this.tone(130.81, 65.41, 0.34, 'sawtooth', 0.11, 0);
        notes.forEach((f, i) => {
          const isLast = i === notes.length - 1;
          const d = i * 0.065;
          this.tone(f, f * (isLast ? 1.06 : 1.02), isLast ? 0.28 : 0.12, 'sawtooth', 0.085, d);
          this.tone(f * 2, f * 2.04, isLast ? 0.32 : 0.11, 'triangle', 0.07, d + 0.015);
        });
      } catch (e) {}
    }
    verBoing(step = 1) {
      try {
        this.init();
        const s = Math.max(1, Math.min(7, Number(step) || 1));
        const root = 250 * Math.pow(1.12246, s - 1);
        this.tone(root * 0.65, root * 1.52, 0.095, 'sine', 0.12, 0);
        this.tone(root * 1.35, root * 0.9, 0.05, 'triangle', 0.08, 0.01);
        this.tone(root * 1.18, root * 1.62, 0.075, 'sine', 0.075, 0.045);
        if (s >= 7) {
          this.tone(root * 2, root * 3, 0.16, 'triangle', 0.095, 0.07);
        }
      } catch (e) {}
    }
    sniperLock() {
      if (!this.canCue('sniperLock', 140)) return;
      this.tone(1180, 1580, 0.055, 'sine', 0.055, 0);
      this.tone(1520, 1980, 0.065, 'triangle', 0.05, 0.065);
    }
    beamCharge() {
      if (!this.canCue('beamCharge', 180)) return;
      this.tone(160, 580, 0.35, 'sawtooth', 0.06, 0);
      this.tone(320, 960, 0.35, 'sine', 0.065, 0);
    }
    bossWarn() {
      if (!this.canCue('bossWarn', 180)) return;
      this.tone(880, 620, 0.11, 'sawtooth', 0.105, 0);
      this.tone(440, 310, 0.11, 'triangle', 0.08, 0);
      this.tone(1040, 680, 0.13, 'sawtooth', 0.115, 0.125);
    }
    genDown() {
      if (!this.canCue('genDown', 140)) return;
      this.tone(540, 38, 0.46, 'sawtooth', 0.16, 0);
      this.tone(1320, 290, 0.16, 'triangle', 0.11, 0.02);
      this.tone(960, 180, 0.14, 'square', 0.075, 0.11);
    }
    miniPop() {
      if (!this.canCue('miniPop', 130)) return;
      this.tone(185, 42, 0.12, 'triangle', 0.06, 0);
      this.tone(290, 70, 0.08, 'sine', 0.04, 0.01);
    }
    enemyHit(isShield = false) {
      if (!this.canCue('ehit', 45)) return;
      if (isShield) {
        this.tone(1350, 1950, 0.05, 'sine', 0.065, 0);
      } else {
        this.tone(1750, 780, 0.045, 'triangle', 0.065, 0);
        this.tone(165, 75, 0.05, 'sine', 0.05, 0);
      }
    }
    uiTap() {
      try {
        this.init();
        if (!this.canCue('uiTap', 30)) return;
        this.tone(720, 1080, 0.045, 'sine', 0.055, 0);
      } catch (e) {}
    }
    uiOpen() {
      try {
        this.init();
        if (!this.canCue('uiOpen', 55)) return;
        this.tone(520, 560, 0.065, 'triangle', 0.06, 0);
        this.tone(780, 840, 0.085, 'triangle', 0.065, 0.045);
      } catch (e) {}
    }
    uiBack() {
      try {
        this.init();
        if (!this.canCue('uiBack', 45)) return;
        this.tone(680, 420, 0.065, 'sine', 0.06, 0);
      } catch (e) {}
    }
    uiBuy() {
      try {
        this.init();
        if (!this.canCue('uiBuy', 55)) return;
        [587, 784, 1175].forEach((f, i) => {
          this.tone(f, f * 1.04, i === 2 ? 0.14 : 0.095, 'triangle', 0.075, i * 0.04);
        });
      } catch (e) {}
    }
    phaseShift() {
      if (!this.canCue('phaseShift', 220)) return;
      this.tone(140, 32, 0.62, 'sawtooth', 0.17, 0);
      this.tone(95, 26, 0.68, 'triangle', 0.15, 0);
      [220, 330, 440].forEach((f, i) => {
        this.tone(f, f * 2.1, 0.55, 'sawtooth', 0.075, 0.14 + i * 0.05);
      });
      this.tone(880, 1320, 0.36, 'triangle', 0.085, 0.32);
    }
    allyArrival() {
      if (!this.canCue('allyArrival', 220)) return;
      this.tone(180, 740, 0.22, 'sine', 0.09, 0);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        const isLast = i === notes.length - 1;
        const d = 0.08 + i * 0.075;
        this.tone(f, f * 1.03, isLast ? 0.34 : 0.14, 'sawtooth', 0.085, d);
        this.tone(f * 1.5, f * 1.53, isLast ? 0.3 : 0.12, 'triangle', 0.06, d + 0.015);
      });
    }
  }

  const sfx = new Sound();
  window.sfx = sfx;
  ND.sfx = sfx;

  try {
    const unlockOnGesture = () => { sfx.init(); };
    ['pointerdown', 'touchstart', 'keydown'].forEach(ev => {
      window.addEventListener(ev, unlockOnGesture, { passive: true, once: true });
    });
  } catch (e) {}

  function spawnLaserStar(x, y, col) {
    if (ND.parts.length < 260) {
      ND.parts.push({
        kind: 'STAR',
        x,
        y,
        col: col || '#00f3ff',
        r: 8.5,
        life: 0.18,
        max: 0.18,
        ang: Math.random() * 1.57
      });
    }
  }

  function spawnHitSparks(x, y, col, isShield = false) {
    if (ND.parts.length >= 280) return;
    const baseCol = isShield ? '#00f3ff' : (col || '#ffbe0b');
    ND.parts.push({
      kind: 'RING',
      x,
      y,
      r: 3,
      maxR: isShield ? 18 : 12,
      col: baseCol,
      life: 0.12,
      max: 0.12
    });
    const baseAng = Math.random() * Math.PI * 2;
    for (let i = 0; i < 4; i++) {
      if (ND.parts.length >= 280) break;
      const a = baseAng + (i * Math.PI * 0.5) + (Math.random() - 0.5) * 0.65;
      const spd = (isShield ? 115 : 95) + Math.random() * 85;
      ND.parts.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        col: i % 2 === 0 ? '#ffffff' : baseCol,
        sz: isShield ? 2.5 : 3,
        life: 0.13 + Math.random() * 0.06,
        max: 0.19
      });
    }
  }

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

  ND.spawnLaserStar = spawnLaserStar;
  ND.spawnHitSparks = spawnHitSparks;
  ND.spawnShieldShatter = spawnShieldShatter;
  ND.spawnHullBreakup = spawnHullBreakup;
  window.spawnLaserStar = spawnLaserStar;
  window.spawnHitSparks = spawnHitSparks;
  window.spawnShieldShatter = spawnShieldShatter;
  window.spawnHullBreakup = spawnHullBreakup;
})();
