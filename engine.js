// NEON DRIFT v6.4.2 — Core Simulation, Physics, Combat & Render Engine (engine.js)
(() => {
  const ND = window.ND = window.ND || {};
  const meta = ND.meta;

  // 1. Viewport, Toroidal / Arena Geometry & Shared Simulation State
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  let vw = window.innerWidth, vh = window.innerHeight, ww = 2000, wh = 2000, scale = 1;
  const cam = { x: 1000, y: 1000 };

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

  let gTime = 0, shardBuf = 0, bossCount = 0, nextBoss = 48000;
  let comboT = 0, shake = 0, abductT = 0, deathT = 0;
  let pickups = [], beacons = [], mines = [], pools = [], beams = [], barriers = [], saws = [];
  let arena = { x1: 0, y1: 0, x2: 800, y2: 600, gWave: 0, raidDist: 0, nextGate: 420 };
  const stars = Array.from({ length: 85 }, () => ({ x: Math.random() * 2400, y: Math.random() * 2400, s: Math.random() < 0.3 ? 3 : 2, p: 0.2 + Math.random() * 0.45 }));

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
      const hw = Math.min(vw * 0.44, 380), hh = Math.min(vh * 0.35, 265);
      arena.x1 = cam.x - hw; arena.x2 = cam.x + hw; arena.y1 = cam.y - hh; arena.y2 = cam.y + hh;
    } else if (ND.mode === 'RAID' && ND.player) {
      const hw = Math.min(vw * 0.45, 420);
      arena.x1 = cam.x - hw; arena.x2 = cam.x + hw;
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

  // 2. Keyboard, Mouse & Dual-Stick Input
  const keys = {}, mouse = { x: 0, y: 0, down: false, active: false };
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
  window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; });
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

  function startGame(startMode) {
    ND.mode = startMode;
    window.scrollTo(0, 0);
    resize();
    const s = SHIPS[meta.selected], su = meta.ships[s.id], maxHp = s.hp + (su.hull || 0);
    ND.runUpg = {};
    ND.player = {
      id: s.id, x: ww * 0.5, y: wh * 0.5, vx: 0, vy: 0, ang: -Math.PI / 2, r: 15 * scale,
      hp: maxHp, maxHp, shields: 0, inv: 2.0, fireCd: 0, dshCd: 0, dshT: 0, sklCd: 0, ultCd: 0,
      shotN: 0, arcTick: 0, turretCd: 0, railT: 0, railTick: 0, stormLeft: 0, stormT: 0,
      lungeT: 0, spinT: 0, execT: 0, flameT: 0, dronesT: 0, c4: null, pow: null, powT: 0, hitSet: new Set()
    };
    ND.score = 0; ND.credits = 0; ND.runShards = 0; shardBuf = 0;
    ND.wave = 1; ND.kills = 0; bossCount = 0; nextBoss = 48000;
    ND.combo = 1.0; comboT = 0; abductT = 0; deathT = 0;
    ND.pBullets.length = 0; ND.eBullets.length = 0; ND.enemies.length = 0; ND.bosses.length = 0;
    ND.parts.length = 0; ND.chunks.length = 0;
    pickups = []; beacons = []; mines = []; pools = []; beams = []; barriers = []; saws = [];

    if (ND.mode === 'RESCUE') {
      const hw = Math.min(vw * 0.44, 380), hh = Math.min(vh * 0.35, 265);
      arena = { x1: ND.player.x - hw, y1: ND.player.y - hh, x2: ND.player.x + hw, y2: ND.player.y + hh, gWave: 1 };
      queueGauntletWave(1);
    } else if (ND.mode === 'RAID') {
      const hw = Math.min(vw * 0.45, 420);
      arena = { x1: ND.player.x - hw, x2: ND.player.x + hw, raidDist: 0, nextGate: 420, bossSpawned: false };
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
    ND.updateHUD();
    setTimeout(() => { window.scrollTo(0, 0); resize(); }, 120);
    setTimeout(() => { window.scrollTo(0, 0); resize(); }, 450);
  }

  function queueGauntletWave(wNum) {
    const lists = { 1: ['SCOUT', 'AEGIS', 'SCOUT', 'KAMI'], 2: ['AEGIS', 'GATLING', 'SNIPER', 'SEEKER', 'KAMI'], 3: ['SENTINEL', 'MORTAR', 'BEAMC', 'AEGIS'], 4: ['SNIPER', 'AEGIS'] };
    (lists[wNum] || []).forEach(t => beacons.push({ x: arena.x1 + 48 + Math.random() * (arena.x2 - arena.x1 - 96), y: arena.y1 + 65 + Math.random() * (arena.y2 - arena.y1 - 110), t: 1.25, max: 1.25, type: t }));
    if (wNum === 4) spawnBoss('WARDEN', true);
  }

  const getDmgMult = () => SHIPS[ND.player.id].dmg * (1 + (meta.ships[ND.player.id].dmg || 0) * 0.18) * (ND.player.execT > 0 ? 1.75 : 1) * (ND.dbg.superDps ? 10 : 1);
  const getCdMult = () => ND.dbg.zeroCd ? 0.02 : Math.pow(0.91, meta.ships[ND.player.id].cd || 0);

  function triggerChainLightning(src, baseDmg, jumps = 3, zRange = 185 * scale) {
    let cur = src; const hitSet = new Set([src]);
    for (let j = 0; j < jumps; j++) {
      let nxt = null, best = zRange;
      [...ND.enemies, ...ND.bosses].forEach(cand => {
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
      ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 390 * scale, vy: Math.sin(player.ang) * 390 * scale, r: 7 * scale, dmg: 6.5 * dm, col: '#ffbe0b', exp: 78 * scale, cluster: 6, life: 0.58 });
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
      [...ND.bosses, ...ND.enemies].forEach(e => { const d = delta(player.x, player.y, e.x, e.y); if (d.dist < best) { best = d.dist; ang = Math.atan2(d.dy, d.dx); } });
      beams.push({ x: player.x, y: player.y, ang, len: 820 * scale, w: 16 * scale, col: '#00f3ff', life: 0.3 }); hitLine(player.x, player.y, ang, 820 * scale, 22 * scale, 16 * dm);
    } else if (lid === 't_nova') explodeArea(player.x, player.y, 250 * scale, 8.0 * dm, true);
    else if (lid === 't_torp') ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(player.ang) * 370 * scale, vy: Math.sin(player.ang) * 370 * scale, r: 10 * scale, dmg: 20 * dm, col: '#ff5400', seek: true, exp: 150 * scale, life: 2.9 });
    else if (lid === 'e_drones') player.dronesT = 6.0;
    else if (lid === 'e_shield') { player.shields = Math.min(3, player.shields + 2); explodeArea(player.x, player.y, 130 * scale, 4.0 * dm, true); ND.updateHUD(); }
    else if (lid === 'e_zap') { ND.parts.push({ kind: 'RING', x: player.x, y: player.y, r: 12, maxR: 210 * scale, col: '#c77dff', life: 0.35, max: 0.35 }); [...ND.enemies, ...ND.bosses].forEach(e => { if (delta(player.x, player.y, e.x, e.y).dist <= 210 * scale + e.r) { e.stun = 2.2; hurtTarget(e, 10 * dm, { zap: true }); } }); }
    else if (lid === 'p_mine') { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; mines.push({ x: player.x + Math.cos(a) * 36, y: player.y + Math.sin(a) * 36, r: 10, dmg: 10 * dm, life: 13 }); } }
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 820 * scale, vy: Math.sin(a) * 820 * scale, r: 3.4 * scale, dmg: 1.35 * dmgScale, col: player.pow === 'EXPLOSIVE' ? '#ff5400' : '#00f3ff', pierce: runUpg.m_pierce ? 1 : 0, chainMod: !!runUpg.m_chain, exp: player.pow === 'EXPLOSIVE' ? 68 * scale : 0, life: 1.05 });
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 530 * scale, vy: Math.sin(a) * 530 * scale, r: rad, dmg: 2.45 * dmgScale, col: '#ff5400', pierce: runUpg.m_pierce ? 1 : 0, knock: !!runUpg.m_pierce, exp: expR, life: 1.45 });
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
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 375 * scale, vy: Math.sin(a) * 375 * scale, r: 8.2 * scale, dmg: 4.2 * dmgScale, col: isNapalm ? '#ff5400' : '#ffbe0b', exp: expR, napalm: isNapalm, shrapMod: !!runUpg.m_shrap, thermo: !!runUpg.m_thermo, life: 1.65 });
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

  function spawnEnemy(forceType, xOvr, yOvr) {
    const player = ND.player;
    if (!player) return;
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
      else t = Math.random() < 0.42 ? 'AEGIS' : 'SCOUT';
    }
    const hpM = 1 + (ND.wave - 1) * 0.22;
    if (t === 'ROCK') {
      const spr = SPR.ROCKS[Math.floor(Math.random() * SPR.ROCKS.length)];
      ND.enemies.push({ type: 'ROCK', spr, x, y, vx: (Math.random() - 0.5) * 130, vy: ND.mode === 'RAID' ? 95 : (Math.random() - 0.5) * 130, ang: 0, rot: (Math.random() - 0.5) * 2, r: 22 * scale, hp: 3.4 * hpM, maxHp: 3.4 * hpM, col: '#64748b', pts: 90, cr: 10 });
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
    ND.enemies.push({ type: t, spr: defs.spr, x, y, vx: 0, vy: 0, ang: Math.PI / 2, r: defs.r * scale, hp: defs.hp * hpM, maxHp: defs.hp * hpM, sh: defs.sh || 0, spd: defs.spd * scale, col: defs.col, pts: defs.pts, cr: defs.cr, cd: 1.4 + Math.random(), sub: 0, lockT: 0, beamT: 0 });
  }

  function spawnBoss(idxOrKind = 0, isStory = false) {
    const player = ND.player;
    if (!player) return;
    let kind, name, col, relic, maxHp, bx, by, pts = 6000;
    const patrolPos = () => {
      const a = Math.random() * Math.PI * 2, dist = 430 * scale;
      return {
        x: ND.mode === 'PATROL' ? wrap(player.x + Math.cos(a) * dist, ww) : (arena.x1 + arena.x2) * 0.5,
        y: ND.mode === 'PATROL' ? wrap(player.y + Math.sin(a) * dist, wh) : (ND.mode === 'RESCUE' ? arena.y1 + 88 : player.y - 240 * scale)
      };
    };

    if (idxOrKind === 'WARDEN' || (isStory && ND.mode === 'RESCUE')) {
      kind = 'WARDEN'; name = 'CONTAINMENT WARDEN'; col = '#ff007f'; relic = 'void'; maxHp = 680; pts = 7500;
      if (isStory && ND.mode === 'RESCUE') {
        bx = (arena.x1 + arena.x2) * 0.5; by = arena.y1 + 88;
      } else {
        const p = patrolPos(); bx = p.x; by = p.y;
      }
    } else if (idxOrKind === 'OVERLORD' || (isStory && ND.mode === 'RAID')) {
      kind = 'OVERLORD'; name = 'CITADEL OVERLORD CORE'; col = '#ffbe0b'; relic = 'siege'; maxHp = 1180; pts = 9500;
      if (isStory && ND.mode === 'RAID') {
        bx = (arena.x1 + arena.x2) * 0.5; by = player.y - vh * 0.44;
      } else {
        const p = patrolPos(); bx = p.x; by = p.y;
      }
    } else {
      const numIdx = typeof idxOrKind === 'number' ? idxOrKind : Math.max(0, BOSS_DEFS.findIndex(d => d.kind === idxOrKind));
      const def = BOSS_DEFS[numIdx % BOSS_DEFS.length];
      const cycle = Math.floor(numIdx / BOSS_DEFS.length);
      kind = def.kind; name = def.name; col = def.col; relic = def.relic;
      maxHp = Math.round(def.hp * (1 + cycle * 0.45));
      pts = 5000 + (numIdx % 6) * 1000;
      const p = patrolPos(); bx = p.x; by = p.y;
    }
    const shAmt = (kind === 'OBSIDIAN' || kind === 'BASTION' || kind === 'OVERLORD') ? Math.round(maxHp * 0.25) : 0;
    ND.bosses.push({
      isBoss: true, isStory: !!isStory, kind, name, spr: SPR[kind] || SPR.GOLIATH, col, relic,
      x: bx, y: by, vx: 0, vy: 0, ang: Math.PI / 2, r: 42 * scale,
      hp: maxHp, maxHp, sh: shAmt, pts, cr: 320,
      moveCd: 2.0, ramT: 0, beamT: 0, beamAng: 0, lungeLeft: 0, stun: 0, dying: 0, nodes: [],
      atkStep: 0, snipeLockT: 0, snipeL: 0, snipeR: 0
    });
    sfx.boom(true); shake = 14;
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
    [...ND.enemies, ...ND.bosses].forEach(e => { const d = delta(x, y, e.x, e.y), along = d.dx * ca + d.dy * sa, perp = Math.abs(-d.dx * sa + d.dy * ca); if (along >= 0 && along <= len && perp <= wid * 0.5 + e.r) hurtTarget(e, dmg, {}); });
  }

  function hurtTarget(e, dmg, flags = {}) {
    if (!e || e.hp <= 0 || e.dying > 0) return;
    if (e.sh > 0 && flags.bx !== undefined) {
      const imp = Math.atan2(flags.by - e.y, flags.bx - e.x);
      if (Math.abs(angDiff(e.ang, imp)) <= Math.PI * 0.52) {
        e.sh -= dmg * (flags.shred ? 2.0 : 1.0);
        if (e.sh <= 0) { e.sh = 0; ND.spawnShieldShatter(e.x, e.y, e.r + 10, e.ang, false); } else sfx.shieldPing();
        if (!flags.shred) return;
        dmg *= 0.45;
      }
    }
    if (e.kind === 'TESLA_CORE' && flags.zap) { e.stun = 2.6; dmg *= 1.85; }
    if (e.kind === 'BASTION' && flags.exp) dmg *= 1.85;
    e.hp -= dmg;
    if (e.hp <= 0) { if (e.isBoss || e.type === 'RAVAGER') { e.dying = 1.75; e.hp = 0; e.snipeLockT = 0; } else killEntity(e); }
  }

  function killEntity(e) {
    const player = ND.player;
    const idx = ND.enemies.indexOf(e); if (idx !== -1) ND.enemies.splice(idx, 1);
    ND.spawnHullBreakup(e.x, e.y, e.spr, e.col, e.isBoss);
    ND.kills++; if (ND.kills >= 50) ND.unlockMedal('m_50');
    if (player && player.id === 'REAPER' && ND.runUpg.m_siphon && ND.kills % 12 === 0 && player.hp < player.maxHp) { player.hp++; sfx.power(); }
    ND.combo = Math.min(8.0, +(ND.combo + 0.25).toFixed(2)); comboT = 4.0;
    ND.score += Math.round((e.pts || 2600) * (e.isBoss ? 1 : ND.combo)); if (ND.score >= 500000) ND.unlockMedal('m_500k');
    const crMult = 1 + ((player && meta.ships[player.id].mag) || 0) * 0.08;
    ND.credits += Math.round((e.cr || 300) * crMult); giveShards(e.isBoss ? 25 : 0.45);
    if (!e.isBoss && Math.random() < 0.065) pickups.push({ x: e.x, y: e.y, k: 'HP', life: 18 });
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
    if (meta.unlocked.length < 2) meta.unlocked.push('TITAN');
    ND.save(); abductT = 4.5; ND.state = 'ABDUCTING'; ND.eBullets.length = 0;
    document.getElementById('abduct-banner').classList.remove('hidden'); sfx.abductBeam();
  }

  function finishRun(extracted) {
    ND.state = 'TITLE'; if (ND.score > meta.highScore) { meta.highScore = ND.score; ND.save(); }
    ['hud', 'top-bar', 'boss-bar', 'abduct-banner'].forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById('touch').classList.remove('on'); document.getElementById('title-screen').classList.remove('hidden');
    ND.syncTitleUI();
    ND.showModal(`<div class="card-m max-w-md">
      <div class="px-4 py-3 bg-slate-950 border-b border-white/10"><span class="font-orb font-black text-base" style="color:${extracted ? '#00f59b' : '#ff007f'}">${extracted ? 'EXTRACTION COMPLETE' : 'HULL DESTROYED'}</span></div>
      <div class="m-bd text-center"><div class="icard items-center"><b class="font-orb text-base">SCORE: ${ND.score.toLocaleString()}</b><span class="text-amber-300 font-orb text-xs">HIGH SCORE: ${meta.highScore.toLocaleString()}</span><span class="text-purple-400 font-orb text-xs">SHARDS BANKED: +${ND.runShards} ◈</span></div></div>
      <div class="p-3 bg-slate-950 border-t border-white/10 flex justify-center"><button type="button" class="pbtn" data-act="close">RETURN TO TITLE</button></div>
    </div>`);
  }

  // 4. Simulation Update & Render Loop
  function update(dt) {
    const player = ND.player;
    gTime += dt; if (shake > 0) shake = Math.max(0, shake - dt * 28);
    for (let i = ND.chunks.length - 1; i >= 0; i--) { const c = ND.chunks[i]; c.x += c.vx * dt; c.y += c.vy * dt; c.ang += c.vAng * dt; c.life -= dt; if (c.life <= 0) ND.chunks.splice(i, 1); }
    for (let i = ND.parts.length - 1; i >= 0; i--) { const p = ND.parts[i]; p.life -= dt; if (p.kind === 'RING') p.r = p.maxR * (1 - p.life / p.max); else { p.x += p.vx * dt; p.y += p.vy * dt; } if (p.life <= 0) ND.parts.splice(i, 1); }

    if (ND.state === 'ABDUCTING') { abductT -= dt; if (player) player.ang += 5 * dt; if (abductT <= 0) finishRun(true); return; }
    if (ND.state !== 'PLAYING' || !player) return;
    if (deathT > 0) { deathT -= dt; if (deathT <= 0) finishRun(false); return; }

    if (ND.combo > 1) { comboT -= dt; if (comboT <= 0) { ND.combo = 1.0; ND.updateHUD(); } }
    if (player.hp <= 3 && Math.random() < 0.48) ND.parts.push({ x: player.x + (Math.random() - 0.5) * 14, y: player.y + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 55, vy: -35, col: Math.random() < 0.42 ? '#ffbe0b' : '#64748b', sz: 4, life: 0.45, max: 0.45 });
    ['fireCd', 'dshCd', 'dshT', 'sklCd', 'ultCd', 'inv', 'lungeT', 'spinT', 'execT', 'flameT', 'powT', 'turretCd'].forEach(k => { if (player[k] > 0) player[k] = Math.max(0, player[k] - dt); });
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
        const pool = [...ND.bosses, ...ND.enemies].filter(e => e.hp > 0 && (!e.dying || e.dying <= 0));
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
        if (e.hp <= 0 || e.dying > 0) return;
        const d = delta(player.x, player.y, e.x, e.y); if (d.dist <= best) { best = d.dist; near = d; }
      });
      if (near) {
        player.turretCd = 0.45; const ta = Math.atan2(near.dy, near.dx);
        ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(ta) * 700 * scale, vy: Math.sin(ta) * 700 * scale, r: 3.6 * scale, dmg: 1.95 * (1 + (ND.runUpg.dmg || 0) * 0.24) * getDmgMult(), col: '#ff007f', life: 0.85 });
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
      [...ND.enemies, ...ND.bosses].forEach(e => { if (e.hp > 0 && delta(sw.x, sw.y, e.x, e.y).dist <= sw.r + e.r) hurtTarget(e, sw.dmg * dt * 2.6, { melee: true }); });
      if (sw.life <= 0) saws.splice(i, 1);
    }

    if (player.dronesT > 0) {
      player.dronesT -= dt;
      if (Math.random() < 9 * dt && (ND.enemies.length || ND.bosses.length)) {
        const tgt = ND.bosses[0] || ND.enemies[0], d = delta(player.x, player.y, tgt.x, tgt.y);
        if (d.dist < 380 * scale) {
          hurtTarget(tgt, 1.65 * getDmgMult(), { zap: true });
          beams.push({ x: player.x, y: player.y, tx: tgt.x, ty: tgt.y, w: 2.5 * scale, col: '#c77dff', jag: true, life: 0.11 });
        }
      }
      if (player.dronesT <= 0) player.sklCd = 13.0 * getCdMult();
    }
    if (player.flameT > 0 && Math.random() < 24 * dt) {
      const a = player.ang + (Math.random() - 0.5) * 0.44;
      ND.pBullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 430 * scale, vy: Math.sin(a) * 430 * scale, r: 7 * scale, dmg: 1.05 * getDmgMult(), col: '#ff5400', pierce: 2, life: 0.38 });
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

    if (ND.mode === 'RAID') {
      player.y -= 74 * dt; arena.raidDist += 74 * dt;
      player.x = Math.max(arena.x1 + 24, Math.min(arena.x2 - 24, player.x + player.vx * dt)); player.y += player.vy * dt;
      cam.x = (arena.x1 + arena.x2) / 2; cam.y = player.y - vh * 0.16;
      if (arena.raidDist >= arena.nextGate && !arena.bossSpawned) { arena.nextGate += 540; const gapX = arena.x1 + 90 + Math.random() * (arena.x2 - arena.x1 - 180); barriers.push({ y: player.y - vh * 0.7, gx1: gapX - 55, gx2: gapX + 55 }); }
      if (arena.raidDist > 2600 && !arena.bossSpawned) { arena.bossSpawned = true; spawnBoss('OVERLORD', true); }
    } else if (ND.mode === 'RESCUE') {
      player.x = Math.max(arena.x1 + 22, Math.min(arena.x2 - 22, player.x + player.vx * dt)); player.y = Math.max(arena.y1 + 22, Math.min(arena.y2 - 22, player.y + player.vy * dt));
      cam.x = (arena.x1 + arena.x2) / 2; cam.y = (arena.y1 + arena.y2) / 2;
    } else { player.x = wrap(player.x + player.vx * dt, ww); player.y = wrap(player.y + player.vy * dt, wh); cam.x = player.x; cam.y = player.y; }

    barriers.forEach(br => { if (Math.abs(player.y - br.y) < player.r + 6 && (player.x < br.gx1 || player.x > br.gx2)) hurtPlayer(1); });
    if (player.id !== 'REAPER' && !aStick.on && mouse.active) { const ps = toScr(player.x, player.y); player.ang = Math.atan2(mouse.y - ps.y, mouse.x - ps.x); }
    if (aStick.on || mouse.down || keys[kb.fire]) firePrimary();

    if (player.id === 'REAPER' && (player.lungeT > 0 || player.spinT > 0)) {
      const uDmg = ND.runUpg.dmg || 0, uShd = ND.runUpg.shield || 0;
      const reach = (player.r + 24) * (1 + uShd * 0.20) * scale, full = player.spinT > 0, span = 1.05 + uShd * 0.16;
      for (let i = ND.eBullets.length - 1; i >= 0; i--) {
        const b = ND.eBullets[i], d = delta(player.x, player.y, b.x, b.y);
        if (d.dist <= reach && (full || Math.abs(angDiff(player.ang, Math.atan2(d.dy, d.dx))) < span)) ND.eBullets.splice(i, 1);
      }
      [...ND.enemies, ...ND.bosses].forEach(e => {
        if (delta(player.x, player.y, e.x, e.y).dist <= reach + e.r) {
          if (full) hurtTarget(e, 14 * (1 + uDmg * 0.24) * getDmgMult() * dt, { melee: true });
          else if (!player.hitSet.has(e)) { player.hitSet.add(e); hurtTarget(e, 6.0 * (1 + uDmg * 0.24) * getDmgMult(), { melee: true }); }
        }
      });
    }
    if (player.c4) {
      if (player.c4.stuck && player.c4.stuck.hp > 0) { player.c4.x = player.c4.stuck.x; player.c4.y = player.c4.stuck.y; }
      else { player.c4.x += player.c4.vx * dt; player.c4.y += player.c4.vy * dt; player.c4.vx *= 0.92; player.c4.vy *= 0.92; const hit = [...ND.bosses, ...ND.enemies].find(e => delta(player.c4.x, player.c4.y, e.x, e.y).dist <= e.r + 14); if (hit) player.c4.stuck = hit; }
    }

    for (let i = beacons.length - 1; i >= 0; i--) { beacons[i].t -= dt; if (beacons[i].t <= 0) { spawnEnemy(beacons[i].type, beacons[i].x, beacons[i].y); beacons.splice(i, 1); } }
    if (ND.mode === 'RESCUE' && beacons.length === 0 && ND.enemies.length === 0 && ND.bosses.length === 0 && arena.gWave < 4) { arena.gWave++; queueGauntletWave(arena.gWave); }
    if (ND.mode !== 'RESCUE') {
      const diffM = [1, 0.75, 1.0, 1.30][meta.diff] || 1, lateM = bossCount >= 1 ? 1.5 : 1.0, bThrot = ND.bosses.length > 0 ? 0.28 : 1.0;
      if (ND.enemies.length < (ND.bosses.length ? 6 : 20) && Math.random() < dt * diffM * lateM * bThrot * 0.94) spawnEnemy();
    }

    for (let i = ND.pBullets.length - 1; i >= 0; i--) {
      const b = ND.pBullets[i];
      if (b.seek) {
        let tgt = null, best = 380 * scale;
        [...ND.bosses, ...ND.enemies].forEach(e => { const d = delta(b.x, b.y, e.x, e.y); if (d.dist < best) { best = d.dist; tgt = d; } });
        if (tgt) { const cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy), na = cur + Math.max(-6.2 * dt, Math.min(6.2 * dt, angDiff(cur, Math.atan2(tgt.dy, tgt.dx)))); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
      }
      b.x = ND.mode === 'PATROL' ? wrap(b.x + b.vx * dt, ww) : b.x + b.vx * dt; b.y = ND.mode === 'PATROL' ? wrap(b.y + b.vy * dt, wh) : b.y + b.vy * dt; b.life -= dt;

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
        if (b.cluster) {
          for (let k = 0; k < b.cluster; k++) {
            const ca = (k / b.cluster) * Math.PI * 2;
            ND.pBullets.push({ x: b.x, y: b.y, vx: Math.cos(ca) * 260 * scale, vy: Math.sin(ca) * 260 * scale, r: 5 * scale, dmg: b.dmg * 0.55, col: '#ff5400', exp: 62 * scale, life: 0.45 });
          }
        }
        if (b.napalm) pools.push({ x: b.x, y: b.y, r: 58 * scale, dmg: b.dmg * 0.55, life: 3.0, max: 3.0 });
        if (b.shrapMod) {
          for (let k = 0; k < 5; k++) {
            const sa = (k / 5) * Math.PI * 2 + Math.random() * 0.4;
            ND.pBullets.push({ x: b.x, y: b.y, vx: Math.cos(sa) * 320 * scale, vy: Math.sin(sa) * 320 * scale, r: 3.5 * scale, dmg: b.dmg * 0.35, col: '#ffbe0b', life: 0.28 });
          }
        }
      };

      if (b.life <= 0) { spawnImpact(); ND.pBullets.splice(i, 1); continue; }
      const hit = [...ND.bosses, ...ND.enemies].find(e => (!e.dying || e.dying <= 0) && (!b.hitIds || !b.hitIds.has(e)) && delta(b.x, b.y, e.x, e.y).dist <= b.r + e.r);
      if (hit) {
        let impDmg = b.dmg;
        if (b.thermo && (hit.isBoss || hit.type === 'RAVAGER')) impDmg *= 1.35;
        if ((b.knock || b.thermo) && !hit.isBoss) { const ka = Math.atan2(b.vy, b.vx); hit.x += Math.cos(ka) * 22; hit.y += Math.sin(ka) * 22; }
        hurtTarget(hit, impDmg, { bx: b.x, by: b.y, zap: b.zap, exp: !!b.exp });
        spawnImpact();
        if (b.chainMod) triggerChainLightning(hit, b.dmg, 3, 185 * scale);
        if (b.pierce > 0 && !b.nukeProj && !b.cluster) { b.pierce--; if (!b.hitIds) b.hitIds = new Set(); b.hitIds.add(hit); } else ND.pBullets.splice(i, 1);
      }
    }

    for (let i = mines.length - 1; i >= 0; i--) { const m = mines[i]; m.life -= dt; if (m.life <= 0 || [...ND.enemies, ...ND.bosses].some(e => delta(m.x, m.y, e.x, e.y).dist <= e.r + 24)) { explodeArea(m.x, m.y, 115 * scale, m.dmg, false); mines.splice(i, 1); } }
    for (let i = pools.length - 1; i >= 0; i--) { pools[i].life -= dt; [...ND.enemies, ...ND.bosses].forEach(e => { if (delta(pools[i].x, pools[i].y, e.x, e.y).dist <= pools[i].r + e.r) hurtTarget(e, pools[i].dmg * dt * 2.4, {}); }); if (pools[i].life <= 0) pools.splice(i, 1); }
    for (let i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }

    for (let i = ND.enemies.length - 1; i >= 0; i--) {
      const e = ND.enemies[i]; if (e.stun > 0) { e.stun -= dt; continue; }
      const d = delta(e.x, e.y, player.x, player.y), ta = Math.atan2(d.dy, d.dx);
      if (e.type === 'ROCK') e.ang += e.rot * dt; else if (e.type === 'AEGIS') e.ang += Math.max(-1.5 * dt, Math.min(1.5 * dt, angDiff(e.ang, ta))); else if (e.type !== 'BEAMC' || e.beamT <= 0) e.ang = ta;
      if (e.type !== 'ROCK' && e.type !== 'TURRET') { const dir = (e.type === 'SNIPER' && d.dist < 320 * scale) ? ta + Math.PI : ta; e.vx = Math.cos(dir) * e.spd; e.vy = Math.sin(dir) * e.spd; }
      e.x = ND.mode === 'PATROL' ? wrap(e.x + e.vx * dt, ww) : e.x + e.vx * dt; e.y = ND.mode === 'PATROL' ? wrap(e.y + e.vy * dt, wh) : e.y + e.vy * dt;

      if (e.type === 'SNIPER') {
        if (e.lockT > 0) { e.lockT -= dt; const ld = delta(e.x, e.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35); e.snipeAng = Math.atan2(ld.dy, ld.dx); if (e.lockT <= 0) ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(e.snipeAng) * 640 * scale, vy: Math.sin(e.snipeAng) * 640 * scale, r: 4.5, dmg: 1, col: '#00f3ff', life: 2.3 }); }
        else { e.cd -= dt; if (e.cd <= 0 && d.dist < 680 * scale) { e.lockT = 1.45; e.cd = 2.8; } }
      } else if (e.type === 'BEAMC') {
        if (e.beamT > 0) { e.beamT -= dt; e.ang += 0.72 * dt; const along = d.dx * Math.cos(e.ang) + d.dy * Math.sin(e.ang), perp = Math.abs(-d.dx * Math.sin(e.ang) + d.dy * Math.cos(e.ang)); if (along > 0 && along < 400 * scale && perp < player.r + 8) hurtPlayer(1); }
        else { e.cd -= dt; if (e.cd <= 0 && d.dist < 460 * scale) { e.beamT = 1.5; e.ang = ta - 0.5; e.cd = 3.4; } }
      } else if (e.type !== 'ROCK' && e.type !== 'KAMI') {
        e.cd -= dt;
        if (e.cd <= 0 && d.dist < 600 * scale) {
          if (e.type === 'GATLING' || e.type === 'RAVAGER') { e.cd = e.sub++ < (e.type === 'RAVAGER' ? 10 : 5) ? 0.09 : (e.sub = 0, 2.3); ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 360 * scale, vy: Math.sin(ta) * 360 * scale, r: 4, dmg: 1, col: '#ffbe0b', life: 2.4 }); }
          else if (e.type === 'SEEKER') { e.cd = 2.6; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 225 * scale, vy: Math.sin(ta) * 225 * scale, r: 5.5, dmg: 1, col: '#c77dff', seek: true, life: 3.8 }); }
          else if (e.type === 'SENTINEL') { e.cd = 3.0; for (let k = 0; k < 10; k++) { const a = gTime + k * 0.628; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 220 * scale, vy: Math.sin(a) * 220 * scale, r: 4.5, dmg: 1, col: '#00f3ff', life: 1.3 }); } }
          else if (e.type === 'MORTAR') { e.cd = 2.7; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 210 * scale, vy: Math.sin(ta) * 210 * scale, r: 8, dmg: 2, col: '#ff5400', bomb: 66 * scale, life: 2.0 }); }
          else { e.cd = 1.65; ND.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(ta) * 310 * scale, vy: Math.sin(ta) * 310 * scale, r: 4, dmg: 1, col: '#ff007f', life: 2.6 }); }
        }
      }
      if (d.dist <= e.r + player.r - 2) { if (e.type === 'KAMI') killEntity(e); hurtPlayer(1); }
    }

    for (let i = ND.bosses.length - 1; i >= 0; i--) {
      const b = ND.bosses[i];
      if (b.dying > 0) {
        b.dying -= dt; if (Math.random() < 16 * dt) ND.spawnHullBreakup(b.x + (Math.random() - 0.5) * 70, b.y + (Math.random() - 0.5) * 70, null, b.col, false);
        if (b.dying <= 0) {
          ND.bosses.splice(i, 1); bossCount++;
          const isPatrolKind = BOSS_DEFS.some(d => d.kind === b.kind);
          if (b.kind === 'LEVIATHAN' || (isPatrolKind && bossCount >= 4)) meta.boss4Cleared = true;
          if (!meta.bossKinds.includes(b.kind) && !b.isStory && isPatrolKind) { meta.bossKinds.push(b.kind); if (meta.bossKinds.length >= 6) ND.unlockMedal('m_boss6'); }
          meta[b.relic] = (meta[b.relic] || 0) + 1; ND.save(); killEntity(b);
          if (ND.mode === 'RESCUE' && b.isStory) { meta.captured = null; meta.rescueDone = true; meta.raidUnlocked = true; ND.save(); ND.unlockMedal('m_resc'); setTimeout(() => finishRun(true), 1200); }
          else if (ND.mode === 'RAID' && b.isStory) { meta.raidDone = true; meta.siege += 2; ND.save(); ND.unlockMedal('m_raid'); setTimeout(() => finishRun(true), 1200); }
          else if (ND.mode === 'PATROL' && (b.kind === 'LEVIATHAN' || (isPatrolKind && bossCount >= 4)) && !meta.abductionDone && ND.bosses.length === 0) startAbduction();
        }
        continue;
      }
      if (b.stun > 0) { b.stun -= dt; continue; }
      const d = delta(b.x, b.y, player.x, player.y), ta = Math.atan2(d.dy, d.dx); b.ang = ta;
      if (b.ramT > 0) b.ramT -= dt; else { const orbit = d.dist > 260 * scale ? ta : ta + 1.25; b.vx += (Math.cos(orbit) * 150 * scale - b.vx) * 2 * dt; b.vy += (Math.sin(orbit) * 150 * scale - b.vy) * 2 * dt; }
      b.x = ND.mode === 'PATROL' ? wrap(b.x + b.vx * dt, ww) : Math.max(arena.x1 + 45, Math.min(arena.x2 - 45, b.x + b.vx * dt));
      b.y = ND.mode === 'PATROL' ? wrap(b.y + b.vy * dt, wh) : (ND.mode === 'RESCUE' ? Math.max(arena.y1 + 45, Math.min(arena.y2 - 45, b.y + b.vy * dt)) : b.y + b.vy * dt);

      b.moveCd -= dt;
      if (b.moveCd <= 0) {
        if (b.kind === 'GOLIATH') {
          b.moveCd = 3.4; b.ramT = 0.75; const ld = delta(b.x, b.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35), ra = Math.atan2(ld.dy, ld.dx);
          b.vx = Math.cos(ra) * 570 * scale; b.vy = Math.sin(ra) * 570 * scale;
          for (let k = 0; k < 10; k++) { const a = k * 0.628; ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 270 * scale, vy: Math.sin(a) * 270 * scale, r: 6, dmg: 2, col: '#ff5400', life: 2.8 }); }
        } else if (b.kind === 'SOVEREIGN') {
          b.moveCd = 3.2; b.vx = Math.cos(ta + 1.57) * 470 * scale; b.vy = Math.sin(ta + 1.57) * 470 * scale; b.ramT = 0.45;
          for (let k = 0; k < 6; k++) { const a = ta + (k - 2.5) * 0.25; ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 250 * scale, vy: Math.sin(a) * 250 * scale, r: 6, dmg: 2, col: '#00f3ff', seek: true, life: 3.6 }); }
        } else if (b.kind === 'OBSIDIAN') {
          b.moveCd = 3.6; b.beamT = 1.45; b.beamAng = ta;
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
          } else {
            b.moveCd = 3.5; b.beamT = 1.45; b.beamAng = ta;
          }
        } else if (b.kind === 'LEVIATHAN') {
          b.lungeLeft = b.lungeLeft > 0 ? b.lungeLeft - 1 : 2; b.moveCd = b.lungeLeft > 0 ? 0.65 : 2.8; b.ramT = 0.42;
          b.vx = Math.cos(ta) * 540 * scale; b.vy = Math.sin(ta) * 540 * scale;
          ND.eBullets.push({ x: b.x, y: b.y, vx: 0, vy: 0, r: 9, dmg: 2, col: '#ff007f', bomb: 75 * scale, life: 2.2 });
        } else if (b.kind === 'TESLA_CORE') {
          b.moveCd = 4.0; b.beamT = 2.0; b.beamAng = ta - 0.9; ND.parts.push({ kind: 'RING', x: b.x, y: b.y, r: 16, maxR: 220 * scale, col: '#c77dff', life: 0.4, max: 0.4 });
          if (d.dist <= 220 * scale) hurtPlayer(2);
          b.nodes = [0, 1, 2].map(n => ({ x: player.x + Math.cos(n * 2.09) * 110 * scale, y: player.y + Math.sin(n * 2.09) * 110 * scale, t: 2.2 }));
        } else {
          const ld = delta(b.x, b.y, player.x + player.vx * 0.35, player.y + player.vy * 0.35), la = Math.atan2(ld.dy, ld.dx); b.moveCd = 3.2;
          for (let s = -1; s <= 1; s++) ND.eBullets.push({ x: b.x, y: b.y, vx: Math.cos(la + s * 0.24) * 285 * scale, vy: Math.sin(la + s * 0.24) * 285 * scale, r: 10, dmg: 2, col: '#ff5400', bomb: 85 * scale, shrap: true, life: 1.9 });
          if (ND.enemies.length < 6) spawnEnemy('SCOUT', b.x + 50, b.y);
        }
      }
      if (b.snipeLockT > 0) {
        b.snipeLockT -= dt;
        const px = -Math.sin(b.ang), py = Math.cos(b.ang);
        const lx = b.x - px * 30 * scale, ly = b.y - py * 30 * scale;
        const rx = b.x + px * 30 * scale, ry = b.y + py * 30 * scale;
        const tx = player.x + player.vx * 0.28, ty = player.y + player.vy * 0.28;
        const dl = delta(lx, ly, tx, ty), dr = delta(rx, ry, tx, ty);
        b.snipeL = Math.atan2(dl.dy, dl.dx);
        b.snipeR = Math.atan2(dr.dy, dr.dx);
        if (b.snipeLockT <= 0) {
          b.snipeLockT = 0;
          ND.eBullets.push(
            { x: lx, y: ly, vx: Math.cos(b.snipeL) * 660 * scale, vy: Math.sin(b.snipeL) * 660 * scale, r: 5, dmg: 2, col: '#00f3ff', life: 2.3 },
            { x: rx, y: ry, vx: Math.cos(b.snipeR) * 660 * scale, vy: Math.sin(b.snipeR) * 660 * scale, r: 5, dmg: 2, col: '#ff007f', life: 2.3 }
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
      eb.x = ND.mode === 'PATROL' ? wrap(eb.x + eb.vx * dt, ww) : eb.x + eb.vx * dt; eb.y = ND.mode === 'PATROL' ? wrap(eb.y + eb.vy * dt, wh) : eb.y + eb.vy * dt; eb.life -= dt;
      if (eb.life <= 0) {
        if (eb.bomb) {
          ND.parts.push({ kind: 'RING', x: eb.x, y: eb.y, r: 8, maxR: eb.bomb, col: '#ff5400', life: 0.28, max: 0.28 });
          if (delta(eb.x, eb.y, player.x, player.y).dist <= eb.bomb + player.r) hurtPlayer(2);
          if (eb.shrap) for (let k = 0; k < 6; k++) { const a = k * 1.047; ND.eBullets.push({ x: eb.x, y: eb.y, vx: Math.cos(a) * 230 * scale, vy: Math.sin(a) * 230 * scale, r: 4, dmg: 2, col: '#ffbe0b', life: 1.1 }); }
        }
        ND.eBullets.splice(i, 1); continue;
      }
      if (delta(eb.x, eb.y, player.x, player.y).dist <= eb.r + player.r - 2) { ND.eBullets.splice(i, 1); hurtPlayer(eb.dmg || 1); }
    }

    const magR = 155 * (1 + (meta.ships[player.id].mag || 0) * 0.25) * scale;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i]; p.life -= dt; const d = delta(p.x, p.y, player.x, player.y);
      if (d.dist < magR && d.dist > 1) { p.x += d.dx / d.dist * 260 * dt; p.y += d.dy / d.dist * 260 * dt; }
      if (d.dist <= player.r + 16) {
        sfx.power(); if (p.k === 'HP') player.hp = Math.min(player.maxHp, player.hp + 2); else if (p.k === 'SHIELD') player.shields = 3; else { player.pow = p.k; player.powT = 11.0; }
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
      ctx.drawImage(SPR.PLANET, vw * 0.08, vh * 0.24);
      ctx.drawImage(SPR.ROCKS[0], vw * 0.70, vh * 0.22 + Math.sin(gTime * 1.3) * 5);
      ctx.drawImage(SPR.ROCKS[1], vw * 0.07, vh * 0.54 + Math.cos(gTime * 1.1) * 5);
      ctx.drawImage(SPR.SAT, vw * 0.72, vh * 0.47 + Math.sin(gTime * 1.7) * 4);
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

    if (ND.mode === 'RESCUE' || ND.mode === 'RAID') {
      const p1 = toScr(arena.x1, ND.mode === 'RESCUE' ? arena.y1 : cam.y - vh), p2 = toScr(arena.x2, ND.mode === 'RESCUE' ? arena.y2 : cam.y + vh);
      if (ND.mode === 'RESCUE') {
        drawLaserSpan(p1.x, p1.y, p2.x, p1.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
        drawLaserSpan(p2.x, p1.y, p2.x, p2.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
        drawLaserSpan(p2.x, p2.y, p1.x, p2.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
        drawLaserSpan(p1.x, p2.y, p1.x, p1.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
        [[p1.x, p1.y], [p2.x, p1.y], [p1.x, p2.y], [p2.x, p2.y]].forEach(([cx, cy]) => drawPylon(cx, cy, '#ff007f', '#ffffff'));

        const cg = toScr((arena.x1 + arena.x2) / 2, arena.y1 + 40), cs = SPR[meta.captured || 'VIPER'];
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
      } else {
        drawLaserSpan(p1.x, p1.y, p1.x, p2.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
        drawLaserSpan(p2.x, p1.y, p2.x, p2.y, 'rgba(255,0,127,0.32)', '#ff007f', '#ffe4e6');
      }
      barriers.forEach(br => {
        const l1 = toScr(arena.x1, br.y), l2 = toScr(br.gx1, br.y), r1 = toScr(br.gx2, br.y), r2 = toScr(arena.x2, br.y);
        drawLaserSpan(l1.x, l1.y, l2.x, l2.y, 'rgba(255,190,11,0.34)', '#ffbe0b', '#fef9c3');
        drawLaserSpan(r1.x, r1.y, r2.x, r2.y, 'rgba(255,190,11,0.34)', '#ffbe0b', '#fef9c3');
        drawPylon(l1.x, l1.y, '#ffbe0b', '#ffffff', 7.5 * scale);
        drawPylon(l2.x, l2.y, '#ffbe0b', '#ffffff', 7.5 * scale);
        drawPylon(r1.x, r1.y, '#ffbe0b', '#ffffff', 7.5 * scale);
        drawPylon(r2.x, r2.y, '#ffbe0b', '#ffffff', 7.5 * scale);
      });
    }

    beacons.forEach(b => { const s = toScr(b.x, b.y); ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(4, 32 * (b.t / b.max)), 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#ffbe0b'; ctx.font = 'bold 10px Orbitron'; ctx.fillText('! SPAWN', s.x - 25, s.y - 15); });
    pools.forEach(p => { const s = toScr(p.x, p.y), al = Math.max(0.05, (p.life / (p.max || 3.0)) * 0.42); ctx.fillStyle = `rgba(255,84,0,${al.toFixed(2)})`; ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(255,190,11,${al.toFixed(2)})`; ctx.lineWidth = 2; ctx.stroke(); });

    mines.forEach((m, idx) => {
      const s = toScr(m.x, m.y);
      const nearEnemy = [...ND.enemies, ...ND.bosses].some(e => e.hp > 0 && delta(m.x, m.y, e.x, e.y).dist <= 110 * scale);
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

    if (player && player.c4) { const s = toScr(player.c4.x, player.c4.y); ctx.fillStyle = '#00f59b'; ctx.fillRect(s.x - 7, s.y - 7, 14, 14); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(s.x - 9, s.y - 9, 18, 18); }
    pickups.forEach(p => { const s = toScr(p.x, p.y); ctx.fillStyle = p.k === 'HP' ? '#00f59b' : (p.k === 'SHIELD' ? '#00f3ff' : '#ffbe0b'); ctx.fillRect(s.x - 9, s.y - 9, 18, 18); ctx.fillStyle = '#050711'; ctx.font = 'bold 10px Orbitron'; ctx.fillText(p.k.slice(0, 2), s.x - 7, s.y + 4); });

    ND.enemies.forEach(e => {
      const s = toScr(e.x, e.y); if (s.x < -90 || s.x > vw + 90 || s.y < -90 || s.y > vh + 90) return;
      if (e.type === 'SNIPER' && e.lockT > 0) { ctx.strokeStyle = 'rgba(0,243,255,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(e.snipeAng) * 550, s.y + Math.sin(e.snipeAng) * 550); ctx.stroke(); }
      if (e.type === 'BEAMC' && e.beamT > 0) { ctx.strokeStyle = '#ff007f'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(e.ang) * 400 * scale, s.y + Math.sin(e.ang) * 400 * scale); ctx.stroke(); }
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(e.ang + Math.PI / 2); if (e.spr) ctx.drawImage(e.spr, -e.spr.width / 2, -e.spr.height / 2);
      if (e.sh > 0) { ctx.rotate(-Math.PI / 2); ctx.strokeStyle = '#00f3ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, e.r + 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke(); }
      ctx.restore();
      if (meta.set.hpBars && e.type !== 'ROCK' && e.hp < e.maxHp) { ctx.fillStyle = '#1e293b'; ctx.fillRect(s.x - 15, s.y - e.r - 9, 30, 4); ctx.fillStyle = e.col; ctx.fillRect(s.x - 15, s.y - e.r - 9, 30 * (e.hp / e.maxHp), 4); }
    });

    ND.bosses.forEach(b => {
      const s = toScr(b.x, b.y);
      if (b.snipeLockT > 0) {
        const px = -Math.sin(b.ang), py = Math.cos(b.ang);
        const ls = toScr(b.x - px * 30 * scale, b.y - py * 30 * scale);
        const rs = toScr(b.x + px * 30 * scale, b.y + py * 30 * scale);
        const flash = b.snipeLockT < 0.3 && Math.floor(b.snipeLockT * 24) % 2 === 0;
        const sightLen = 640 * scale;
        [[ls, b.snipeL, '#00f3ff', 'rgba(0,243,255,0.32)'], [rs, b.snipeR, '#ff007f', 'rgba(255,0,127,0.32)']].forEach(([ms, sa, mainCol, glowCol]) => {
          ctx.strokeStyle = glowCol; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(ms.x, ms.y); ctx.lineTo(ms.x + Math.cos(sa) * sightLen, ms.y + Math.sin(sa) * sightLen); ctx.stroke();
          ctx.strokeStyle = flash ? '#ffffff' : mainCol; ctx.lineWidth = 1.9;
          ctx.beginPath(); ctx.moveTo(ms.x, ms.y); ctx.lineTo(ms.x + Math.cos(sa) * sightLen, ms.y + Math.sin(sa) * sightLen); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ms.x, ms.y, 3.5 * scale, 0, Math.PI * 2); ctx.fill();
        });
      }
      if (b.beamT > 0) {
        ctx.strokeStyle = b.kind === 'TESLA_CORE' ? '#c77dff' : (b.kind === 'WARDEN' ? '#ff007f' : '#ffbe0b'); ctx.lineWidth = 8;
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

    ND.pBullets.forEach(b => {
      const s = toScr(b.x, b.y);
      if (b.seek || b.nukeProj) {
        drawWarhead(s.x, s.y, b.vx, b.vy, b.col, !!(b.nukeProj || b.r >= 9 * scale));
      } else if (b.crescent) {
        const ba = Math.atan2(b.vy, b.vx); ctx.strokeStyle = b.col; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(s.x, s.y, b.r, ba - 1.0, ba + 1.0); ctx.stroke();
      } else { ctx.fillStyle = b.col; ctx.fillRect(s.x - b.r, s.y - b.r, b.r * 2, b.r * 2); }
    });
    ND.eBullets.forEach(eb => {
      const s = toScr(eb.x, eb.y);
      if (eb.seek) {
        drawWarhead(s.x, s.y, eb.vx, eb.vy, eb.col, eb.r >= 9 * scale);
      } else {
        ctx.fillStyle = eb.col; ctx.beginPath(); ctx.arc(s.x, s.y, eb.r, 0, Math.PI * 2); ctx.fill();
      }
    });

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

    ND.parts.forEach(p => { const s = toScr(p.x, p.y); ctx.globalAlpha = Math.max(0, p.life / p.max); if (p.kind === 'RING') { ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1, p.r), 0, Math.PI * 2); ctx.stroke(); } else { ctx.fillStyle = p.col; ctx.fillRect(s.x - p.sz / 2, s.y - p.sz / 2, p.sz, p.sz); } });
    ctx.globalAlpha = 1; ctx.restore();
  }

  Object.assign(ND, {
    giveShards, startGame, spawnEnemy, spawnBoss, startAbduction, finishRun,
    useDash, useLight, useHeavy, firePrimary
  });

  const startLoop = () => {
    window.scrollTo(0, 0);
    resize();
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
