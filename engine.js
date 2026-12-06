// NEON DRIFT v6.3.13 — Core Simulation, Audio, UI & Combat Engine (engine.js)
(() => {
  // 1. Web Audio Synthesizer
  class Sound {
    constructor() { this.ctx = null; this.vol = 0.85; }
    init() {
      try {
        if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (e) {}
    }
    tone(f1, f2, dur, type = 'square', gainVal = 0.08, delay = 0) {
      if (!this.ctx || this.vol <= 0.01) return;
      try {
        const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(Math.max(20, f1), t);
        if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
        g.gain.setValueAtTime(gainVal * this.vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + dur);
      } catch (e) {}
    }
    pew(h) { this.tone(h ? 250 : 650, h ? 55 : 145, h ? 0.14 : 0.085, h ? 'sawtooth' : 'triangle', 0.075); }
    boom(b) { this.tone(b ? 115 : 210, 28, b ? 0.44 : 0.2, 'sawtooth', b ? 0.18 : 0.1); }
    shatter() { this.tone(1150, 360, 0.16, 'sine', 0.12); this.tone(1600, 620, 0.12, 'triangle', 0.1, 0.04); }
    power() { [440, 587, 880].forEach((f, i) => this.tone(f, f * 1.05, 0.12, 'triangle', 0.09, i * 0.05)); }
    hit() { this.tone(160, 45, 0.26, 'sawtooth', 0.18); }
  }
  const sfx = new Sound();

  // 2. Persistent Save State & FNV-1a Save Codes
  let meta = {
    shards: 0, plasma: 0, arc: 0, siege: 0, void: 0,
    unlocked: ['VIPER'], selected: 'VIPER',
    captured: null, abductionDone: false, rescueDone: false, raidUnlocked: false, raidDone: false, boss4Cleared: false,
    diff: 2, highScore: 0, bossKinds: [], medals: [], debugUnlocked: false,
    ships: {}, set: { vol: 85, shake: 'FULL', hpBars: true, tScale: 100, keys: { ...DEF_KEYS } }
  };
  Object.keys(SHIPS).forEach(k => {
    meta.ships[k] = { hull: 0, dmg: 0, spd: 0, cd: 0, mag: 0, hvy: false, lights: [SHIPS[k].lights[0].id], eqLight: SHIPS[k].lights[0].id };
  });

  function fnv1aHex(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function exportSaveCode() {
    try {
      const json = JSON.stringify(meta);
      const b64 = btoa(unescape(encodeURIComponent(json)));
      return `ND6-${fnv1aHex(b64)}-${b64}`;
    } catch (e) { return ''; }
  }

  function importSaveCode(raw) {
    try {
      const parts = (raw || '').trim().split('-');
      if (parts.length < 3 || parts[0] !== 'ND6') return false;
      const hash = parts[1], b64 = parts.slice(2).join('-');
      if (fnv1aHex(b64) !== hash.toUpperCase()) return false;
      const parsed = JSON.parse(decodeURIComponent(escape(atob(b64))));
      localStorage.setItem('neon_drift_v6_save', JSON.stringify(parsed));
      loadSave();
      syncTitleUI();
      return true;
    } catch (e) { return false; }
  }

  function loadSave() {
    try {
      for (const k of ['neon_drift_v6_save', 'neon_drift_v1_save', 'neon_drift_v5_save']) {
        const raw = localStorage.getItem(k); if (!raw) continue;
        const p = JSON.parse(raw);
        meta.shards = p.shards ?? meta.shards;
        meta.plasma = p.plasma ?? p.plasmaCore ?? 0; meta.arc = p.arc ?? p.arcCapacitor ?? 0;
        meta.siege = p.siege ?? p.siegeCore ?? 0; meta.void = p.void ?? p.voidSaw ?? 0;
        if (Array.isArray(p.unlocked || p.unlockedShips)) meta.unlocked = p.unlocked || p.unlockedShips;
        if (p.selected || p.selectedShip) meta.selected = p.selected || p.selectedShip;
        meta.captured = p.captured ?? p.capturedShip ?? null;
        meta.abductionDone = !!(p.abductionDone || p.rescueCompletedOnce);
        meta.rescueDone = !!(p.rescueDone || p.rescueCompletedOnce);
        meta.raidUnlocked = !!p.raidUnlocked; meta.raidDone = !!p.raidDone;
        meta.boss4Cleared = !!(p.boss4Cleared || (p.bossKinds && p.bossKinds.includes('LEVIATHAN')));
        meta.diff = p.diff ?? 2; meta.highScore = p.highScore ?? 0;
        meta.debugUnlocked = !!(p.debugUnlocked || p.debug);
        if (Array.isArray(p.medals || p.unlockedAchievements)) meta.medals = p.medals || p.unlockedAchievements;
        if (Array.isArray(p.bossKinds || p.defeatedBossKinds)) meta.bossKinds = p.bossKinds || p.defeatedBossKinds;
        if (p.ships) Object.keys(SHIPS).forEach(id => {
          if (p.ships[id]) {
            meta.ships[id] = { ...meta.ships[id], ...p.ships[id] };
            if (!SHIPS[id].lights.some(l => l.id === meta.ships[id].eqLight)) meta.ships[id].eqLight = SHIPS[id].lights[0].id;
            if (!meta.ships[id].lights.includes(SHIPS[id].lights[0].id)) meta.ships[id].lights.push(SHIPS[id].lights[0].id);
          }
        });
        if (p.set) meta.set = { ...meta.set, ...p.set, keys: { ...DEF_KEYS, ...(p.set.keys || {}) } };
        break;
      }
    } catch (e) {}
    if (!SHIPS[meta.selected]) meta.selected = 'VIPER';
    sfx.vol = (meta.set.vol ?? 85) / 100;
  }
  function save() { try { localStorage.setItem('neon_drift_v6_save', JSON.stringify(meta)); } catch (e) {} }
  loadSave();

  const reaperPurchasable = () => meta.unlocked.includes('REAPER') || meta.boss4Cleared || ['VIPER', 'TITAN', 'TEMPEST', 'PYRO'].every(s => meta.unlocked.includes(s));
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3400);
  }
  function unlockMedal(id) {
    if (meta.medals.includes(id)) return;
    const m = MEDALS.find(x => x.id === id); if (!m) return;
    meta.medals.push(id); meta.shards += m.s; save(); sfx.power();
    showToast(`🏆 ${m.n} (+${m.s} ◈)`);
  }

  // 3. Viewport, Toroidal / Arena Geometry & Input
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  let vw = window.innerWidth, vh = window.innerHeight, ww = 2000, wh = 2000, scale = 1;
  const cam = { x: 1000, y: 1000 };
  let state = 'TITLE', mode = 'PATROL', gTime = 0, lastT = 0, curEngId = 'VIPER';
  let score = 0, credits = 0, runShards = 0, shardBuf = 0, wave = 1, kills = 0, bossCount = 0, nextBoss = 48000;
  let combo = 1.0, comboT = 0, shake = 0, abductT = 0, deathT = 0;
  let dbgGod = false, dbgZeroCd = false, dbgSuperDps = false, runUpg = {};
  let player = null, pBullets = [], eBullets = [], enemies = [], bosses = [], pickups = [], parts = [], chunks = [], beacons = [], mines = [], pools = [], beams = [], barriers = [], saws = [];
  let arena = { x1: 0, y1: 0, x2: 800, y2: 600, gWave: 0, raidDist: 0, nextGate: 420 };
  const stars = Array.from({ length: 85 }, () => ({ x: Math.random() * 2400, y: Math.random() * 2400, s: Math.random() < 0.3 ? 3 : 2, p: 0.2 + Math.random() * 0.45 }));

  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
    scale = Math.min(vw, vh) < 540 ? 0.82 : 1;
    ww = Math.max(1700, Math.round(vw * 1.8)); wh = Math.max(1700, Math.round(vh * 1.8));
    if (mode === 'RESCUE' && player) {
      const hw = Math.min(vw * 0.44, 380), hh = Math.min(vh * 0.35, 265);
      arena.x1 = cam.x - hw; arena.x2 = cam.x + hw; arena.y1 = cam.y - hh; arena.y2 = cam.y + hh;
    }
  }
  window.addEventListener('resize', resize); resize();

  const wrap = (v, m) => ((v % m) + m) % m;
  function delta(x1, y1, x2, y2) {
    let dx = x2 - x1, dy = y2 - y1;
    if (mode === 'PATROL') {
      if (dx > ww * 0.5) dx -= ww; else if (dx < -ww * 0.5) dx += ww;
      if (dy > wh * 0.5) dy -= wh; else if (dy < -wh * 0.5) dy += wh;
    }
    return { dx, dy, dist: Math.hypot(dx, dy) };
  }
  const toScr = (wx, wy) => { const d = delta(cam.x, cam.y, wx, wy); return { x: vw * 0.5 + d.dx, y: vh * 0.5 + d.dy }; };
  const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  const keys = {}, mouse = { x: 0, y: 0, down: false, active: false };
  const mStick = { on: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 }, aStick = { on: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  let rebindKey = null;

  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (rebindKey) { e.preventDefault(); meta.set.keys[rebindKey] = e.code; rebindKey = null; save(); openSettings(); return; }
    keys[e.code] = true; const k = meta.set.keys;
    if (state === 'PLAYING') {
      if (e.code === k.dash) useDash();
      if (e.code === k.skill) useLight();
      if (e.code === k.ult) useHeavy();
      if (e.code === k.shop || e.code === 'Tab') { e.preventDefault(); openArmory(); }
    } else if (state === 'PAUSED' && (e.code === k.shop || e.code === 'Escape')) closeModal();
  });
  window.addEventListener('keyup', e => keys[e.code] = false);
  window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; });
  window.addEventListener('mousedown', e => {
    if (state !== 'PLAYING' || e.target.closest('button,.modal-bg,#top-bar')) return;
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) useHeavy();
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
  window.addEventListener('contextmenu', e => { if (state === 'PLAYING') e.preventDefault(); });

  function moveKnob(st, kn, cx, cy, isAim) {
    let dx = cx - st.ox, dy = cy - st.oy; const d = Math.hypot(dx, dy), max = 34;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    kn.style.transform = `translate(${dx}px,${dy}px)`; st.dx = dx / max; st.dy = dy / max;
    if (isAim && d > 6 && player && player.id !== 'REAPER') player.ang = Math.atan2(dy, dx);
  }
  function bindStick(zId, kId, st, isAim) {
    const z = document.getElementById(zId), kn = document.getElementById(kId);
    z.addEventListener('touchstart', e => {
      e.preventDefault(); sfx.init();
      const t = e.changedTouches[0], r = z.getBoundingClientRect();
      st.on = true; st.id = t.identifier; st.ox = r.left + r.width / 2; st.oy = r.top + r.height / 2;
      moveKnob(st, kn, t.clientX, t.clientY, isAim);
    }, { passive: false });
  }
  bindStick('st-move', 'kn-move', mStick, false); bindStick('st-aim', 'kn-aim', aStick, true);
  window.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (mStick.on && t.identifier === mStick.id) moveKnob(mStick, document.getElementById('kn-move'), t.clientX, t.clientY, false);
      if (aStick.on && t.identifier === aStick.id) moveKnob(aStick, document.getElementById('kn-aim'), t.clientX, t.clientY, true);
    }
  }, { passive: true });
  const endTouch = e => {
    for (const t of e.changedTouches) {
      if (mStick.on && t.identifier === mStick.id) { mStick.on = false; mStick.dx = mStick.dy = 0; document.getElementById('kn-move').style.transform = ''; }
      if (aStick.on && t.identifier === aStick.id) { aStick.on = false; aStick.dx = aStick.dy = 0; document.getElementById('kn-aim').style.transform = ''; }
    }
  };
  window.addEventListener('touchend', endTouch, { passive: true });
  window.addEventListener('touchcancel', endTouch, { passive: true });

  function tap(el, fn) {
    if (!el) return; let last = 0;
    const run = e => { const n = Date.now(); if (n - last < 200) return; last = n; sfx.init(); fn(e); };
    el.addEventListener('click', run);
    el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); run(e); }, { passive: false });
  }

  // 4. Shield-Shatter & 4-Quadrant Hull Breakup VFX
  function spawnShieldShatter(x, y, rad, baseAng, fullCircle) {
    sfx.shatter();
    for (let i = 0; i < 14; i++) {
      const span = fullCircle ? Math.PI * 2 : Math.PI;
      const a = (fullCircle ? 0 : baseAng - Math.PI * 0.5) + (i / 14) * span + (Math.random() - 0.5) * 0.2;
      const spd = 80 + Math.random() * 125;
      chunks.push({ kind: 'SHIELD', x: x + Math.cos(a) * rad, y: y + Math.sin(a) * rad, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, ang: a, vAng: (Math.random() - 0.5) * 14, len: 7 + Math.random() * 6, col: i % 2 === 0 ? '#00f3ff' : '#e0f2fe', life: 0.55 + Math.random() * 0.25, max: 0.8 });
    }
    parts.push({ kind: 'RING', x, y, r: rad * 0.8, maxR: rad * 1.85, col: '#00f3ff', life: 0.26, max: 0.26 });
  }

  function spawnHullBreakup(x, y, spr, col, isBig) {
    sfx.boom(isBig);
    parts.push({ kind: 'RING', x, y, r: 6, maxR: isBig ? 130 : 46, col, life: isBig ? 0.48 : 0.28, max: isBig ? 0.48 : 0.28 });
    if (spr) {
      const hw = spr.width / 2, hh = spr.height / 2;
      [[0, 0, -1, -1], [hw, 0, 1, -1], [0, hh, -1, 1], [hw, hh, 1, 1]].forEach(([sx, sy, qx, qy]) => {
        const spd = (isBig ? 92 : 64) + Math.random() * 70;
        chunks.push({ kind: 'HULL', spr, sx, sy, sw: hw, sh: hh, x, y, vx: qx * spd + (Math.random() - 0.5) * 35, vy: qy * spd + (Math.random() - 0.5) * 35, ang: Math.random() * 6, vAng: (Math.random() - 0.5) * 9, life: isBig ? 1.1 : 0.68, max: isBig ? 1.1 : 0.68 });
      });
    }
    for (let i = 0; i < (isBig ? 26 : 11); i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * (isBig ? 200 : 115);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, col: i % 3 === 0 ? '#fff' : (i % 2 ? col : '#ffbe0b'), sz: isBig ? 5 : 3, life: 0.45 + Math.random() * 0.3, max: 0.75 });
    }
  }

  // 5. Delegated Modal System
  const modalRoot = document.getElementById('modal-root');
  function showModal(html) { if (state === 'PLAYING') state = 'PAUSED'; modalRoot.innerHTML = `<div class="modal-bg">${html}</div>`; modalRoot.classList.remove('hidden'); }
  function closeModal() { modalRoot.classList.add('hidden'); modalRoot.innerHTML = ''; rebindKey = null; if (state === 'PAUSED') { state = 'PLAYING'; lastT = performance.now(); } syncTitleUI(); }

  function syncTitleUI() {
    if (meta.captured && meta.selected === meta.captured) meta.selected = meta.unlocked.find(s => s !== meta.captured) || 'VIPER';
    document.getElementById('title-ship-label').textContent = SHIPS[meta.selected].name;
    document.getElementById('btn-dev-title').classList.toggle('hidden', !meta.debugUnlocked);
    document.getElementById('btn-dbg-top').classList.toggle('hidden', !meta.debugUnlocked);
  }
  syncTitleUI();

  let verTaps = 0, verTimer = null;
  tap(document.getElementById('ver-trigger'), () => {
    verTaps++; clearTimeout(verTimer); verTimer = setTimeout(() => verTaps = 0, 2200);
    if (verTaps >= 7) { verTaps = 0; meta.debugUnlocked = true; save(); sfx.power(); syncTitleUI(); openDebug(); }
  });

  const curBadges = () => `<span class="px-2.5 py-0.5 rounded-full border border-white/20 bg-white/5 text-purple-400">◈ ${meta.shards.toLocaleString()}</span>` +
    Object.entries(RELICS).map(([k, r]) => `<span class="px-2.5 py-0.5 rounded-full border border-white/20 bg-white/5" style="color:${r.col}">${r.sym} ${meta[k] || 0}</span>`).join('');

  function handleLaunch() {
    const canRescue = !!(meta.captured && !meta.rescueDone), canRaid = !!(meta.raidUnlocked && !meta.raidDone);
    if (!canRescue && !canRaid) { startGame('PATROL'); return; }
    showModal(`<div class="card-m max-w-lg">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10 flex justify-between items-center">
        <span class="font-orb font-black text-cyan-400 text-base">🚀 SELECT OPERATION</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ BACK</button>
      </div>
      <div class="m-bd">
        <div class="icard"><div><b class="font-orb text-cyan-300 text-sm">SECTOR PATROL</b><p class="text-xs text-slate-300 mt-1">Open 360° survival arena. Farm Warp Shards, upgrade your Armory, and battle all 6 Dreadnoughts.</p></div><button type="button" class="abtn eq" data-act="start" data-id="PATROL">LAUNCH SECTOR PATROL</button></div>
        ${canRescue ? `<div class="icard border-pink-500/60"><div><b class="font-orb text-pink-400 text-sm">🚨 RESCUE GAUNTLET (ONE-TIME)</b><p class="text-xs text-slate-300 mt-1">Locked laser-wall room! Survive 4 ambush waves and defeat the Containment Warden to recover ${SHIPS[meta.captured].name}.</p></div><button type="button" class="abtn pk" data-act="start" data-id="RESCUE">LAUNCH RESCUE GAUNTLET</button></div>` : ''}
        ${canRaid ? `<div class="icard border-amber-400/60"><div><b class="font-orb text-amber-300 text-sm">⚔️ BASE RAID ASSAULT (ONE-TIME)</b><p class="text-xs text-slate-300 mt-1">Offensive vertical trench assault! Smash defense turrets, laser gates, and the Citadel Overlord Core.</p></div><button type="button" class="abtn up" data-act="start" data-id="RAID">LAUNCH BASE RAID ASSAULT</button></div>` : ''}
      </div>
    </div>`);
  }

  function openHangar() {
    const rows = Object.values(SHIPS).map(s => {
      const rev = !s.secret || reaperPurchasable(), own = meta.unlocked.includes(s.id), cap = meta.captured === s.id, eq = meta.selected === s.id && !cap;
      const su = meta.ships[s.id], lObj = s.lights.find(x => x.id === su.eqLight) || s.lights[0];
      const reqTxt = [`${s.cost} ◈`, ...Object.entries(s.req).map(([rk, rv]) => `${rv} ${RELICS[rk].sym}`)].join(' + ');
      const canBuy = !own && rev && meta.shards >= s.cost && Object.entries(s.req).every(([rk, rv]) => (meta[rk] || 0) >= rv);
      return `<div class="flex gap-3 py-3 px-1 border-b-2 border-slate-800 items-start">
        <div class="w-[72px] h-[72px] border-2 border-slate-700 rounded-xl bg-slate-950 flex-shrink-0 flex items-center justify-center"><canvas width="72" height="72" data-portrait="${rev ? s.id : 'HIDDEN'}"></canvas></div>
        <div class="flex-1 min-w-0 flex flex-col gap-0.5">
          <div class="flex justify-between items-center gap-1.5 flex-wrap">
            <span class="font-orb font-extrabold text-sm" style="color:${rev ? s.col : '#64748b'}">${rev ? s.name : '???'}</span>
            <span class="font-orb text-[10px] px-2 py-0.5 rounded border border-amber-400/50 text-amber-300 bg-amber-400/10">${cap ? 'CAPTURED' : (rev ? s.tag : 'CLASSIFIED')}</span>
          </div>
          <div class="text-xs text-slate-300">Weapon type: <b>${rev ? s.wpn : '???'}</b></div>
          <div class="text-xs text-slate-300">Equipped light: <b class="text-cyan-400">${rev ? lObj.name : '???'}</b></div>
          <div class="text-xs text-slate-400 mb-1">Description: ${rev ? s.desc : 'Encrypted anomalous hull signature.'}</div>
          <div class="flex gap-2">
            ${!rev ? `<button type="button" class="abtn" disabled>CLASSIFIED</button>` :
              (!own ? `<button type="button" class="abtn" data-act="buy-ship" data-id="${s.id}" ${canBuy ? '' : 'disabled'}>BUY (${reqTxt})</button>` :
              `<button type="button" class="abtn ${eq ? 'eq' : ''}" data-act="sel-ship" data-id="${s.id}" ${cap || eq ? 'disabled' : ''}>${cap ? 'CAPTURED' : (eq ? '✓ SELECTED' : 'SELECT')}</button>
               <button type="button" class="abtn up" data-act="open-eng" data-id="${s.id}">UPGRADE</button>`)}
          </div>
        </div>
      </div>`;
    }).join('');

    showModal(`<div class="card-m border-2 border-slate-700 bg-[#090f1f]">
      <div class="rivet-bar"><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i></div>
      <div class="font-orb font-black text-xl sm:text-2xl tracking-[7px] text-center py-2 px-3 text-slate-100 bg-[#0d1529] relative">
        HANGAR <button type="button" class="absolute right-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded border border-pink-500 bg-pink-500/15 text-pink-500 font-orb text-[11px] font-extrabold tracking-normal cursor-pointer" data-act="close">✕ BACK</button>
      </div>
      <div class="rivet-bar"><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i></div>
      <div class="flex flex-wrap gap-1.5 justify-center py-1.5 px-2.5 bg-slate-950 border-b border-slate-800 font-orb text-[11px] font-bold">${curBadges()}</div>
      <div class="font-orb font-extrabold text-sm tracking-[6px] text-center py-1 text-sky-400 border-b-2 border-slate-800 bg-[#0a1122]">SHIPS</div>
      <div class="m-bd">${rows}</div>
    </div>`);

    modalRoot.querySelectorAll('canvas[data-portrait]').forEach(cv => {
      const id = cv.dataset.portrait, g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      if (id !== 'HIDDEN' && SPR[id]) { const sp = SPR[id], sc = Math.min(58 / sp.width, 58 / sp.height); g.drawImage(sp, (72 - sp.width * sc) / 2, (72 - sp.height * sc) / 2, sp.width * sc, sp.height * sc); }
      else { g.fillStyle = '#475569'; g.font = 'bold 20px Orbitron'; g.fillText('???', 16, 43); }
    });
  }

  function openEngineering(id) {
    curEngId = id; const s = SHIPS[id], su = meta.ships[id];
    const tierCost = lv => ({ sh: [55, 110, 190][lv] || 999, rKey: lv >= 2 ? (Object.keys(s.req)[0] || 'plasma') : null });
    const statCards = HANGAR_TREES.map(t => {
      const lv = su[t.k] || 0, mx = lv >= t.max, tc = tierCost(lv);
      const can = !mx && meta.shards >= tc.sh && (!tc.rKey || (meta[tc.rKey] || 0) >= 1);
      return `<div class="icard"><div><div class="flex justify-between"><b class="font-orb text-xs">${t.n}</b><span class="text-[11px] text-amber-300 font-orb">RANK ${lv}/${t.max}</span></div><p class="text-xs text-slate-400 mt-1">${t.d}</p></div>
        <button type="button" class="abtn" data-act="buy-eng" data-id="${t.k}" ${can ? '' : 'disabled'}>${mx ? 'MAXED OUT' : `UPGRADE (${tc.sh} ◈${tc.rKey ? ` + 1 ${RELICS[tc.rKey].sym}` : ''})`}</button></div>`;
    }).join('');

    const hReq = [`${s.heavy.cost} ◈`, ...Object.entries(s.heavy.req).map(([k, v]) => `${v} ${RELICS[k].sym}`)].join(' + ');
    const canHvy = !su.hvy && meta.shards >= s.heavy.cost && Object.entries(s.heavy.req).every(([k, v]) => (meta[k] || 0) >= v);
    const hvyCard = `<div class="icard ${su.hvy ? 'on' : ''}"><div><div class="flex justify-between"><b class="font-orb text-xs text-pink-400">HEAVY: ${s.heavy.name}</b><span class="text-[11px] text-amber-300 font-orb">${s.heavy.cd}s CD</span></div><p class="text-xs text-slate-400 mt-1">${s.heavy.desc}</p></div>
      <button type="button" class="abtn ${su.hvy ? 'eq' : 'pk'}" data-act="buy-hvy" ${su.hvy || !canHvy ? 'disabled' : ''}>${su.hvy ? '✓ HEAVY UNLOCKED' : `UNLOCK (${hReq})`}</button></div>`;

    const lightCards = s.lights.map(l => {
      const own = su.lights.includes(l.id), eq = su.eqLight === l.id;
      return `<div class="icard ${eq ? 'on' : ''}"><div><div class="flex justify-between"><b class="font-orb text-xs text-cyan-300">${l.name}</b><span class="text-[11px] text-amber-300 font-orb">${l.cd}s CD</span></div><p class="text-xs text-slate-400 mt-1">${l.desc}</p></div>
        ${!own ? `<button type="button" class="abtn up" data-act="buy-light" data-id="${l.id}" ${meta.shards < l.cost ? 'disabled' : ''}>UNLOCK (${l.cost} ◈)</button>` :
          `<button type="button" class="abtn ${eq ? 'eq' : ''}" data-act="eq-light" data-id="${l.id}" ${eq ? 'disabled' : ''}>${eq ? '✓ EQUIPPED' : 'EQUIP LIGHT ABILITY'}</button>`}</div>`;
    }).join('');

    showModal(`<div class="card-m">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10 flex justify-between items-center flex-wrap gap-2">
        <span class="font-orb font-black text-sm sm:text-base" style="color:${s.col}">${s.name} // ENGINEERING</span>
        <div class="flex gap-1.5 flex-wrap font-orb text-xs font-bold">${curBadges()}</div>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">PERMANENT HANGAR UPGRADES & HEAVY ABILITY</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${statCards}${hvyCard}</div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">SELECTABLE LIGHT ABILITY LOADOUT</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">${lightCards}</div>
      </div>
      <div class="p-3 bg-slate-950 border-t border-white/10 flex justify-center"><button type="button" class="pbtn" data-act="open-hangar">← BACK TO HANGAR</button></div>
    </div>`);
  }

  function openArmory() {
    if (!player) return;
    const s = SHIPS[player.id], arm = ARMORY_DEFS[player.id]; let pips = '';
    for (let i = 0; i < player.maxHp; i++) pips += `<i class="pip ${i >= player.hp ? 'lost' : (player.hp <= 3 ? 'crit' : '')}"></i>`;
    const coreHtml = arm.core.map((u, idx) => {
      const lv = runUpg[u.k] || 0, mx = lv >= u.p.length, cost = u.p[lv] || 0;
      return `<div class="icard ${mx ? 'on' : ''}"><div><div class="flex justify-between items-center gap-1"><b class="font-orb text-xs text-cyan-300">${idx + 1}. ${u.n}</b><span class="text-[11px] font-orb text-amber-300">Lv ${lv}/${u.p.length}</span></div><p class="text-xs text-slate-400 mt-1">${u.d}</p></div>
        <button type="button" class="abtn" data-act="buy-arm" data-id="${u.k}" ${mx || credits < cost ? 'disabled' : ''}>${mx ? 'MAXED OUT' : `UPGRADE — ${cost} CR`}</button></div>`;
    }).join('');
    const modHtml = arm.mods.map((u, idx) => {
      const lv = runUpg[u.k] || 0, mx = lv >= 1, cost = u.p[0];
      return `<div class="icard ${mx ? 'on' : ''}"><div><div class="flex justify-between items-center gap-1"><b class="font-orb text-xs text-amber-300">${idx + 5}. ${u.n}</b><span class="text-[11px] font-orb ${mx ? 'text-emerald-400' : 'text-slate-400'}">${mx ? 'INSTALLED' : 'ONE-TIME'}</span></div><p class="text-xs text-slate-400 mt-1">${u.d}</p></div>
        <button type="button" class="abtn ${mx ? 'eq' : 'up'}" data-act="buy-arm" data-id="${u.k}" ${mx || credits < cost ? 'disabled' : ''}>${mx ? 'INSTALLED' : `INSTALL — ${cost} CR`}</button></div>`;
    }).join('');

    showModal(`<div class="card-m border-amber-400/60">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10 flex justify-between items-center flex-wrap gap-2">
        <span class="font-orb font-black text-amber-400 text-sm sm:text-base">⚙️ ${s.name} ARMORY</span>
        <div class="flex items-center gap-2.5 flex-wrap">
          <div class="flex gap-1">${pips}</div>
          <span class="px-2.5 py-0.5 rounded-full border border-emerald-400/40 text-emerald-400 font-orb text-xs font-bold">CR ${credits.toLocaleString()}</span>
          ${meta.debugUnlocked ? `<button type="button" class="abtn pk !w-auto px-2.5 py-1" data-act="open-dbg">🛠️ DBG</button>` : ''}
        </div>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">SECTION 1 — CORE UPGRADES</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${coreHtml}</div>
        <div class="font-orb text-xs text-amber-400 border-l-2 border-amber-400 pl-2 mt-1">SECTION 2 — SHIP MODS</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">${modHtml}</div>
      </div>
      <div class="p-3 bg-slate-950 border-t border-white/10 flex justify-center gap-2.5 flex-wrap">
        <button type="button" class="pbtn ext" data-act="open-ext">EXTRACT & BANK RUN</button>
        <button type="button" class="pbtn" data-act="close">RESUME FLIGHT</button>
      </div>
    </div>`);
  }

  function openExtractConfirm() {
    showModal(`<div class="card-m max-w-md border-emerald-400">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10"><span class="font-orb font-black text-emerald-400 text-base">🛸 EXTRACTION TELEMETRY</span></div>
      <div class="m-bd text-center">
        <p class="text-xs text-slate-300">Confirm warp extraction to Hangar? Collected Warp Shards and Boss Relics are permanently banked.</p>
        <div class="icard items-center"><b class="font-orb text-cyan-300 text-lg">${score.toLocaleString()} PTS</b><span class="font-orb text-purple-400 text-xs">+${runShards} ◈ BANKED</span></div>
      </div>
      <div class="p-3 bg-slate-950 border-t border-white/10 flex justify-center gap-2.5">
        <button type="button" class="abtn cy !w-auto px-4" data-act="open-arm">KEEP FLYING</button>
        <button type="button" class="pbtn ext" data-act="do-ext">CONFIRM & BANK</button>
      </div>
    </div>`);
  }

  function openDebug() {
    const eTypes = [['SCOUT','Scout'],['GATLING','Gatling'],['SEEKER','Seeker'],['AEGIS','Aegis'],['SENTINEL','Sentinel'],['KAMI','Kamikaze'],['SNIPER','Sniper'],['MORTAR','Mortar'],['BEAMC','Beam Cruiser'],['RAVAGER','Ravager']];
    const shipToggles = Object.values(SHIPS).map(s => `<button type="button" class="abtn ${meta.unlocked.includes(s.id) ? 'eq' : 'pk'}" data-act="dbg-ship" data-id="${s.id}">${s.id}: ${meta.unlocked.includes(s.id) ? 'OWNED' : 'LOCKED'}</button>`).join('');
    showModal(`<div class="card-m border-pink-500">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10 flex justify-between items-center">
        <span class="font-orb font-black text-pink-500 text-sm sm:text-base">🛠️ DEVELOPER DEBUG CONSOLE (v6.3.13)</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ CLOSE</button>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">1. LIVE COMBAT CHEATS</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button type="button" class="abtn" data-act="dbg-heal">❤️ FULL HEAL + 3x SHIELD</button>
          <button type="button" class="abtn up" data-act="dbg-maxarm">⚡ MAX IN-RUN ARMORY</button>
          <button type="button" class="abtn ${dbgGod ? 'eq' : ''}" data-act="dbg-god">GOD MODE: ${dbgGod ? 'ON' : 'OFF'}</button>
          <button type="button" class="abtn ${dbgZeroCd ? 'eq' : ''}" data-act="dbg-cd">ZERO COOLDOWNS: ${dbgZeroCd ? 'ON' : 'OFF'}</button>
          <button type="button" class="abtn ${dbgSuperDps ? 'eq' : ''}" data-act="dbg-dps">10x SUPER DPS: ${dbgSuperDps ? 'ON' : 'OFF'}</button>
          <button type="button" class="abtn pk" data-act="dbg-2hp">SET 2 HP (SMOKE/SPARKS)</button>
        </div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">2. ECONOMY & PER-SHIP LOCK/UNLOCK</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button type="button" class="abtn" data-act="dbg-cr">+1000 CR</button>
          <button type="button" class="abtn" data-act="dbg-sh">+250 SHARDS</button>
          <button type="button" class="abtn up" data-act="dbg-rel">+5 ALL BOSS RELICS</button>
          <button type="button" class="abtn cy" data-act="dbg-abil">UNLOCK ALL ABILITIES</button>
          ${shipToggles}
        </div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">3. ENEMY & MULTI-BOSS SPAWNERS</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${eTypes.map(([k, n]) => `<button type="button" class="abtn cy" data-act="dbg-se" data-id="${k}">+ ${n}</button>`).join('')}
          ${BOSS_DEFS.map((b, i) => `<button type="button" class="abtn pk" data-act="dbg-sb" data-id="${i}">BOSS ${i + 1}: ${b.kind}</button>`).join('')}
          <button type="button" class="abtn pk" data-act="dbg-allb">SPAWN ALL 6 BOSSES</button>
          <button type="button" class="abtn up" data-act="dbg-clr">💥 CLEAR ARENA</button>
        </div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">4. STORY MISSION TRIGGERS & RESETS</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button type="button" class="abtn pk" data-act="dbg-abd">TRIGGER / RESET ABDUCTION</button>
          <button type="button" class="abtn cy" data-act="dbg-resc">UNLOCK / RESET RESCUE GAUNTLET</button>
          <button type="button" class="abtn up" data-act="dbg-raid">UNLOCK / RESET BASE RAID</button>
        </div>
      </div>
    </div>`);
  }

  function openMedals() {
    const cards = MEDALS.map(m => {
      const got = meta.medals.includes(m.id), hide = m.secret && !got;
      return `<div class="icard ${got ? 'on' : ''}"><div><div class="flex justify-between"><b class="font-orb text-xs" style="color:${got ? '#00f59b' : (hide ? '#ff007f' : '#f8fafc')}">${hide ? '??? CLASSIFIED' : m.n}</b><span class="text-[10px] font-orb text-amber-300">${got ? '✓ UNLOCKED' : `+${m.s} ◈`}</span></div><p class="text-xs text-slate-400 mt-1">${hide ? 'Complete a classified objective to decrypt.' : m.d}</p></div></div>`;
    }).join('');
    showModal(`<div class="card-m">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10 flex justify-between items-center">
        <span class="font-orb font-black text-amber-400 text-base">🏆 SERVICE MEDALS (${meta.medals.length}/${MEDALS.length})</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ BACK</button>
      </div>
      <div class="m-bd"><div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${cards}</div></div>
    </div>`);
  }

  function openSettings() {
    const kNames = { up: 'Thrust Up', down: 'Thrust Down', left: 'Thrust Left', right: 'Thrust Right', fire: 'Fire / Slash', dash: 'Phase Dash', skill: 'Light Ability', ult: 'Heavy Ability', shop: 'Open Armory' };
    const kRows = Object.entries(kNames).map(([act, lbl]) => `<button type="button" class="abtn cy" data-act="rebind" data-id="${act}">${lbl}: ${rebindKey === act ? 'PRESS KEY...' : meta.set.keys[act]}</button>`).join('');
    showModal(`<div class="card-m max-w-2xl">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10 flex justify-between items-center">
        <span class="font-orb font-black text-cyan-400 text-base">🎛️ SETTINGS & CONTROLS</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ SAVE</button>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">DIFFICULTY: <span id="dlbl" class="text-amber-300">${D_MAP[meta.diff]}</span></div>
        <input type="range" id="s-diff" min="1" max="3" value="${meta.diff}" class="w-full accent-cyan-400">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">AUDIO VOLUME (<span id="vlbl">${meta.set.vol}</span>%) & TOUCH SCALE (<span id="tlbl">${meta.set.tScale}</span>%)</div>
        <div class="flex gap-3">
          <input type="range" id="s-vol" min="0" max="100" value="${meta.set.vol}" class="flex-1 accent-emerald-400">
          <input type="range" id="s-tsc" min="75" max="135" value="${meta.set.tScale}" class="flex-1 accent-amber-400">
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="abtn" data-act="tog-shk">SCREEN SHAKE: ${meta.set.shake}</button>
          <button type="button" class="abtn" data-act="tog-hpb">ENEMY HP BARS: ${meta.set.hpBars ? 'ON' : 'OFF'}</button>
        </div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">KEYBINDS (TAP TO REBIND)</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">${kRows}</div>
        <div class="font-orb text-xs text-amber-400 border-l-2 border-amber-400 pl-2">FNV-1A SAVE CODES (BACKUP / TRANSFER)</div>
        <div class="flex gap-2 flex-col sm:flex-row">
          <input type="text" id="save-code-in" placeholder="Paste ND6-... save code here" class="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-cyan-200 select-text" style="user-select:text;-webkit-user-select:text">
          <button type="button" class="abtn eq !w-auto px-3" data-act="save-exp">📋 COPY CODE</button>
          <button type="button" class="abtn up !w-auto px-3" data-act="save-imp">📥 LOAD CODE</button>
        </div>
        <div class="font-orb text-xs text-pink-500 border-l-2 border-pink-500 pl-2">TWO-STEP SAVE DATA RESET</div>
        <button type="button" class="abtn pk" data-act="wipe-arm">STEP 1: ARM SAVE WIPE</button>
        <input type="range" id="wipe-2" class="hidden w-full accent-pink-500" min="0" max="100" value="0">
      </div>
    </div>`);
  }

  function handleModalAct(act, ds, btn) {
    const id = ds.id;
    if (act === 'close') closeModal();
    else if (act === 'start') { closeModal(); startGame(id); }
    else if (act === 'open-hangar') openHangar();
    else if (act === 'open-eng') openEngineering(id);
    else if (act === 'open-arm') openArmory();
    else if (act === 'open-ext') openExtractConfirm();
    else if (act === 'do-ext') { closeModal(); finishRun(true); }
    else if (act === 'open-dbg') openDebug();
    else if (act === 'sel-ship') { meta.selected = id; save(); openHangar(); }
    else if (act === 'buy-ship') {
      const s = SHIPS[id]; meta.shards -= s.cost; Object.entries(s.req).forEach(([rk, rv]) => meta[rk] -= rv);
      meta.unlocked.push(s.id); meta.selected = s.id; save(); sfx.power();
      if (s.id === 'TITAN') unlockMedal('m_titan'); if (s.id === 'TEMPEST') unlockMedal('m_temp');
      if (s.id === 'PYRO') unlockMedal('m_pyro'); if (s.id === 'REAPER') unlockMedal('m_reap');
      if (Object.keys(SHIPS).every(k => meta.unlocked.includes(k))) unlockMedal('m_all');
      openHangar();
    } else if (act === 'buy-eng') {
      const s = SHIPS[curEngId], su = meta.ships[curEngId], lv = su[id] || 0, sh = [55, 110, 190][lv], rKey = lv >= 2 ? (Object.keys(s.req)[0] || 'plasma') : null;
      meta.shards -= sh; if (rKey) meta[rKey]--; su[id] = lv + 1; save(); sfx.power();
      if (HANGAR_TREES.every(t => (su[t.k] || 0) >= t.max) && su.hvy) unlockMedal('m_max');
      openEngineering(curEngId);
    } else if (act === 'buy-hvy') {
      const s = SHIPS[curEngId], su = meta.ships[curEngId];
      meta.shards -= s.heavy.cost; Object.entries(s.heavy.req).forEach(([k, v]) => meta[k] -= v);
      su.hvy = true; save(); sfx.power();
      if (HANGAR_TREES.every(t => (su[t.k] || 0) >= t.max) && su.hvy) unlockMedal('m_max');
      openEngineering(curEngId);
    } else if (act === 'buy-light') {
      const s = SHIPS[curEngId], su = meta.ships[curEngId], l = s.lights.find(x => x.id === id);
      meta.shards -= l.cost; su.lights.push(l.id); su.eqLight = l.id; save(); sfx.power(); openEngineering(curEngId);
    } else if (act === 'eq-light') { meta.ships[curEngId].eqLight = id; save(); openEngineering(curEngId); }
    else if (act === 'buy-arm') {
      if (!player) return;
      const arm = ARMORY_DEFS[player.id], all = [...arm.core, ...arm.mods], u = all.find(x => x.k === id), lv = runUpg[u.k] || 0, cost = u.p[lv];
      if (u && credits >= cost) {
        credits -= cost; runUpg[u.k] = lv + 1;
        if (u.k === 'plating') { player.maxHp += 1; player.hp = Math.min(player.maxHp, player.hp + 1); }
        giveShards(1.5); if (all.every(d => (runUpg[d.k] || 0) >= d.p.length)) unlockMedal('m_arm');
        sfx.power(); updateHUD(); openArmory();
      }
    } else if (act === 'save-exp') {
      const code = exportSaveCode();
      const inp = document.getElementById('save-code-in');
      if (inp) inp.value = code;
      try { navigator.clipboard.writeText(code); } catch (e) {}
      btn.textContent = '✓ COPIED!';
    } else if (act === 'save-imp') {
      const inp = document.getElementById('save-code-in');
      if (inp && importSaveCode(inp.value)) { sfx.power(); showToast('✓ SAVE CODE LOADED'); openSettings(); }
      else btn.textContent = '✕ INVALID CODE';
    } else if (act === 'dbg-heal') { if (player) { player.hp = player.maxHp; player.shields = 3; sfx.power(); updateHUD(); closeModal(); } }
    else if (act === 'dbg-maxarm') {
      if (player) {
        const s = SHIPS[player.id], arm = ARMORY_DEFS[s.id];
        [...arm.core, ...arm.mods].forEach(u => runUpg[u.k] = u.p.length);
        player.maxHp = s.hp + (meta.ships[s.id].hull || 0) + (runUpg.plating || 0); player.hp = player.maxHp;
        sfx.power(); updateHUD(); closeModal();
      }
    } else if (act === 'dbg-god') { dbgGod = !dbgGod; openDebug(); }
    else if (act === 'dbg-cd') { dbgZeroCd = !dbgZeroCd; openDebug(); }
    else if (act === 'dbg-dps') { dbgSuperDps = !dbgSuperDps; openDebug(); }
    else if (act === 'dbg-2hp') { if (player) { player.hp = Math.min(player.maxHp, 2); updateHUD(); closeModal(); } }
    else if (act === 'dbg-cr') { credits += 1000; sfx.power(); updateHUD(); }
    else if (act === 'dbg-sh') { meta.shards += 250; save(); sfx.power(); updateHUD(); }
    else if (act === 'dbg-rel') { meta.plasma += 5; meta.arc += 5; meta.siege += 5; meta.void += 5; save(); sfx.power(); }
    else if (act === 'dbg-abil') { Object.keys(SHIPS).forEach(k => { meta.ships[k].hvy = true; meta.ships[k].lights = SHIPS[k].lights.map(l => l.id); }); save(); sfx.power(); openDebug(); }
    else if (act === 'dbg-ship') {
      if (id === 'VIPER') return;
      if (meta.unlocked.includes(id)) { meta.unlocked = meta.unlocked.filter(x => x !== id); if (meta.selected === id) meta.selected = 'VIPER'; }
      else meta.unlocked.push(id);
      save(); openDebug();
    } else if (act === 'dbg-se') { if (player) { closeModal(); spawnEnemy(id); } }
    else if (act === 'dbg-sb') { if (player) { closeModal(); spawnBoss(+id); } }
    else if (act === 'dbg-allb') { if (player) { closeModal(); for (let i = 0; i < 6; i++) spawnBoss(i); } }
    else if (act === 'dbg-clr') { enemies = []; bosses = []; eBullets = []; updateHUD(); closeModal(); }
    else if (act === 'dbg-abd') { meta.abductionDone = false; if (meta.unlocked.length < 2) meta.unlocked.push('TITAN'); save(); closeModal(); if (state === 'PLAYING' && player) startAbduction(); }
    else if (act === 'dbg-resc') { if (meta.unlocked.length < 2) meta.unlocked.push('TITAN'); meta.captured = 'VIPER'; meta.rescueDone = false; save(); syncTitleUI(); closeModal(); }
    else if (act === 'dbg-raid') { meta.raidUnlocked = true; meta.raidDone = false; save(); syncTitleUI(); closeModal(); }
    else if (act === 'tog-shk') { meta.set.shake = meta.set.shake === 'FULL' ? 'LOW' : (meta.set.shake === 'LOW' ? 'OFF' : 'FULL'); save(); openSettings(); }
    else if (act === 'tog-hpb') { meta.set.hpBars = !meta.set.hpBars; save(); openSettings(); }
    else if (act === 'rebind') { rebindKey = id; openSettings(); }
    else if (act === 'wipe-arm') { const w2 = document.getElementById('wipe-2'); if (w2) { w2.classList.remove('hidden'); w2.disabled = true; setTimeout(() => w2.disabled = false, 1800); } }
  }

  let lastModalTap = 0;
  const onModalEvent = e => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const now = Date.now(); if (now - lastModalTap < 180) return; lastModalTap = now;
    if (e.type === 'touchend' && e.cancelable) e.preventDefault();
    sfx.init(); handleModalAct(btn.dataset.act, btn.dataset, btn);
  };
  modalRoot.addEventListener('click', onModalEvent);
  modalRoot.addEventListener('touchend', onModalEvent, { passive: false });
  modalRoot.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 's-diff') { meta.diff = +t.value; const el = document.getElementById('dlbl'); if (el) el.textContent = D_MAP[meta.diff]; save(); }
    else if (t.id === 's-vol') { meta.set.vol = +t.value; sfx.vol = meta.set.vol / 100; const el = document.getElementById('vlbl'); if (el) el.textContent = meta.set.vol; save(); }
    else if (t.id === 's-tsc') { meta.set.tScale = +t.value; document.getElementById('touch').style.transform = `scale(${meta.set.tScale / 100})`; const el = document.getElementById('tlbl'); if (el) el.textContent = meta.set.tScale; save(); }
    else if (t.id === 'wipe-2' && +t.value >= 96) { try { localStorage.clear(); } catch (err) {} location.reload(); }
  });

  // 6. Core Flight, Weapons, Abilities, Repaired Enemy/Boss Spawners & Story Missions
  function giveShards(amt) {
    shardBuf += amt * ([1, 1.0, 1.15, 1.35][meta.diff] || 1);
    if (shardBuf >= 1) { const w = Math.floor(shardBuf); shardBuf -= w; meta.shards += w; runShards += w; save(); }
  }

  function startGame(startMode) {
    mode = startMode; const s = SHIPS[meta.selected], su = meta.ships[s.id], maxHp = s.hp + (su.hull || 0);
    runUpg = {};
    player = { id: s.id, x: ww * 0.5, y: wh * 0.5, vx: 0, vy: 0, ang: -Math.PI / 2, r: 15 * scale, hp: maxHp, maxHp, shields: 0, inv: 2.0, fireCd: 0, dshCd: 0, dshT: 0, sklCd: 0, ultCd: 0, shotN: 0, arcTick: 0, turretCd: 0, railT: 0, railTick: 0, stormLeft: 0, stormT: 0, lungeT: 0, spinT: 0, execT: 0, flameT: 0, dronesT: 0, c4: null, pow: null, powT: 0, hitSet: new Set() };
    score = 0; credits = 0; runShards = 0; shardBuf = 0; wave = 1; kills = 0; bossCount = 0; nextBoss = 48000;
    combo = 1.0; comboT = 0; abductT = 0; deathT = 0;
    pBullets = []; eBullets = []; enemies = []; bosses = []; pickups = []; parts = []; chunks = []; beacons = []; mines = []; pools = []; beams = []; barriers = []; saws = [];

    if (mode === 'RESCUE') {
      const hw = Math.min(vw * 0.44, 380), hh = Math.min(vh * 0.35, 265);
      arena = { x1: player.x - hw, y1: player.y - hh, x2: player.x + hw, y2: player.y + hh, gWave: 1 };
      queueGauntletWave(1);
    } else if (mode === 'RAID') {
      const hw = Math.min(vw * 0.45, 420);
      arena = { x1: player.x - hw, x2: player.x + hw, raidDist: 0, nextGate: 420, bossSpawned: false };
    }
    cam.x = player.x; cam.y = player.y;
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('top-bar').classList.remove('hidden');
    document.getElementById('touch').classList.add('on');
    document.getElementById('touch').style.transform = `scale(${(meta.set.tScale || 100) / 100})`;
    document.getElementById('st-aim').classList.toggle('hidden', s.id === 'REAPER');
    document.getElementById('slash-btn').classList.toggle('hidden', s.id !== 'REAPER');
    document.getElementById('tc-ult').classList.toggle('hidden', !su.hvy);
    document.getElementById('w-ult').classList.toggle('hidden', !su.hvy);
    document.getElementById('l-ult').classList.toggle('hidden', !su.hvy);
    syncTitleUI(); state = 'PLAYING'; lastT = performance.now(); updateHUD();
  }

  function queueGauntletWave(wNum) {
    const lists = { 1: ['SCOUT', 'AEGIS', 'SCOUT', 'KAMI'], 2: ['AEGIS', 'GATLING', 'SNIPER', 'SEEKER', 'KAMI'], 3: ['SENTINEL', 'MORTAR', 'BEAMC', 'AEGIS'], 4: ['SNIPER', 'AEGIS'] };
    (lists[wNum] || []).forEach(t => beacons.push({ x: arena.x1 + 48 + Math.random() * (arena.x2 - arena.x1 - 96), y: arena.y1 + 65 + Math.random() * (arena.y2 - arena.y1 - 110), t: 1.25, max: 1.25, type: t }));
    if (wNum === 4) spawnBoss(2, true);
  }

  const getDmgMult = () => SHIPS[player.id].dmg * (1 + (meta.ships[player.id].dmg || 0) * 0.18) * (player.execT > 0 ? 1.75 : 1) * (dbgSuperDps ? 10 : 1);
  const getCdMult = () => dbgZeroCd ? 0.02 : Math.pow(0.91, meta.ships[player.id].cd || 0);

  function triggerChainLightning(src, baseDmg, jumps = 3, zRange = 185 * scale) {
    let cur = src; const hitSet = new Set([src]);
    for (let j = 0; j < jumps; j++) {
      let nxt = null, best = zRange;
      [...enemies, ...bosses].forEach(cand => {
        if (cand.hp > 0 && (!cand.dying || cand.dying <= 0) && !hitSet.has(cand)) {
          const d = delta(cur.x, cur.y, cand.x, cand.y); if (d.dist <= best) { best = d.dist; nxt = cand; }
        }
      });
      if (!nxt) break;
      hitSet.add(nxt); hurtTarget(nxt, baseDmg * 0.58, { zap: true });
      beams.push({ x: cur.x, y: cur.y, tx: nxt.x, ty: nxt.y, col: '#00f3ff', jag: true, life: 0.13 }); cur = nxt;
    }
  }

  function useDash() {
    if (!player || player.dshCd > 0) return;
    player.dshCd = 2.0 * (dbgZeroCd ? 0.02 : 1); player.dshT = 0.22; player.inv = Math.max(player.inv, 0.36);
    const sp = Math.hypot(player.vx, player.vy), ax = sp > 30 ? player.vx / sp : Math.cos(player.ang), ay = sp > 30 ? player.vy / sp : Math.sin(player.ang);
    player.vx = ax * 750 * scale; player.vy = ay * 750 * scale; sfx.tone(240, 820, 0.14, 'sine', 0.11);
  }

  function useLight() {
    if (!player) return;
    const su = meta.ships[player.id], lid = su.eqLight;
    if (lid === 'p_c4' && player.c4) { explodeArea(player.c4.x, player.c4.y, 165 * scale, 20 * getDmgMult(), true); player.c4 = null; player.sklCd = 9.5 * getCdMult(); return; }
    if (player.sklCd > 0 || (lid === 'e_drones' && player.dronesT > 0)) return;
    const lDef = SHIPS[player.id].lights.find(x => x.id === lid) || SHIPS[player.id].lights[0];
    if (lid !== 'e_drones' && lid !== 'p_c4') player.sklCd = lDef.cd * getCdMult();
    sfx.power(); const dm = getDmgMult();

    if (lid === 'v_bomb') {
      pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 390 * scale, vy: Math.sin(player.ang) * 390 * scale, r: 7 * scale, dmg: 6.5 * dm, col: '#ffbe0b', exp: 78 * scale, cluster: 6, life: 0.58 });
    } else if (lid === 'v_seek') {
      [-1, 1, -1, 1].forEach((side, idx) => {
        setTimeout(() => {
          if (!player || state !== 'PLAYING') return;
          const a = player.ang + side * 0.62;
          pBullets.push({ x: player.x + Math.cos(a) * 14, y: player.y + Math.sin(a) * 14, vx: Math.cos(a) * 450 * scale, vy: Math.sin(a) * 450 * scale, r: 5 * scale, dmg: 5.2 * dm, col: '#00f3ff', seek: true, exp: 64 * scale, life: 2.4 });
          sfx.pew(false);
        }, idx * 85);
      });
    } else if (lid === 'v_pierce') {
      let ang = player.ang, best = 680 * scale;
      [...bosses, ...enemies].forEach(e => { const d = delta(player.x, player.y, e.x, e.y); if (d.dist < best) { best = d.dist; ang = Math.atan2(d.dy, d.dx); } });
      beams.push({ x: player.x, y: player.y, ang, len: 820 * scale, w: 16 * scale, col: '#00f3ff', life: 0.3 }); hitLine(player.x, player.y, ang, 820 * scale, 22 * scale, 16 * dm);
    } else if (lid === 't_nova') explodeArea(player.x, player.y, 250 * scale, 8.0 * dm, true);
    else if (lid === 't_torp') pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 370 * scale, vy: Math.sin(player.ang) * 370 * scale, r: 10 * scale, dmg: 20 * dm, col: '#ff5400', seek: true, exp: 150 * scale, life: 2.9 });
    else if (lid === 'e_drones') player.dronesT = 6.0;
    else if (lid === 'e_shield') { player.shields = Math.min(3, player.shields + 2); explodeArea(player.x, player.y, 130 * scale, 4.0 * dm, true); updateHUD(); }
    else if (lid === 'e_zap') { parts.push({ kind: 'RING', x: player.x, y: player.y, r: 12, maxR: 210 * scale, col: '#c77dff', life: 0.35, max: 0.35 }); [...enemies, ...bosses].forEach(e => { if (delta(player.x, player.y, e.x, e.y).dist <= 210 * scale + e.r) { e.stun = 2.2; hurtTarget(e, 10 * dm, { zap: true }); } }); }
    else if (lid === 'p_mine') { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; mines.push({ x: player.x + Math.cos(a) * 36, y: player.y + Math.sin(a) * 36, r: 10, dmg: 10 * dm, life: 13 }); } }
    else if (lid === 'p_c4') player.c4 = { x: player.x, y: player.y, vx: Math.cos(player.ang) * 380 * scale, vy: Math.sin(player.ang) * 380 * scale, stuck: null };
    else if (lid === 'p_flame') player.flameT = 2.2;
    else if (lid === 'r_spin') player.spinT = 3.5;
    else if (lid === 'r_dmg') player.execT = 4.5;
    else if (lid === 'r_nova') { parts.push({ kind: 'RING', x: player.x, y: player.y, r: 14, maxR: 220 * scale, col: '#ff007f', life: 0.36, max: 0.36 }); explodeArea(player.x, player.y, 220 * scale, 12.5 * dm, true); }
  }

  function useHeavy() {
    if (!player || !meta.ships[player.id].hvy || player.ultCd > 0) return;
    const s = SHIPS[player.id], dm = getDmgMult(); player.ultCd = s.heavy.cd * getCdMult(); sfx.boom(true); shake = 14;
    if (player.id === 'VIPER') {
      for (let i = 0; i < 12; i++) { const a = player.ang + (i - 5.5) * 0.22; pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 470 * scale, vy: Math.sin(a) * 470 * scale, r: 5.5 * scale, dmg: 6.2 * dm, col: '#00f3ff', seek: true, exp: 65 * scale, life: 2.6 }); }
    } else if (player.id === 'TITAN') {
      player.railT = 2.4; player.railTick = 0;
    } else if (player.id === 'TEMPEST') {
      player.stormLeft = 10; player.stormT = 0.05;
    } else if (player.id === 'PYRO') {
      pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 290 * scale, vy: Math.sin(player.ang) * 290 * scale, r: 13 * scale, dmg: 42 * dm, col: '#ffbe0b', nukeProj: true, exp: 310 * scale, life: 1.15 });
    } else if (player.id === 'REAPER') {
      player.inv = Math.max(player.inv, 1.25);
      for (let i = 0; i < 5; i++) {
        const a = player.ang + (i - 2) * 0.45, sp = 470 * scale;
        saws.push({ x: player.x, y: player.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 24 * scale, dmg: 16 * dm, ang: 0, life: 5.0 });
      }
    }
  }

  function firePrimary() {
    if (!player || player.fireCd > 0) return;
    const dm = getDmgMult(), rap = player.pow === 'RAPID' ? 0.58 : 1, tri = player.pow === 'TRIPLE' ? 2 : 0;
    const uDmg = runUpg.dmg || 0;

    if (player.id === 'VIPER') {
      const uRate = runUpg.rate || 0, uSplit = runUpg.split || 0;
      const dmgScale = (1 + uDmg * 0.20) * dm;
      player.fireCd = (0.21 / (1 + uRate * 0.13)) * rap;
      player.shotN++;
      if (runUpg.m_seeker && player.shotN % 4 === 0) {
        const sa = player.ang + (player.shotN % 8 === 0 ? 0.32 : -0.32);
        pBullets.push({ x: player.x, y: player.y, vx: Math.cos(sa) * 450 * scale, vy: Math.sin(sa) * 450 * scale, r: 5 * scale, dmg: 3.8 * dmgScale, col: '#ff007f', seek: true, exp: 58 * scale, life: 2.4 });
      }
      const cnt = 2 + uSplit + tri;
      for (let i = 0; i < cnt; i++) {
        const a = player.ang + (i - (cnt - 1) / 2) * 0.085;
        pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 820 * scale, vy: Math.sin(a) * 820 * scale, r: 3.4 * scale, dmg: 0.82 * dmgScale, col: player.pow === 'EXPLOSIVE' ? '#ff5400' : '#00f3ff', pierce: runUpg.m_pierce ? 1 : 0, chainMod: !!runUpg.m_chain, exp: player.pow === 'EXPLOSIVE' ? 68 * scale : 0, life: 1.05 });
      }
      sfx.pew(false); return;
    }

    if (player.id === 'TITAN') {
      const uSize = runUpg.size || 0, uRate = runUpg.rate || 0;
      const dmgScale = (1 + uDmg * 0.22) * dm;
      player.fireCd = (0.64 / (1 + uRate * 0.06)) * rap;
      const cnt = (runUpg.m_quad ? 4 : 3) + (tri ? 1 : 0);
      const rad = 6.2 * (1 + uSize * 0.22) * scale;
      const expR = (runUpg.m_exp || player.pow === 'EXPLOSIVE') ? (64 + uSize * 10) * scale : 0;
      for (let i = 0; i < cnt; i++) {
        const a = player.ang + (i - (cnt - 1) / 2) * 0.13;
        pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 530 * scale, vy: Math.sin(a) * 530 * scale, r: rad, dmg: 2.45 * dmgScale, col: '#ff5400', pierce: runUpg.m_pierce ? 1 : 0, knock: !!runUpg.m_pierce, exp: expR, life: 1.45 });
      }
      sfx.pew(true); return;
    }

    if (player.id === 'TEMPEST') {
      const uTgt = runUpg.targets || 0, uReach = runUpg.reach || 0;
      player.fireCd = 0.095 * rap;
      player.arcTick++;
      const maxTargets = 2 + uTgt + (tri ? 1 : 0);
      const range = 310 * (1 + uReach * 0.12) * scale;
      const halfCone = 0.56 + uReach * 0.09;
      const twin = !!runUpg.m_twin, pen = !!runUpg.m_pen, pop = !!(runUpg.m_pop && player.arcTick % 6 === 0);
      const tickDmg = 0.85 * (1 + uDmg * 0.22) * (twin ? 1.45 : 1) * dm;
      const nx = player.x + Math.cos(player.ang) * 14 * scale, ny = player.y + Math.sin(player.ang) * 14 * scale;

      const cands = [];
      [...enemies, ...bosses].forEach(e => {
        if (e.hp <= 0 || e.dying > 0) return;
        const d = delta(nx, ny, e.x, e.y);
        if (d.dist <= range + e.r && Math.abs(angDiff(player.ang, Math.atan2(d.dy, d.dx))) <= halfCone) cands.push({ e, dist: d.dist });
      });
      cands.sort((a, b) => a.dist - b.dist);
      const chosen = cands.slice(0, maxTargets);

      if (chosen.length > 0) {
        chosen.forEach(({ e }) => {
          hurtTarget(e, tickDmg, { bx: nx, by: ny, zap: true, shred: pen });
          beams.push({ x: nx, y: ny, tx: e.x, ty: e.y, w: (2.6 + uReach * 0.55) * scale, col: '#00f3ff', jag: true, twin, life: 0.10 });
          if (pen) triggerChainLightning(e, tickDmg * 0.65, 1, 160 * scale);
          if (pop || player.pow === 'EXPLOSIVE') explodeArea(e.x, e.y, 56 * scale, tickDmg * 1.4, false);
        });
      } else {
        const idleAng = player.ang + (Math.random() - 0.5) * 0.16, len = range * 0.72;
        beams.push({ x: nx, y: ny, tx: nx + Math.cos(idleAng) * len, ty: ny + Math.sin(idleAng) * len, w: (2.2 + uReach * 0.45) * scale, col: '#c77dff', jag: true, twin, life: 0.08 });
      }
      if (player.arcTick % 2 === 0) sfx.tone(760, 410, 0.05, 'sawtooth', 0.045);
      return;
    }

    if (player.id === 'PYRO') {
      const uBar = runUpg.barrels || 0, uBlast = runUpg.blast || 0;
      const dmgScale = (1 + uDmg * 0.22) * dm;
      player.fireCd = (0.72 / (1 + uBlast * 0.08)) * rap;
      player.shotN++;
      const cnt = Math.min(3, 1 + uBar) + (tri ? 1 : 0);
      const isNapalm = !!(runUpg.m_napalm && player.shotN % 3 === 0);
      const expR = (isNapalm ? 58 : 74) * (1 + uBlast * 0.14) * scale;
      for (let i = 0; i < cnt; i++) {
        const a = player.ang + (i - (cnt - 1) / 2) * 0.16;
        pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 375 * scale, vy: Math.sin(a) * 375 * scale, r: 8.2 * scale, dmg: 4.2 * dmgScale, col: isNapalm ? '#ff5400' : '#ffbe0b', exp: expR, napalm: isNapalm, shrapMod: !!runUpg.m_shrap, thermo: !!runUpg.m_thermo, life: 1.65 });
      }
      sfx.pew(true); return;
    }

    if (player.id === 'REAPER') {
      const uLunge = runUpg.lunge || 0, uShield = runUpg.shield || 0;
      const dmgScale = (1 + uDmg * 0.24) * dm;
      player.fireCd = (0.58 / (1 + uLunge * 0.10)) * rap;
      player.lungeT = 0.25 * (1 + uLunge * 0.08); player.hitSet.clear();
      const sp = 700 * (1 + uLunge * 0.12) * scale;
      player.vx = Math.cos(player.ang) * sp; player.vy = Math.sin(player.ang) * sp;
      if (runUpg.m_wave) {
        pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 630 * scale, vy: Math.sin(player.ang) * 630 * scale, r: (13 + uShield * 2) * scale, dmg: 3.4 * dmgScale, col: '#ff007f', crescent: true, pierce: 2, life: 0.42 });
      }
      sfx.tone(560, 180, 0.16, 'sawtooth', 0.11);
    }
  }

  function spawnEnemy(forceType, xOvr, yOvr) {
    const a = Math.random() * Math.PI * 2, dist = Math.max(vw, vh) * 0.58 + 50;
    const x = xOvr ?? (mode === 'PATROL' ? wrap(player.x + Math.cos(a) * dist, ww) : arena.x1 + 38 + Math.random() * (arena.x2 - arena.x1 - 76));
    const y = yOvr ?? (mode === 'PATROL' ? wrap(player.y + Math.sin(a) * dist, wh) : player.y - vh * 0.65);
    let t = forceType;
    if (!t) {
      const r = Math.random();
      if (mode === 'RAID' && r < 0.30) t = 'TURRET';
      else if (wave >= 5 && r < 0.06) t = 'RAVAGER'; else if (wave >= 4 && r < 0.15) t = 'BEAMC';
      else if (wave >= 4 && r < 0.25) t = 'MORTAR'; else if (wave >= 3 && r < 0.36) t = 'SNIPER';
      else if (wave >= 3 && r < 0.46) t = 'SENTINEL'; else if (wave >= 2 && r < 0.55) t = 'SEEKER';
      else if (wave >= 2 && r < 0.64) t = 'GATLING'; else if (wave >= 2 && r < 0.73) t = 'KAMI';
      else if (r < 0.87) t = Math.random() < 0.42 ? 'AEGIS' : 'SCOUT'; else t = 'ROCK';
    }
    const hpM = 1 + (wave - 1) * 0.22;
    if (t === 'ROCK') {
      const spr = SPR.ROCKS[Math.floor(Math.random() * SPR.ROCKS.length)];
      enemies.push({ type: 'ROCK', spr, x, y, vx: (Math.random() - 0.5) * 130, vy: mode === 'RAID' ? 95 : (Math.random() - 0.5) * 130, ang: 0, rot: (Math.random() - 0.5) * 2, r: 22 * scale, hp: 3.4 * hpM, maxHp: 3.4 * hpM, col: '#64748b', pts: 90, cr: 10 });
      return;
    }
    const defs = {
      SCOUT: { spr: SPR.SCOUT, hp: 2.5, r: 14, spd: 155, col: '#ff007f', pts: 170, cr: 15 },
      GATLING: { spr: SPR.GATLING, hp: 3.2, r: 15, spd: 132, col: '#ffbe0b', pts: 280, cr: 22 },
      SEEKER: { spr: SPR.SEEKER, hp: 7.5, r: 17, spd: 86, col: '#c77dff', pts: 350, cr: 28 },
      AEGIS: { spr: SPR.AEGIS, hp: 6.0, r: 17, spd: 118, col: '#f43f5e', pts: 320, cr: 25, sh: 9.5 * hpM },
      SENTINEL: { spr: SPR.SENTINEL, hp: 10, r: 20, spd: 65, col: '#00f3ff', pts: 430, cr: 34 },
      KAMI: { spr: SPR.KAMI, hp: 2.0, r: 13, spd: 245, col: '#ff5400', pts: 220, cr: 18 },
      SNIPER: { spr: SPR.SNIPER, hp: 7.0, r: 16, spd: 112, col: '#38bdf8', pts: 420, cr: 32 },
      MORTAR: { spr: SPR.MORTAR, hp: 11, r: 20, spd: 68, col: '#fb923c', pts: 460, cr: 36 },
      BEAMC: { spr: SPR.BEAMC, hp: 15, r: 23, spd: 62, col: '#ec4899', pts: 620, cr: 45 },
      RAVAGER: { spr: SPR.RAVAGER, hp: 34, r: 28, spd: 74, col: '#facc15', pts: 1100, cr: 75 },
      TURRET: { spr: SPR.TURRET, hp: 14, r: 19, spd: 0, col: '#94a3b8', pts: 360, cr: 28 }
    }[t];
    if (!defs) return;
    enemies.push({ type: t, spr: defs.spr, x, y, vx: 0, vy: 0, ang: Math.PI / 2, r: defs.r * scale, hp: defs.hp * hpM, maxHp: defs.hp * hpM, sh: defs.sh || 0, spd: defs.spd * scale, col: defs.col, pts: defs.pts, cr: defs.cr, cd: 1.4 + Math.random(), sub: 0, lockT: 0, beamT: 0 });
  }

  function spawnBoss(idx = 0, isStory = false) {
    if (!player) return;
    let kind, name, col, relic, maxHp, bx, by;
    if (isStory && mode === 'RESCUE') {
      kind = 'WARDEN'; name = 'CONTAINMENT WARDEN'; col = '#ff007f'; relic = 'void'; maxHp = 680;
      bx = (arena.x1 + arena.x2) * 0.5; by = arena.y1 + 88;
    } else if (isStory && mode === 'RAID') {
      kind = 'OVERLORD'; name = 'CITADEL OVERLORD CORE'; col = '#ffbe0b'; relic = 'siege'; maxHp = 1180;
      bx = (arena.x1 + arena.x2) * 0.5; by = player.y - vh * 0.44;
    } else {
      const def = BOSS_DEFS[idx % BOSS_DEFS.length];
      const cycle = Math.floor(idx / BOSS_DEFS.length);
      kind = def.kind; name = def.name; col = def.col; relic = def.relic;
      maxHp = Math.round(def.hp * (1 + cycle * 0.45));
      const a = Math.random() * Math.PI * 2, dist = 430 * scale;
      bx = mode === 'PATROL' ? wrap(player.x + Math.cos(a) * dist, ww) : (arena.x1 + arena.x2) * 0.5;
      by = mode === 'PATROL' ? wrap(player.y + Math.sin(a) * dist, wh) : player.y - 240 * scale;
    }
    const shAmt = (kind === 'OBSIDIAN' || kind === 'BASTION' || kind === 'OVERLORD') ? Math.round(maxHp * 0.25) : 0;
    bosses.push({
      isBoss: true, isStory: !!isStory, kind, name, spr: SPR[kind] || SPR.GOLIATH, col, relic,
      x: bx, y: by, vx: 0, vy: 0, ang: Math.PI / 2, r: 42 * scale,
      hp: maxHp, maxHp, sh: shAmt, pts: 5000 + (idx % 6) * 1000, cr: 320,
      moveCd: 2.0, ramT: 0, beamT: 0, beamAng: 0, lungeLeft: 0, stun: 0, dying: 0, nodes: []
    });
    sfx.boom(true); shake = 14;
    updateHUD();
  }

  function explodeArea(x, y, rad, dmg, clearShots, thermo = false) {
    sfx.boom(rad > 120); parts.push({ kind: 'RING', x, y, r: 8, maxR: rad, col: '#ff5400', life: 0.32, max: 0.32 });
    if (clearShots) eBullets = eBullets.filter(b => delta(x, y, b.x, b.y).dist > rad);
    [...enemies, ...bosses].forEach(e => {
      if (e.hp > 0) {
        const d = delta(x, y, e.x, e.y);
        if (d.dist <= rad + e.r) {
          const isElite = !!(e.isBoss || e.type === 'RAVAGER');
          hurtTarget(e, dmg * (thermo && isElite ? 1.35 : 1), { exp: true });
          if (thermo && !e.isBoss && d.dist > 1) { e.x += (d.dx / d.dist) * 20; e.y += (d.dy / d.dist) * 20; }
        }
      }
    });
  }

  function hitLine(x, y, ang, len, wid, dmg) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    [...enemies, ...bosses].forEach(e => { const d = delta(x, y, e.x, e.y), along = d.dx * ca + d.dy * sa, perp = Math.abs(-d.dx * sa + d.dy * ca); if (along >= 0 && along <= len && perp <= wid * 0.5 + e.r) hurtTarget(e, dmg, {}); });
  }

  function hurtTarget(e, dmg, flags = {}) {
    if (!e || e.hp <= 0 || e.dying > 0) return;
    if (e.sh > 0 && flags.bx !== undefined) {
      const imp = Math.atan2(flags.by - e.y, flags.bx - e.x);
      if (Math.abs(angDiff(e.ang, imp)) <= Math.PI * 0.52) {
        e.sh -= dmg * (flags.shred ? 2.0 : 1.0);
        if (e.sh <= 0) { e.sh = 0; spawnShieldShatter(e.x, e.y, e.r + 10, e.ang, false); } else sfx.tone(920, 1320, 0.06, 'sine', 0.06);
        if (!flags.shred) return;
        dmg *= 0.45;
      }
    }
    if (e.kind === 'TESLA_CORE' && flags.zap) { e.stun = 2.6; dmg *= 1.85; }
    if (e.kind === 'BASTION' && flags.exp) dmg *= 1.85;
    e.hp -= dmg;
    if (e.hp <= 0) { if (e.isBoss || e.type === 'RAVAGER') { e.dying = 1.75; e.hp = 0; } else killEntity(e); }
  }

  function killEntity(e) {
    const idx = enemies.indexOf(e); if (idx !== -1) enemies.splice(idx, 1);
    spawnHullBreakup(e.x, e.y, e.spr, e.col, e.isBoss);
    kills++; if (kills >= 50) unlockMedal('m_50');
    if (player && player.id === 'REAPER' && runUpg.m_siphon && kills % 12 === 0 && player.hp < player.maxHp) { player.hp++; sfx.power(); }
    combo = Math.min(8.0, +(combo + 0.25).toFixed(2)); comboT = 4.0;
    score += Math.round((e.pts || 2600) * (e.isBoss ? 1 : combo)); if (score >= 500000) unlockMedal('m_500k');
    const crMult = 1 + ((player && meta.ships[player.id].mag) || 0) * 0.08;
    credits += Math.round((e.cr || 300) * crMult); giveShards(e.isBoss ? 25 : 0.45);
    if (!e.isBoss && Math.random() < 0.065) pickups.push({ x: e.x, y: e.y, k: 'HP', life: 18 });
    else if (!e.isBoss && Math.random() < 0.035) pickups.push({ x: e.x, y: e.y, k: ['SHIELD', 'RAPID', 'TRIPLE', 'EXPLOSIVE'][Math.floor(Math.random() * 4)], life: 16 });
    if (kills % 14 === 0) wave++;
    if (mode === 'PATROL' && bosses.length === 0 && score >= nextBoss) { nextBoss += 92000; spawnBoss(bossCount); }
    updateHUD();
  }

  function hurtPlayer(amt) {
    if (!player || player.inv > 0 || dbgGod || state !== 'PLAYING' || deathT > 0) return;
    if (player.shields > 0) { player.shields--; player.inv = 0.55; spawnShieldShatter(player.x, player.y, player.r + 12, 0, true); updateHUD(); return; }
    player.hp = Math.max(0, player.hp - amt); player.inv = 1.45; combo = 1.0; comboT = 0; shake = 12; sfx.hit(); updateHUD();
    if (player.hp <= 0) { deathT = 1.6; spawnHullBreakup(player.x, player.y, SPR[player.id], SHIPS[player.id].col, true); }
  }

  function startAbduction() {
    meta.abductionDone = true; meta.captured = player.id; meta.rescueDone = false;
    if (meta.unlocked.length < 2) meta.unlocked.push('TITAN');
    save(); abductT = 4.5; state = 'ABDUCTING'; eBullets = [];
    document.getElementById('abduct-banner').classList.remove('hidden'); sfx.tone(150, 640, 1.5, 'sawtooth', 0.14);
  }

  function finishRun(extracted) {
    state = 'TITLE'; if (score > meta.highScore) { meta.highScore = score; save(); }
    ['hud', 'top-bar', 'boss-bar', 'abduct-banner'].forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById('touch').classList.remove('on'); document.getElementById('title-screen').classList.remove('hidden');
    syncTitleUI();
    showModal(`<div class="card-m max-w-md">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10"><span class="font-orb font-black text-base" style="color:${extracted ? '#00f59b' : '#ff007f'}">${extracted ? '🛸 EXTRACTION COMPLETE' : '💥 HULL DESTROYED'}</span></div>
      <div class="m-bd text-center"><div class="icard items-center"><b class="font-orb text-base">SCORE: ${score.toLocaleString()}</b><span class="text-amber-300 font-orb text-xs">HIGH SCORE: ${meta.highScore.toLocaleString()}</span><span class="text-purple-400 font-orb text-xs">SHARDS BANKED: +${runShards} ◈</span></div></div>
      <div class="p-3 bg-slate-950 border-t border-white/10 flex justify-center"><button type="button" class="pbtn" data-act="close">RETURN TO TITLE</button></div>
    </div>`);
  }

  function updateHUD() {
    if (!player) return;
    document.getElementById('h-score').textContent = score.toLocaleString();
    document.getElementById('h-sec').textContent = mode === 'PATROL' ? `SEC ${wave}` : mode;
    document.getElementById('h-cr').textContent = credits.toLocaleString();
    document.getElementById('h-sh').textContent = meta.shards.toLocaleString();
    document.getElementById('h-mult').textContent = `${combo.toFixed(1)}x`;
    document.getElementById('h-pow').textContent = player.shields > 0 ? `🛡️ SHIELD (${player.shields}/3)` : (player.pow || '');
    let pHtml = ''; for (let i = 0; i < player.maxHp; i++) pHtml += `<i class="pip ${i >= player.hp ? 'lost' : (player.hp <= 3 ? 'crit' : '')}"></i>`;
    document.getElementById('h-pips').innerHTML = pHtml;
  }

  // 7. Simulation Update & Render Loop
  function update(dt) {
    gTime += dt; if (shake > 0) shake = Math.max(0, shake - dt * 28);
    for (let i = chunks.length - 1; i >= 0; i--) { const c = chunks[i]; c.x += c.vx * dt; c.y += c.vy * dt; c.ang += c.vAng * dt; c.life -= dt; if (c.life <= 0) chunks.splice(i, 1); }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.kind === 'RING') p.r = p.maxR * (1 - p.life / p.max); else { p.x += p.vx * dt; p.y += p.vy * dt; } if (p.life <= 0) parts.splice(i, 1); }

    if (state === 'ABDUCTING') { abductT -= dt; player.ang += 5 * dt; if (abductT <= 0) finishRun(true); return; }
    if (state !== 'PLAYING' || !player) return;
    if (deathT > 0) { deathT -= dt; if (deathT <= 0) finishRun(false); return; }

    if (combo > 1) { comboT -= dt; if (comboT <= 0) { combo = 1.0; updateHUD(); } }
    if (player.hp <= 3 && Math.random() < 0.48) parts.push({ x: player.x + (Math.random() - 0.5) * 14, y: player.y + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 55, vy: -35, col: Math.random() < 0.42 ? '#ffbe0b' : '#64748b', sz: 4, life: 0.45, max: 0.45 });
    ['fireCd', 'dshCd', 'dshT', 'sklCd', 'ultCd', 'inv', 'lungeT', 'spinT', 'execT', 'flameT', 'powT', 'turretCd'].forEach(k => { if (player[k] > 0) player[k] = Math.max(0, player[k] - dt); });
    if (player.powT <= 0 && player.pow) { player.pow = null; updateHUD(); }

    if (player.railT > 0) {
      player.railT = Math.max(0, player.railT - dt);
      player.railTick -= dt;
      if (player.railTick <= 0) {
        player.railTick = 0.12; shake = Math.max(shake, 5);
        hitLine(player.x, player.y, player.ang, 920 * scale, 44 * scale, 4.2 * getDmgMult());
        sfx.tone(190, 95, 0.08, 'sawtooth', 0.06);
      }
    }

    if (player.stormLeft > 0) {
      player.stormT -= dt;
      if (player.stormT <= 0) {
        player.stormLeft--; player.stormT = 0.25;
        const pool = [...bosses, ...enemies].filter(e => e.hp > 0 && (!e.dying || e.dying <= 0));
        if (pool.length > 0) {
          const tgt = pool[Math.floor(Math.random() * pool.length)];
          hurtTarget(tgt, 11 * getDmgMult(), { zap: true });
          beams.push({ x: player.x, y: player.y, tx: tgt.x, ty: tgt.y, w: 5 * scale, col: '#c77dff', jag: true, twin: true, life: 0.20 });
          triggerChainLightning(tgt, 9 * getDmgMult(), 3, 240 * scale);
          sfx.shatter();
        }
      }
    }

    if (player.id === 'REAPER' && runUpg.m_turret && player.turretCd <= 0) {
      let near = null, best = 360 * scale;
      [...bosses, ...enemies].forEach(e => {
        if (e.hp <= 0 || e.dying > 0) return;
        const d = delta(player.x, player.y, e.x, e.y); if (d.dist <= best) { best = d.dist; near = d; }
      });
      if (near) {
        player.turretCd = 0.45; const ta = Math.atan2(near.dy, near.dx);
        pBullets.push({ x: player.x, y: player.y, vx: Math.cos(ta) * 700 * scale, vy: Math.sin(ta) * 700 * scale, r: 3.6 * scale, dmg: 1.95 * (1 + (runUpg.dmg || 0) * 0.24) * getDmgMult(), col: '#ff007f', life: 0.85 });
        sfx.pew(false);
      }
    }

    for (let i = saws.length - 1; i >= 0; i--) {
      const sw = saws[i]; sw.life -= dt; sw.ang += 18 * dt;
      sw.x += sw.vx * dt; sw.y += sw.vy * dt;
      const sc = toScr(sw.x, sw.y), pad = sw.r;
      if ((sc.x < pad && sw.vx < 0) || (sc.x > vw - pad && sw.vx > 0)) sw.vx *= -1;
      if ((sc.y < pad && sw.vy < 0) || (sc.y > vh - pad && sw.vy > 0)) sw.vy *= -1;
      if (mode === 'PATROL') { sw.x = wrap(sw.x, ww); sw.y = wrap(sw.y, wh); }
      [...enemies, ...bosses].forEach(e => { if (e.hp > 0 && delta(sw.x, sw.y, e.x, e.y).dist <= sw.r + e.r) hurtTarget(e, sw.dmg * dt * 2.6, { melee: true }); });
      if (sw.life <= 0) saws.splice(i, 1);
    }

    if (player.dronesT > 0) {
      player.dronesT -= dt;
      if (Math.random() < 9 * dt && (enemies.length || bosses.length)) {
        const tgt = bosses[0] || enemies[0], d = delta(player.x, player.y, tgt.x, tgt.y);
        if (d.dist < 380 * scale) {
          hurtTarget(tgt, 1.65 * getDmgMult(), { zap: true });
          beams.push({ x: player.x, y: player.y, tx: tgt.x, ty: tgt.y, w: 2.5 * scale, col: '#c77dff', jag: true, life: 0.11 });
        }
      }
      if (player.dronesT <= 0) player.sklCd = 13.0 * getCdMult();
    }
    if (player.flameT > 0 && Math.random() < 24 * dt) {
      const a = player.ang + (Math.random() - 0.5) * 0.44;
      pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 430 * scale, vy: Math.sin(a) * 430 * scale, r: 7 * scale, dmg: 1.05 * getDmgMult(), col: '#ff5400', pierce: 2, life: 0.38 });
    }

    let mx = mStick.on ? mStick.dx : 0, my = mStick.on ? mStick.dy : 0; const kb = meta.set.keys;
    if (keys[kb.up] || keys.ArrowUp) my -= 1; if (keys[kb.down] || keys.ArrowDown) my += 1;
    if (keys[kb.left] || keys.ArrowLeft) mx -= 1; if (keys[kb.right] || keys.ArrowRight) mx += 1;
    const mm = Math.hypot(mx, my), hgrSpd = (1 + (meta.ships[player.id].spd || 0) * 0.08) * (player.spinT > 0 ? 1.25 : 1);
    if (mm > 0.08) {
      const acc = 960 * SHIPS[player.id].spd * hgrSpd * scale;
      player.vx += (mx / Math.max(1, mm)) * acc * dt; player.vy += (my / Math.max(1, mm)) * acc * dt;
      if (player.id === 'REAPER' && player.lungeT <= 0) player.ang = Math.atan2(my, mx);
    }
    if (player.dshT <= 0 && player.lungeT <= 0) { player.vx *= Math.pow(0.966, dt * 60); player.vy *= Math.pow(0.966, dt * 60); }

    if (mode === 'RAID') {
      player.y -= 74 * dt; arena.raidDist += 74 * dt;
      player.x = Math.max(arena.x1 + 24, Math.min(arena.x2 - 24, player.x + player.vx * dt)); player.y += player.vy * dt;
      cam.x = (arena.x1 + arena.x2) / 2; cam.y = player.y - vh * 0.16;
      if (arena.raidDist >= arena.nextGate && !arena.bossSpawned) { arena.nextGate += 540; const gapX = arena.x1 + 90 + Math.random() * (arena.x2 - arena.x1 - 180); barriers.push({ y: player.y - vh * 0.7, gx1: gapX - 55, gx2: gapX + 55 }); }
      if (arena.raidDist > 2600 && !arena.bossSpawned) { arena.bossSpawned = true; spawnBoss(5, true); }
    } else if (mode === 'RESCUE') {
      player.x = Math.max(arena.x1 + 22, Math.min(arena.x2 - 22, player.x + player.vx * dt)); player.y = Math.max(arena.y1 + 22, Math.min(arena.y2 - 22, player.y + player.vy * dt));
      cam.x = (arena.x1 + arena.x2) / 2; cam.y = (arena.y1 + arena.y2) / 2;
    } else { player.x = wrap(player.x + player.vx * dt, ww); player.y = wrap(player.y + player.vy * dt, wh); cam.x = player.x; cam.y = player.y; }

    barriers.forEach(br => { if (Math.abs(player.y - br.y) < player.r + 6 && (player.x < br.gx1 || player.x > br.gx2)) hurtPlayer(1); });
    if (player.id !== 'REAPER' && !aStick.on && mouse.active) { const ps = toScr(player.x, player.y); player.ang = Math.atan2(mouse.y - ps.y, mouse.x - ps.x); }
    if (aStick.on || mouse.down || keys[kb.fire]) firePrimary();

    if (player.id === 'REAPER' && (player.lungeT > 0 || player.spinT > 0)) {
      const uDmg = runUpg.dmg || 0, uShd = runUpg.shield || 0;
      const reach = (player.r + 24) * (1 + uShd * 0.20) * scale, full = player.spinT > 0, span = 1.05 + uShd * 0.16;
      eBullets = eBullets.filter(b => { const d = delta(player.x, player.y, b.x, b.y); return !(d.dist <= reach && (full || Math.abs(angDiff(player.ang, Math.atan2(d.dy, d.dx))) < span)); });
      [...enemies, ...bosses].forEach(e => {
        if (delta(player.x, player.y, e.x, e.y).dist <= reach + e.r) {
          if (full) hurtTarget(e, 14 * (1 + uDmg * 0.24) * getDmgMult() * dt, { melee: true });
          else if (!player.hitSet.has(e)) { player.hitSet.add(e); hurtTarget(e, 6.0 * (1 + uDmg * 0.24) * getDmgMult(), { melee: true }); }
        }
      });
    }
    if (player.c4) {
      if (player.c4.stuck && player.c4.stuck.hp > 0) { player.c4.x = player.c4.stuck.x; player.c4.y = player.c4.stuck.y; }
      else { player.c4.x += player.c4.vx * dt; player.c4.y += player.c4.vy * dt; player.c4.vx *= 0.92; player.c4.vy *= 0.92; const hit = [...bosses, ...enemies].find(e => delta(player.c4.x, player.c4.y, e.x, e.y).dist <= e.r + 14); if (hit) player.c4.stuck = hit; }
    }

    for (let i = beacons.length - 1; i >= 0; i--) { beacons[i].t -= dt; if (beacons[i].t <= 0) { spawnEnemy(beacons[i].type, beacons[i].x, beacons[i].y); beacons.splice(i, 1); } }
    if (mode === 'RESCUE' && beacons.length === 0 && enemies.length === 0 && bosses.length === 0 && arena.gWave < 4) { arena.gWave++; queueGauntletWave(arena.gWave); }
    if (mode !== 'RESCUE') {
      const diffM = [1, 0.75, 1.0, 1.30][meta.diff] || 1, lateM = bossCount >= 1 ? 1.5 : 1.0, bThrot = bosses.length > 0 ? 0.28 : 1.0;
      if (enemies.length < (bosses.length ? 6 : 25) && Math.random() < dt * diffM * lateM * bThrot * 1.15) spawnEnemy();
    }

    for (let i = pBullets.length - 1; i >= 0; i--) {
      const b = pBullets[i];
      if (b.seek) {
        let tgt = null, best = 380 * scale;
        [...bosses, ...enemies].forEach(e => { const d = delta(b.x, b.y, e.x, e.y); if (d.dist < best) { best = d.dist; tgt = d; } });
        if (tgt) { const cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy), na = cur + Math.max(-6.2 * dt, Math.min(6.2 * dt, angDiff(cur, Math.atan2(tgt.dy, tgt.dx)))); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
      }
      b.x = mode === 'PATROL' ? wrap(b.x + b.vx * dt, ww) : b.x + b.vx * dt; b.y = mode === 'PATROL' ? wrap(b.y + b.vy * dt, wh) : b.y + b.vy * dt; b.life -= dt;

      const spawnImpact = () => {
        if (b.nukeProj) {
          shake = 22; explodeArea(b.x, b.y, b.exp, b.dmg, true, false);
          pools.push({ x: b.x, y: b.y, r: 135 * scale, dmg: b.dmg * 0.22, life: 4.0, max: 4.0 });
        } else if (b.exp) explodeArea(b.x, b.y, b.exp, b.dmg * 0.72, false, !!b.thermo);
        if (b.cluster) {
          for (let k = 0; k < b.cluster; k++) {
            const ca = (k / b.cluster) * Math.PI * 2;
            pBullets.push({ x: b.x, y: b.y, vx: Math.cos(ca) * 260 * scale, vy: Math.sin(ca) * 260 * scale, r: 5 * scale, dmg: b.dmg * 0.55, col: '#ff5400', exp: 62 * scale, life: 0.45 });
          }
        }
        if (b.napalm) pools.push({ x: b.x, y: b.y, r: 58 * scale, dmg: b.dmg * 0.55, life: 3.0, max: 3.0 });
        if (b.shrapMod) {
          for (let k = 0; k < 5; k++) {
            const sa = (k / 5) * Math.PI * 2 + Math.random() * 0.4;
            pBullets.push({ x: b.x, y: b.y, vx: Math.cos(sa) * 320 * scale, vy: Math.sin(sa) * 320 * scale, r: 3.5 * scale, dmg: b.dmg * 0.35, col: '#ffbe0b', life: 0.28 });
          }
        }
      };

      if (b.life <= 0) { spawnImpact(); pBullets.splice(i, 1); continue; }
      const hit = [...bosses, ...enemies].find(e => (!e.dying || e.dying <= 0) && (!b.hitIds || !b.hitIds.has(e)) && delta(b.x, b.y, e.x, e.y).dist <= b.r + e.r);
      if (hit) {
        let impDmg = b.dmg;
        if (b.thermo && (hit.isBoss || hit.type === 'RAVAGER')) impDmg *= 1.35;
        if ((b.knock || b.thermo) && !hit.isBoss) { const ka = Math.atan2(b.vy, b.vx); hit.x += Math.cos(ka) * 22; hit.y += Math.sin(ka) * 22; }
        hurtTarget(hit, impDmg, { bx: b.x, by: b.y, zap: b.zap, exp: !!b.exp });
        spawnImpact();
        if (b.chainMod) triggerChainLightning(hit, b.dmg, 3, 185 * scale);
        if (b.pierce > 0 && !b.nukeProj && !b.cluster) { b.pierce--; if (!b.hitIds) b.hitIds = new Set(); b.hitIds.add(hit); } else pBullets.splice(i, 1);
      }
    }

    for (let i = mines.length - 1; i >= 0; i--) { const m = mines[i]; m.life -= dt; if (m.life <= 0 || [...enemies, ...bosses].some(e => delta(m.x, m.y, e.x, e.y).dist <= e.r + 24)) { explodeArea(m.x, m.y, 115 * scale, m.dmg, false); mines.splice(i, 1); } }
    for (let i = pools.length - 1; i >= 0; i--) { pools[i].life -= dt; [...enemies, ...bosses].forEach(e => { if (delta(pools[i].x, pools[i].y, e.x, e.y).dist <= pools[i].r + e.r) hurtTarget(e, pools[i].dmg * dt * 2.4, {}); }); if (pools[i].life <= 0) pools.splice(i, 1); }
    for (let i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i]; if (e.stun > 0) { e.stun -= dt; continue; }
      const d = delta(e.x, e.y, player.x, player.y), ta = Math.atan2(d.dy, d.dx);
      if (e.type === 'ROCK') e.ang += e.rot * dt; else if (e.type === 'AEGIS') e.ang += Math.max(-1.5 * dt, Math.min(1.5 * dt, angDiff(e.ang, ta))); else if (e.type !== 'BEAMC' || e.beamT <= 0) e.ang = ta;
      if (e.type !== 'ROCK' && e.type !== 'TURRET') { const dir = (e.type === 'SNIPER' && d.dist < 320 * scale) ? ta + Math.PI : ta; e.vx = Math.cos(dir) * e.spd; e.vy = Math.sin(dir) * e.spd; }
      e.x = mode === 'PATROL' ? wrap(e.x + e.vx * dt, ww) : e.x + e.vx * dt; e.y = mode === 'PATROL' ? wrap(e.y + e.vy * dt, wh) : e.y + e.vy * dt;

      if (e.type === 'SNIPER') {
        if (e.lockT > 0) { e.lockT -= dt; const ld = delta(e.x, e.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35); e.snipeAng = Math.atan2(ld.dy, ld.dx); if (e.lockT <= 0) eBullets.push({ x: e.x, y: e.y, vx: Math.cos(e.snipeAng) * 640 * scale, vy: Math.sin(e.snipeAng) * 640 * scale, r: 4.5, dmg: 1, col: '#00f3ff', life: 2.3 }); }
        else { e.cd -= dt; if (e.cd <= 0 && d.dist < 680 * scale) { e.lockT = 1.45; e.cd = 2.8; } }
      } else if (e.type === 'BEAMC') {
        if (e.beamT > 0) { e.beamT -= dt; e.ang += 0.72 * dt; const along = d.dx * Math.cos(e.ang) + d.dy * Math.sin(e.ang), perp = Math.abs(-d.dx * Math.sin(e.ang) + d.dy * Math.cos(e.ang)); if (along > 0 && along < 400 * scale && perp < player.r + 8) hurtPlayer(1); }
        else { e.cd -= dt; if (e.cd <= 0 && d.dist < 460 * scale) { e.beamT = 1.5; e.ang = ta - 0.5; e.cd = 3.4; } }
      } else if (e.type !== 'ROCK' && e.type !== 'KAMI') {
        e.cd -= dt;
        if (e.cd <= 0 && d.dist < 600 * scale) {
          if (e.type === 'GATLING' || e.type === 'RAVAGER') { e.cd = e.sub++ < (e.type === 'RAVAGER' ? 10 : 5) ? 0.09 : (e.sub = 0, 2.3); eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 360 * scale, vy: Math.sin(ta) * 360 * scale, r: 4, dmg: 1, col: '#ffbe0b', life: 2.4 }); }
          else if (e.type === 'SEEKER') { e.cd = 2.6; eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 225 * scale, vy: Math.sin(ta) * 225 * scale, r: 5.5, dmg: 1, col: '#c77dff', seek: true, life: 3.8 }); }
          else if (e.type === 'SENTINEL') { e.cd = 3.0; for (let k = 0; k < 10; k++) { const a = gTime + k * 0.628; eBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 220 * scale, vy: Math.sin(a) * 220 * scale, r: 4.5, dmg: 1, col: '#00f3ff', life: 1.3 }); } }
          else if (e.type === 'MORTAR') { e.cd = 2.7; eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 210 * scale, vy: Math.sin(ta) * 210 * scale, r: 8, dmg: 2, col: '#ff5400', bomb: 66 * scale, life: 2.0 }); }
          else { e.cd = 1.65; eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 310 * scale, vy: Math.sin(ta) * 310 * scale, r: 4, dmg: 1, col: '#ff007f', life: 2.6 }); }
        }
      }
      if (d.dist <= e.r + player.r - 2) { if (e.type === 'KAMI') killEntity(e); hurtPlayer(1); }
    }

    for (let i = bosses.length - 1; i >= 0; i--) {
      const b = bosses[i];
      if (b.dying > 0) {
        b.dying -= dt; if (Math.random() < 16 * dt) spawnHullBreakup(b.x + (Math.random() - 0.5) * 70, b.y + (Math.random() - 0.5) * 70, null, b.col, false);
        if (b.dying <= 0) {
          bosses.splice(i, 1); bossCount++;
          if (b.kind === 'LEVIATHAN' || bossCount >= 4) meta.boss4Cleared = true;
          if (!meta.bossKinds.includes(b.kind) && !b.isStory) { meta.bossKinds.push(b.kind); if (meta.bossKinds.length >= 6) unlockMedal('m_boss6'); }
          meta[b.relic] = (meta[b.relic] || 0) + 1; save(); killEntity(b);
          if (mode === 'RESCUE' && b.isStory) { meta.captured = null; meta.rescueDone = true; meta.raidUnlocked = true; save(); unlockMedal('m_resc'); setTimeout(() => finishRun(true), 1200); }
          else if (mode === 'RAID' && b.isStory) { meta.raidDone = true; meta.siege += 2; save(); unlockMedal('m_raid'); setTimeout(() => finishRun(true), 1200); }
          else if ((b.kind === 'LEVIATHAN' || bossCount >= 4) && !meta.abductionDone && bosses.length === 0) startAbduction();
        }
        continue;
      }
      if (b.stun > 0) { b.stun -= dt; continue; }
      const d = delta(b.x, b.y, player.x, player.y), ta = Math.atan2(d.dy, d.dx); b.ang = ta;
      if (b.ramT > 0) b.ramT -= dt; else { const orbit = d.dist > 260 * scale ? ta : ta + 1.25; b.vx += (Math.cos(orbit) * 150 * scale - b.vx) * 2 * dt; b.vy += (Math.sin(orbit) * 150 * scale - b.vy) * 2 * dt; }
      b.x = mode === 'PATROL' ? wrap(b.x + b.vx * dt, ww) : Math.max(arena.x1 + 45, Math.min(arena.x2 - 45, b.x + b.vx * dt));
      b.y = mode === 'PATROL' ? wrap(b.y + b.vy * dt, wh) : b.y + b.vy * dt;

      b.moveCd -= dt;
      if (b.moveCd <= 0) {
        if (b.kind === 'GOLIATH') {
          b.moveCd = 3.4; b.ramT = 0.75; const ld = delta(b.x, b.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35), ra = Math.atan2(ld.dy, ld.dx);
          b.vx = Math.cos(ra) * 570 * scale; b.vy = Math.sin(ra) * 570 * scale;
          for (let k = 0; k < 10; k++) { const a = k * 0.628; eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 270 * scale, vy: Math.sin(a) * 270 * scale, r: 6, dmg: 2, col: '#ff5400', life: 2.8 }); }
        } else if (b.kind === 'SOVEREIGN') {
          b.moveCd = 3.2; b.vx = Math.cos(ta + 1.57) * 470 * scale; b.vy = Math.sin(ta + 1.57) * 470 * scale; b.ramT = 0.45;
          for (let k = 0; k < 6; k++) { const a = ta + (k - 2.5) * 0.25; eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 250 * scale, vy: Math.sin(a) * 250 * scale, r: 6, dmg: 2, col: '#00f3ff', seek: true, life: 3.6 }); }
        } else if (b.kind === 'OBSIDIAN' || b.kind === 'WARDEN') { b.moveCd = 3.6; b.beamT = 1.45; b.beamAng = ta; }
        else if (b.kind === 'LEVIATHAN') {
          b.lungeLeft = b.lungeLeft > 0 ? b.lungeLeft - 1 : 2; b.moveCd = b.lungeLeft > 0 ? 0.65 : 2.8; b.ramT = 0.42;
          b.vx = Math.cos(ta) * 540 * scale; b.vy = Math.sin(ta) * 540 * scale;
          eBullets.push({ x: b.x, y: b.y, vx: 0, vy: 0, r: 9, dmg: 2, col: '#ff007f', bomb: 75 * scale, life: 2.2 });
        } else if (b.kind === 'TESLA_CORE') {
          b.moveCd = 4.0; b.beamT = 2.0; b.beamAng = ta - 0.9; parts.push({ kind: 'RING', x: b.x, y: b.y, r: 16, maxR: 220 * scale, col: '#c77dff', life: 0.4, max: 0.4 });
          if (d.dist <= 220 * scale) hurtPlayer(2);
          b.nodes = [0, 1, 2].map(n => ({ x: player.x + Math.cos(n * 2.09) * 110 * scale, y: player.y + Math.sin(n * 2.09) * 110 * scale, t: 2.2 }));
        } else {
          const ld = delta(b.x, b.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35), la = Math.atan2(ld.dy, ld.dx); b.moveCd = 3.2;
          for (let s = -1; s <= 1; s++) eBullets.push({ x: b.x, y: b.y, vx: Math.cos(la + s * 0.24) * 285 * scale, vy: Math.sin(la + s * 0.24) * 285 * scale, r: 10, dmg: 2, col: '#ff5400', bomb: 85 * scale, shrap: true, life: 1.9 });
          if (enemies.length < 6) spawnEnemy('SCOUT', b.x + 50, b.y);
        }
      }
      if (b.beamT > 0) {
        b.beamT -= dt;
        if (b.kind === 'TESLA_CORE') { b.beamAng += 3.15 * dt; const along = d.dx * Math.cos(b.beamAng) + d.dy * Math.sin(b.beamAng), perp = Math.abs(-d.dx * Math.sin(b.beamAng) + d.dy * Math.cos(b.beamAng)); if (along > 0 && along < 520 * scale && perp < player.r + 10) hurtPlayer(2); }
        else { const spread = 0.08 + (b.beamT / 1.45) * 0.58; [-spread, spread].forEach(off => { const ba = b.beamAng + off, along = d.dx * Math.cos(ba) + d.dy * Math.sin(ba), perp = Math.abs(-d.dx * Math.sin(ba) + d.dy * Math.cos(ba)); if (along > 0 && along < 520 * scale && perp < player.r + 9) hurtPlayer(2); }); }
      }
      b.nodes = b.nodes.filter(n => { n.t -= dt; if (n.t < 1.0 && delta(n.x, n.y, player.x, player.y).dist < 95 * scale) hurtPlayer(2); return n.t > 0; });
      if (d.dist <= b.r + player.r - 4) hurtPlayer(2);
    }

    const bb = document.getElementById('boss-bar');
    if (bosses.length > 0) { const b0 = bosses[0], pct = Math.max(0, Math.ceil(b0.hp / b0.maxHp * 100)); bb.classList.remove('hidden'); document.getElementById('boss-lbl').textContent = bosses.length > 1 ? `${b0.name} (+${bosses.length - 1})` : b0.name; document.getElementById('boss-pct').textContent = `${pct}%`; document.getElementById('boss-fill').style.width = `${pct}%`; }
    else bb.classList.add('hidden');

    for (let i = eBullets.length - 1; i >= 0; i--) {
      const eb = eBullets[i];
      if (eb.seek) { const d = delta(eb.x, eb.y, player.x, player.y), cur = Math.atan2(eb.vy, eb.vx), sp = Math.hypot(eb.vx, eb.vy), na = cur + Math.max(-2.1 * dt, Math.min(2.1 * dt, angDiff(cur, Math.atan2(d.dy, d.dx)))); eb.vx = Math.cos(na) * sp; eb.vy = Math.sin(na) * sp; }
      eb.x = mode === 'PATROL' ? wrap(eb.x + eb.vx * dt, ww) : eb.x + eb.vx * dt; eb.y = mode === 'PATROL' ? wrap(eb.y + eb.vy * dt, wh) : eb.y + eb.vy * dt; eb.life -= dt;
      if (eb.life <= 0) {
        if (eb.bomb) {
          parts.push({ kind: 'RING', x: eb.x, y: eb.y, r: 8, maxR: eb.bomb, col: '#ff5400', life: 0.28, max: 0.28 });
          if (delta(eb.x, eb.y, player.x, player.y).dist <= eb.bomb + player.r) hurtPlayer(2);
          if (eb.shrap) for (let k = 0; k < 6; k++) { const a = k * 1.047; eBullets.push({ x: eb.x, y: eb.y, vx: Math.cos(a) * 230 * scale, vy: Math.sin(a) * 230 * scale, r: 4, dmg: 2, col: '#ffbe0b', life: 1.1 }); }
        }
        eBullets.splice(i, 1); continue;
      }
      if (delta(eb.x, eb.y, player.x, player.y).dist <= eb.r + player.r - 2) { eBullets.splice(i, 1); hurtPlayer(eb.dmg || 1); }
    }

    const magR = 155 * (1 + (meta.ships[player.id].mag || 0) * 0.25) * scale;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i]; p.life -= dt; const d = delta(p.x, p.y, player.x, player.y);
      if (d.dist < magR && d.dist > 1) { p.x += d.dx / d.dist * 260 * dt; p.y += d.dy / d.dist * 260 * dt; }
      if (d.dist <= player.r + 16) {
        sfx.power(); if (p.k === 'HP') player.hp = Math.min(player.maxHp, player.hp + 2); else if (p.k === 'SHIELD') player.shields = 3; else { player.pow = p.k; player.powT = 11.0; }
        pickups.splice(i, 1); updateHUD();
      } else if (p.life <= 0) pickups.splice(i, 1);
    }

    const s = SHIPS[player.id], su = meta.ships[player.id], lDef = s.lights.find(x => x.id === su.eqLight) || s.lights[0];
    document.getElementById('b-dsh').style.width = `${Math.max(0, 100 - player.dshCd / 2.0 * 100)}%`;
    document.getElementById('b-skl').style.width = player.dronesT > 0 ? '100%' : `${Math.max(0, 100 - player.sklCd / (lDef.cd * getCdMult()) * 100)}%`;
    document.getElementById('b-ult').style.width = `${Math.max(0, 100 - player.ultCd / (s.heavy.cd * getCdMult()) * 100)}%`;
    document.getElementById('tc-dsh').classList.toggle('cd', player.dshCd > 0);
    document.getElementById('tc-skl').classList.toggle('cd', player.sklCd > 0 && !(su.eqLight === 'p_c4' && player.c4));
    document.getElementById('tc-ult').classList.toggle('cd', player.ultCd > 0);
  }

  function draw() {
    ctx.fillStyle = '#040610'; ctx.fillRect(0, 0, vw, vh); ctx.save();
    if (shake > 0 && meta.set.shake !== 'OFF') { const m = meta.set.shake === 'LOW' ? 0.4 : 1; ctx.translate((Math.random() - 0.5) * shake * m, (Math.random() - 0.5) * shake * m); }
    stars.forEach((s, idx) => {
      const sx = (((s.x - cam.x * s.p) % vw) + vw) % vw, sy = (((s.y - cam.y * s.p) % vh) + vh) % vh;
      ctx.fillStyle = (Math.sin(gTime * 3 + idx) > 0.75) ? '#ffffff' : (s.s > 2 ? '#38bdf8' : '#64748b'); ctx.fillRect(sx, sy, s.s, s.s);
    });

    if (state === 'TITLE') {
      ctx.drawImage(SPR.PLANET, vw * 0.08, vh * 0.24);
      ctx.drawImage(SPR.ROCKS[0], vw * 0.70, vh * 0.22 + Math.sin(gTime * 1.3) * 5);
      ctx.drawImage(SPR.ROCKS[1], vw * 0.07, vh * 0.54 + Math.cos(gTime * 1.1) * 5);
      ctx.drawImage(SPR.SAT, vw * 0.72, vh * 0.47 + Math.sin(gTime * 1.7) * 4);
      const cx = vw * 0.5, cy = vh * 0.40 + Math.sin(gTime * 2.6) * 7, sp = SPR[meta.selected] || SPR.VIPER;
      ctx.fillStyle = '#ff007f'; ctx.fillRect(cx - 8, cy + sp.height * 0.9, 16, 16 + Math.sin(gTime * 28) * 6);
      ctx.fillStyle = '#ffbe0b'; ctx.fillRect(cx - 4, cy + sp.height * 0.9, 8, 10);
      ctx.drawImage(sp, cx - sp.width, cy - sp.height, sp.width * 2, sp.height * 2);
      ctx.restore(); return;
    }

    if (mode === 'RESCUE' || mode === 'RAID') {
      const p1 = toScr(arena.x1, mode === 'RESCUE' ? arena.y1 : cam.y - vh), p2 = toScr(arena.x2, mode === 'RESCUE' ? arena.y2 : cam.y + vh);
      ctx.strokeStyle = '#ff007f'; ctx.lineWidth = 3.5; ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      if (mode === 'RESCUE') { const cg = toScr((arena.x1 + arena.x2) / 2, arena.y1 + 40), cs = SPR[meta.captured || 'VIPER']; ctx.strokeStyle = '#00f3ff'; ctx.strokeRect(cg.x - 22, cg.y - 22, 44, 44); ctx.drawImage(cs, cg.x - 18, cg.y - 18, 36, 36); }
      barriers.forEach(br => { const l1 = toScr(arena.x1, br.y), l2 = toScr(br.gx1, br.y), r1 = toScr(br.gx2, br.y), r2 = toScr(arena.x2, br.y); ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(l1.x, l1.y); ctx.lineTo(l2.x, l2.y); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke(); });
    }

    beacons.forEach(b => { const s = toScr(b.x, b.y); ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(4, 32 * (b.t / b.max)), 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#ffbe0b'; ctx.font = 'bold 10px Orbitron'; ctx.fillText('⚠️ SPAWN', s.x - 28, s.y - 15); });
    pools.forEach(p => { const s = toScr(p.x, p.y), al = Math.max(0.05, (p.life / (p.max || 3.0)) * 0.42); ctx.fillStyle = `rgba(255,84,0,${al.toFixed(2)})`; ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(255,190,11,${al.toFixed(2)})`; ctx.lineWidth = 2; ctx.stroke(); });
    mines.forEach(m => { const s = toScr(m.x, m.y); ctx.fillStyle = '#ff5400'; ctx.fillRect(s.x - m.r, s.y - m.r, m.r * 2, m.r * 2); });
    if (player && player.c4) { const s = toScr(player.c4.x, player.c4.y); ctx.fillStyle = '#00f59b'; ctx.fillRect(s.x - 7, s.y - 7, 14, 14); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(s.x - 9, s.y - 9, 18, 18); }
    pickups.forEach(p => { const s = toScr(p.x, p.y); ctx.fillStyle = p.k === 'HP' ? '#00f59b' : (p.k === 'SHIELD' ? '#00f3ff' : '#ffbe0b'); ctx.fillRect(s.x - 9, s.y - 9, 18, 18); ctx.fillStyle = '#050711'; ctx.font = 'bold 10px Orbitron'; ctx.fillText(p.k.slice(0, 2), s.x - 7, s.y + 4); });

    enemies.forEach(e => {
      const s = toScr(e.x, e.y); if (s.x < -90 || s.x > vw + 90 || s.y < -90 || s.y > vh + 90) return;
      if (e.type === 'SNIPER' && e.lockT > 0) { ctx.strokeStyle = 'rgba(0,243,255,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(e.snipeAng) * 550, s.y + Math.sin(e.snipeAng) * 550); ctx.stroke(); }
      if (e.type === 'BEAMC' && e.beamT > 0) { ctx.strokeStyle = '#ff007f'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(e.ang) * 400 * scale, s.y + Math.sin(e.ang) * 400 * scale); ctx.stroke(); }
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(e.ang + Math.PI / 2); if (e.spr) ctx.drawImage(e.spr, -e.spr.width / 2, -e.spr.height / 2);
      if (e.sh > 0) { ctx.rotate(-Math.PI / 2); ctx.strokeStyle = '#00f3ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, e.r + 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke(); }
      ctx.restore();
      if (meta.set.hpBars && e.type !== 'ROCK' && e.hp < e.maxHp) { ctx.fillStyle = '#1e293b'; ctx.fillRect(s.x - 15, s.y - e.r - 9, 30, 4); ctx.fillStyle = e.col; ctx.fillRect(s.x - 15, s.y - e.r - 9, 30 * (e.hp / e.maxHp), 4); }
    });

    bosses.forEach(b => {
      const s = toScr(b.x, b.y);
      if (b.beamT > 0) {
        ctx.strokeStyle = b.kind === 'TESLA_CORE' ? '#c77dff' : '#ffbe0b'; ctx.lineWidth = 8;
        const angles = b.kind === 'TESLA_CORE' ? [b.beamAng] : [b.beamAng - (0.08 + (b.beamT / 1.45) * 0.58), b.beamAng + (0.08 + (b.beamT / 1.45) * 0.58)];
        angles.forEach(ba => { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(ba) * 520 * scale, s.y + Math.sin(ba) * 520 * scale); ctx.stroke(); });
      }
      b.nodes.forEach((n, idx) => {
        const ns = toScr(n.x, n.y), n2 = b.nodes[(idx + 1) % b.nodes.length];
        ctx.strokeStyle = n.t < 1.0 ? '#00f3ff' : 'rgba(199,125,255,0.45)'; ctx.lineWidth = n.t < 1.0 ? 3.5 : 1.8;
        ctx.beginPath(); ctx.arc(ns.x, ns.y, 85 * scale, 0, Math.PI * 2); ctx.stroke();
        if (n2) { const ns2 = toScr(n2.x, n2.y); ctx.beginPath(); ctx.moveTo(ns.x, ns.y); ctx.lineTo(ns2.x, ns2.y); ctx.stroke(); }
      });
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(b.ang + Math.PI / 2); if (b.spr) ctx.drawImage(b.spr, -b.spr.width / 2, -b.spr.height / 2);
      if (b.sh > 0) { ctx.rotate(-Math.PI / 2); ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, b.r + 9, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke(); }
      ctx.restore();
    });

    chunks.forEach(c => {
      const s = toScr(c.x, c.y); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(c.ang); ctx.globalAlpha = Math.max(0, c.life / c.max);
      if (c.kind === 'SHIELD') { if (Math.floor(c.life * 28) % 2 === 0) { ctx.fillStyle = c.col; ctx.fillRect(-c.len / 2, -2, c.len, 3.5); } }
      else if (c.spr) ctx.drawImage(c.spr, c.sx, c.sy, c.sw, c.sh, -c.sw / 2, -c.sh / 2, c.sw, c.sh);
      ctx.restore();
    });

    saws.forEach(sw => {
      const s = toScr(sw.x, sw.y); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(sw.ang);
      ctx.strokeStyle = '#ff007f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, sw.r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe4e6'; ctx.lineWidth = 2;
      for (let t = 0; t < 6; t++) { const ta = t * 1.047; ctx.beginPath(); ctx.moveTo(Math.cos(ta) * sw.r * 0.45, Math.sin(ta) * sw.r * 0.45); ctx.lineTo(Math.cos(ta + 0.35) * (sw.r + 5), Math.sin(ta + 0.35) * (sw.r + 5)); ctx.stroke(); }
      ctx.restore();
    });

    pBullets.forEach(b => {
      const s = toScr(b.x, b.y);
      if (b.crescent) {
        const ba = Math.atan2(b.vy, b.vx); ctx.strokeStyle = b.col; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(s.x, s.y, b.r, ba - 1.0, ba + 1.0); ctx.stroke();
      } else { ctx.fillStyle = b.col; ctx.fillRect(s.x - b.r, s.y - b.r, b.r * 2, b.r * 2); }
    });
    eBullets.forEach(b => { const s = toScr(b.x, b.y); ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(s.x, s.y, b.r, 0, Math.PI * 2); ctx.fill(); });

    const drawJagged = (x1, y1, x2, y2, col, w) => {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1);
      for (let k = 1; k < 5; k++) { const f = k / 5, j = (Math.random() - 0.5) * 16; ctx.lineTo(x1 + dx * f + nx * j, y1 + dy * f + ny * j); }
      ctx.lineTo(x2, y2); ctx.stroke();
    };
    beams.forEach(bm => {
      const s = toScr(bm.x, bm.y), s2 = bm.tx !== undefined ? toScr(bm.tx, bm.ty) : { x: s.x + Math.cos(bm.ang) * bm.len, y: s.y + Math.sin(bm.ang) * bm.len };
      if (bm.jag) {
        drawJagged(s.x, s.y, s2.x, s2.y, bm.col, bm.w || 2.8);
        if (bm.twin) drawJagged(s.x, s.y, s2.x, s2.y, '#e0f2fe', Math.max(1.5, (bm.w || 2.8) * 0.65));
      } else { ctx.strokeStyle = bm.col; ctx.lineWidth = bm.w || 3; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s2.x, s2.y); ctx.stroke(); }
    });

    if (player && deathT <= 0) {
      const ps = toScr(player.x, player.y), cnt = player.dronesT > 0 ? 2 : 0;
      if (player.railT > 0) {
        const ex = ps.x + Math.cos(player.ang) * 920 * scale, ey = ps.y + Math.sin(player.ang) * 920 * scale;
        ctx.strokeStyle = 'rgba(255,84,0,0.45)'; ctx.lineWidth = 44 * scale; ctx.beginPath(); ctx.moveTo(ps.x, ps.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 14 * scale; ctx.beginPath(); ctx.moveTo(ps.x, ps.y); ctx.lineTo(ex, ey); ctx.stroke();
      }
      for (let c = 0; c < cnt; c++) { const a = gTime * 3.2 + (c / cnt) * Math.PI * 2; ctx.fillStyle = '#c77dff'; ctx.fillRect(ps.x + Math.cos(a) * 40 * scale - 4, ps.y + Math.sin(a) * 40 * scale - 4, 8, 8); }
      if (player.id === 'REAPER' && runUpg.m_turret) { ctx.fillStyle = '#00f3ff'; ctx.fillRect(ps.x - 4, ps.y - 4, 8, 8); }
      const lift = state === 'ABDUCTING' ? (1 - abductT / 4.5) * vh * 0.55 : 0;
      if (state === 'ABDUCTING') { ctx.fillStyle = 'rgba(255,0,127,0.28)'; ctx.fillRect(ps.x - 38, 0, 76, ps.y - lift + 20); }
      if (!(player.inv > 0 && state === 'PLAYING' && Math.floor(player.inv * 16) % 2 === 0)) {
        ctx.save(); ctx.translate(ps.x, ps.y - lift);
        if (player.shields > 0) {
          ctx.strokeStyle = 'rgba(0,243,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, player.r + 12, 0, Math.PI * 2); ctx.stroke();
          for (let c = 0; c < player.shields; c++) { const ca = gTime * 3 + c * 2.09; ctx.fillStyle = '#00f3ff'; ctx.fillRect(Math.cos(ca) * (player.r + 12) - 4, Math.sin(ca) * (player.r + 12) - 4, 8, 8); }
        }
        if (player.id === 'REAPER' && (player.lungeT > 0 || player.spinT > 0)) {
          ctx.strokeStyle = player.execT > 0 ? '#ffbe0b' : '#ff007f'; ctx.lineWidth = 4;
          const uShd = runUpg.shield || 0, reach = (player.r + 24) * (1 + uShd * 0.20) * scale, span = 1.05 + uShd * 0.16;
          ctx.beginPath(); ctx.arc(0, 0, reach, player.spinT > 0 ? 0 : player.ang - span, player.spinT > 0 ? Math.PI * 2 : player.ang + span); ctx.stroke();
        }
        ctx.rotate(player.ang + Math.PI / 2); const sp = SPR[player.id]; ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
      }
    }

    parts.forEach(p => { const s = toScr(p.x, p.y); ctx.globalAlpha = Math.max(0, p.life / p.max); if (p.kind === 'RING') { ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1, p.r), 0, Math.PI * 2); ctx.stroke(); } else { ctx.fillStyle = p.col; ctx.fillRect(s.x - p.sz / 2, s.y - p.sz / 2, p.sz, p.sz); } });
    ctx.globalAlpha = 1; ctx.restore();
  }

  tap(document.getElementById('btn-launch'), handleLaunch);
  tap(document.getElementById('btn-hangar'), openHangar);
  tap(document.getElementById('btn-medals'), openMedals);
  tap(document.getElementById('btn-settings'), openSettings);
  tap(document.getElementById('btn-dev-title'), openDebug);
  tap(document.getElementById('btn-shop'), openArmory);
  tap(document.getElementById('btn-pause-set'), openSettings);
  tap(document.getElementById('btn-dbg-top'), openDebug);
  tap(document.getElementById('tc-dsh'), useDash);
  tap(document.getElementById('tc-skl'), useLight);
  tap(document.getElementById('tc-ult'), useHeavy);
  tap(document.getElementById('slash-btn'), firePrimary);

  const startLoop = () => {
    resize();
    requestAnimationFrame(function loop(ts) {
      requestAnimationFrame(loop);
      if (!lastT) lastT = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastT) / 1000)); lastT = ts;
      try { update(dt); draw(); } catch (err) { console.error(err); }
    });
  };
  if (document.readyState === 'complete') startLoop(); else window.addEventListener('load', startLoop);
})();
