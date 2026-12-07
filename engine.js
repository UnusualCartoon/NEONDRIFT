// NEON DRIFT v6.6.0 — Core Simulation, Physics, Combat & Render Engine (engine.js)
(() => {
  const ND = window.ND = window.ND || {};
  const meta = ND.meta;

  // 1. Viewport, Toroidal / Arena Geometry & Shared Simulation State
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  let vw = window.innerWidth, vh = window.innerHeight, ww = 2000, wh = 2000, scale = 1;
  const cam = { x: 1000, y: 1000 };

  const MAX_ENEMIES = 55;

  ND.state = 'TITLE';
  ND.mode = 'PATROL';
  ND.lastT = 0;
  ND.score = 0;
  ND.credits = 0;
  ND.runShards = 0;
  ND.wave = 1;
  ND.kills = 0;
  ND.combo = 1.0;
  ND.runUpg = {};
  ND.player = null;
  ND.pBullets = [];
  ND.eBullets = [];
  ND.enemies = [];
  ND.bosses = [];
  ND.parts = ND.parts || [];
  ND.chunks = ND.chunks || [];

  let gTime = 0, shardBuf = 0, bossCount = 0, nextBoss = 34000;
  let comboT = 0, shake = 0, abductT = 0, deathT = 0;
  let musicSyncT = 0, lastMusicKey = '';
  let pickups = [], beacons = [], mines = [], pools = [], beams = [], barriers = [], saws = [], allies = [];
  let arena = { x1: 0, y1: 0, x2: 800, y2: 600, gWave: 0, raidDist: 0, nextGate: 420 };
  const stars = Array.from({ length: 85 }, () => ({ x: Math.random() * 2400, y: Math.random() * 2400, s: Math.random() < 0.3 ? 3 : 2, p: 0.2 + Math.random() * 0.45 }));

  const titleProps = [
    { kind: 'PLANET', x: Math.random() * 900, y: Math.random() * 700, vx: 4.5, vy: 1.8, ang: 0, vAng: 0, sc: 1 },
    { kind: 'ROCK', idx: 0, x: Math.random() * 900, y: Math.random() * 700, vx: -14, vy: 8, ang: 0.4, vAng: 0.35, sc: 1.05 },
    { kind: 'ROCK', idx: 1, x: Math.random() * 900, y: Math.random() * 700, vx: 11, vy: -9, ang: 1.9, vAng: -0.42, sc: 0.92 },
    { kind: 'ROCK', idx: 2, x: Math.random() * 900, y: Math.random() * 700, vx: -9, vy: -12, ang: 3.1, vAng: 0.28, sc: 1.15 },
    { kind: 'ROCK', idx: 3, x: Math.random() * 900, y: Math.random() * 700, vx: 16, vy: 6, ang: 4.5, vAng: -0.31, sc: 0.85 },
    { kind: 'ROCK', idx: 0, x: Math.random() * 900, y: Math.random() * 700, vx: -7, vy: 14, ang: 2.2, vAng: 0.48, sc: 0.78 },
    { kind: 'SAT', x: Math.random() * 900, y: Math.random() * 700, vx: -19, vy: 6, ang: 0.15, vAng: 0.08, sc: 1.0 },
    { kind: 'SAT', x: Math.random() * 900, y: Math.random() * 700, vx: 17, vy: -7, ang: -0.25, vAng: -0.1, sc: 0.85 },
    { kind: 'SHIP', sprKey: 'VIPER', col: '#00f3ff', x: Math.random() * 900, y: Math.random() * 700, vx: 54, vy: -22, sc: 0.78 },
    { kind: 'SHIP', sprKey: 'TEMPEST', col: '#c77dff', x: Math.random() * 900, y: Math.random() * 700, vx: -48, vy: -28, sc: 0.74 },
    { kind: 'SHIP', sprKey: 'SCOUT', col: '#ff007f', x: Math.random() * 900, y: Math.random() * 700, vx: 42, vy: 34, sc: 0.86 },
    { kind: 'SHIP', sprKey: 'SEEKER', col: '#38bdf8', x: Math.random() * 900, y: Math.random() * 700, vx: -52, vy: 19, sc: 0.70 }
  ];

  const RELIC_GLYPHS = { plasma: '⬡', arc: '⚡', siege: '❖', void: '✦' };

  function syncMusicState(force = false) {
    if (!ND.music || !ND.music.sync) return;
    const bKey = ND.bosses.map(b => b.kind).join(',');
    const key = `${ND.state}|${ND.mode}|${bKey}`;
    if (force || key !== lastMusicKey) {
      lastMusicKey = key;
      ND.music.sync(ND.state, ND.mode, ND.bosses);
    }
  }

  function resize() {
    const vv = window.visualViewport;
    vw = Math.round(vv ? vv.width : window.innerWidth) || window.innerWidth;
    const inFrame = window.self !== window.top;
    const framePad = (inFrame && vw < 768) ? 28 : 0;
    vh = Math.max(320, Math.round((vv ? vv.height : window.innerHeight) - framePad));
    document.documentElement.style.setProperty('--app-h', vh + 'px');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
    scale = Math.min(vw, vh) < 540 ? 0.82 : 1;
    ww = Math.max(1700, Math.round(vw * 1.8)); wh = Math.max(1700, Math.round(vh * 1.8));
    if (ND.mode === 'RESCUE' && ND.player) {
      const hw = Math.max(vw * 0.62, 460), hh = Math.max(vh * 0.52, 420);
      const cx = (arena.x1 + arena.x2) * 0.5, cy = (arena.y1 + arena.y2) * 0.5;
      arena.x1 = cx - hw; arena.x2 = cx + hw; arena.y1 = cy - hh; arena.y2 = cy + hh;
    } else if (ND.mode === 'RAID' && ND.player) {
      const hw = Math.max(vw * 0.58, 340);
      const cx = (arena.x1 + arena.x2) * 0.5;
      arena.x1 = cx - hw; arena.x2 = cx + hw;
      if (arena.gates) {
        arena.gates.forEach(g => {
          if (g.gens && g.gens.length >= 2) {
            g.gens[0].x = arena.x1 + 66;
            g.gens[1].x = arena.x2 - 66;
          }
        });
      }
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  window.addEventListener('fullscreenchange', resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resize);
    window.visualViewport.addEventListener('scroll', resize);
  }
  resize();

  const wrap = (v, m) => ((v % m) + m) % m;
  function delta(x1, y1, x2, y2) {
    let dx = x2 - x1, dy = y2 - y1;
    if (ND.mode === 'PATROL') {
      if (dx > ww * 0.5) dx -= ww; else if (dx < -ww * 0.5) dx += ww;
      if (dy > wh * 0.5) dy -= wh; else if (dy < -wh * 0.5) dy += wh;
    }
    return { dx, dy, dist: Math.hypot(dx, dy) };
  }
  const toScr = (wx, wy) => { const d = delta(cam.x, cam.y, wx, wy); return { x: vw * 0.5 + d.dx, y: vh * 0.5 + d.dy }; };
  const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  function getFirstClosedGateY() {
    if (ND.mode !== 'RAID' || !arena.gates) return -Infinity;
    let maxClosedY = -Infinity;
    for (const g of arena.gates) {
      if (!g.open && g.y > maxClosedY) maxClosedY = g.y;
    }
    return maxClosedY;
  }

  function hasRaidLoS(y1, y2) {
    if (ND.mode !== 'RAID' || !arena.gates) return true;
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    for (const g of arena.gates) {
      if (!g.open && g.y > minY && g.y < maxY) return false;
    }
    return true;
  }

  function hitClosedRaidGate(oldY, newY, r = 0) {
    if (ND.mode !== 'RAID' || !arena.gates) return null;
    for (const g of arena.gates) {
      if (!g.open) {
        if ((oldY >= g.y && newY - r <= g.y) || (oldY <= g.y && newY + r >= g.y) || Math.abs(newY - g.y) <= r + 4) {
          return g;
        }
      }
    }
    return null;
  }

  // 2. Keyboard, Mouse & Dual-Stick Input
  const keys = {}, mouse = { x: 0, y: 0, down: false, active: false, moveT: 0 };
  const mStick = { on: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  const aStick = { on: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };

  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (ND.rebindKey) {
      e.preventDefault();
      meta.set.keys[ND.rebindKey] = e.code;
      ND.rebindKey = null;
      ND.save();
      ND.openSettings();
      return;
    }
    keys[e.code] = true;
    const k = meta.set.keys;
    if (ND.state === 'PLAYING') {
      if (e.code === k.dash) useDash();
      if (e.code === k.skill) useLight();
      if (e.code === k.ult) useHeavy();
      if (e.code === k.shop || e.code === 'Tab') { e.preventDefault(); ND.openArmory(); }
    } else if (ND.state === 'PAUSED' && (e.code === k.shop || e.code === 'Escape')) {
      ND.closeModal();
    }
  });
  window.addEventListener('keyup', e => keys[e.code] = false);
  window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; mouse.moveT = 1.2; });
  window.addEventListener('mousedown', e => {
    if (ND.state !== 'PLAYING' || e.target.closest('button,.modal-bg,#top-bar')) return;
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) useHeavy();
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
  window.addEventListener('contextmenu', e => { if (ND.state === 'PLAYING') e.preventDefault(); });

  function moveKnob(st, kn, cx, cy, isAim) {
    let dx = cx - st.ox, dy = cy - st.oy;
    const d = Math.hypot(dx, dy), max = 40;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    kn.style.transform = `translate(${dx}px,${dy}px)`;
    st.dx = dx / max; st.dy = dy / max;
    if (isAim && d > 6 && ND.player && ND.player.id !== 'REAPER') ND.player.ang = Math.atan2(dy, dx);
  }
  function bindStick(zId, kId, st, isAim) {
    const z = document.getElementById(zId), kn = document.getElementById(kId);
    if (!z || !kn) return;
    z.addEventListener('touchstart', e => {
      e.preventDefault(); sfx.init();
      const t = e.changedTouches[0], r = z.getBoundingClientRect();
      st.on = true; st.id = t.identifier; st.ox = r.left + r.width / 2; st.oy = r.top + r.height / 2;
      moveKnob(st, kn, t.clientX, t.clientY, isAim);
    }, { passive: false });
  }
  bindStick('st-move', 'kn-move', mStick, false);
  bindStick('st-aim', 'kn-aim', aStick, true);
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

  // 3. Core Flight, Weapons, Abilities, Spawners & Story Missions
  function giveShards(amt) {
    shardBuf += amt * ([1, 1.0, 1.15, 1.35][meta.diff] || 1);
    if (shardBuf >= 1) {
      const w = Math.floor(shardBuf);
      shardBuf -= w; meta.shards += w; ND.runShards += w; ND.save();
    }
  }

  function setupRaidFortress(startX, startY) {
    const hw = Math.max(vw * 0.58, 340);
    const roomH = 880;
    const coreH = 920;
    const x1 = startX - hw, x2 = startX + hw;
    const yBottom = startY + 140;
    const yTop = startY - 4 * roomH - coreH;
    const hpM = 1 + (ND.wave - 1) * 0.22;
    const genMaxHp = Math.round(22 * hpM);

    const gates = [];
    for (let r = 0; r < 4; r++) {
      const gy = startY - (r + 1) * roomH;
      gates.push({
        roomIdx: r,
        y: gy,
        open: false,
        shielded: true,
        gens: [
          { x: x1 + 66, y: gy + 62, r: 22 * scale, hp: genMaxHp, maxHp: genMaxHp, roomIdx: r, gateIdx: r, hitFlash: 0 },
          { x: x2 - 66, y: gy + 62, r: 22 * scale, hp: genMaxHp, maxHp: genMaxHp, roomIdx: r, gateIdx: r, hitFlash: 0 }
        ]
      });
    }

    arena = {
      x1, x2, yBottom, yTop, roomH, coreH,
      gates,
      coreGateY: gates[3].y,
      coreSealed: false,
      bossSpawned: false
    };

    const roomConfigs = [
      { turrets: [[0.22, 0.35], [0.78, 0.35]], squads: [['SCOUT', 0.35, 0.58], ['AEGIS', 0.65, 0.58], ['GATLING', 0.50, 0.76]] },
      { turrets: [[0.20, 0.30], [0.80, 0.30], [0.50, 0.62]], squads: [['AEGIS', 0.30, 0.48], ['SNIPER', 0.70, 0.48], ['SEEKER', 0.50, 0.78]] },
      { turrets: [[0.18, 0.28], [0.82, 0.28], [0.35, 0.68], [0.65, 0.68]], squads: [['MORTAR', 0.28, 0.48], ['BEAMC', 0.72, 0.48], ['SENTINEL', 0.50, 0.82]] },
      { turrets: [[0.18, 0.25], [0.82, 0.25], [0.22, 0.72], [0.78, 0.72]], squads: [['RAVAGER', 0.50, 0.52], ['AEGIS', 0.30, 0.38], ['SNIPER', 0.70, 0.38], ['BEAMC', 0.50, 0.80]] }
    ];

    roomConfigs.forEach((cfg, rIdx) => {
      const rSouth = startY - rIdx * roomH;
      const spanW = x2 - x1;
      cfg.turrets.forEach(([fx, fy]) => {
        spawnEnemy('TURRET', x1 + spanW * fx, rSouth - roomH * fy, rIdx, true);
      });
      cfg.squads.forEach(([etype, fx, fy]) => {
        spawnEnemy(etype, x1 + spanW * fx, rSouth - roomH * fy, rIdx, true);
      });
    });
  }

  function startGame(startMode) {
    ND.mode = startMode;
    window.scrollTo(0, 0);
    resize();
    const s = SHIPS[meta.selected], su = meta.ships[s.id], maxHp = s.hp + (su.hull || 0);
    ND.runUpg = {};
    ND.player = {
      id: s.id, x: ww * 0.5, y: wh * 0.5, vx: 0, vy: 0, ang: -Math.PI / 2, r: 15 * scale,
      hp: maxHp, maxHp, shields: 0, inv: 2.0, fireCd: 0, dshCd: 0, dshT: 0, sklCd: 0, ultCd: 0,
      shotN: 0, arcTick: 0, turretCd: 0, droneCd: 0, railT: 0, railTick: 0, stormLeft: 0, stormT: 0,
      lungeT: 0, spinT: 0, execT: 0, flameT: 0, dronesT: 0, c4: null, pow: null, powT: 0, hitSet: new Set()
    };
    ND.score = 0; ND.credits = 0; ND.runShards = 0; shardBuf = 0;
    ND.wave = 1; ND.kills = 0; bossCount = 0; nextBoss = 34000;
    ND.combo = 1.0; comboT = 0; abductT = 0; deathT = 0;
    ND.pBullets.length = 0; ND.eBullets.length = 0; ND.enemies.length = 0; ND.bosses.length = 0;
    ND.parts.length = 0; ND.chunks.length = 0;
    pickups = []; beacons = []; mines = []; pools = []; beams = []; barriers = []; saws = []; allies = [];

    if (ND.mode === 'RESCUE') {
      const hw = Math.max(vw * 0.62, 460), hh = Math.max(vh * 0.52, 420);
      arena = { x1: ND.player.x - hw, y1: ND.player.y - hh, x2: ND.player.x + hw, y2: ND.player.y + hh, gWave: 1 };
      queueGauntletWave(1);
    } else if (ND.mode === 'RAID') {
      setupRaidFortress(ND.player.x, ND.player.y);
    }
    cam.x = ND.player.x; cam.y = ND.player.y;
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('top-bar').classList.remove('hidden');
    document.getElementById('touch').classList.add('on');
    ND.applyTouchScale();
    document.getElementById('st-aim').classList.toggle('hidden', s.id === 'REAPER');
    document.getElementById('slash-btn').classList.toggle('hidden', s.id !== 'REAPER');
    document.getElementById('tc-ult').classList.toggle('hidden', !su.hvy);
    document.getElementById('w-ult').classList.toggle('hidden', !su.hvy);
    document.getElementById('l-ult').classList.toggle('hidden', !su.hvy);
    ND.syncTitleUI();
    ND.state = 'PLAYING';
    ND.lastT = performance.now();
    syncMusicState(true);
    ND.updateHUD();
    setTimeout(() => { window.scrollTo(0, 0); resize(); }, 120);
    setTimeout(() => { window.scrollTo(0, 0); resize(); }, 450);
  }

  function queueGauntletWave(wNum) {
    const lists = {
      1: ['SCOUT', 'AEGIS', 'SCOUT', 'KAMI'],
      2: ['AEGIS', 'GATLING', 'SNIPER', 'SEEKER', 'KAMI'],
      3: ['SENTINEL', 'MORTAR', 'BEAMC', 'AEGIS'],
      4: ['SNIPER', 'GATLING', 'SEEKER', 'AEGIS', 'KAMI'],
      5: ['RAVAGER', 'SENTINEL', 'MORTAR', 'BEAMC'],
      6: ['AEGIS', 'SNIPER']
    };
    (lists[wNum] || []).forEach(t => beacons.push({ x: arena.x1 + 56 + Math.random() * (arena.x2 - arena.x1 - 112), y: arena.y1 + 88 + Math.random() * (arena.y2 - arena.y1 - 140), t: 1.25, max: 1.25, type: t }));
    if (wNum === 6) spawnBoss('WARDEN', true);
  }

  const getDmgMult = () => SHIPS[ND.player.id].dmg * (1 + (meta.ships[ND.player.id].dmg || 0) * 0.12) * (ND.player.execT > 0 ? 1.75 : 1) * (ND.dbg.superDps ? 10 : 1);
  const getCdMult = () => ND.dbg.zeroCd ? 0.02 : Math.pow(0.93, meta.ships[ND.player.id].cd || 0);

  function triggerChainLightning(src, baseDmg, jumps = 3, zRange = 185 * scale) {
    let cur = src; const hitSet = new Set([src]);
    for (let j = 0; j < jumps; j++) {
      let nxt = null, best = zRange;
      [...ND.enemies, ...ND.bosses].forEach(cand => {
        if (cand.hp > 0 && (!cand.dying || cand.dying <= 0) && !hitSet.has(cand) && hasRaidLoS(cur.y, cand.y)) {
          const d = delta(cur.x, cur.y, cand.x, cand.y); if (d.dist <= best) { best = d.dist; nxt = cand; }
        }
      });
      if (!nxt) break;
      hitSet.add(nxt); hurtTarget(nxt, baseDmg * 0.58, { zap: true });
      beams.push({ x: cur.x, y: cur.y, tx: nxt.x, ty: nxt.y, col: '#00f3ff', jag: true, life: 0.13 }); cur = nxt;
    }
  }

  function useDash() {
    const player = ND.player;
    if (!player || player.dshCd > 0) return;
    player.dshCd = 2.0 * (ND.dbg.zeroCd ? 0.02 : 1); player.dshT = 0.22; player.inv = Math.max(player.inv, 0.36);
    const sp = Math.hypot(player.vx, player.vy), ax = sp > 30 ? player.vx / sp : Math.cos(player.ang), ay = sp > 30 ? player.vy / sp : Math.sin(player.ang);
    player.vx = ax * 750 * scale; player.vy = ay * 750 * scale; sfx.dash();
  }

  function useLight() {
    const player = ND.player;
    if (!player) return;
    const su = meta.ships[player.id], lid = su.eqLight;
    if (lid === 'p_c4' && player.c4) { explodeArea(player.c4.x, player.c4.y, 165 * scale, 20 * getDmgMult(), true); player.c4 = null; player.sklCd = 9.5 * getCdMult(); return; }
    if (player.sklCd > 0 || (lid === 'e_drones' && player.dronesT > 0)) return;
    const lDef = SHIPS[player.id].lights.find(x => x.id === lid) || SHIPS[player.id].lights[0];
    if (lid !== 'e_drones' && lid !== 'p_c4') player.sklCd = lDef.cd * getCdMult();
    sfx.power(); const dm = getDmgMult();

    if (lid === 'v_bomb') {
      ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 390 * scale, vy: Math.sin(player.ang) * 390 * scale, r: 7 * scale, dmg: 6.5 * dm, col: '#ffbe0b', kind: 'SHELL', exp: 78 * scale, cluster: 6, life: 0.58 });
    } else if (lid === 'v_seek') {
      [-1, 1, -1, 1].forEach((side, idx) => {
        setTimeout(() => {
          if (!ND.player || ND.state !== 'PLAYING') return;
          const a = ND.player.ang + side * 0.62;
          ND.pBullets.push({ x: ND.player.x + Math.cos(a) * 14, y: ND.player.y + Math.sin(a) * 14, vx: Math.cos(a) * 450 * scale, vy: Math.sin(a) * 450 * scale, r: 5 * scale, dmg: 5.2 * dm, col: '#00f3ff', seek: true, exp: 64 * scale, life: 2.4 });
          sfx.pew(false);
        }, idx * 85);
      });
    } else if (lid === 'v_pierce') {
      let ang = player.ang, best = 680 * scale;
      [...ND.bosses, ...ND.enemies].forEach(e => {
        if (e.dying > 0 || !hasRaidLoS(player.y, e.y)) return;
        const d = delta(player.x, player.y, e.x, e.y); if (d.dist < best) { best = d.dist; ang = Math.atan2(d.dy, d.dx); }
      });
      beams.push({ x: player.x, y: player.y, ang, len: 820 * scale, w: 16 * scale, col: '#00f3ff', life: 0.3 }); hitLine(player.x, player.y, ang, 820 * scale, 22 * scale, 16 * dm);
    } else if (lid === 't_nova') explodeArea(player.x, player.y, 250 * scale, 8.0 * dm, true);
    else if (lid === 't_torp') ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 370 * scale, vy: Math.sin(player.ang) * 370 * scale, r: 10 * scale, dmg: 20 * dm, col: '#ff5400', seek: true, exp: 150 * scale, life: 2.9 });
    else if (lid === 'e_drones') { player.dronesT = 6.0; player.droneCd = 0.05; }
    else if (lid === 'e_shield') { player.shields = Math.min(3, player.shields + 2); explodeArea(player.x, player.y, 130 * scale, 4.0 * dm, true); ND.updateHUD(); }
    else if (lid === 'e_zap') {
      const zRad = 225 * scale;
      ND.parts.push({ kind: 'RING', x: player.x, y: player.y, r: 12, maxR: zRad, col: '#00f3ff', life: 0.36, max: 0.36 });
      [...ND.enemies, ...ND.bosses].forEach(e => {
        if (e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(player.y, e.y) && delta(player.x, player.y, e.x, e.y).dist <= zRad + e.r) {
          e.stun = 2.2;
          e.elecT = 2.2;
          hurtTarget(e, 10.5 * dm, { zap: true });
          beams.push({ x: player.x, y: player.y, tx: e.x, ty: e.y, w: 3.4 * scale, col: '#00f3ff', jag: true, twin: true, life: 0.22 });
        }
      });
      sfx.zap();
    } else if (lid === 'p_mine') { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; mines.push({ x: player.x + Math.cos(a) * 36, y: player.y + Math.sin(a) * 36, r: 10, dmg: 10 * dm, life: 13 }); } }
    else if (lid === 'p_c4') player.c4 = { x: player.x, y: player.y, vx: Math.cos(player.ang) * 380 * scale, vy: Math.sin(player.ang) * 380 * scale, stuck: null };
    else if (lid === 'p_flame') player.flameT = 2.2;
    else if (lid === 'r_spin') player.spinT = 3.5;
    else if (lid === 'r_dmg') player.execT = 4.5;
    else if (lid === 'r_nova') { ND.parts.push({ kind: 'RING', x: player.x, y: player.y, r: 14, maxR: 220 * scale, col: '#ff007f', life: 0.36, max: 0.36 }); explodeArea(player.x, player.y, 220 * scale, 12.5 * dm, true); }
  }

  function useHeavy() {
    const player = ND.player;
    if (!player || !meta.ships[player.id].hvy || player.ultCd > 0) return;
    const s = SHIPS[player.id], dm = getDmgMult(); player.ultCd = s.heavy.cd * getCdMult(); sfx.boom(true); shake = 14;
    if (player.id === 'VIPER') {
      for (let i = 0; i < 12; i++) { const a = player.ang + (i - 5.5) * 0.22; ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 470 * scale, vy: Math.sin(a) * 470 * scale, r: 5.5 * scale, dmg: 6.2 * dm, col: '#00f3ff', seek: true, exp: 65 * scale, life: 2.6 }); }
    } else if (player.id === 'TITAN') {
      player.railT = 2.4; player.railTick = 0;
    } else if (player.id === 'TEMPEST') {
      player.stormLeft = 10; player.stormT = 0.05;
    } else if (player.id === 'PYRO') {
      ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 290 * scale, vy: Math.sin(player.ang) * 290 * scale, r: 13 * scale, dmg: 42 * dm, col: '#ffbe0b', nukeProj: true, exp: 310 * scale, life: 1.15 });
    } else if (player.id === 'REAPER') {
      player.inv = Math.max(player.inv, 1.25);
      for (let i = 0; i < 5; i++) {
        const a = player.ang + (i - 2) * 0.45, sp = 470 * scale;
        saws.push({ x: player.x, y: player.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 24 * scale, dmg: 16 * dm, ang: 0, life: 5.0 });
      }
    }
  }

  function firePrimary() {
    const player = ND.player, runUpg = ND.runUpg;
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(sa) * 450 * scale, vy: Math.sin(sa) * 450 * scale, r: 5 * scale, dmg: 3.8 * dmgScale, col: '#ff007f', seek: true, exp: 58 * scale, life: 2.4 });
      }
      const cnt = 1 + uSplit + tri;
      for (let i = 0; i < cnt; i++) {
        const a = player.ang + (i - (cnt - 1) / 2) * 0.085;
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 820 * scale, vy: Math.sin(a) * 820 * scale, r: 3.4 * scale, dmg: 1.35 * dmgScale, col: player.pow === 'EXPLOSIVE' ? '#ff5400' : '#00f3ff', laser: true, pierce: runUpg.m_pierce ? 1 : 0, chainMod: !!runUpg.m_chain, exp: player.pow === 'EXPLOSIVE' ? 68 * scale : 0, life: 1.05 });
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 530 * scale, vy: Math.sin(a) * 530 * scale, r: rad, dmg: 2.45 * dmgScale, col: '#ff5400', kind: 'SLUG', pierce: runUpg.m_pierce ? 1 : 0, knock: !!runUpg.m_pierce, exp: expR, life: 1.45 });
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
      [...ND.enemies, ...ND.bosses].forEach(e => {
        if (e.hp <= 0 || e.dying > 0 || !hasRaidLoS(ny, e.y)) return;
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
      if (player.arcTick % 2 === 0) sfx.zap();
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 375 * scale, vy: Math.sin(a) * 375 * scale, r: 8.2 * scale, dmg: 4.2 * dmgScale, col: isNapalm ? '#ff5400' : '#ffbe0b', kind: 'SHELL', exp: expR, napalm: isNapalm, shrapMod: !!runUpg.m_shrap, thermo: !!runUpg.m_thermo, life: 1.65 });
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 630 * scale, vy: Math.sin(player.ang) * 630 * scale, r: (13 + uShield * 2) * scale, dmg: 3.4 * dmgScale, col: '#ff007f', crescent: true, pierce: 2, life: 0.42 });
      }
      sfx.lunge();
    }
  }

  function spawnEnemy(forceType, xOvr, yOvr, roomIdx = -1, bypassCap = false) {
    const player = ND.player;
    if (!player) return;
    if (!bypassCap && ND.enemies.length >= MAX_ENEMIES) return;
    const prof = (window.SHIP_SPAWN_PROFILE && player && window.SHIP_SPAWN_PROFILE[player.id]) || { rateMult: 1, aegisShare: 0.22, shieldBias: 0 };
    const a = Math.random() * Math.PI * 2, dist = Math.max(vw, vh) * 0.58 + 50;
    const x = xOvr ?? (ND.mode === 'PATROL' ? wrap(player.x + Math.cos(a) * dist, ww) : arena.x1 + 38 + Math.random() * (arena.x2 - arena.x1 - 76));
    const y = yOvr ?? (ND.mode === 'PATROL' ? wrap(player.y + Math.sin(a) * dist, wh) : player.y - vh * 0.65);
    let t = forceType;
    if (!t) {
      const r = Math.random();
      if (ND.mode !== 'RAID' && r >= 0.80) t = 'ROCK';
      else if (ND.mode === 'RAID' && r < 0.30) t = 'TURRET';
      else if (ND.mode === 'RAID' && r >= 0.88) t = 'ROCK';
      else if (ND.wave >= 5 && r < 0.055) t = 'RAVAGER';
      else if (ND.wave >= 4 && r < 0.14) t = 'BEAMC';
      else if (ND.wave >= 4 && r < 0.23) t = 'MORTAR';
      else if (ND.wave >= 3 && r < 0.33) t = 'SNIPER';
      else if (ND.wave >= 3 && r < 0.42) t = 'SENTINEL';
      else if (ND.wave >= 2 && r < 0.51) t = 'SEEKER';
      else if (ND.wave >= 2 && r < 0.59) t = 'GATLING';
      else if (ND.wave >= 2 && r < 0.67) t = 'KAMI';
      else t = Math.random() < prof.aegisShare ? 'AEGIS' : 'SCOUT';
    }
    const hpM = 1 + (ND.wave - 1) * 0.22;
    if (t === 'ROCK') {
      const spr = SPR.ROCKS[Math.floor(Math.random() * SPR.ROCKS.length)];
      ND.enemies.push({ type: 'ROCK', spr, sprKey: 'ROCK', x, y, vx: (Math.random() - 0.5) * 130, vy: ND.mode === 'RAID' ? 95 : (Math.random() - 0.5) * 130, ang: 0, rot: (Math.random() - 0.5) * 2, r: 22 * scale, hp: 3.4 * hpM, maxHp: 3.4 * hpM, col: '#64748b', pts: 90, cr: 10, hitFlash: 0, shFlash: 0, dying: 0, roomIdx });
      return;
    }
    const shChance = Math.max(0.20, Math.min(0.67, 0.33 + (ND.wave - 1) * 0.045 + (prof.shieldBias || 0)));
    const defs = {
      SCOUT: { spr: SPR.SCOUT, hp: 2.5, r: 14, spd: 155, col: '#ff007f', pts: 170, cr: 15 },
      GATLING: { spr: SPR.GATLING, hp: 3.2, r: 15, spd: 132, col: '#ffbe0b', pts: 280, cr: 22 },
      SEEKER: { spr: SPR.SEEKER, hp: 7.5, r: 17, spd: 86, col: '#c77dff', pts: 350, cr: 28 },
      AEGIS: { spr: SPR.AEGIS, hp: 6.0, r: 17, spd: 118, col: '#f43f5e', pts: 320, cr: 25, sh: Math.random() < shChance ? 8.5 * hpM : 0 },
      SENTINEL: { spr: SPR.SENTINEL, hp: 10, r: 20, spd: 65, col: '#00f3ff', pts: 430, cr: 34 },
      KAMI: { spr: SPR.KAMI, hp: 2.0, r: 13, spd: 245, col: '#ff5400', pts: 220, cr: 18 },
      SNIPER: { spr: SPR.SNIPER, hp: 7.0, r: 16, spd: 112, col: '#38bdf8', pts: 420, cr: 32 },
      MORTAR: { spr: SPR.MORTAR, hp: 11, r: 20, spd: 68, col: '#fb923c', pts: 460, cr: 36 },
      BEAMC: { spr: SPR.BEAMC, hp: 15, r: 23, spd: 62, col: '#ec4899', pts: 620, cr: 45 },
      RAVAGER: { spr: SPR.RAVAGER, hp: 34, r: 28, spd: 74, col: '#facc15', pts: 1100, cr: 75 },
      TURRET: { spr: SPR.TURRET, hp: 14, r: 19, spd: 0, col: '#94a3b8', pts: 360, cr: 28 }
    }[t];
    if (!defs) return;
    ND.enemies.push({ type: t, spr: defs.spr, sprKey: t, x, y, vx: 0, vy: 0, ang: Math.PI / 2, r: defs.r * scale, hp: defs.hp * hpM, maxHp: defs.hp * hpM, sh: defs.sh || 0, spd: defs.spd * scale, col: defs.col, pts: defs.pts, cr: defs.cr, cd: 1.4 + Math.random(), sub: 0, lockT: 0, chargeT: 0, beamT: 0, elecT: 0, hitFlash: 0, shFlash: 0, dying: 0, roomIdx });
  }

  function spawnAlliedFleet(boss) {
    const player = ND.player;
    if (!player || !boss) return;
    const allyIds = (meta.unlocked || []).filter(id => id !== player.id && id !== meta.captured && SHIPS[id]);
    if (allyIds.length === 0) return;
    if (sfx.allyArrival) sfx.allyArrival();
    if (ND.showToast) ND.showToast(`ALLIED SQUADRON ENGAGED! (${allyIds.length} WINGMEN)`);
    allyIds.forEach((id, idx) => {
      const slot = idx - (allyIds.length - 1) * 0.5;
      allies.push({
        id,
        col: SHIPS[id].col || '#00f3ff',
        x: player.x + slot * 95 * scale,
        y: player.y + vh * 0.55 + Math.abs(slot) * 45,
        vx: 0,
        vy: -320 * scale,
        ang: -Math.PI / 2,
        slot,
        orbitAng: (idx / allyIds.length) * Math.PI * 2,
        arriveT: 1.1 + idx * 0.14,
        strikeDone: false,
        fireCd: 2.2 + idx * 0.45
      });
    });
  }

  function spawnBoss(idxOrKind = 0, isStory = false) {
    const player = ND.player;
    if (!player) return;
    const su = meta.ships[player.id] || {};
    const hangScore = (su.hull || 0) + (su.dmg || 0) + (su.cd || 0) + (su.mag || 0) + (su.hvy ? 2 : 0);
    const hangHpMult = 1 + hangScore * 0.025;

    let kind, name, col, relic, maxHp, bx, by, pts = 6000, rad = 42 * scale;
    const patrolPos = () => {
      const a = Math.random() * Math.PI * 2, dist = 430 * scale;
      return {
        x: ND.mode === 'PATROL' ? wrap(player.x + Math.cos(a) * dist, ww) : (arena.x1 + arena.x2) * 0.5,
        y: ND.mode === 'PATROL' ? wrap(player.y + Math.sin(a) * dist, wh) : (ND.mode === 'RESCUE' ? arena.y1 + 115 : player.y - 260 * scale)
      };
    };

    if (idxOrKind === 'WARDEN' || (isStory && ND.mode === 'RESCUE')) {
      kind = 'WARDEN'; name = 'CONTAINMENT WARDEN'; col = '#ff007f'; relic = 'void'; maxHp = Math.round(700 * hangHpMult); pts = 7500;
      if (isStory && ND.mode === 'RESCUE') {
        bx = (arena.x1 + arena.x2) * 0.5; by = arena.y1 + 115;
      } else {
        const p = patrolPos(); bx = p.x; by = p.y;
      }
    } else if (idxOrKind === 'OVERLORD' || (isStory && ND.mode === 'RAID')) {
      kind = 'OVERLORD'; name = 'CITADEL OVERLORD'; col = '#ffbe0b'; relic = 'siege'; maxHp = Math.round(1650 * hangHpMult); pts = 12000; rad = 56 * scale;
      if (isStory && ND.mode === 'RAID') {
        bx = (arena.x1 + arena.x2) * 0.5; by = arena.coreGateY - arena.coreH * 0.55;
      } else {
        const p = patrolPos(); bx = p.x; by = p.y;
      }
    } else {
      const numIdx = typeof idxOrKind === 'number' ? idxOrKind : Math.max(0, BOSS_DEFS.findIndex(d => d.kind === idxOrKind));
      const def = BOSS_DEFS[numIdx % BOSS_DEFS.length];
      const cycle = Math.floor(numIdx / BOSS_DEFS.length);
      kind = def.kind; name = def.name; col = def.col; relic = def.relic;
      maxHp = Math.round(def.hp * (1 + cycle * 0.45) * hangHpMult);
      pts = 5000 + (numIdx % BOSS_DEFS.length) * 1000;
      const p = patrolPos(); bx = p.x; by = p.y;
    }
    const shAmt = (kind === 'OBSIDIAN' || kind === 'BASTION' || kind === 'OVERLORD') ? Math.round(maxHp * 0.25) : 0;
    const bossObj = {
      isBoss: true, isStory: !!isStory, kind, name, spr: SPR[kind] || SPR.GOLIATH, col, relic,
      x: bx, y: by, vx: 0, vy: 0, ang: Math.PI / 2, r: rad,
      hp: maxHp, maxHp, sh: shAmt, pts, cr: 320,
      moveCd: 2.0, ramT: 0, ramWarnT: 0, ramAng: 0, beamT: 0, beamWarnT: 0, beamAng: 0,
      lungeLeft: 0, stun: 0, elecT: 0, hitFlash: 0, shFlash: 0, dying: 0, nodes: [],
      atkStep: 0, snipeLockT: 0, snipeL: 0, snipeR: 0,
      dashLeft: 0, valkLockT: 0, valkAng: 0, shockT: 0,
      phase: 1, phaseTransT: 0, omegaWarnT: 0, omegaT: 0, omegaAng: 0, triBeamT: 0, triAng: 0
    };
    ND.bosses.push(bossObj);
    if (kind === 'OVERLORD') spawnAlliedFleet(bossObj);
    sfx.boom(true); shake = 14;
    syncMusicState(true);
    ND.updateHUD();
  }

  function explodeArea(x, y, rad, dmg, clearShots, thermo = false) {
    sfx.boom(rad > 120); ND.parts.push({ kind: 'RING', x, y, r: 8, maxR: rad, col: '#ff5400', life: 0.32, max: 0.32 });
    if (clearShots) {
      for (let i = ND.eBullets.length - 1; i >= 0; i--) {
        if (delta(x, y, ND.eBullets[i].x, ND.eBullets[i].y).dist <= rad) ND.eBullets.splice(i, 1);
      }
    }
    [...ND.enemies, ...ND.bosses].forEach(e => {
      if (e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(y, e.y)) {
        const d = delta(x, y, e.x, e.y);
        if (d.dist <= rad + e.r) {
          const isElite = !!(e.isBoss || e.type === 'RAVAGER');
          hurtTarget(e, dmg * (thermo && isElite ? 1.35 : 1), { bx: x, by: y, exp: true });
          if (thermo && !e.isBoss && d.dist > 1) { e.x += (d.dx / d.dist) * 20; e.y += (d.dy / d.dist) * 20; }
        }
      }
    });
    if (ND.mode === 'RAID' && arena.gates) {
      arena.gates.forEach(g => {
        if (!g.open && !g.shielded && hasRaidLoS(y, g.y + 40)) {
          g.gens.forEach(gen => {
            if (gen.hp > 0 && delta(x, y, gen.x, gen.y).dist <= rad + gen.r) damageGenerator(g, gen, dmg);
          });
        }
      });
    }
  }

  function hitLine(x, y, ang, len, wid, dmg) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let maxLen = len;
    if (ND.mode === 'RAID' && arena.gates && Math.abs(sa) > 0.01) {
      for (const g of arena.gates) {
        if (!g.open) {
          const tWall = (g.y - y) / sa;
          if (tWall > 0 && tWall < maxLen) maxLen = tWall;
        }
      }
    }
    [...ND.enemies, ...ND.bosses].forEach(e => {
      if (e.dying > 0) return;
      const d = delta(x, y, e.x, e.y), along = d.dx * ca + d.dy * sa, perp = Math.abs(-d.dx * sa + d.dy * ca);
      if (along >= 0 && along <= maxLen && perp <= wid * 0.5 + e.r) hurtTarget(e, dmg, { bx: x + ca * along, by: y + sa * along });
    });
    if (ND.mode === 'RAID' && arena.gates) {
      arena.gates.forEach(g => {
        if (!g.open && !g.shielded) {
          g.gens.forEach(gen => {
            if (gen.hp > 0) {
              const d = delta(x, y, gen.x, gen.y), along = d.dx * ca + d.dy * sa, perp = Math.abs(-d.dx * sa + d.dy * ca);
              if (along >= 0 && along <= maxLen && perp <= wid * 0.5 + gen.r) damageGenerator(g, gen, dmg);
            }
          });
        }
      });
    }
  }

  function damageGenerator(gate, gen, dmg) {
    if (!gate || gate.open || gen.hp <= 0) return;
    if (gate.shielded) {
      sfx.shieldPing();
      return;
    }
    gen.hp = Math.max(0, gen.hp - dmg);
    gen.hitFlash = 0.085;
    if (ND.spawnHitSparks) ND.spawnHitSparks(gen.x, gen.y, '#ffbe0b', false);
    if (sfx.enemyHit) sfx.enemyHit(false); else sfx.shieldPing();
    if (gen.hp <= 0) {
      ND.spawnHullBreakup(gen.x, gen.y, SPR.RAID_GEN || null, '#ffbe0b', false);
      if (sfx.genDown) sfx.genDown();
      shake = Math.max(shake, 8);
      if (gate.gens.every(gn => gn.hp <= 0)) {
        gate.open = true;
        ND.parts.push({ kind: 'RING', x: (arena.x1 + arena.x2) * 0.5, y: gate.y, r: 20, maxR: 260 * scale, col: '#00f59b', life: 0.45, max: 0.45 });
        sfx.shatter();
      }
    }
  }

  function hurtTarget(e, dmg, flags = {}) {
    if (!e || e.hp <= 0 || e.dying > 0) return;
    const hx = flags.bx ?? e.x, hy = flags.by ?? e.y;
    if (e.sh > 0 && flags.bx !== undefined && !flags.bypassShield) {
      const imp = Math.atan2(flags.by - e.y, flags.bx - e.x);
      if (Math.abs(angDiff(e.ang, imp)) <= Math.PI * 0.52) {
        e.sh -= dmg * (flags.shred ? 2.0 : 1.0);
        e.shFlash = 0.10;
        if (ND.spawnHitSparks) ND.spawnHitSparks(hx, hy, '#00f3ff', true);
        if (e.sh <= 0) { e.sh = 0; ND.spawnShieldShatter(e.x, e.y, e.r + 10, e.ang, false); }
        else if (sfx.enemyHit) sfx.enemyHit(true); else sfx.shieldPing();
        if (!flags.shred) return;
        dmg *= 0.45;
      }
    }
    if (e.kind === 'TESLA_CORE' && flags.zap) { e.stun = 2.6; e.elecT = 2.6; dmg *= 1.85; }
    if (e.kind === 'BASTION' && flags.exp) dmg *= 1.85;
    e.hp -= dmg;
    e.hitFlash = 0.085;
    if (ND.spawnHitSparks) ND.spawnHitSparks(hx, hy, e.col || '#ffffff', false);
    if (sfx.enemyHit) sfx.enemyHit(false);
    if (e.hp <= 0) {
      if (e.isBoss || e.type === 'RAVAGER') {
        e.dying = 1.75; e.hp = 0; e.snipeLockT = 0; e.ramWarnT = 0; e.beamWarnT = 0; e.valkLockT = 0; e.omegaWarnT = 0; e.omegaT = 0; e.triBeamT = 0;
      } else killEntity(e);
    }
  }

  function killEntity(e) {
    const player = ND.player;
    const idx = ND.enemies.indexOf(e); if (idx !== -1) ND.enemies.splice(idx, 1);
    ND.spawnHullBreakup(e.x, e.y, e.spr, e.col, e.isBoss);
    ND.kills++; if (ND.kills >= 50) ND.unlockMedal('m_50');
    if (player && player.id === 'REAPER' && ND.runUpg.m_siphon && ND.kills % 12 === 0 && player.hp < player.maxHp) { player.hp++; sfx.power(); }
    ND.combo = Math.min(8.0, +(ND.combo + 0.25).toFixed(2)); comboT = 4.0;
    ND.score += Math.round((e.pts || 2600) * (e.isBoss ? 1 : ND.combo)); if (ND.score >= 500000) ND.unlockMedal('m_500k');
    const crMult = 1 + ((player && meta.ships[player.id].mag) || 0) * 0.07;
    ND.credits += Math.round((e.cr || 300) * crMult); giveShards(e.isBoss ? 25 : 0.45);
    if (e.isBoss && e.relic) {
      const relAmt = (e.kind === 'OVERLORD' && e.isStory) ? 3 : 1;
      pickups.push({ x: e.x, y: e.y, relic: e.relic, amt: relAmt, life: 45 });
    } else if (!e.isBoss && Math.random() < 0.065) pickups.push({ x: e.x, y: e.y, k: 'HP', life: 18 });
    else if (!e.isBoss && Math.random() < 0.035) pickups.push({ x: e.x, y: e.y, k: ['SHIELD', 'RAPID', 'TRIPLE', 'EXPLOSIVE'][Math.floor(Math.random() * 4)], life: 16 });
    if (ND.kills % 14 === 0) ND.wave++;
    if (ND.mode === 'PATROL' && ND.bosses.length === 0 && ND.score >= nextBoss) { nextBoss += 92000; spawnBoss(bossCount); }
    ND.updateHUD();
  }

  function hurtPlayer(amt) {
    const player = ND.player;
    if (!player || player.inv > 0 || ND.dbg.god || ND.state !== 'PLAYING' || deathT > 0) return;
    if (player.shields > 0) { player.shields--; player.inv = 0.55; ND.spawnShieldShatter(player.x, player.y, player.r + 12, 0, true); ND.updateHUD(); return; }
    player.hp = Math.max(0, player.hp - amt); player.inv = 1.45; ND.combo = 1.0; comboT = 0; shake = 12; sfx.hit(); ND.updateHUD();
    if (player.hp <= 0) { deathT = 1.6; ND.spawnHullBreakup(player.x, player.y, SPR[player.id], SHIPS[player.id].col, true); }
  }

  function startAbduction() {
    if (!ND.player) return;
    meta.abductionDone = true; meta.captured = ND.player.id; meta.rescueDone = false;
    ND.save(); abductT = 4.5; ND.state = 'ABDUCTING'; ND.eBullets.length = 0;
    document.getElementById('abduct-banner').classList.remove('hidden'); sfx.abductBeam();
    syncMusicState(true);
  }

  function bankRemainingRelics() {
    let banked = false;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (p.relic) {
        meta[p.relic] = (meta[p.relic] || 0) + (p.amt || 1);
        banked = true;
        pickups.splice(i, 1);
      }
    }
    if (banked) ND.save();
  }

  function finishRun(extracted) {
    if (extracted) bankRemainingRelics();
    ND.state = 'TITLE'; if (ND.score > meta.highScore) { meta.highScore = ND.score; ND.save(); }
    ['hud', 'top-bar', 'boss-bar', 'abduct-banner'].forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById('touch').classList.remove('on'); document.getElementById('title-screen').classList.remove('hidden');
    syncMusicState(true);
    ND.syncTitleUI();
    ND.showModal(`<div class="card-m max-w-md">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10"><span class="font-orb font-black text-base" style="color:${extracted ? '#00f59b' : '#ff007f'}">${extracted ? 'EXTRACTION COMPLETE' : 'HULL DESTROYED'}</span></div>
      <div class="m-bd text-center"><div class="icard items-center"><b class="font-orb text-base">SCORE: ${ND.score.toLocaleString()}</b><span class="text-amber-300 font-orb text-xs">HIGH SCORE: ${meta.highScore.toLocaleString()}</span><span class="text-purple-400 font-orb text-xs">SHARDS BANKED: +${ND.runShards} ◈</span></div></div>
      <div class="p-3 bg-slate-950 border-t border-white/10 flex justify-center"><button type="button" class="pbtn" data-act="close">RETURN TO TITLE</button></div>
    </div>`);
  }

  function triggerAllyStrike(a, b) {
    a.strikeDone = true;
    const strikeDmg = b.maxHp * 0.05;
    hurtTarget(b, strikeDmg, { bx: b.x, by: b.y, bypassShield: true, zap: a.id === 'TEMPEST', exp: a.id === 'PYRO' });
    sfx.boom(false);
    shake = Math.max(shake, 8);
    if (a.id === 'VIPER') {
      for (let k = -2; k <= 2; k++) {
        const ma = a.ang + k * 0.16;
        ND.pBullets.push({ x: a.x, y: a.y, vx: Math.cos(ma) * 520 * scale, vy: Math.sin(ma) * 520 * scale, r: 5 * scale, dmg: 3.5 * getDmgMult(), col: '#00f3ff', seek: true, exp: 55 * scale, life: 1.6 });
      }
    } else if (a.id === 'TITAN') {
      beams.push({ x: a.x, y: a.y, ang: a.ang, len: delta(a.x, a.y, b.x, b.y).dist, w: 28 * scale, col: '#ff5400', life: 0.35 });
    } else if (a.id === 'TEMPEST') {
      beams.push({ x: a.x, y: a.y, tx: b.x, ty: b.y, w: 6 * scale, col: '#c77dff', jag: true, twin: true, life: 0.32 });
      ND.parts.push({ kind: 'RING', x: b.x, y: b.y, r: 10, maxR: 130 * scale, col: '#00f3ff', life: 0.32, max: 0.32 });
    } else if (a.id === 'PYRO') {
      ND.parts.push({ kind: 'RING', x: b.x, y: b.y, r: 12, maxR: 155 * scale, col: '#ffbe0b', life: 0.38, max: 0.38 });
    } else if (a.id === 'REAPER') {
      ND.pBullets.push({ x: a.x, y: a.y, vx: Math.cos(a.ang) * 680 * scale, vy: Math.sin(a.ang) * 680 * scale, r: 22 * scale, dmg: 5.0 * getDmgMult(), col: '#ff007f', crescent: true, pierce: 2, life: 0.45 });
    }
  }

  function fireAllySupport(a, b) {
    const dm = getDmgMult();
    const ta = Math.atan2(b.y - a.y, b.x - a.x);
    if (a.id === 'VIPER') {
      [-0.08, 0.08].forEach(off => {
        ND.pBullets.push({ x: a.x, y: a.y, vx: Math.cos(ta + off) * 780 * scale, vy: Math.sin(ta + off) * 780 * scale, r: 3.4 * scale, dmg: 2.25 * dm, col: '#00f3ff', laser: true, life: 1.1 });
      });
    } else if (a.id === 'TITAN') {
      ND.pBullets.push({ x: a.x, y: a.y, vx: Math.cos(ta) * 560 * scale, vy: Math.sin(ta) * 560 * scale, r: 7.5 * scale, dmg: 4.5 * dm, col: '#ff5400', kind: 'SLUG', life: 1.4 });
    } else if (a.id === 'TEMPEST') {
      hurtTarget(b, 4.5 * dm, { bx: a.x, by: a.y, zap: true });
      beams.push({ x: a.x, y: a.y, tx: b.x, ty: b.y, w: 3.2 * scale, col: '#c77dff', jag: true, twin: true, life: 0.16 });
    } else if (a.id === 'PYRO') {
      ND.pBullets.push({ x: a.x, y: a.y, vx: Math.cos(ta) * 410 * scale, vy: Math.sin(ta) * 410 * scale, r: 8 * scale, dmg: 4.5 * dm, col: '#ffbe0b', kind: 'SHELL', exp: 65 * scale, life: 1.5 });
    } else if (a.id === 'REAPER') {
      ND.pBullets.push({ x: a.x, y: a.y, vx: Math.cos(ta) * 650 * scale, vy: Math.sin(ta) * 650 * scale, r: 15 * scale, dmg: 4.5 * dm, col: '#ff007f', crescent: true, pierce: 1, life: 0.5 });
    }
  }

  // 4. Simulation Update & Render Loop
  function update(dt) {
    const player = ND.player;
    gTime += dt; if (shake > 0) shake = Math.max(0, shake - dt * 28);
    if (mouse.moveT > 0) mouse.moveT = Math.max(0, mouse.moveT - dt);

    musicSyncT -= dt;
    if (musicSyncT <= 0) {
      musicSyncT = 1.0;
      syncMusicState(false);
    }

    for (let i = ND.chunks.length - 1; i >= 0; i--) { const c = ND.chunks[i]; c.x += c.vx * dt; c.y += c.vy * dt; c.ang += c.vAng * dt; c.life -= dt; if (c.life <= 0) ND.chunks.splice(i, 1); }
    for (let i = ND.parts.length - 1; i >= 0; i--) {
      const p = ND.parts[i]; p.life -= dt;
      if (p.kind === 'RING') p.r = p.maxR * (1 - p.life / p.max);
      else if (p.kind === 'STAR') p.ang = (p.ang || 0) + 7 * dt;
      else { p.x += p.vx * dt; p.y += p.vy * dt; }
      if (p.life <= 0) ND.parts.splice(i, 1);
    }

    if (ND.state === 'TITLE') {
      const pad = 120, wWrap = vw + pad * 2, hWrap = vh + pad * 2;
      titleProps.forEach(pr => {
        pr.x = (((pr.x + pr.vx * dt + pad) % wWrap) + wWrap) % wWrap - pad;
        pr.y = (((pr.y + pr.vy * dt + pad) % hWrap) + hWrap) % hWrap - pad;
        if (pr.vAng) pr.ang += pr.vAng * dt;
      });
      return;
    }

    if (ND.state === 'ABDUCTING') { abductT -= dt; if (player) player.ang += 5 * dt; if (abductT <= 0) finishRun(true); return; }
    if (ND.state !== 'PLAYING' || !player) return;
    if (deathT > 0) { deathT -= dt; if (deathT <= 0) finishRun(false); return; }

    if (ND.combo > 1) { comboT -= dt; if (comboT <= 0) { ND.combo = 1.0; ND.updateHUD(); } }
    if (player.hp <= 3 && Math.random() < 0.48) ND.parts.push({ x: player.x + (Math.random() - 0.5) * 14, y: player.y + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 55, vy: -35, col: Math.random() < 0.42 ? '#ffbe0b' : '#64748b', sz: 4, life: 0.45, max: 0.45 });
    ['fireCd', 'dshCd', 'dshT', 'sklCd', 'ultCd', 'inv', 'lungeT', 'spinT', 'execT', 'flameT', 'powT', 'turretCd', 'droneCd'].forEach(k => { if (player[k] > 0) player[k] = Math.max(0, player[k] - dt); });
    if (player.powT <= 0 && player.pow) { player.pow = null; ND.updateHUD(); }

    if (player.railT > 0) {
      player.railT = Math.max(0, player.railT - dt);
      player.railTick -= dt;
      if (player.railTick <= 0) {
        player.railTick = 0.12; shake = Math.max(shake, 5);
        hitLine(player.x, player.y, player.ang, 920 * scale, 44 * scale, 4.2 * getDmgMult());
        sfx.railHum();
      }
    }

    if (player.stormLeft > 0) {
      player.stormT -= dt;
      if (player.stormT <= 0) {
        player.stormLeft--; player.stormT = 0.25;
        const pool = [...ND.bosses, ...ND.enemies].filter(e => e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(player.y, e.y));
        if (pool.length > 0) {
          const tgt = pool[Math.floor(Math.random() * pool.length)];
          hurtTarget(tgt, 11 * getDmgMult(), { zap: true });
          beams.push({ x: player.x, y: player.y, tx: tgt.x, ty: tgt.y, w: 5 * scale, col: '#c77dff', jag: true, twin: true, life: 0.20 });
          triggerChainLightning(tgt, 9 * getDmgMult(), 3, 240 * scale);
          sfx.shatter();
        }
      }
    }

    if (player.id === 'REAPER' && ND.runUpg.m_turret && player.turretCd <= 0) {
      let near = null, best = 360 * scale;
      [...ND.bosses, ...ND.enemies].forEach(e => {
        if (e.hp <= 0 || e.dying > 0 || !hasRaidLoS(player.y, e.y)) return;
        const d = delta(player.x, player.y, e.x, e.y); if (d.dist <= best) { best = d.dist; near = d; }
      });
      if (near) {
        player.turretCd = 0.45; const ta = Math.atan2(near.dy, near.dx);
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(ta) * 700 * scale, vy: Math.sin(ta) * 700 * scale, r: 3.6 * scale, dmg: 1.95 * (1 + (ND.runUpg.dmg || 0) * 0.24) * getDmgMult(), col: '#ff007f', laser: true, life: 0.85 });
        sfx.pew(false);
      }
    }

    for (let i = saws.length - 1; i >= 0; i--) {
      const sw = saws[i]; sw.life -= dt; sw.ang += 18 * dt;
      sw.x += sw.vx * dt; sw.y += sw.vy * dt;
      const sc = toScr(sw.x, sw.y), pad = sw.r;
      if ((sc.x < pad && sw.vx < 0) || (sc.x > vw - pad && sw.vx > 0)) sw.vx *= -1;
      if ((sc.y < pad && sw.vy < 0) || (sc.y > vh - pad && sw.vy > 0)) sw.vy *= -1;
      if (ND.mode === 'PATROL') { sw.x = wrap(sw.x, ww); sw.y = wrap(sw.y, wh); }
      [...ND.enemies, ...ND.bosses].forEach(e => { if (e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(sw.y, e.y) && delta(sw.x, sw.y, e.x, e.y).dist <= sw.r + e.r) hurtTarget(e, sw.dmg * dt * 2.6, { bx: sw.x, by: sw.y, melee: true }); });
      if (sw.life <= 0) saws.splice(i, 1);
    }

    if (player.dronesT > 0) {
      player.dronesT -= dt;
      if (player.droneCd <= 0) {
        player.droneCd = 0.22;
        const cands = [...ND.bosses, ...ND.enemies].filter(e => e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(player.y, e.y));
        let firedAny = false;
        for (let c = 0; c < 2; c++) {
          const a = gTime * 3.4 + c * Math.PI;
          const dx = player.x + Math.cos(a) * 42 * scale;
          const dy = player.y + Math.sin(a) * 42 * scale;
          let near = null, best = 360 * scale;
          for (const e of cands) {
            const d = delta(dx, dy, e.x, e.y);
            if (d.dist <= best + e.r) { best = d.dist; near = e; }
          }
          if (near) {
            hurtTarget(near, 1.55 * getDmgMult(), { bx: dx, by: dy, zap: true });
            beams.push({ x: dx, y: dy, tx: near.x, ty: near.y, w: 2.6 * scale, col: c === 0 ? '#c77dff' : '#00f3ff', jag: true, life: 0.12 });
            firedAny = true;
          }
        }
        if (firedAny) sfx.zap();
      }
      if (player.dronesT <= 0) player.sklCd = 13.0 * getCdMult();
    }

    if (player.flameT > 0 && Math.random() < 24 * dt) {
      const a = player.ang + (Math.random() - 0.5) * 0.44;
      ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 430 * scale, vy: Math.sin(a) * 430 * scale, r: 7 * scale, dmg: 1.05 * getDmgMult(), col: '#ff5400', kind: 'ORB', pierce: 2, life: 0.38 });
    }

    let mx = mStick.on ? mStick.dx : 0, my = mStick.on ? mStick.dy : 0; const kb = meta.set.keys;
    if (keys[kb.up] || keys.ArrowUp) my -= 1; if (keys[kb.down] || keys.ArrowDown) my += 1;
    if (keys[kb.left] || keys.ArrowLeft) mx -= 1; if (keys[kb.right] || keys.ArrowRight) mx += 1;
    const mm = Math.hypot(mx, my), armSpd = (1 + (ND.runUpg.spd || 0) * 0.11) * (player.spinT > 0 ? 1.25 : 1);
    if (mm > 0.08) {
      const acc = 960 * SHIPS[player.id].spd * armSpd * scale;
      player.vx += (mx / Math.max(1, mm)) * acc * dt; player.vy += (my / Math.max(1, mm)) * acc * dt;
      if (player.id === 'REAPER' && player.lungeT <= 0) player.ang = Math.atan2(my, mx);
    }
    if (player.dshT <= 0 && player.lungeT <= 0) { player.vx *= Math.pow(0.966, dt * 60); player.vy *= Math.pow(0.966, dt * 60); }

    const prevY = player.y;
    if (ND.mode === 'RAID') {
      player.x = Math.max(arena.x1 + 22, Math.min(arena.x2 - 22, player.x + player.vx * dt));
      player.y = Math.max(arena.yTop + 26, Math.min(arena.yBottom - 26, player.y + player.vy * dt));
      if (arena.gates) {
        arena.gates.forEach(g => {
          g.gens.forEach(gn => { if (gn.hitFlash > 0) gn.hitFlash = Math.max(0, gn.hitFlash - dt); });
          if (!g.open) {
            const roomHasEnemies = ND.enemies.some(e => e.roomIdx === g.roomIdx && e.hp > 0);
            if (g.shielded && !roomHasEnemies) {
              g.shielded = false;
              g.gens.forEach(gn => ND.spawnShieldShatter(gn.x, gn.y, gn.r + 10, Math.PI / 2, true));
            }
            if ((prevY >= g.y && player.y - player.r < g.y + 8) || Math.abs(player.y - g.y) < player.r + 8) {
              hurtPlayer(1);
              player.y = g.y + player.r + 10;
              player.vy = Math.max(player.vy, 250 * scale);
            }
          }
        });
        if (arena.gates[3] && arena.gates[3].open && player.y < arena.coreGateY - 40) {
          if (!arena.coreSealed) {
            arena.coreSealed = true;
            ND.parts.push({ kind: 'RING', x: (arena.x1 + arena.x2) * 0.5, y: arena.coreGateY, r: 16, maxR: 220 * scale, col: '#ff007f', life: 0.4, max: 0.4 });
          }
          if (player.y + player.r > arena.coreGateY - 6) {
            player.y = arena.coreGateY - player.r - 8;
            player.vy = Math.min(player.vy, -180 * scale);
          }
          if (!arena.bossSpawned) {
            arena.bossSpawned = true;
            spawnBoss('OVERLORD', true);
          }
        }
      }
      cam.x = (arena.x1 + arena.x2) * 0.5;
      cam.y += ((player.y - vh * 0.12) - cam.y) * Math.min(1, 10 * dt);
    } else if (ND.mode === 'RESCUE') {
      player.x = Math.max(arena.x1 + 22, Math.min(arena.x2 - 22, player.x + player.vx * dt));
      player.y = Math.max(arena.y1 + 22, Math.min(arena.y2 - 22, player.y + player.vy * dt));
      const roomW = arena.x2 - arena.x1, roomH = arena.y2 - arena.y1;
      const tCamX = roomW > vw * 0.88 ? Math.max(arena.x1 + vw * 0.36, Math.min(arena.x2 - vw * 0.36, player.x)) : (arena.x1 + arena.x2) * 0.5;
      const tCamY = roomH > vh * 0.88 ? Math.max(arena.y1 + vh * 0.36, Math.min(arena.y2 - vh * 0.36, player.y)) : (arena.y1 + arena.y2) * 0.5;
      cam.x += (tCamX - cam.x) * Math.min(1, 10 * dt);
      cam.y += (tCamY - cam.y) * Math.min(1, 10 * dt);
    } else {
      player.x = wrap(player.x + player.vx * dt, ww);
      player.y = wrap(player.y + player.vy * dt, wh);
      cam.x = player.x; cam.y = player.y;
    }

    barriers.forEach(br => { if (Math.abs(player.y - br.y) < player.r + 6 && (player.x < br.gx1 || player.x > br.gx2)) hurtPlayer(1); });

    if (player.id !== 'REAPER') {
      if (aStick.on) {
        // handled by moveKnob
      } else if (mouse.active && (mouse.down || mouse.moveT > 0)) {
        const ps = toScr(player.x, player.y);
        player.ang = Math.atan2(mouse.y - ps.y, mouse.x - ps.x);
      } else if (mm > 0.08) {
        const moveAng = Math.atan2(my, mx);
        player.ang += angDiff(player.ang, moveAng) * Math.min(1, 12 * dt);
      }
    }
    if (aStick.on || mouse.down || keys[kb.fire]) firePrimary();

    if (player.id === 'REAPER' && (player.lungeT > 0 || player.spinT > 0)) {
      const uDmg = ND.runUpg.dmg || 0, uShd = ND.runUpg.shield || 0;
      const reach = (player.r + 24) * (1 + uShd * 0.20) * scale, full = player.spinT > 0, span = 1.05 + uShd * 0.16;
      for (let i = ND.eBullets.length - 1; i >= 0; i--) {
        const b = ND.eBullets[i], d = delta(player.x, player.y, b.x, b.y);
        if (d.dist <= reach && (full || Math.abs(angDiff(player.ang, Math.atan2(d.dy, d.dx))) < span)) ND.eBullets.splice(i, 1);
      }
      [...ND.enemies, ...ND.bosses].forEach(e => {
        if ((!e.dying || e.dying <= 0) && hasRaidLoS(player.y, e.y) && delta(player.x, player.y, e.x, e.y).dist <= reach + e.r) {
          if (full) hurtTarget(e, 14 * (1 + uDmg * 0.24) * getDmgMult() * dt, { bx: player.x, by: player.y, melee: true });
          else if (!player.hitSet.has(e)) { player.hitSet.add(e); hurtTarget(e, 6.0 * (1 + uDmg * 0.24) * getDmgMult(), { bx: player.x, by: player.y, melee: true }); }
        }
      });
    }
    if (player.c4) {
      if (player.c4.stuck && player.c4.stuck.hp > 0 && (!player.c4.stuck.dying || player.c4.stuck.dying <= 0)) { player.c4.x = player.c4.stuck.x; player.c4.y = player.c4.stuck.y; }
      else {
        player.c4.stuck = null;
        const oldC4Y = player.c4.y;
        player.c4.x += player.c4.vx * dt; player.c4.y += player.c4.vy * dt; player.c4.vx *= 0.92; player.c4.vy *= 0.92;
        if (hitClosedRaidGate(oldC4Y, player.c4.y, 6)) { player.c4.vx = 0; player.c4.vy = 0; player.c4.y = oldC4Y; }
        const hit = [...ND.bosses, ...ND.enemies].find(e => e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(player.c4.y, e.y) && delta(player.c4.x, player.c4.y, e.x, e.y).dist <= e.r + 14);
        if (hit) player.c4.stuck = hit;
      }
    }

    for (let i = beacons.length - 1; i >= 0; i--) { beacons[i].t -= dt; if (beacons[i].t <= 0) { spawnEnemy(beacons[i].type, beacons[i].x, beacons[i].y, -1, true); beacons.splice(i, 1); } }
    if (ND.mode === 'RESCUE' && beacons.length === 0 && ND.enemies.length === 0 && ND.bosses.length === 0 && arena.gWave < 6) { arena.gWave++; queueGauntletWave(arena.gWave); }
    if (ND.mode === 'PATROL') {
      const prof = (window.SHIP_SPAWN_PROFILE && player && window.SHIP_SPAWN_PROFILE[player.id]) || { rateMult: 1 };
      const diffM = [1, 0.75, 1.0, 1.30][meta.diff] || 1, lateM = bossCount >= 1 ? 1.5 : 1.0, bThrot = ND.bosses.length > 0 ? 0.28 : 1.0;
      if (ND.enemies.length < (ND.bosses.length ? 8 : 44) && Math.random() < dt * diffM * lateM * bThrot * 0.94 * (prof.rateMult || 1)) spawnEnemy();
    }

    for (let i = ND.pBullets.length - 1; i >= 0; i--) {
      const b = ND.pBullets[i];
      if (b.seek) {
        let tgt = null, best = 380 * scale;
        [...ND.bosses, ...ND.enemies].forEach(e => {
          if (e.hp <= 0 || e.dying > 0 || !hasRaidLoS(b.y, e.y)) return;
          const d = delta(b.x, b.y, e.x, e.y); if (d.dist < best) { best = d.dist; tgt = d; }
        });
        if (tgt) { const cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy), na = cur + Math.max(-6.2 * dt, Math.min(6.2 * dt, angDiff(cur, Math.atan2(tgt.dy, tgt.dx)))); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
      }
      const oldBY = b.y;
      b.x = ND.mode === 'PATROL' ? wrap(b.x + b.vx * dt, ww) : b.x + b.vx * dt;
      b.y = ND.mode === 'PATROL' ? wrap(b.y + b.vy * dt, wh) : b.y + b.vy * dt;
      b.life -= dt;

      if ((b.seek || b.nukeProj) && ND.parts.length < 220 && Math.random() < 26 * dt) {
        const ma = Math.atan2(b.vy, b.vx), tx = b.x - Math.cos(ma) * (b.r + 5), ty = b.y - Math.sin(ma) * (b.r + 5);
        ND.parts.push({
          x: tx + (Math.random() - 0.5) * 4, y: ty + (Math.random() - 0.5) * 4,
          vx: -b.vx * 0.14 + (Math.random() - 0.5) * 26, vy: -b.vy * 0.14 + (Math.random() - 0.5) * 26,
          col: Math.random() < 0.45 ? (b.nukeProj ? '#ffbe0b' : b.col) : '#64748b',
          sz: b.nukeProj ? 4.5 : 3, life: 0.25, max: 0.25
        });
      }

      const spawnImpact = () => {
        if (b.nukeProj) {
          shake = 22; explodeArea(b.x, b.y, b.exp, b.dmg, true, false);
          pools.push({ x: b.x, y: b.y, r: 135 * scale, dmg: b.dmg * 0.22, life: 4.0, max: 4.0 });
        } else if (b.exp) explodeArea(b.x, b.y, b.exp, b.dmg * 0.72, false, !!b.thermo);
        else if (b.seek) explodeArea(b.x, b.y, 52 * scale, b.dmg * 0.65, false, false);
        if (b.cluster) {
          for (let k = 0; k < b.cluster; k++) {
            const ca = (k / b.cluster) * Math.PI * 2;
            ND.pBullets.push({ x: b.x, y: b.y, vx: Math.cos(ca) * 260 * scale, vy: Math.sin(ca) * 260 * scale, r: 5 * scale, dmg: b.dmg * 0.55, col: '#ff5400', kind: 'SHELL', exp: 62 * scale, life: 0.45 });
          }
        }
        if (b.napalm) pools.push({ x: b.x, y: b.y, r: 58 * scale, dmg: b.dmg * 0.55, life: 3.0, max: 3.0 });
        if (b.shrapMod) {
          for (let k = 0; k < 5; k++) {
            const sa = (k / 5) * Math.PI * 2 + Math.random() * 0.4;
            ND.pBullets.push({ x: b.x, y: b.y, vx: Math.cos(sa) * 320 * scale, vy: Math.sin(sa) * 320 * scale, r: 3.5 * scale, dmg: b.dmg * 0.35, col: '#ffbe0b', kind: 'ORB', life: 0.28 });
          }
        }
      };

      const wallHit = hitClosedRaidGate(oldBY, b.y, b.r);
      if (wallHit) {
        if (b.laser && ND.spawnLaserStar) ND.spawnLaserStar(b.x, wallHit.y, b.col);
        else spawnImpact();
        ND.pBullets.splice(i, 1);
        continue;
      }

      if (b.life <= 0) {
        if (b.laser && ND.spawnLaserStar) ND.spawnLaserStar(b.x, b.y, b.col);
        else spawnImpact();
        ND.pBullets.splice(i, 1);
        continue;
      }

      if (ND.mode === 'RAID' && arena.gates) {
        let hitGen = false;
        for (const g of arena.gates) {
          if (!g.open) {
            for (const gen of g.gens) {
              if (gen.hp > 0 && delta(b.x, b.y, gen.x, gen.y).dist <= b.r + gen.r) {
                damageGenerator(g, gen, b.dmg);
                if (b.laser && ND.spawnLaserStar) ND.spawnLaserStar(b.x, b.y, b.col);
                else spawnImpact();
                ND.pBullets.splice(i, 1);
                hitGen = true;
                break;
              }
            }
          }
          if (hitGen) break;
        }
        if (hitGen) continue;
      }

      const hit = [...ND.bosses, ...ND.enemies].find(e => e.hp > 0 && (!e.dying || e.dying <= 0) && (!b.hitIds || !b.hitIds.has(e)) && delta(b.x, b.y, e.x, e.y).dist <= b.r + e.r);
      if (hit) {
        let impDmg = b.dmg;
        if (b.thermo && (hit.isBoss || hit.type === 'RAVAGER')) impDmg *= 1.35;
        if ((b.knock || b.thermo) && !hit.isBoss) { const ka = Math.atan2(b.vy, b.vx); hit.x += Math.cos(ka) * 22; hit.y += Math.sin(ka) * 22; }
        hurtTarget(hit, impDmg, { bx: b.x, by: b.y, zap: b.zap, exp: !!(b.exp || b.kind === 'SHELL') });
        spawnImpact();
        if (b.chainMod) triggerChainLightning(hit, b.dmg, 3, 185 * scale);
        if (b.pierce > 0 && !b.nukeProj && !b.cluster) { b.pierce--; if (!b.hitIds) b.hitIds = new Set(); b.hitIds.add(hit); } else ND.pBullets.splice(i, 1);
      }
    }

    for (let i = mines.length - 1; i >= 0; i--) { const m = mines[i]; m.life -= dt; if (m.life <= 0 || [...ND.enemies, ...ND.bosses].some(e => e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(m.y, e.y) && delta(m.x, m.y, e.x, e.y).dist <= e.r + 24)) { explodeArea(m.x, m.y, 115 * scale, m.dmg, false); mines.splice(i, 1); } }
    for (let i = pools.length - 1; i >= 0; i--) { pools[i].life -= dt; [...ND.enemies, ...ND.bosses].forEach(e => { if (e.hp > 0 && (!e.dying || e.dying <= 0) && hasRaidLoS(pools[i].y, e.y) && delta(pools[i].x, pools[i].y, e.x, e.y).dist <= pools[i].r + e.r) hurtTarget(e, pools[i].dmg * dt * 2.4, {}); }); if (pools[i].life <= 0) pools.splice(i, 1); }
    for (let i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }

    const firstClosedY = getFirstClosedGateY();

    for (let i = ND.enemies.length - 1; i >= 0; i--) {
      const e = ND.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.shFlash > 0) e.shFlash = Math.max(0, e.shFlash - dt);

      if (e.dying > 0) {
        e.dying -= dt;
        if (Math.random() < 12 * dt) ND.spawnHullBreakup(e.x + (Math.random() - 0.5) * 36, e.y + (Math.random() - 0.5) * 36, null, e.col, false);
        if (e.dying <= 0) killEntity(e);
        continue;
      }

      if (e.elecT > 0) {
        e.elecT -= dt;
        if (ND.parts.length < 220 && Math.random() < 18 * dt) {
          ND.parts.push({ x: e.x + (Math.random() - 0.5) * e.r * 1.6, y: e.y + (Math.random() - 0.5) * e.r * 1.6, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, col: Math.random() < 0.5 ? '#00f3ff' : '#c77dff', sz: 3, life: 0.16, max: 0.16 });
        }
      }
      if (e.stun > 0) { e.stun -= dt; continue; }

      if (ND.mode === 'RAID' && e.y < firstClosedY) {
        e.vx = 0; e.vy = 0; e.lockT = 0; e.chargeT = 0; e.beamT = 0;
        continue;
      }

      const d = delta(e.x, e.y, player.x, player.y), ta = Math.atan2(d.dy, d.dx);
      if (e.type === 'ROCK') e.ang += e.rot * dt; else if (e.type === 'AEGIS') e.ang += Math.max(-1.5 * dt, Math.min(1.5 * dt, angDiff(e.ang, ta))); else if (e.type !== 'BEAMC' || e.beamT <= 0) e.ang = ta;
      if (e.type !== 'ROCK' && e.type !== 'TURRET') { const dir = (e.type === 'SNIPER' && d.dist < 320 * scale) ? ta + Math.PI : ta; e.vx = Math.cos(dir) * e.spd; e.vy = Math.sin(dir) * e.spd; }
      e.x = ND.mode === 'PATROL' ? wrap(e.x + e.vx * dt, ww) : Math.max(arena.x1 + e.r + 6, Math.min(arena.x2 - e.r - 6, e.x + e.vx * dt));
      e.y = ND.mode === 'PATROL' ? wrap(e.y + e.vy * dt, wh) : e.y + e.vy * dt;

      if (e.type === 'SNIPER') {
        if (e.lockT > 0) {
          e.lockT -= dt;
          const ld = delta(e.x, e.y, player.x + player.vx * 0.25, player.y + player.vy * 0.25);
          e.snipeAng = Math.atan2(ld.dy, ld.dx);
          if (e.lockT <= 0) ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(e.snipeAng) * 1080 * scale, vy: Math.sin(e.snipeAng) * 1080 * scale, r: 4.5, dmg: 1, col: '#00f3ff', laser: true, life: 2.3 });
        } else {
          e.cd -= dt;
          if (e.cd <= 0 && d.dist < 680 * scale) { e.lockT = 1.45; e.cd = 2.8; if (sfx.sniperLock) sfx.sniperLock(); }
        }
      } else if (e.type === 'BEAMC') {
        if (e.chargeT > 0) {
          e.chargeT -= dt;
          e.ang = ta;
          if (ND.parts.length < 220 && Math.random() < 20 * dt) {
            const nx = e.x + Math.cos(e.ang) * e.r, ny = e.y + Math.sin(e.ang) * e.r;
            ND.parts.push({ x: nx + (Math.random() - 0.5) * 14, y: ny + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 35, vy: (Math.random() - 0.5) * 35, col: '#ff007f', sz: 3.5, life: 0.16, max: 0.16 });
          }
          if (e.chargeT <= 0) { e.beamT = 1.5; e.ang = ta - 0.5; }
        } else if (e.beamT > 0) {
          e.beamT -= dt; e.ang += 0.72 * dt;
          const along = d.dx * Math.cos(e.ang) + d.dy * Math.sin(e.ang), perp = Math.abs(-d.dx * Math.sin(e.ang) + d.dy * Math.cos(e.ang));
          if (along > 0 && along < 400 * scale && perp < player.r + 8) hurtPlayer(1);
        } else {
          e.cd -= dt;
          if (e.cd <= 0 && d.dist < 460 * scale) { e.chargeT = 0.95; e.cd = 3.6; if (sfx.beamCharge) sfx.beamCharge(); }
        }
      } else if (e.type === 'SCOUT') {
        e.cd -= dt;
        if (e.cd <= 0 && d.dist < 600 * scale) {
          e.cd = 1.22;
          const px = -Math.sin(ta), py = Math.cos(ta);
          [-1, 1].forEach(side => {
            ND.eBullets.push({ x: e.x + side * px * 8 * scale, y: e.y + side * py * 8 * scale, vx: Math.cos(ta) * 335 * scale, vy: Math.sin(ta) * 335 * scale, r: 3.8, dmg: 1, col: '#ff007f', laser: true, life: 2.5 });
          });
        }
      } else if (e.type !== 'ROCK' && e.type !== 'KAMI') {
        e.cd -= dt;
        if (e.cd <= 0 && d.dist < 600 * scale) {
          if (e.type === 'GATLING' || e.type === 'RAVAGER') { e.cd = e.sub++ < (e.type === 'RAVAGER' ? 10 : 5) ? 0.09 : (e.sub = 0, 2.3); ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 360 * scale, vy: Math.sin(ta) * 360 * scale, r: 4, dmg: 1, col: '#ffbe0b', laser: true, life: 2.4 }); }
          else if (e.type === 'SEEKER') { e.cd = 2.6; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 225 * scale, vy: Math.sin(ta) * 225 * scale, r: 5.5, dmg: 1, col: '#c77dff', seek: true, life: 3.8 }); }
          else if (e.type === 'SENTINEL') { e.cd = 3.0; for (let k = 0; k < 10; k++) { const a = gTime + k * 0.628; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 220 * scale, vy: Math.sin(a) * 220 * scale, r: 4.5, dmg: 1, col: '#00f3ff', laser: true, life: 1.3 }); } }
          else if (e.type === 'MORTAR') { e.cd = 2.7; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 210 * scale, vy: Math.sin(ta) * 210 * scale, r: 8, dmg: 2, col: '#ff5400', kind: 'SHELL', bomb: 66 * scale, life: 2.0 }); }
          else { e.cd = 1.65; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 310 * scale, vy: Math.sin(ta) * 310 * scale, r: 4, dmg: 1, col: '#ff007f', laser: true, life: 2.6 }); }
        }
      }
      if (d.dist <= e.r + player.r - 2) { if (e.type === 'KAMI') killEntity(e); hurtPlayer(1); }
    }

    // Soft ship-to-ship separation pass so enemies never merge into an overlapping blob
    for (let i = 0; i < ND.enemies.length; i++) {
      const e1 = ND.enemies[i];
      if (e1.dying > 0 || e1.type === 'ROCK' || e1.type === 'TURRET') continue;
      for (let j = i + 1; j < ND.enemies.length; j++) {
        const e2 = ND.enemies[j];
        if (e2.dying > 0 || e2.type === 'ROCK' || e2.type === 'TURRET') continue;
        const dd = delta(e1.x, e1.y, e2.x, e2.y);
        const minD = e1.r + e2.r + 14 * scale;
        if (dd.dist < minD && dd.dist > 0.01) {
          const push = ((minD - dd.dist) / minD) * 110 * dt;
          const nx = dd.dx / dd.dist, ny = dd.dy / dd.dist;
          e1.x -= nx * push; e1.y -= ny * push;
          e2.x += nx * push; e2.y += ny * push;
          if (ND.mode === 'PATROL') {
            e1.x = wrap(e1.x, ww); e1.y = wrap(e1.y, wh);
            e2.x = wrap(e2.x, ww); e2.y = wrap(e2.y, wh);
          }
        }
      }
    }

    for (let i = ND.bosses.length - 1; i >= 0; i--) {
      const b = ND.bosses[i];
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
      if (b.shFlash > 0) b.shFlash = Math.max(0, b.shFlash - dt);

      if (b.dying > 0) {
        b.dying -= dt; if (Math.random() < 16 * dt) ND.spawnHullBreakup(b.x + (Math.random() - 0.5) * 70, b.y + (Math.random() - 0.5) * 70, null, b.col, false);
        if (b.dying <= 0) {
          ND.bosses.splice(i, 1); bossCount++;
          syncMusicState(true);
          const isPatrolKind = BOSS_DEFS.some(d => d.kind === b.kind);
          if (b.kind === 'LEVIATHAN' || (isPatrolKind && bossCount >= 5)) meta.boss4Cleared = true;
          if (!meta.bossKinds.includes(b.kind) && !b.isStory && isPatrolKind) { meta.bossKinds.push(b.kind); if (meta.bossKinds.length >= BOSS_DEFS.length) ND.unlockMedal('m_boss6'); }
          ND.save(); killEntity(b);
          if (ND.mode === 'RESCUE' && b.isStory) { meta.captured = null; meta.rescueDone = true; meta.raidUnlocked = true; ND.save(); ND.unlockMedal('m_resc'); setTimeout(() => finishRun(true), 1200); }
          else if (ND.mode === 'RAID' && b.isStory) { meta.raidDone = true; meta.siege += 2; ND.save(); ND.unlockMedal('m_raid'); setTimeout(() => finishRun(true), 1200); }
          else if (ND.mode === 'PATROL' && (b.kind === 'LEVIATHAN' || (isPatrolKind && bossCount >= 5)) && !meta.abductionDone && ND.bosses.length === 0 && (meta.unlocked.length > 1 || (ND.canAffordAnyShip && ND.canAffordAnyShip()))) startAbduction();
        }
        continue;
      }

      if (b.kind === 'OVERLORD' && b.phase === 1 && b.hp <= b.maxHp * 0.5) {
        b.phase = 2;
        b.phaseTransT = 1.3;
        b.spr = SPR.OVERLORD_P2 || SPR.OVERLORD;
        b.name = 'CITADEL OVERLORD // OVERDRIVE';
        b.sh = Math.round(b.maxHp * 0.15);
        b.beamWarnT = 0; b.beamT = 0; b.omegaWarnT = 0; b.omegaT = 0; b.triBeamT = 0;
        b.moveCd = 1.2;
        for (let k = ND.eBullets.length - 1; k >= 0; k--) {
          if (delta(b.x, b.y, ND.eBullets[k].x, ND.eBullets[k].y).dist <= 320 * scale) ND.eBullets.splice(k, 1);
        }
        ND.parts.push({ kind: 'RING', x: b.x, y: b.y, r: 18, maxR: 340 * scale, col: '#ff007f', life: 0.55, max: 0.55 });
        ND.parts.push({ kind: 'RING', x: b.x, y: b.y, r: 10, maxR: 240 * scale, col: '#ffbe0b', life: 0.45, max: 0.45 });
        shake = 20;
        if (sfx.phaseShift) sfx.phaseShift(); else sfx.boom(true);
        if (ND.showToast) ND.showToast('WARNING: OVERLORD CORE OVERDRIVE!');
        ND.updateHUD();
      }
      if (b.phaseTransT > 0) {
        b.phaseTransT -= dt;
        b.vx *= 0.85; b.vy *= 0.85;
        continue;
      }

      if (b.stun > 0) { b.stun -= dt; continue; }
      const d = delta(b.x, b.y, player.x, player.y), ta = Math.atan2(d.dy, d.dx);

      if (b.valkLockT > 0) {
        b.valkLockT -= dt;
        const ld = delta(b.x, b.y, player.x + player.vx * 0.16, player.y + player.vy * 0.16);
        b.valkAng = Math.atan2(ld.dy, ld.dx);
        b.ang = b.valkAng;
        b.vx *= 0.85; b.vy *= 0.85;
        if (b.valkLockT <= 0) {
          b.valkLockT = 0;
          b.ramT = 0.58;
          b.shockT = 0;
          b.vx = Math.cos(b.valkAng) * 920 * scale;
          b.vy = Math.sin(b.valkAng) * 920 * scale;
          sfx.lunge();
          if (b.dashLeft <= 0) {
            for (let k = 0; k < 4; k++) {
              const va = b.valkAng + (k - 1.5) * 0.22;
              ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(va) * 510 * scale, vy: Math.sin(va) * 510 * scale, r: 4.5, dmg: 1, col: '#38bdf8', laser: true, life: 2.3 });
            }
          }
        }
      } else if (b.ramWarnT > 0) {
        b.ramWarnT -= dt;
        b.ang = b.ramAng;
        b.vx *= 0.88; b.vy *= 0.88;
        if (b.ramWarnT <= 0) {
          b.ramWarnT = 0;
          b.ramT = b.kind === 'GOLIATH' ? 0.75 : 0.42;
          const spd = b.kind === 'GOLIATH' ? 570 * scale : 540 * scale;
          b.vx = Math.cos(b.ramAng) * spd; b.vy = Math.sin(b.ramAng) * spd;
          sfx.lunge();
          if (b.kind === 'GOLIATH') {
            for (let k = 0; k < 10; k++) { const a = k * 0.628; ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 270 * scale, vy: Math.sin(a) * 270 * scale, r: 6.5, dmg: 2, col: '#ff5400', kind: 'ORB', life: 2.8 }); }
          } else {
            ND.eBullets.push({ x: b.x, y: b.y, vx: 0, vy: 0, r: 9, dmg: 2, col: '#ff007f', kind: 'SHELL', bomb: 75 * scale, life: 2.2 });
          }
        }
      } else if (b.ramT > 0) {
        b.ramT -= dt;
        if (b.kind === 'VALKYRIE') {
          b.ang = b.valkAng;
          b.shockT = (b.shockT || 0) - dt;
          if (b.shockT <= 0) {
            b.shockT = 0.08;
            ND.parts.push({ kind: 'RING', x: b.x - Math.cos(b.valkAng) * 22 * scale, y: b.y - Math.sin(b.valkAng) * 22 * scale, r: 6, maxR: 48 * scale, col: '#38bdf8', life: 0.24, max: 0.24 });
          }
        } else {
          b.ang = Math.atan2(b.vy, b.vx);
        }
      } else {
        b.ang = ta;
        const orbit = d.dist > 260 * scale ? ta : ta + 1.25;
        const orbSpd = b.kind === 'VALKYRIE' ? 235 * scale : (b.kind === 'OVERLORD' && b.phase === 2 ? 195 * scale : 150 * scale);
        b.vx += (Math.cos(orbit) * orbSpd - b.vx) * 2.4 * dt;
        b.vy += (Math.sin(orbit) * orbSpd - b.vy) * 2.4 * dt;
      }

      b.x = ND.mode === 'PATROL' ? wrap(b.x + b.vx * dt, ww) : Math.max(arena.x1 + 45, Math.min(arena.x2 - 45, b.x + b.vx * dt));
      b.y = ND.mode === 'PATROL' ? wrap(b.y + b.vy * dt, wh) : (ND.mode === 'RESCUE' ? Math.max(arena.y1 + 45, Math.min(arena.y2 - 45, b.y + b.vy * dt)) : (ND.mode === 'RAID' ? Math.max(arena.yTop + 45, Math.min(arena.coreGateY - 45, b.y + b.vy * dt)) : b.y + b.vy * dt));

      b.moveCd -= dt;
      if (b.moveCd <= 0) {
        if (b.kind === 'VALKYRIE') {
          b.dashLeft = b.dashLeft > 0 ? b.dashLeft - 1 : 2;
          b.moveCd = b.dashLeft > 0 ? 1.48 : 3.2;
          b.valkLockT = 0.80;
          b.valkAng = ta;
          if (sfx.bossWarn) sfx.bossWarn();
        } else if (b.kind === 'GOLIATH') {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 2;
          if (step === 0) {
            b.moveCd = 3.6; b.ramWarnT = 0.50;
            const ld = delta(b.x, b.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35);
            b.ramAng = Math.atan2(ld.dy, ld.dx);
            if (sfx.bossWarn) sfx.bossWarn();
          } else {
            b.moveCd = 3.2;
            const px = -Math.sin(ta), py = Math.cos(ta);
            for (let v = 0; v < 3; v++) {
              setTimeout(() => {
                if (!ND.player || ND.state !== 'PLAYING' || b.hp <= 0 || b.dying > 0) return;
                const ld = delta(b.x, b.y, ND.player.x + ND.player.vx * 0.28, ND.player.y + ND.player.vy * 0.28);
                const la = Math.atan2(ld.dy, ld.dx);
                [-1, 1].forEach(side => {
                  ND.eBullets.push({ x: b.x + side * px * 24 * scale, y: b.y + side * py * 24 * scale, vx: Math.cos(la) * 440 * scale, vy: Math.sin(la) * 440 * scale, r: 7.5 * scale, dmg: 2, col: '#ff5400', kind: 'SLUG', life: 2.4 });
                });
                sfx.pew(true);
              }, v * 150);
            }
          }
        } else if (b.kind === 'SOVEREIGN') {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 2;
          if (step === 0) {
            b.moveCd = 3.2; b.vx = Math.cos(ta + 1.57) * 470 * scale; b.vy = Math.sin(ta + 1.57) * 470 * scale; b.ramT = 0.45;
            for (let k = 0; k < 6; k++) { const a = ta + (k - 2.5) * 0.25; ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 250 * scale, vy: Math.sin(a) * 250 * scale, r: 6, dmg: 2, col: '#00f3ff', seek: true, life: 3.6 }); }
          } else {
            b.moveCd = 3.0;
            for (let k = 0; k < 9; k++) {
              const a = ta + (k - 4) * 0.24;
              ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 390 * scale, vy: Math.sin(a) * 390 * scale, r: 4.5, dmg: 1, col: '#00f3ff', laser: true, life: 2.3 });
            }
            sfx.pew(false);
          }
        } else if (b.kind === 'OBSIDIAN') {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 2;
          if (step === 0) {
            b.moveCd = 3.8; b.beamWarnT = 0.60; b.beamAng = ta;
            if (sfx.beamCharge) sfx.beamCharge();
          } else {
            b.moveCd = 3.3;
            for (let k = 0; k < 3; k++) {
              ND.eBullets.push({ x: b.x + Math.cos(ta) * k * 18, y: b.y + Math.sin(ta) * k * 18, vx: Math.cos(ta) * 690 * scale, vy: Math.sin(ta) * 690 * scale, r: 6, dmg: 2, col: '#ffbe0b', laser: true, life: 2.1 });
            }
            [-0.42, -0.28, -0.14, 0.14, 0.28, 0.42].forEach(off => {
              ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(ta + off) * 350 * scale, vy: Math.sin(ta + off) * 350 * scale, r: 4.5, dmg: 1, col: '#ff5400', laser: true, life: 2.4 });
            });
            sfx.pew(true);
          }
        } else if (b.kind === 'WARDEN') {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 3;
          if (step === 0) {
            b.moveCd = 3.0;
            const px = -Math.sin(b.ang), py = Math.cos(b.ang);
            [-1, 1].forEach(side => {
              const mx = b.x + side * px * 32 * scale, my = b.y + side * py * 32 * scale, ma = ta + side * 0.35;
              ND.eBullets.push({ x: mx, y: my, vx: Math.cos(ma) * 255 * scale, vy: Math.sin(ma) * 255 * scale, r: 6, dmg: 2, col: '#ff007f', seek: true, life: 3.8 });
            });
            sfx.pew(true);
          } else if (step === 1) {
            b.moveCd = 3.4; b.snipeLockT = 1.25;
            if (sfx.sniperLock) sfx.sniperLock();
          } else {
            b.moveCd = 3.8; b.beamWarnT = 0.60; b.beamAng = ta;
            if (sfx.beamCharge) sfx.beamCharge();
          }
        } else if (b.kind === 'LEVIATHAN') {
          const step = b.atkStep || 0;
          if (step === 0) {
            b.lungeLeft = b.lungeLeft > 0 ? b.lungeLeft - 1 : 2;
            b.moveCd = b.lungeLeft > 0 ? 1.18 : 3.0;
            if (b.lungeLeft === 0) b.atkStep = 1;
            b.ramWarnT = 0.50; b.ramAng = ta;
            if (sfx.bossWarn) sfx.bossWarn();
          } else {
            b.atkStep = 0;
            b.moveCd = 3.2;
            for (let k = 0; k < 12; k++) {
              const a = ta + (k / 12) * Math.PI * 2;
              const isOrb = k % 2 === 0;
              ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * (isOrb ? 260 : 370) * scale, vy: Math.sin(a) * (isOrb ? 260 : 370) * scale, r: isOrb ? 6.5 : 4.5, dmg: 1, col: isOrb ? '#c77dff' : '#ff007f', kind: isOrb ? 'ORB' : undefined, laser: !isOrb, life: 2.7 });
            }
            sfx.pew(false);
          }
        } else if (b.kind === 'TESLA_CORE') {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 2;
          if (step === 0) {
            b.moveCd = 4.2; b.beamWarnT = 0.60; b.beamAng = ta - 0.9;
            ND.parts.push({ kind: 'RING', x: b.x, y: b.y, r: 16, maxR: 220 * scale, col: '#c77dff', life: 0.4, max: 0.4 });
            if (d.dist <= 220 * scale) hurtPlayer(2);
            b.nodes = [0, 1, 2].map(n => ({ x: player.x + Math.cos(n * 2.09) * 110 * scale, y: player.y + Math.sin(n * 2.09) * 110 * scale, t: 2.2 }));
            if (sfx.beamCharge) sfx.beamCharge();
          } else {
            b.moveCd = 3.2;
            for (let k = 0; k < 4; k++) {
              const a = ta + (k - 1.5) * 0.42;
              ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 215 * scale, vy: Math.sin(a) * 215 * scale, r: 8.5 * scale, dmg: 2, col: '#00f3ff', kind: 'ORB', life: 3.4 });
            }
            sfx.zap();
          }
        } else if (b.kind === 'OVERLORD') {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 4;
          const px = -Math.sin(b.ang), py = Math.cos(b.ang);
          if (b.phase === 1) {
            if (step === 0) {
              b.moveCd = 3.1;
              [-1, 1].forEach(side => {
                const wx = b.x + side * px * 42 * scale, wy = b.y + side * py * 42 * scale;
                for (let k = 0; k < 4; k++) {
                  const la = ta - side * 0.14 + (k - 1.5) * 0.14;
                  ND.eBullets.push({ x: wx, y: wy, vx: Math.cos(la) * 390 * scale, vy: Math.sin(la) * 390 * scale, r: 4.5, dmg: 1, col: '#ffbe0b', laser: true, life: 2.5 });
                }
              });
              sfx.pew(false);
            } else if (step === 1) {
              b.moveCd = 3.3;
              [-1, 1].forEach(side => {
                const wx = b.x + side * px * 46 * scale, wy = b.y + side * py * 46 * scale;
                ND.eBullets.push({ x: wx, y: wy, vx: Math.cos(ta + side * 0.32) * 265 * scale, vy: Math.sin(ta + side * 0.32) * 265 * scale, r: 9.5 * scale, dmg: 2, col: '#ff5400', seek: true, life: 4.0 });
              });
              sfx.pew(true);
            } else if (step === 2) {
              b.moveCd = 3.8; b.beamWarnT = 0.65; b.beamAng = ta;
              if (sfx.beamCharge) sfx.beamCharge();
            } else {
              b.moveCd = 3.3;
              const ld = delta(b.x, b.y, player.x + player.vx * 0.32, player.y + player.vy * 0.32), la = Math.atan2(ld.dy, ld.dx);
              for (let s = -1; s <= 1; s++) {
                ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(la + s * 0.24) * 295 * scale, vy: Math.sin(la + s * 0.24) * 295 * scale, r: 10, dmg: 2, col: '#ff5400', kind: 'SHELL', bomb: 88 * scale, shrap: true, life: 1.9 });
              }
              sfx.pew(true);
            }
          } else {
            if (step === 0) {
              b.moveCd = 3.8; b.omegaWarnT = 0.85; b.omegaAng = ta;
              if (sfx.bossWarn) sfx.bossWarn();
            } else if (step === 1) {
              b.moveCd = 3.1;
              for (let k = 0; k < 6; k++) {
                const side = k % 2 === 0 ? -1 : 1;
                setTimeout(() => {
                  if (!ND.player || ND.state !== 'PLAYING' || b.hp <= 0 || b.dying > 0) return;
                  const wx = b.x + side * px * 44 * scale, wy = b.y + side * py * 44 * scale;
                  const ma = Math.atan2(ND.player.y - wy, ND.player.x - wx) + side * (0.25 + (k % 3) * 0.14);
                  ND.eBullets.push({ x: wx, y: wy, vx: Math.cos(ma) * 275 * scale, vy: Math.sin(ma) * 275 * scale, r: 6, dmg: 2, col: '#ff007f', seek: true, life: 3.8 });
                  sfx.pew(false);
                }, k * 90);
              }
            } else if (step === 2) {
              b.moveCd = 3.6; b.triBeamT = 2.1; b.triAng = ta + 0.52;
              if (sfx.beamCharge) sfx.beamCharge();
            } else {
              b.moveCd = 3.0;
              for (let k = 0; k < 14; k++) {
                const a = gTime + (k / 14) * Math.PI * 2;
                ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 275 * scale, vy: Math.sin(a) * 275 * scale, r: 7, dmg: 2, col: k % 2 === 0 ? '#ff5400' : '#c77dff', kind: 'ORB', life: 2.8 });
              }
              sfx.boom(false);
            }
          }
        } else {
          const step = b.atkStep || 0;
          b.atkStep = (step + 1) % 2;
          if (step === 0) {
            const ld = delta(b.x, b.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35), la = Math.atan2(ld.dy, ld.dx); b.moveCd = 3.2;
            for (let s = -1; s <= 1; s++) ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(la + s * 0.24) * 285 * scale, vy: Math.sin(la + s * 0.24) * 285 * scale, r: 10, dmg: 2, col: '#ff5400', kind: 'SHELL', bomb: 85 * scale, shrap: true, life: 1.9 });
            if (ND.mode !== 'RAID' && ND.enemies.length < 6) spawnEnemy('SCOUT', b.x + 50, b.y);
          } else {
            b.moveCd = 3.0;
            const px = -Math.sin(ta), py = Math.cos(ta);
            for (let v = 0; v < 5; v++) {
              setTimeout(() => {
                if (!ND.player || ND.state !== 'PLAYING' || b.hp <= 0 || b.dying > 0) return;
                const la = Math.atan2(ND.player.y - b.y, ND.player.x - b.x);
                [-1, 1].forEach(side => {
                  ND.eBullets.push({ x: b.x + side * px * 26 * scale, y: b.y + side * py * 26 * scale, vx: Math.cos(la) * 430 * scale, vy: Math.sin(la) * 430 * scale, r: 4.5, dmg: 1, col: '#ffbe0b', laser: true, life: 2.3 });
                });
                sfx.pew(false);
              }, v * 110);
            }
          }
        }
      }

      if (b.omegaWarnT > 0) {
        b.omegaWarnT -= dt;
        b.omegaAng += angDiff(b.omegaAng, ta) * Math.min(1, 3.5 * dt);
        if (b.omegaWarnT <= 0) {
          b.omegaWarnT = 0;
          b.omegaT = 1.6;
          shake = Math.max(shake, 12);
          sfx.boom(true);
        }
      }
      if (b.omegaT > 0) {
        b.omegaT -= dt;
        b.omegaAng += angDiff(b.omegaAng, ta) * Math.min(1, 1.3 * dt);
        const along = d.dx * Math.cos(b.omegaAng) + d.dy * Math.sin(b.omegaAng), perp = Math.abs(-d.dx * Math.sin(b.omegaAng) + d.dy * Math.cos(b.omegaAng));
        if (along > 0 && along < 680 * scale && perp < player.r + 21 * scale) hurtPlayer(2);
        if (Math.random() < 10 * dt) {
          [-0.55, 0.55].forEach(off => {
            ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(b.omegaAng + off) * 350 * scale, vy: Math.sin(b.omegaAng + off) * 350 * scale, r: 4, dmg: 1, col: '#ffbe0b', laser: true, life: 2.2 });
          });
        }
      }
      if (b.triBeamT > 0) {
        b.triBeamT -= dt;
        b.triAng += 1.35 * dt;
        for (let k = 0; k < 3; k++) {
          const ba = b.triAng + (k * Math.PI * 2) / 3;
          const along = d.dx * Math.cos(ba) + d.dy * Math.sin(ba), perp = Math.abs(-d.dx * Math.sin(ba) + d.dy * Math.cos(ba));
          if (along > 0 && along < 580 * scale && perp < player.r + 10) hurtPlayer(2);
        }
      }

      if (b.beamWarnT > 0) {
        b.beamWarnT -= dt;
        if (b.kind !== 'TESLA_CORE') b.beamAng = ta;
        if (b.beamWarnT <= 0) {
          b.beamWarnT = 0;
          b.beamT = b.kind === 'TESLA_CORE' ? 2.0 : 1.45;
        }
      }

      if (b.snipeLockT > 0) {
        b.snipeLockT -= dt;
        const px = -Math.sin(b.ang), py = Math.cos(b.ang);
        const lx = b.x - px * 30 * scale, ly = b.y - py * 30 * scale;
        const rx = b.x + px * 30 * scale, ry = b.y + py * 30 * scale;
        const tx = player.x + player.vx * 0.22, ty = player.y + player.vy * 0.22;
        const dl = delta(lx, ly, tx, ty), dr = delta(rx, ry, tx, ty);
        b.snipeL = Math.atan2(dl.dy, dl.dx);
        b.snipeR = Math.atan2(dr.dy, dr.dx);
        if (b.snipeLockT <= 0) {
          b.snipeLockT = 0;
          ND.eBullets.push(
            { x: lx, y: ly, vx: Math.cos(b.snipeL) * 1050 * scale, vy: Math.sin(b.snipeL) * 1050 * scale, r: 5, dmg: 2, col: '#00f3ff', laser: true, life: 2.3 },
            { x: rx, y: ry, vx: Math.cos(b.snipeR) * 1050 * scale, vy: Math.sin(b.snipeR) * 1050 * scale, r: 5, dmg: 2, col: '#ff007f', laser: true, life: 2.3 }
          );
          sfx.pew(false);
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

    // Update Allied Wingmen vs. Overlord
    const overlordBoss = ND.bosses.find(b => b.kind === 'OVERLORD' && b.hp > 0 && (!b.dying || b.dying <= 0));
    for (let i = allies.length - 1; i >= 0; i--) {
      const a = allies[i];
      if (!overlordBoss) {
        a.vy -= 480 * scale * dt;
        a.y += a.vy * dt;
        a.ang = -Math.PI / 2;
        if (toScr(a.x, a.y).y < -120) allies.splice(i, 1);
        continue;
      }
      a.orbitAng += 0.85 * dt;
      const goalX = overlordBoss.x + Math.cos(a.orbitAng) * 235 * scale + a.slot * 24 * scale;
      const goalY = overlordBoss.y + Math.abs(Math.sin(a.orbitAng)) * 165 * scale + 55 * scale;
      a.x += (goalX - a.x) * Math.min(1, 3.6 * dt);
      a.y += (goalY - a.y) * Math.min(1, 3.6 * dt);
      a.ang = Math.atan2(overlordBoss.y - a.y, overlordBoss.x - a.x);
      if (a.arriveT > 0) {
        a.arriveT -= dt;
        if (a.arriveT <= 0 && !a.strikeDone) triggerAllyStrike(a, overlordBoss);
      } else {
        a.fireCd -= dt;
        if (a.fireCd <= 0) {
          a.fireCd = 3.2;
          fireAllySupport(a, overlordBoss);
        }
      }
    }

    const bb = document.getElementById('boss-bar');
    if (ND.bosses.length > 0) { const b0 = ND.bosses[0], pct = Math.max(0, Math.ceil(b0.hp / b0.maxHp * 100)); bb.classList.remove('hidden'); document.getElementById('boss-lbl').textContent = ND.bosses.length > 1 ? `${b0.name} (+${ND.bosses.length - 1})` : b0.name; document.getElementById('boss-pct').textContent = `${pct}%`; document.getElementById('boss-fill').style.width = `${pct}%`; }
    else bb.classList.add('hidden');

    for (let i = ND.eBullets.length - 1; i >= 0; i--) {
      const eb = ND.eBullets[i];
      if (eb.seek) {
        const d = delta(eb.x, eb.y, player.x, player.y), cur = Math.atan2(eb.vy, eb.vx), sp = Math.hypot(eb.vx, eb.vy), na = cur + Math.max(-2.1 * dt, Math.min(2.1 * dt, angDiff(cur, Math.atan2(d.dy, d.dx))));
        eb.vx = Math.cos(na) * sp; eb.vy = Math.sin(na) * sp;
        if (ND.parts.length < 220 && Math.random() < 20 * dt) {
          const ma = Math.atan2(eb.vy, eb.vx), tx = eb.x - Math.cos(ma) * (eb.r + 4), ty = eb.y - Math.sin(ma) * (eb.r + 4);
          ND.parts.push({
            x: tx + (Math.random() - 0.5) * 3, y: ty + (Math.random() - 0.5) * 3,
            vx: -eb.vx * 0.12 + (Math.random() - 0.5) * 22, vy: -eb.vy * 0.12 + (Math.random() - 0.5) * 22,
            col: Math.random() < 0.45 ? eb.col : '#475569', sz: 3, life: 0.23, max: 0.23
          });
        }
      }
      const oldEBY = eb.y;
      eb.x = ND.mode === 'PATROL' ? wrap(eb.x + eb.vx * dt, ww) : eb.x + eb.vx * dt;
      eb.y = ND.mode === 'PATROL' ? wrap(eb.y + eb.vy * dt, wh) : eb.y + eb.vy * dt;
      eb.life -= dt;

      const eWall = hitClosedRaidGate(oldEBY, eb.y, eb.r);
      if (eWall) {
        if (eb.laser && ND.spawnLaserStar) ND.spawnLaserStar(eb.x, eWall.y, eb.col);
        else ND.parts.push({ kind: 'RING', x: eb.x, y: eWall.y, r: 4, maxR: 26 * scale, col: eb.col, life: 0.2, max: 0.2 });
        ND.eBullets.splice(i, 1);
        continue;
      }

      if (eb.life <= 0) {
        if (eb.bomb) {
          ND.parts.push({ kind: 'RING', x: eb.x, y: eb.y, r: 8, maxR: eb.bomb, col: '#ff5400', life: 0.28, max: 0.28 });
          if (delta(eb.x, eb.y, player.x, player.y).dist <= eb.bomb + player.r) hurtPlayer(2);
          if (eb.shrap) for (let k = 0; k < 6; k++) { const a = k * 1.047; ND.eBullets.push({ x: eb.x, y: eb.y, vx: Math.cos(a) * 230 * scale, vy: Math.sin(a) * 230 * scale, r: 4, dmg: 2, col: '#ffbe0b', kind: 'ORB', life: 1.1 }); }
        } else if (eb.seek) {
          ND.parts.push({ kind: 'RING', x: eb.x, y: eb.y, r: 5, maxR: 36 * scale, col: '#ff5400', life: 0.26, max: 0.26 });
          for (let k = 0; k < 6; k++) {
            const sa = (k / 6) * Math.PI * 2 + Math.random() * 0.4;
            ND.parts.push({ x: eb.x, y: eb.y, vx: Math.cos(sa) * 95 * scale, vy: Math.sin(sa) * 95 * scale, col: k % 2 === 0 ? '#ffbe0b' : '#ff5400', sz: 3.5, life: 0.26, max: 0.26 });
          }
          if (sfx.miniPop) sfx.miniPop();
          if (delta(eb.x, eb.y, player.x, player.y).dist <= 34 * scale + player.r) hurtPlayer(1);
        } else if (eb.laser && ND.spawnLaserStar) {
          ND.spawnLaserStar(eb.x, eb.y, eb.col);
        }
        ND.eBullets.splice(i, 1); continue;
      }
      if (delta(eb.x, eb.y, player.x, player.y).dist <= eb.r + player.r - 2) { ND.eBullets.splice(i, 1); hurtPlayer(eb.dmg || 1); }
    }

    const magR = 155 * (1 + (meta.ships[player.id].mag || 0) * 0.22) * scale;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i]; p.life -= dt; const d = delta(p.x, p.y, player.x, player.y);
      const effMag = p.relic ? magR * 1.6 : magR;
      if (d.dist < effMag && d.dist > 1 && hasRaidLoS(p.y, player.y)) {
        const pullSpd = p.relic ? 340 : 260;
        p.x += d.dx / d.dist * pullSpd * dt; p.y += d.dy / d.dist * pullSpd * dt;
      }
      if (d.dist <= player.r + 18) {
        if (p.relic) {
          const amt = p.amt || 1;
          meta[p.relic] = (meta[p.relic] || 0) + amt;
          ND.save();
          if (sfx.uiBuy) sfx.uiBuy(); else sfx.power();
          const sym = RELIC_GLYPHS[p.relic] || '◈';
          if (ND.showToast) ND.showToast(`RELIC ACQUIRED: +${amt} ${sym} ${p.relic.toUpperCase()}`);
          ND.parts.push({ kind: 'RING', x: p.x, y: p.y, r: 8, maxR: 64 * scale, col: '#ffbe0b', life: 0.35, max: 0.35 });
        } else {
          sfx.power();
          if (p.k === 'HP') player.hp = Math.min(player.maxHp, player.hp + 2);
          else if (p.k === 'SHIELD') player.shields = 3;
          else { player.pow = p.k; player.powT = 11.0; }
        }
        pickups.splice(i, 1); ND.updateHUD();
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
    const player = ND.player;
    ctx.fillStyle = '#040610'; ctx.fillRect(0, 0, vw, vh); ctx.save();
    if (shake > 0 && meta.set.shake !== 'OFF') { const m = meta.set.shake === 'LOW' ? 0.4 : 1; ctx.translate((Math.random() - 0.5) * shake * m, (Math.random() - 0.5) * shake * m); }
    stars.forEach((s, idx) => {
      const sx = (((s.x - cam.x * s.p) % vw) + vw) % vw, sy = (((s.y - cam.y * s.p) % vh) + vh) % vh;
      ctx.fillStyle = (Math.sin(gTime * 3 + idx) > 0.75) ? '#ffffff' : (s.s > 2 ? '#38bdf8' : '#64748b'); ctx.fillRect(sx, sy, s.s, s.s);
    });

    if (ND.state === 'TITLE') {
      titleProps.forEach((pr, idx) => {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        if (pr.kind === 'PLANET') {
          ctx.drawImage(SPR.PLANET, -SPR.PLANET.width * 0.5, -SPR.PLANET.height * 0.5);
        } else if (pr.kind === 'ROCK') {
          const rSpr = SPR.ROCKS[pr.idx % SPR.ROCKS.length];
          ctx.rotate(pr.ang);
          ctx.drawImage(rSpr, -rSpr.width * 0.5 * pr.sc, -rSpr.height * 0.5 * pr.sc, rSpr.width * pr.sc, rSpr.height * pr.sc);
        } else if (pr.kind === 'SAT') {
          ctx.rotate(pr.ang);
          ctx.drawImage(SPR.SAT, -SPR.SAT.width * 0.5 * pr.sc, -SPR.SAT.height * 0.5 * pr.sc, SPR.SAT.width * pr.sc, SPR.SAT.height * pr.sc);
        } else if (pr.kind === 'SHIP') {
          const sSpr = SPR[pr.sprKey] || SPR.SCOUT;
          const va = Math.atan2(pr.vy, pr.vx);
          ctx.rotate(va + Math.PI / 2);
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = pr.col;
          const fl = (7 + Math.sin(gTime * 30 + idx) * 3) * pr.sc;
          ctx.fillRect(-2.5 * pr.sc, sSpr.height * 0.45 * pr.sc, 5 * pr.sc, fl);
          ctx.drawImage(sSpr, -sSpr.width * 0.5 * pr.sc, -sSpr.height * 0.5 * pr.sc, sSpr.width * pr.sc, sSpr.height * pr.sc);
        }
        ctx.restore();
      });

      const spEl = document.getElementById('title-spacer');
      const r = spEl ? spEl.getBoundingClientRect() : null;
      const cx = vw * 0.5;
      const cy = r ? (r.top + r.height * 0.52 + Math.sin(gTime * 2.6) * 5) : (vh * 0.30 + Math.sin(gTime * 2.6) * 5);
      const sp = SPR[meta.selected] || SPR.VIPER;
      ctx.fillStyle = '#ff007f'; ctx.fillRect(cx - 8, cy + sp.height * 0.9, 16, 16 + Math.sin(gTime * 28) * 6);
      ctx.fillStyle = '#ffbe0b'; ctx.fillRect(cx - 4, cy + sp.height * 0.9, 8, 10);
      ctx.drawImage(sp, cx - sp.width, cy - sp.height, sp.width * 2, sp.height * 2);
      ctx.restore(); return;
    }

    const drawWhiteMaskOverlay = (spr, hitFlash, w = spr.width, h = spr.height) => {
      if (!spr || hitFlash <= 0) return;
      const wSpr = SPR.getWhite && SPR.getWhite(spr);
      if (!wSpr) return;
      ctx.save();
      ctx.globalAlpha = Math.min(0.88, hitFlash / 0.085);
      ctx.drawImage(wSpr, -w / 2, -h / 2, w, h);
      ctx.restore();
    };

    const drawPylon = (px, py, glowCol, coreCol, sz = 9 * scale) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-sz, -sz * 0.5); ctx.lineTo(-sz * 0.5, -sz); ctx.lineTo(sz * 0.5, -sz); ctx.lineTo(sz, -sz * 0.5);
      ctx.lineTo(sz, sz * 0.5); ctx.lineTo(sz * 0.5, sz); ctx.lineTo(-sz * 0.5, sz); ctx.lineTo(-sz, sz * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = glowCol; ctx.beginPath(); ctx.arc(0, 0, sz * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = coreCol; ctx.beginPath(); ctx.arc(0, 0, sz * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    const drawLaserSpan = (x1, y1, x2, y2, outerCol, midCol, coreCol) => {
      const pulse = 0.5 + 0.5 * Math.sin(gTime * 14);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = outerCol; ctx.lineWidth = (12 + pulse * 3) * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = midCol; ctx.lineWidth = (5.2 + pulse * 1.2) * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = coreCol; ctx.lineWidth = (2.1 + pulse * 0.6) * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      if (len > 20) {
        const step = 46 * scale, off = ((gTime * 68 * scale) % step + step) % step;
        ctx.fillStyle = coreCol;
        for (let d = off; d < len - 6; d += step) {
          const nx = x1 + (dx / len) * d, ny = y1 + (dy / len) * d;
          ctx.fillRect(nx - 2.5 * scale, ny - 2.5 * scale, 5 * scale, 5 * scale);
        }
      }
      ctx.restore();
    };

    const drawSightLine = (x1, y1, ang, len, mainCol, glowCol, flash = false) => {
      const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
      ctx.save();
      ctx.lineCap = 'round';
      const gOuter = ctx.createLinearGradient(x1, y1, x2, y2);
      gOuter.addColorStop(0, glowCol);
      gOuter.addColorStop(0.7, glowCol);
      gOuter.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = gOuter; ctx.lineWidth = 6 * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      const gCore = ctx.createLinearGradient(x1, y1, x2, y2);
      gCore.addColorStop(0, '#ffffff');
      gCore.addColorStop(0.15, flash ? '#ffffff' : mainCol);
      gCore.addColorStop(0.85, mainCol);
      gCore.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = gCore; ctx.lineWidth = 2.0 * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x1, y1, 3.6 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    const drawTaperedBeam = (x1, y1, ang, len, width, outerCol, midCol, coreCol = '#ffffff') => {
      const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
      const pulse = 0.88 + 0.16 * Math.sin(gTime * 34);
      ctx.save();
      ctx.lineCap = 'round';
      const gOut = ctx.createLinearGradient(x1, y1, x2, y2);
      gOut.addColorStop(0, outerCol);
      gOut.addColorStop(0.86, outerCol);
      gOut.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = gOut; ctx.lineWidth = width * pulse;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      const gMid = ctx.createLinearGradient(x1, y1, x2, y2);
      gMid.addColorStop(0, midCol);
      gMid.addColorStop(0.90, midCol);
      gMid.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = gMid; ctx.lineWidth = width * 0.48 * pulse;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      const gCore = ctx.createLinearGradient(x1, y1, x2, y2);
      gCore.addColorStop(0, coreCol);
      gCore.addColorStop(0.92, coreCol);
      gCore.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = gCore; ctx.lineWidth = Math.max(1.8, width * 0.20);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      ctx.fillStyle = midCol;
      ctx.beginPath(); ctx.arc(x1, y1, width * 0.42 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.beginPath(); ctx.arc(x1, y1, width * 0.22, 0, Math.PI * 2); ctx.fill();

      const tipX = x1 + Math.cos(ang) * (len * 0.94), tipY = y1 + Math.sin(ang) * (len * 0.94);
      ctx.fillStyle = coreCol;
      ctx.beginPath(); ctx.arc(tipX, tipY, Math.max(2, width * 0.14), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    const farLen = Math.hypot(vw, vh) + 120;

    if (ND.mode === 'RESCUE') {
      const p1 = toScr(arena.x1, arena.y1), p2 = toScr(arena.x2, arena.y2);
      drawLaserSpan(p1.x, p1.y, p2.x, p1.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      drawLaserSpan(p2.x, p1.y, p2.x, p2.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      drawLaserSpan(p2.x, p2.y, p1.x, p2.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      drawLaserSpan(p1.x, p2.y, p1.x, p1.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      [[p1.x, p1.y], [p2.x, p1.y], [p1.x, p2.y], [p2.x, p2.y]].forEach(([cx, cy]) => drawPylon(cx, cy, '#ff007f', '#ffffff'));

      const cg = toScr((arena.x1 + arena.x2) / 2, arena.y1 + 48), cs = SPR[meta.captured || 'VIPER'];
      ctx.save();
      ctx.translate(cg.x, cg.y);
      const octR = (28 + Math.sin(gTime * 4) * 1.5) * scale;
      ctx.save();
      ctx.rotate(gTime * 0.9);
      ctx.fillStyle = 'rgba(0,243,255,0.12)';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const oa = k * Math.PI / 4, ox = Math.cos(oa) * octR, oy = Math.sin(oa) * octR;
        if (k === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#00f3ff'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      for (let k = 0; k < 8; k++) {
        const oa = k * Math.PI / 4;
        ctx.fillRect(Math.cos(oa) * octR - 2, Math.sin(oa) * octR - 2, 4, 4);
      }
      ctx.restore();
      ctx.save();
      ctx.rotate(-gTime * 1.35);
      ctx.strokeStyle = 'rgba(224,242,254,0.72)'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const oa = k * Math.PI / 4, ox = Math.cos(oa) * octR * 0.78, oy = Math.sin(oa) * octR * 0.78;
        if (k === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      ctx.closePath(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      if (cs) ctx.drawImage(cs, -18, -18 + Math.sin(gTime * 3.2) * 2.2, 36, 36);
      ctx.restore();
    } else if (ND.mode === 'RAID') {
      const pTop = toScr(arena.x1, arena.yTop), pBot = toScr(arena.x2, arena.yBottom);
      drawLaserSpan(pTop.x, pTop.y, pTop.x, pBot.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      drawLaserSpan(pBot.x, pTop.y, pBot.x, pBot.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      drawLaserSpan(pTop.x, pTop.y, pBot.x, pTop.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      drawLaserSpan(pTop.x, pBot.y, pBot.x, pBot.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      [[pTop.x, pTop.y], [pBot.x, pTop.y], [pTop.x, pBot.y], [pBot.x, pBot.y]].forEach(([cx, cy]) => drawPylon(cx, cy, '#ff007f', '#ffffff'));

      if (arena.gates) {
        arena.gates.forEach(g => {
          const gl = toScr(arena.x1, g.y), gr = toScr(arena.x2, g.y);
          if (!g.open) {
            drawLaserSpan(gl.x, gl.y, gr.x, gr.y, 'rgba(255,190,11,0.38)', '#ffbe0b', '#fef9c3');
            drawPylon(gl.x, gl.y, '#ffbe0b', '#ffffff', 8.5 * scale);
            drawPylon(gr.x, gr.y, '#ffbe0b', '#ffffff', 8.5 * scale);
          } else if (g.roomIdx === 3 && arena.coreSealed) {
            drawLaserSpan(gl.x, gl.y, gr.x, gr.y, 'rgba(255,0,127,0.34)', '#ff007f', '#ffe4e6');
          }
          g.gens.forEach(gen => {
            const gs = toScr(gen.x, gen.y);
            ctx.save();
            ctx.translate(gs.x, gs.y);
            const gSpr = gen.hp > 0 ? (SPR.RAID_GEN || SPR.TURRET) : (SPR.RAID_GEN_DEAD || SPR.RAID_GEN || SPR.TURRET);
            if (gSpr) {
              if (gen.hp <= 0) ctx.globalAlpha = 0.55;
              ctx.drawImage(gSpr, -gSpr.width / 2, -gSpr.height / 2);
              if (gen.hp > 0) drawWhiteMaskOverlay(gSpr, gen.hitFlash);
              ctx.globalAlpha = 1;
            } else {
              ctx.fillStyle = gen.hp > 0 ? (gen.hitFlash > 0 ? '#ffffff' : '#1e293b') : '#0f172a';
              ctx.fillRect(-14, -14, 28, 28);
              ctx.strokeStyle = gen.hp > 0 ? '#ffbe0b' : '#475569';
              ctx.lineWidth = 2; ctx.strokeRect(-14, -14, 28, 28);
            }
            if (gen.hp > 0) {
              if (g.shielded) {
                const hexR = (26 + Math.sin(gTime * 5) * 1.5) * scale;
                ctx.save();
                ctx.rotate(gTime * 1.1);
                ctx.fillStyle = 'rgba(0,243,255,0.14)';
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                  const ha = k * Math.PI / 3;
                  if (k === 0) ctx.moveTo(Math.cos(ha) * hexR, Math.sin(ha) * hexR);
                  else ctx.lineTo(Math.cos(ha) * hexR, Math.sin(ha) * hexR);
                }
                ctx.closePath(); ctx.fill();
                ctx.strokeStyle = '#00f3ff'; ctx.lineWidth = 2.2; ctx.stroke();
                ctx.restore();
              } else {
                ctx.fillStyle = '#1e293b'; ctx.fillRect(-16, -gen.r - 10, 32, 4);
                ctx.fillStyle = '#ffbe0b'; ctx.fillRect(-16, -gen.r - 10, 32 * (gen.hp / gen.maxHp), 4);
              }
            }
            ctx.restore();
          });
        });
      }
    }

    beacons.forEach(b => { const s = toScr(b.x, b.y); ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(4, 32 * (b.t / b.max)), 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#ffbe0b'; ctx.font = 'bold 10px Orbitron'; ctx.fillText('! SPAWN', s.x - 25, s.y - 15); });
    pools.forEach(p => { const s = toScr(p.x, p.y), al = Math.max(0.05, (p.life / (p.max || 3.0)) * 0.42); ctx.fillStyle = `rgba(255,84,0,${al.toFixed(2)})`; ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(255,190,11,${al.toFixed(2)})`; ctx.lineWidth = 2; ctx.stroke(); });

    mines.forEach((m, idx) => {
      const s = toScr(m.x, m.y);
      const nearEnemy = [...ND.enemies, ...ND.bosses].some(e => e.hp > 0 && (!e.dying || e.dying <= 0) && delta(m.x, m.y, e.x, e.y).dist <= 110 * scale);
      const blinkOn = Math.floor(gTime * (nearEnemy ? 12 : 3.2) + idx * 0.7) % 2 === 0;
      ctx.save();
      ctx.translate(s.x, s.y);
      const sensR = (m.r + 22 + Math.sin(gTime * (nearEnemy ? 9 : 3.5) + idx) * 3) * scale;
      ctx.strokeStyle = nearEnemy ? 'rgba(255,0,127,0.72)' : 'rgba(255,190,11,0.38)';
      ctx.lineWidth = nearEnemy ? 2 : 1.4;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -gTime * 18;
      ctx.beginPath(); ctx.arc(0, 0, sensR, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.rotate(gTime * 1.6 + idx * 0.8);
      const mSpr = blinkOn ? (SPR.MINE_ON || SPR.MINE_OFF) : (SPR.MINE_OFF || SPR.MINE_ON);
      if (mSpr) {
        ctx.drawImage(mSpr, -mSpr.width / 2, -mSpr.height / 2);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ka = k * Math.PI / 4, kr = m.r * 1.15;
          if (k === 0) ctx.moveTo(Math.cos(ka) * kr, Math.sin(ka) * kr); else ctx.lineTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ff5400'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = blinkOn ? '#ff007f' : '#ffbe0b';
        ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    if (player && player.c4) {
      const s = toScr(player.c4.x, player.c4.y);
      const blink = Math.floor(gTime * 10) % 2 === 0;
      const c4Spr = blink ? (SPR.C4_PACK_ON || SPR.C4_PACK) : (SPR.C4_PACK || SPR.C4_PACK_ON);
      ctx.save();
      ctx.translate(s.x, s.y);
      if (c4Spr) {
        ctx.drawImage(c4Spr, -c4Spr.width / 2, -c4Spr.height / 2);
      } else {
        ctx.fillStyle = '#00f59b'; ctx.fillRect(-7, -7, 14, 14);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(-9, -9, 18, 18);
      }
      ctx.restore();
    }

    pickups.forEach((p, idx) => {
      const s = toScr(p.x, p.y);
      const bob = Math.sin(gTime * 4.2 + idx) * 2.5;
      ctx.save();
      ctx.translate(s.x, s.y + bob);
      if (p.relic) {
        const relCols = { plasma: '#ff5400', arc: '#00f3ff', siege: '#ffbe0b', void: '#ff007f' };
        const rc = relCols[p.relic] || '#ffbe0b';
        const haloR = (17 + Math.sin(gTime * 6 + idx) * 2.5) * scale;
        ctx.save();
        ctx.rotate(gTime * 2.2);
        ctx.strokeStyle = rc;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(0, 0, haloR, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        const rSpr = SPR['REL_' + p.relic.toUpperCase()];
        if (rSpr) {
          ctx.drawImage(rSpr, -rSpr.width / 2, -rSpr.height / 2);
        } else {
          ctx.fillStyle = rc;
          ctx.font = 'bold 14px Orbitron';
          ctx.fillText(RELIC_GLYPHS[p.relic] || '◈', -6, 5);
        }
      } else {
        const pkMap = { HP: 'PK_HP', SHIELD: 'PK_SHIELD', RAPID: 'PK_RAPID', TRIPLE: 'PK_TRIPLE', EXPLOSIVE: 'PK_EXP' };
        const pkCols = { HP: '#00f59b', SHIELD: '#00f3ff', RAPID: '#ffbe0b', TRIPLE: '#38bdf8', EXPLOSIVE: '#ff5400' };
        const pSpr = SPR[pkMap[p.k]];
        ctx.strokeStyle = pkCols[p.k] || '#ffbe0b';
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(gTime * 5 + idx);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, 13 * scale, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        if (pSpr) {
          ctx.drawImage(pSpr, -pSpr.width / 2, -pSpr.height / 2);
        } else {
          ctx.fillStyle = pkCols[p.k] || '#ffbe0b';
          ctx.fillRect(-9, -9, 18, 18);
          ctx.fillStyle = '#050711'; ctx.font = 'bold 10px Orbitron'; ctx.fillText(p.k.slice(0, 2), -7, 4);
        }
      }
      ctx.restore();
    });

    ND.enemies.forEach(e => {
      const s = toScr(e.x, e.y); if (s.x < -90 || s.x > vw + 90 || s.y < -90 || s.y > vh + 90) return;
      if (e.type === 'SNIPER' && e.lockT > 0) {
        drawSightLine(s.x, s.y, e.snipeAng, farLen, '#00f3ff', 'rgba(0,243,255,0.30)', e.lockT < 0.32 && Math.floor(e.lockT * 24) % 2 === 0);
      }
      if (e.type === 'BEAMC' && e.chargeT > 0) {
        drawSightLine(s.x, s.y, e.ang, 400 * scale, '#ff007f', 'rgba(255,0,127,0.34)', e.chargeT < 0.3 && Math.floor(e.chargeT * 24) % 2 === 0);
      }
      if (e.type === 'BEAMC' && e.beamT > 0) {
        drawTaperedBeam(s.x, s.y, e.ang, 400 * scale, 11 * scale, 'rgba(255,0,127,0.36)', '#ff007f', '#ffe4e6');
      }
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(e.ang + Math.PI / 2);
      if (e.spr) {
        ctx.drawImage(e.spr, -e.spr.width / 2, -e.spr.height / 2);
        drawWhiteMaskOverlay(e.spr, e.hitFlash);
      }
      if (e.sh > 0 || e.shFlash > 0) {
        ctx.rotate(-Math.PI / 2);
        ctx.strokeStyle = e.shFlash > 0 ? '#ffffff' : '#00f3ff';
        ctx.lineWidth = e.shFlash > 0 ? 4.5 : 3;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
      }
      ctx.restore();
      if (meta.set.hpBars && e.type !== 'ROCK' && e.hp < e.maxHp && e.hp > 0) { ctx.fillStyle = '#1e293b'; ctx.fillRect(s.x - 15, s.y - e.r - 9, 30, 4); ctx.fillStyle = e.col; ctx.fillRect(s.x - 15, s.y - e.r - 9, 30 * (e.hp / e.maxHp), 4); }
    });

    ND.bosses.forEach(b => {
      const s = toScr(b.x, b.y);
      if (b.valkLockT > 0) {
        const flash = b.valkLockT < 0.28 && Math.floor(b.valkLockT * 26) % 2 === 0;
        drawSightLine(s.x, s.y, b.valkAng, farLen, '#38bdf8', 'rgba(56,189,248,0.34)', flash);
        const px = -Math.sin(b.valkAng), py = Math.cos(b.valkAng);
        [-1, 1].forEach(side => {
          drawSightLine(s.x + side * px * 22 * scale, s.y + side * py * 22 * scale, b.valkAng, farLen * 0.78, '#ff007f', 'rgba(255,0,127,0.24)', flash);
        });
      }
      if (b.ramWarnT > 0) {
        drawSightLine(s.x, s.y, b.ramAng, 540 * scale, b.col, 'rgba(255,84,0,0.34)', b.ramWarnT < 0.22 && Math.floor(b.ramWarnT * 24) % 2 === 0);
      }
      if (b.omegaWarnT > 0) {
        drawSightLine(s.x, s.y, b.omegaAng, 680 * scale, '#ff007f', 'rgba(255,0,127,0.36)', b.omegaWarnT < 0.28 && Math.floor(b.omegaWarnT * 26) % 2 === 0);
      }
      if (b.omegaT > 0) {
        drawTaperedBeam(s.x, s.y, b.omegaAng, 680 * scale, 42 * scale, 'rgba(255,0,127,0.40)', '#ffbe0b', '#ffffff');
      }
      if (b.triBeamT > 0) {
        for (let k = 0; k < 3; k++) {
          const ba = b.triAng + (k * Math.PI * 2) / 3;
          drawTaperedBeam(s.x, s.y, ba, 580 * scale, 15 * scale, 'rgba(255,0,127,0.36)', '#ff007f', '#ffffff');
        }
      }
      if (b.beamWarnT > 0) {
        const wAngles = b.kind === 'TESLA_CORE' ? [b.beamAng] : [b.beamAng - 0.58, b.beamAng + 0.58];
        wAngles.forEach(wa => drawSightLine(s.x, s.y, wa, 520 * scale, b.kind === 'TESLA_CORE' ? '#c77dff' : '#ffbe0b', 'rgba(255,190,11,0.30)', b.beamWarnT < 0.24));
      }
      if (b.snipeLockT > 0) {
        const px = -Math.sin(b.ang), py = Math.cos(b.ang);
        const ls = toScr(b.x - px * 30 * scale, b.y - py * 30 * scale);
        const rs = toScr(b.x + px * 30 * scale, b.y + py * 30 * scale);
        const flash = b.snipeLockT < 0.3 && Math.floor(b.snipeLockT * 24) % 2 === 0;
        drawSightLine(ls.x, ls.y, b.snipeL, farLen, '#00f3ff', 'rgba(0,243,255,0.32)', flash);
        drawSightLine(rs.x, rs.y, b.snipeR, farLen, '#ff007f', 'rgba(255,0,127,0.32)', flash);
      }
      if (b.beamT > 0) {
        const outC = b.kind === 'TESLA_CORE' ? 'rgba(199,125,255,0.36)' : (b.kind === 'WARDEN' ? 'rgba(255,0,127,0.36)' : 'rgba(255,190,11,0.36)');
        const midC = b.kind === 'TESLA_CORE' ? '#c77dff' : (b.kind === 'WARDEN' ? '#ff007f' : '#ffbe0b');
        const angles = b.kind === 'TESLA_CORE' ? [b.beamAng] : [b.beamAng - (0.08 + (b.beamT / 1.45) * 0.58), b.beamAng + (0.08 + (b.beamT / 1.45) * 0.58)];
        angles.forEach(ba => drawTaperedBeam(s.x, s.y, ba, 520 * scale, 14 * scale, outC, midC, '#ffffff'));
      }
      b.nodes.forEach((n, idx) => {
        const ns = toScr(n.x, n.y), n2 = b.nodes[(idx + 1) % b.nodes.length];
        ctx.strokeStyle = n.t < 1.0 ? '#00f3ff' : 'rgba(199,125,255,0.45)'; ctx.lineWidth = n.t < 1.0 ? 3.5 : 1.8;
        ctx.beginPath(); ctx.arc(ns.x, ns.y, 85 * scale, 0, Math.PI * 2); ctx.stroke();
        if (n2) { const ns2 = toScr(n2.x, n2.y); ctx.beginPath(); ctx.moveTo(ns.x, ns.y); ctx.lineTo(ns2.x, ns2.y); ctx.stroke(); }
      });
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(b.ang + Math.PI / 2);
      if (b.spr) {
        ctx.drawImage(b.spr, -b.spr.width / 2, -b.spr.height / 2);
        drawWhiteMaskOverlay(b.spr, b.hitFlash);
      }
      if (b.sh > 0 || b.shFlash > 0) {
        ctx.rotate(-Math.PI / 2);
        ctx.strokeStyle = b.shFlash > 0 ? '#ffffff' : '#ffbe0b';
        ctx.lineWidth = b.shFlash > 0 ? 5.5 : 4;
        ctx.beginPath(); ctx.arc(0, 0, b.r + 9, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke();
      }
      ctx.restore();
    });

    // Draw Allied Starfighters vs. Overlord
    allies.forEach((a, idx) => {
      const s = toScr(a.x, a.y);
      const sp = SPR[a.id] || SPR.VIPER;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(a.ang + Math.PI / 2);
      ctx.fillStyle = a.col;
      const fl = (8 + Math.sin(gTime * 32 + idx) * 3) * scale;
      ctx.fillRect(-3 * scale, sp.height * 0.42, 6 * scale, fl);
      ctx.drawImage(sp, -sp.width * 0.44, -sp.height * 0.44, sp.width * 0.88, sp.height * 0.88);
      ctx.rotate(-(a.ang + Math.PI / 2));
      ctx.strokeStyle = '#00f3ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -sp.height * 0.55 - 5); ctx.lineTo(0, -sp.height * 0.55 - 9); ctx.lineTo(4, -sp.height * 0.55 - 5);
      ctx.stroke();
      ctx.restore();
    });

    ND.chunks.forEach(c => {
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

    const drawWarhead = (sx, sy, vx, vy, col, isTorp) => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.atan2(vy, vx) + Math.PI / 2);
      const spr = isTorp ? (SPR.TORPEDO || SPR.MISSILE) : SPR.MISSILE;
      const ty = spr ? spr.height * 0.46 : (isTorp ? 10 : 7) * scale;
      const flLen = (isTorp ? 13 : 8) * scale + Math.sin(gTime * 46 + sx * 0.3) * (isTorp ? 4 : 2.5) * scale;
      const flWid = (isTorp ? 5.2 : 3.3) * scale;
      ctx.fillStyle = isTorp ? '#ff5400' : col;
      ctx.beginPath(); ctx.moveTo(-flWid, ty - 1); ctx.lineTo(0, ty + flLen); ctx.lineTo(flWid, ty - 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.moveTo(-flWid * 0.5, ty - 1); ctx.lineTo(0, ty + flLen * 0.58); ctx.lineTo(flWid * 0.5, ty - 1); ctx.closePath(); ctx.fill();
      if (spr) {
        ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
      } else {
        const hw = (isTorp ? 5.5 : 3.5) * scale, hh = (isTorp ? 11 : 7.5) * scale;
        ctx.fillStyle = '#0a0f1c';
        ctx.beginPath(); ctx.moveTo(0, -hh - 1); ctx.lineTo(hw + 2, hh); ctx.lineTo(-hw - 2, hh); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-hw * 0.65, -hh * 0.45, hw * 1.3, hh * 1.25);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(0, -hh); ctx.lineTo(hw * 0.75, -hh * 0.35); ctx.lineTo(-hw * 0.75, -hh * 0.35); ctx.closePath(); ctx.fill();
        ctx.fillRect(-hw - 1.5, hh * 0.25, hw * 2 + 3, 3 * scale);
      }
      ctx.restore();
    };

    const drawLaserBolt = (sx, sy, vx, vy, col, rad) => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.atan2(vy, vx));
      ctx.lineCap = 'round';
      const halfLen = Math.max(7.5, rad * 2.1) * scale;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(4.4, rad * 1.45);
      ctx.beginPath(); ctx.moveTo(-halfLen, 0); ctx.lineTo(halfLen, 0); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, rad * 0.62);
      ctx.beginPath(); ctx.moveTo(-halfLen * 0.78, 0); ctx.lineTo(halfLen * 0.85, 0); ctx.stroke();
      ctx.restore();
    };

    const drawProjectileSprite = (sx, sy, vx, vy, col, rad, kind) => {
      ctx.save();
      ctx.translate(sx, sy);
      const ang = Math.hypot(vx, vy) > 2 ? Math.atan2(vy, vx) + Math.PI / 2 : gTime * 4;
      if (kind === 'SLUG' && SPR.SLUG_TITAN) {
        ctx.rotate(ang);
        const sc = Math.max(0.85, (rad / (6.2 * scale)));
        ctx.drawImage(SPR.SLUG_TITAN, (-SPR.SLUG_TITAN.width * sc) / 2, (-SPR.SLUG_TITAN.height * sc) / 2, SPR.SLUG_TITAN.width * sc, SPR.SLUG_TITAN.height * sc);
        ctx.restore(); return;
      }
      if (kind === 'SHELL' && SPR.SHELL_PYRO) {
        ctx.rotate(ang);
        ctx.drawImage(SPR.SHELL_PYRO, -SPR.SHELL_PYRO.width / 2, -SPR.SHELL_PYRO.height / 2);
        ctx.restore(); return;
      }
      const orbSpr = (col === '#00f3ff' || col === '#38bdf8') ? SPR.ORB_CYAN : ((col === '#c77dff' || col === '#ff007f') ? SPR.ORB_VOID : SPR.ORB_HOT);
      if (orbSpr) {
        const sz = Math.max(12, rad * 2.4);
        ctx.drawImage(orbSpr, -sz / 2, -sz / 2, sz, sz);
      } else {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };

    ND.pBullets.forEach(b => {
      const s = toScr(b.x, b.y);
      if (b.seek || b.nukeProj) {
        drawWarhead(s.x, s.y, b.vx, b.vy, b.col, !!(b.nukeProj || b.r >= 9 * scale));
      } else if (b.laser) {
        drawLaserBolt(s.x, s.y, b.vx, b.vy, b.col, b.r);
      } else if (b.crescent) {
        const ba = Math.atan2(b.vy, b.vx); ctx.strokeStyle = b.col; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(s.x, s.y, b.r, ba - 1.0, ba + 1.0); ctx.stroke();
      } else {
        drawProjectileSprite(s.x, s.y, b.vx, b.vy, b.col, b.r, b.kind);
      }
    });
    ND.eBullets.forEach(eb => {
      const s = toScr(eb.x, eb.y);
      if (eb.seek) {
        drawWarhead(s.x, s.y, eb.vx, eb.vy, eb.col, eb.r >= 9 * scale);
      } else if (eb.laser) {
        drawLaserBolt(s.x, s.y, eb.vx, eb.vy, eb.col, eb.r);
      } else {
        drawProjectileSprite(s.x, s.y, eb.vx, eb.vy, eb.col, eb.r, eb.kind);
      }
    });

    const drawJagged = (x1, y1, x2, y2, col, w) => {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1);
      for (let k = 1; k < 5; k++) { const f = k / 5, j = (Math.random() - 0.5) * 16; ctx.lineTo(x1 + dx * f + nx * j, y1 + dy * f + ny * j); }
      ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    };
    beams.forEach(bm => {
      const s = toScr(bm.x, bm.y), s2 = bm.tx !== undefined ? toScr(bm.tx, bm.ty) : { x: s.x + Math.cos(bm.ang) * bm.len, y: s.y + Math.sin(bm.ang) * bm.len };
      if (bm.jag) {
        drawJagged(s.x, s.y, s2.x, s2.y, bm.col, bm.w || 2.8);
        if (bm.twin) drawJagged(s.x, s.y, s2.x, s2.y, '#e0f2fe', Math.max(1.5, (bm.w || 2.8) * 0.65));
      } else {
        drawTaperedBeam(s.x, s.y, bm.ang ?? Math.atan2(s2.y - s.y, s2.x - s.x), bm.len ?? Math.hypot(s2.x - s.x, s2.y - s.y), bm.w || 14 * scale, 'rgba(0,243,255,0.34)', bm.col || '#00f3ff', '#ffffff');
      }
    });

    if (player && deathT <= 0) {
      const ps = toScr(player.x, player.y), cnt = player.dronesT > 0 ? 2 : 0;
      if (player.railT > 0) {
        drawTaperedBeam(ps.x, ps.y, player.ang, 920 * scale, 42 * scale, 'rgba(255,84,0,0.40)', '#ffbe0b', '#ffffff');
      }
      for (let c = 0; c < cnt; c++) {
        const a = gTime * 3.4 + c * Math.PI;
        const dx = ps.x + Math.cos(a) * 42 * scale, dy = ps.y + Math.sin(a) * 42 * scale;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.fillStyle = 'rgba(0,243,255,0.26)';
        ctx.beginPath(); ctx.arc(0, 0, 12 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(gTime * 5 + c);
        if (SPR.COIL_DRONE) {
          ctx.drawImage(SPR.COIL_DRONE, -SPR.COIL_DRONE.width / 2, -SPR.COIL_DRONE.height / 2);
        } else {
          ctx.fillStyle = '#c77dff'; ctx.fillRect(-5, -5, 10, 10);
          ctx.strokeStyle = '#00f3ff'; ctx.lineWidth = 1.5; ctx.strokeRect(-5, -5, 10, 10);
        }
        ctx.restore();
      }
      if (player.id === 'REAPER' && ND.runUpg.m_turret) { ctx.fillStyle = '#00f3ff'; ctx.fillRect(ps.x - 4, ps.y - 4, 8, 8); }
      const lift = ND.state === 'ABDUCTING' ? (1 - abductT / 4.5) * vh * 0.55 : 0;
      if (ND.state === 'ABDUCTING') { ctx.fillStyle = 'rgba(255,0,127,0.28)'; ctx.fillRect(ps.x - 38, 0, 76, ps.y - lift + 20); }
      if (!(player.inv > 0 && ND.state === 'PLAYING' && Math.floor(player.inv * 16) % 2 === 0)) {
        ctx.save(); ctx.translate(ps.x, ps.y - lift);
        if (player.shields > 0) {
          ctx.strokeStyle = 'rgba(0,243,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, player.r + 12, 0, Math.PI * 2); ctx.stroke();
          for (let c = 0; c < player.shields; c++) { const ca = gTime * 3 + c * 2.09; ctx.fillStyle = '#00f3ff'; ctx.fillRect(Math.cos(ca) * (player.r + 12) - 4, Math.sin(ca) * (player.r + 12) - 4, 8, 8); }
        }
        if (player.id === 'REAPER' && (player.lungeT > 0 || player.spinT > 0)) {
          ctx.strokeStyle = player.execT > 0 ? '#ffbe0b' : '#ff007f'; ctx.lineWidth = 4;
          const uShd = ND.runUpg.shield || 0, reach = (player.r + 24) * (1 + uShd * 0.20) * scale, span = 1.05 + uShd * 0.16;
          ctx.beginPath(); ctx.arc(0, 0, reach, player.spinT > 0 ? 0 : player.ang - span, player.spinT > 0 ? Math.PI * 2 : player.ang + span); ctx.stroke();
        }
        ctx.rotate(player.ang + Math.PI / 2); const sp = SPR[player.id]; ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
      }
    }

    ND.parts.forEach(p => {
      const s = toScr(p.x, p.y);
      const frac = Math.max(0, p.life / p.max);
      ctx.globalAlpha = frac;
      if (p.kind === 'RING') {
        ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1, p.r), 0, Math.PI * 2); ctx.stroke();
      } else if (p.kind === 'STAR') {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(p.ang || 0);
        const arm = (p.maxR || 12) * (0.35 + frac * 0.65);
        ctx.strokeStyle = p.col || '#00f3ff';
        ctx.lineWidth = 2.4 * frac + 0.6;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-arm, 0); ctx.lineTo(arm, 0); ctx.moveTo(0, -arm); ctx.lineTo(0, arm); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4 * frac;
        ctx.beginPath(); ctx.moveTo(-arm * 0.55, 0); ctx.lineTo(arm * 0.55, 0); ctx.moveTo(0, -arm * 0.55); ctx.lineTo(0, arm * 0.55); ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = p.col; ctx.fillRect(s.x - p.sz / 2, s.y - p.sz / 2, p.sz, p.sz);
      }
    });
    ctx.globalAlpha = 1; ctx.restore();
  }

  Object.assign(ND, {
    giveShards, startGame, spawnEnemy, spawnBoss, startAbduction, finishRun,
    useDash, useLight, useHeavy, firePrimary
  });

  const startLoop = () => {
    window.scrollTo(0, 0);
    resize();
    syncMusicState(true);
    setTimeout(() => { window.scrollTo(0, 0); resize(); }, 120);
    setTimeout(() => { window.scrollTo(0, 0); resize(); }, 450);
    requestAnimationFrame(function loop(ts) {
      requestAnimationFrame(loop);
      if (!ND.lastT) ND.lastT = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - ND.lastT) / 1000)); ND.lastT = ts;
      try { update(dt); draw(); } catch (err) { console.error(err); }
    });
  };
  if (document.readyState === 'complete') startLoop(); else window.addEventListener('load', startLoop);
})();
