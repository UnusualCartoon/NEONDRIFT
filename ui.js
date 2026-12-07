// NEON DRIFT v6.6.0 — Save System, ND7 Save Codes, Menu SFX, Music Controls, HUD & Modal UI (ui.js)
(() => {
  const ND = window.ND = window.ND || {};
  ND.rebindKey = null;
  ND.curEngId = 'VIPER';
  ND.dbg = ND.dbg || { god: false, zeroCd: false, superDps: false };

  // Detect Cross-Origin Iframe (Google Sites Embed) & Lock Dynamic Viewport Height
  try {
    if (window.self !== window.top) document.body.classList.add('in-iframe');
  } catch (e) {
    document.body.classList.add('in-iframe');
  }

  function syncViewportLock() {
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (h > 0) document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
  }
  syncViewportLock();
  window.addEventListener('resize', syncViewportLock);
  window.addEventListener('orientationchange', syncViewportLock);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', syncViewportLock);

  function syncMusicVol() {
    if (ND.music && typeof ND.music.setVol === 'function') {
      ND.music.setVol((ND.meta && ND.meta.set ? (ND.meta.set.mVol ?? 70) : 70) / 100);
    }
  }

  function syncMusicContext() {
    if (!ND.music) return;
    if (typeof ND.music.duck === 'function') ND.music.duck(false);
    if (typeof ND.music.sync === 'function') ND.music.sync(ND.state || 'TITLE', ND.mode || 'PATROL', ND.bosses || []);
    else if (typeof ND.music.setContext === 'function') ND.music.setContext(ND.state || 'TITLE', ND.mode || 'PATROL', ND.bosses || []);
  }

  function unlockAudio() {
    sfx.init();
    if (ND.music && typeof ND.music.unlock === 'function') ND.music.unlock();
  }

  const playUiOpen = () => { if (sfx.uiOpen) sfx.uiOpen(); };
  const playUiBack = () => { if (sfx.uiBack) sfx.uiBack(); };
  const playUiTap = () => { if (sfx.uiTap) sfx.uiTap(); };
  const playUiBuy = () => { if (sfx.uiBuy) sfx.uiBuy(); else sfx.power(); };

  // 1. Persistent Save State & Compact ND7 / Legacy ND6-ND1 FNV-1a Save Codes
  const SAVE_KEY = 'neon_drift_v6_save';
  const SHIP_ORDER = Object.keys(SHIPS);
  const SHAKE_OPTS = ['FULL', 'LOW', 'OFF'];

  function makeDefaultShipMeta(k) {
    const firstLight = SHIPS[k] && SHIPS[k].lights && SHIPS[k].lights[0] ? SHIPS[k].lights[0].id : '';
    return { hull: 0, dmg: 0, spd: 0, cd: 0, mag: 0, hvy: false, lights: firstLight ? [firstLight] : [], eqLight: firstLight };
  }

  const meta = ND.meta = {
    shards: 0, plasma: 0, arc: 0, siege: 0, void: 0,
    unlocked: ['VIPER'], selected: 'VIPER',
    captured: null, abductionDone: false, rescueDone: false, raidUnlocked: false, raidDone: false, boss4Cleared: false,
    diff: 2, highScore: 0, bossKinds: [], medals: [], debugUnlocked: false, _spdRefunded: true,
    ships: {}, set: { vol: 85, mVol: 70, shake: 'FULL', hpBars: true, tScale: 100, keys: { ...DEF_KEYS } }
  };

  function resetMetaDefaults() {
    meta.shards = 0; meta.plasma = 0; meta.arc = 0; meta.siege = 0; meta.void = 0;
    meta.unlocked = ['VIPER']; meta.selected = 'VIPER';
    meta.captured = null; meta.abductionDone = false; meta.rescueDone = false;
    meta.raidUnlocked = false; meta.raidDone = false; meta.boss4Cleared = false;
    meta.diff = 2; meta.highScore = 0; meta.bossKinds = []; meta.medals = []; meta.debugUnlocked = false;
    meta._spdRefunded = true;
    meta.ships = {};
    SHIP_ORDER.forEach(k => { meta.ships[k] = makeDefaultShipMeta(k); });
    meta.set = { vol: 85, mVol: 70, shake: 'FULL', hpBars: true, tScale: 100, keys: { ...DEF_KEYS } };
  }
  resetMetaDefaults();

  function applySaveObject(p) {
    if (!p || typeof p !== 'object') return false;
    const num = (v, def) => (v !== undefined && v !== null && Number.isFinite(+v)) ? Math.max(0, Math.floor(+v)) : def;

    meta.shards = num(p.shards, meta.shards);
    meta.plasma = num(p.plasma ?? p.plasmaCore, meta.plasma);
    meta.arc = num(p.arc ?? p.arcCapacitor, meta.arc);
    meta.siege = num(p.siege ?? p.siegeCore, meta.siege);
    meta.void = num(p.void ?? p.voidSaw, meta.void);
    meta._spdRefunded = !!p._spdRefunded;

    const rawUnl = Array.isArray(p.unlocked) ? p.unlocked : (Array.isArray(p.unlockedShips) ? p.unlockedShips : null);
    if (rawUnl) {
      const valid = [...new Set(rawUnl.filter(k => typeof k === 'string' && SHIPS[k]))];
      if (!valid.includes('VIPER')) valid.unshift('VIPER');
      meta.unlocked = valid;
    } else if (!Array.isArray(meta.unlocked) || !meta.unlocked.includes('VIPER')) {
      meta.unlocked = ['VIPER'];
    }

    const sel = p.selected || p.selectedShip;
    if (typeof sel === 'string' && SHIPS[sel]) meta.selected = sel;
    if (!SHIPS[meta.selected] || !meta.unlocked.includes(meta.selected)) meta.selected = 'VIPER';

    const cap = p.captured !== undefined ? p.captured : p.capturedShip;
    if (cap !== undefined) meta.captured = (typeof cap === 'string' && SHIPS[cap]) ? cap : null;

    if (p.abductionDone !== undefined || p.rescueCompletedOnce !== undefined) {
      meta.abductionDone = !!(p.abductionDone || p.rescueCompletedOnce);
    }
    if (p.rescueDone !== undefined || p.rescueCompletedOnce !== undefined) {
      meta.rescueDone = !!(p.rescueDone || p.rescueCompletedOnce);
    }
    if (p.raidUnlocked !== undefined) meta.raidUnlocked = !!p.raidUnlocked;
    if (p.raidDone !== undefined) meta.raidDone = !!p.raidDone;

    const rawBk = Array.isArray(p.bossKinds) ? p.bossKinds : (Array.isArray(p.defeatedBossKinds) ? p.defeatedBossKinds : null);
    if (rawBk) meta.bossKinds = [...new Set(rawBk.filter(x => typeof x === 'string'))];

    if (p.boss4Cleared !== undefined || meta.bossKinds.includes('LEVIATHAN')) {
      meta.boss4Cleared = !!(p.boss4Cleared || meta.bossKinds.includes('LEVIATHAN'));
    }

    if ([1, 2, 3].includes(+p.diff)) meta.diff = +p.diff;
    meta.highScore = num(p.highScore, meta.highScore);

    if (p.debugUnlocked !== undefined || p.debug !== undefined) {
      meta.debugUnlocked = !!(p.debugUnlocked || p.debug);
    }

    const rawMed = Array.isArray(p.medals) ? p.medals : (Array.isArray(p.unlockedAchievements) ? p.unlockedAchievements : null);
    if (rawMed) meta.medals = [...new Set(rawMed.filter(x => typeof x === 'string'))];

    let didSpdRefund = false;
    SHIP_ORDER.forEach(id => {
      const base = makeDefaultShipMeta(id);
      const cur = meta.ships[id] || base;
      const ps = (p.ships && typeof p.ships[id] === 'object' && p.ships[id]) ? p.ships[id] : null;
      const merged = ps ? { ...base, ...cur, ...ps } : { ...base, ...cur };
      if (ps && +ps.spd > 0 && !p._spdRefunded) {
        const refund = [0, 55, 165, 355][Math.min(3, Math.floor(+ps.spd))] || 0;
        meta.shards += refund;
        merged.spd = 0;
        didSpdRefund = true;
      } else {
        merged.spd = 0;
      }
      merged.hull = num(merged.hull, 0);
      merged.dmg = num(merged.dmg, 0);
      merged.cd = num(merged.cd, 0);
      merged.mag = num(merged.mag, 0);
      merged.hvy = !!merged.hvy;
      const validIds = SHIPS[id].lights.map(l => l.id);
      const defLight = validIds[0];
      const lArr = Array.isArray(merged.lights) ? merged.lights.filter(x => validIds.includes(x)) : [];
      if (defLight && !lArr.includes(defLight)) lArr.unshift(defLight);
      merged.lights = [...new Set(lArr)];
      if (!merged.lights.includes(merged.eqLight)) merged.eqLight = defLight;
      meta.ships[id] = merged;
    });
    if (didSpdRefund || p._spdRefunded === undefined) meta._spdRefunded = true;

    const psSet = (p.set && typeof p.set === 'object') ? p.set : ((p.settings && typeof p.settings === 'object') ? p.settings : null);
    if (psSet) {
      const vol = Number.isFinite(+psSet.vol) ? Math.min(100, Math.max(0, Math.round(+psSet.vol))) : meta.set.vol;
      const mVol = Number.isFinite(+psSet.mVol) ? Math.min(100, Math.max(0, Math.round(+psSet.mVol))) : (meta.set.mVol ?? 70);
      const tScale = Number.isFinite(+psSet.tScale) ? Math.min(145, Math.max(75, Math.round(+psSet.tScale))) : meta.set.tScale;
      const shake = SHAKE_OPTS.includes(psSet.shake) ? psSet.shake : meta.set.shake;
      const hpBars = psSet.hpBars !== undefined ? !!psSet.hpBars : meta.set.hpBars;
      const keys = { ...DEF_KEYS, ...(meta.set.keys || {}), ...((psSet.keys && typeof psSet.keys === 'object') ? psSet.keys : {}) };
      meta.set = { ...meta.set, ...psSet, vol, mVol, tScale, shake, hpBars, keys };
    } else {
      meta.set.mVol = meta.set.mVol ?? 70;
      meta.set.keys = { ...DEF_KEYS, ...(meta.set.keys || {}) };
    }

    sfx.vol = (meta.set.vol ?? 85) / 100;
    syncMusicVol();
    return didSpdRefund;
  }

  function fnv1aHex(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function toB64Url(str) {
    return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeBase64Json(b64) {
    let clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4) clean += '=';
    try {
      return JSON.parse(decodeURIComponent(escape(atob(clean))));
    } catch (e) {
      return JSON.parse(atob(clean));
    }
  }

  function packND7Array() {
    let unlMask = 0;
    SHIP_ORDER.forEach((k, i) => { if (meta.unlocked.includes(k)) unlMask |= (1 << i); });
    const selIdx = Math.max(0, SHIP_ORDER.indexOf(meta.selected));
    const capIdx = meta.captured ? SHIP_ORDER.indexOf(meta.captured) : -1;
    const flagsMask =
      (meta.abductionDone ? 1 : 0) |
      (meta.rescueDone ? 2 : 0) |
      (meta.raidUnlocked ? 4 : 0) |
      (meta.raidDone ? 8 : 0) |
      (meta.boss4Cleared ? 16 : 0) |
      (meta.debugUnlocked ? 32 : 0) |
      (meta.set.hpBars !== false ? 64 : 0);

    let bossMask = 0;
    (window.BOSS_DEFS || []).forEach((b, i) => { if (meta.bossKinds.includes(b.kind)) bossMask |= (1 << i); });

    let medalMask = 0;
    (window.MEDALS || []).forEach((m, i) => { if (meta.medals.includes(m.id)) medalMask |= (1 << i); });

    const shipsPacked = SHIP_ORDER.map(k => {
      const su = meta.ships[k] || makeDefaultShipMeta(k);
      const lDefs = SHIPS[k].lights || [];
      let lMask = 0;
      lDefs.forEach((l, i) => { if ((su.lights || []).includes(l.id)) lMask |= (1 << i); });
      const eqIdx = Math.max(0, lDefs.findIndex(l => l.id === su.eqLight));
      return [su.hull || 0, su.dmg || 0, su.cd || 0, su.mag || 0, su.hvy ? 1 : 0, lMask, eqIdx];
    });

    const shakeIdx = Math.max(0, SHAKE_OPTS.indexOf(meta.set.shake));
    const setArr = [meta.set.vol ?? 85, meta.set.mVol ?? 70, shakeIdx, meta.set.tScale ?? 100];

    const diffKeys = {};
    let hasKeyDiff = false;
    Object.keys(DEF_KEYS).forEach(act => {
      if (meta.set.keys && meta.set.keys[act] && meta.set.keys[act] !== DEF_KEYS[act]) {
        diffKeys[act] = meta.set.keys[act];
        hasKeyDiff = true;
      }
    });

    return [
      meta.shards || 0, meta.plasma || 0, meta.arc || 0, meta.siege || 0, meta.void || 0,
      unlMask, selIdx, capIdx, flagsMask, meta.diff || 2, meta.highScore || 0,
      bossMask, medalMask, shipsPacked, setArr, hasKeyDiff ? diffKeys : 0
    ];
  }

  function unpackND7Array(arr) {
    if (!Array.isArray(arr) || arr.length < 15) return null;
    const unlMask = +arr[5] || 1;
    const unlocked = SHIP_ORDER.filter((_, i) => (unlMask & (1 << i)) !== 0);
    if (!unlocked.includes('VIPER')) unlocked.unshift('VIPER');

    const selIdx = +arr[6] || 0;
    const capIdx = +arr[7];
    const flags = +arr[8] || 0;
    const bossMask = +arr[11] || 0;
    const medalMask = +arr[12] || 0;

    const bossKinds = [];
    (window.BOSS_DEFS || []).forEach((b, i) => { if (bossMask & (1 << i)) bossKinds.push(b.kind); });

    const medals = [];
    (window.MEDALS || []).forEach((m, i) => { if (medalMask & (1 << i)) medals.push(m.id); });

    const ships = {};
    const spArr = Array.isArray(arr[13]) ? arr[13] : [];
    SHIP_ORDER.forEach((k, idx) => {
      const row = Array.isArray(spArr[idx]) ? spArr[idx] : [];
      const lDefs = SHIPS[k].lights || [];
      const lMask = +row[5] || 1;
      const lights = lDefs.filter((_, li) => (lMask & (1 << li)) !== 0).map(l => l.id);
      if (lDefs[0] && !lights.includes(lDefs[0].id)) lights.unshift(lDefs[0].id);
      const eqLight = (lDefs[+row[6]] && lDefs[+row[6]].id) ? lDefs[+row[6]].id : (lights[0] || '');
      ships[k] = {
        hull: +row[0] || 0, dmg: +row[1] || 0, spd: 0, cd: +row[2] || 0, mag: +row[3] || 0,
        hvy: !!row[4], lights, eqLight
      };
    });

    const st = Array.isArray(arr[14]) ? arr[14] : [85, 70, 0, 100];
    const keys = { ...DEF_KEYS, ...((arr[15] && typeof arr[15] === 'object') ? arr[15] : {}) };

    return {
      shards: +arr[0] || 0, plasma: +arr[1] || 0, arc: +arr[2] || 0, siege: +arr[3] || 0, void: +arr[4] || 0,
      unlocked, selected: SHIP_ORDER[selIdx] || 'VIPER',
      captured: (capIdx >= 0 && SHIP_ORDER[capIdx]) ? SHIP_ORDER[capIdx] : null,
      abductionDone: !!(flags & 1), rescueDone: !!(flags & 2), raidUnlocked: !!(flags & 4),
      raidDone: !!(flags & 8), boss4Cleared: !!(flags & 16), debugUnlocked: !!(flags & 32),
      diff: +arr[9] || 2, highScore: +arr[10] || 0,
      bossKinds, medals, _spdRefunded: true, ships,
      set: {
        vol: st[0] ?? 85, mVol: st[1] ?? 70,
        shake: SHAKE_OPTS[+st[2]] || 'FULL',
        hpBars: !!(flags & 64),
        tScale: st[3] ?? 100,
        keys
      }
    };
  }

  function exportSaveCode() {
    try {
      const json = JSON.stringify(packND7Array());
      const b64url = toB64Url(json);
      return `ND7-${fnv1aHex(b64url)}-${b64url}`;
    } catch (e) { return ''; }
  }

  function importSaveCode(raw) {
    try {
      const trimmed = (raw || '').trim();
      if (!trimmed) return false;
      const parts = trimmed.split('-');
      const prefix = (parts[0] || '').toUpperCase();
      if (!['ND7', 'ND6', 'ND5', 'ND1'].includes(prefix) || parts.length < 2) return false;

      let b64 = '';
      if (prefix === 'ND7') {
        if (parts.length < 3 || !/^[0-9A-Fa-f]{8}$/.test(parts[1])) return false;
        const hash = parts[1].toUpperCase();
        b64 = parts.slice(2).join('-');
        if (fnv1aHex(b64) !== hash) return false;
        const arr = decodeBase64Json(b64);
        const obj = unpackND7Array(arr);
        if (!obj) return false;
        resetMetaDefaults();
        applySaveObject(obj);
      } else {
        if (parts.length >= 3 && /^[0-9A-Fa-f]{8}$/.test(parts[1])) {
          const hash = parts[1].toUpperCase();
          b64 = parts.slice(2).join('-');
          if (fnv1aHex(b64) !== hash) return false;
        } else if (prefix === 'ND1' && parts.length === 2) {
          b64 = parts[1];
        } else {
          return false;
        }
        const parsed = decodeBase64Json(b64);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
        resetMetaDefaults();
        applySaveObject(parsed);
      }

      save();
      applyTouchScale();
      syncTitleUI();
      return true;
    } catch (e) { return false; }
  }

  function loadSave() {
    let loadedFromKey = null;
    let refundedSpd = false;
    try {
      for (const k of [SAVE_KEY, 'neon_drift_v5_save', 'neon_drift_v1_save']) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          resetMetaDefaults();
          refundedSpd = !!applySaveObject(parsed);
          loadedFromKey = k;
          break;
        }
      }
    } catch (e) {}
    if (!SHIPS[meta.selected] || !meta.unlocked.includes(meta.selected)) meta.selected = 'VIPER';
    sfx.vol = (meta.set.vol ?? 85) / 100;
    syncMusicVol();
    if ((loadedFromKey && loadedFromKey !== SAVE_KEY) || refundedSpd) save();
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  function applyTouchScale() {
    const sc = (meta.set.tScale || 100) / 100;
    const stMove = document.getElementById('st-move');
    const tRight = document.getElementById('touch-right');
    if (stMove) stMove.style.transform = `scale(${sc})`;
    if (tRight) tRight.style.transform = `scale(${sc})`;
  }

  function toggleFullscreen() {
    const doc = document, el = doc.documentElement;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      return;
    }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      try {
        const p = req.call(el);
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (window.self !== window.top) window.open(window.location.href, '_blank');
          });
        }
        return;
      } catch (e) {}
    }
    if (window.self !== window.top) window.open(window.location.href, '_blank');
  }

  const reaperPurchasable = () => meta.unlocked.includes('REAPER') || meta.boss4Cleared || ['VIPER', 'TITAN', 'TEMPEST', 'PYRO'].every(s => meta.unlocked.includes(s));

  const canAffordAnyShip = () => Object.values(SHIPS).some(s =>
    !meta.unlocked.includes(s.id) &&
    (!s.secret || reaperPurchasable()) &&
    meta.shards >= s.cost &&
    Object.entries(s.req).every(([rk, rv]) => (meta[rk] || 0) >= rv)
  );
  ND.canAffordAnyShip = canAffordAnyShip;

  let toastTimer = null;
  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
  }

  function unlockMedal(id) {
    if (meta.medals.includes(id)) return;
    const m = (window.MEDALS || []).find(x => x.id === id);
    if (!m) return;
    meta.medals.push(id);
    meta.shards += m.s;
    save();
    sfx.power();
    showToast(`🏆 ${m.n} (+${m.s} ◈)`);
  }

  function tap(el, fn) {
    if (!el) return;
    let last = 0;
    const run = e => {
      const n = Date.now();
      if (n - last < 200) return;
      last = n;
      unlockAudio();
      fn(e);
    };
    el.addEventListener('click', run);
    el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); run(e); }, { passive: false });
  }

  function quickTap(el, fn) {
    if (!el) return;
    let lastTouch = 0;
    el.addEventListener('touchend', e => {
      if (e.cancelable) e.preventDefault();
      lastTouch = Date.now();
      unlockAudio();
      fn(e);
    }, { passive: false });
    el.addEventListener('click', e => {
      if (Date.now() - lastTouch < 450) return;
      unlockAudio();
      fn(e);
    });
  }

  loadSave();
  applyTouchScale();

  // 2. Delegated Modal System & Menus
  const modalRoot = document.getElementById('modal-root');

  function showModal(html) {
    if (ND.state === 'PLAYING') ND.state = 'PAUSED';
    if (ND.music && typeof ND.music.duck === 'function') ND.music.duck(ND.state === 'PAUSED');
    modalRoot.innerHTML = `<div class="modal-bg">${html}</div>`;
    modalRoot.classList.remove('hidden');
  }

  function closeModal() {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
    ND.rebindKey = null;
    if (ND.state === 'PAUSED') {
      ND.state = 'PLAYING';
      ND.lastT = performance.now();
    }
    syncTitleUI();
    syncMusicContext();
  }

  function syncTitleUI() {
    if (meta.captured && meta.selected === meta.captured) meta.selected = meta.unlocked.find(s => s !== meta.captured) || 'VIPER';
    const lbl = document.getElementById('title-ship-label');
    if (lbl && SHIPS[meta.selected]) lbl.textContent = SHIPS[meta.selected].name;
    const devTitle = document.getElementById('btn-dev-title');
    if (devTitle) devTitle.classList.toggle('hidden', !meta.debugUnlocked);
    const dbgTop = document.getElementById('btn-dbg-top');
    if (dbgTop) dbgTop.classList.toggle('hidden', !meta.debugUnlocked);
    syncMusicVol();
    syncMusicContext();
  }
  syncTitleUI();

  // Interactive Title Logo Flash + 5-Tap Party Strobe + Hidden Medal
  let logoTaps = 0, logoTimer = null, logoPartyTimer = null;
  const logoEl = document.getElementById('logo-trigger');
  quickTap(logoEl, () => {
    logoTaps++;
    clearTimeout(logoTimer);
    logoTimer = setTimeout(() => { logoTaps = 0; }, 3500);

    if (sfx.logoBlip) sfx.logoBlip(logoTaps);
    else sfx.power();

    if (!logoEl.classList.contains('logo-party')) {
      logoEl.classList.remove('logo-flash');
      void logoEl.offsetWidth;
      logoEl.classList.add('logo-flash');
    }

    if (logoTaps >= 5) {
      logoTaps = 0;
      clearTimeout(logoTimer);
      logoEl.classList.remove('logo-flash', 'logo-party');
      void logoEl.offsetWidth;
      logoEl.classList.add('logo-party');
      clearTimeout(logoPartyTimer);
      logoPartyTimer = setTimeout(() => logoEl.classList.remove('logo-party'), 3000);
      if (sfx.logoParty) sfx.logoParty();
      unlockMedal('m_logo');
    }
  });

  // WorldBox-Style Version Jiggle + 7-Tap Debug Unlock + Hidden Medal
  let verTaps = 0, verTimer = null;
  const verEl = document.getElementById('ver-trigger');
  quickTap(verEl, () => {
    verTaps++;
    clearTimeout(verTimer);
    verTimer = setTimeout(() => { verTaps = 0; }, 2400);

    verEl.classList.remove('wb-jiggle');
    void verEl.offsetWidth;
    verEl.classList.add('wb-jiggle');

    if (sfx.verBoing) sfx.verBoing(verTaps);
    else sfx.pew(false);

    if (verTaps >= 7) {
      verTaps = 0;
      clearTimeout(verTimer);
      meta.debugUnlocked = true;
      unlockMedal('m_dbg');
      save();
      sfx.power();
      syncTitleUI();
      openDebug(true);
    }
  });

  const curBadges = () => `<span class="px-2.5 py-0.5 rounded-full border border-purple-400/35 bg-purple-500/10 text-purple-300 shadow-[inset_0_1px_0_rgba(255,255,255,.1)]">◈ ${meta.shards.toLocaleString()}</span>` +
    Object.entries(RELICS).map(([k, r]) => `<span class="px-2.5 py-0.5 rounded-full border border-white/15 bg-slate-900/80 shadow-[inset_0_1px_0_rgba(255,255,255,.08)]" style="color:${r.col}">${r.sym} ${meta[k] || 0}</span>`).join('');

  function handleLaunch() {
    const canRescue = !!(meta.captured && !meta.rescueDone), canRaid = !!(meta.raidUnlocked && !meta.raidDone);
    if (!canRescue && !canRaid) { playUiTap(); if (ND.startGame) ND.startGame('PATROL'); return; }
    playUiOpen();
    showModal(`<div class="card-m max-w-lg">
      <div class="m-hdr flex justify-between items-center">
        <span class="font-orb font-black text-cyan-400 text-base tracking-wider">SELECT OPERATION</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ BACK</button>
      </div>
      <div class="m-bd">
        <div class="icard"><div><b class="font-orb text-cyan-300 text-sm">SECTOR PATROL</b><p class="text-xs text-slate-300 mt-1">Open 360° survival arena. Farm Warp Shards, upgrade your Armory, and battle all ${(window.BOSS_DEFS || []).length || 7} Dreadnoughts.</p></div><button type="button" class="abtn eq" data-act="start" data-id="PATROL">LAUNCH SECTOR PATROL</button></div>
        ${canRescue ? `<div class="icard border-pink-500/60"><div><b class="font-orb text-pink-400 text-sm">[!] RESCUE GAUNTLET (ONE-TIME)</b><p class="text-xs text-slate-300 mt-1">Locked laser-wall room! Survive 6 ambush waves and defeat the Containment Warden to recover ${SHIPS[meta.captured].name}.</p></div><button type="button" class="abtn pk" data-act="start" data-id="RESCUE">LAUNCH RESCUE GAUNTLET</button></div>` : ''}
        ${canRaid ? `<div class="icard border-amber-400/60"><div><b class="font-orb text-amber-300 text-sm">[!] BASE RAID ASSAULT (ONE-TIME)</b><p class="text-xs text-slate-300 mt-1">Offensive vertical trench assault! Breach fortified generator rooms and laser gates—unlocked Hangar starfighters join your assault as Allied Wingmen against the Citadel Overlord!</p></div><button type="button" class="abtn up" data-act="start" data-id="RAID">LAUNCH BASE RAID ASSAULT</button></div>` : ''}
      </div>
    </div>`);
  }

  function openHangar(silent) {
    if (silent !== true) playUiOpen();
    const rows = Object.values(SHIPS).map(s => {
      const rev = !s.secret || reaperPurchasable(), own = meta.unlocked.includes(s.id), cap = meta.captured === s.id, eq = meta.selected === s.id && !cap;
      const vLock = s.id === 'VIPER' && !meta.rescueDone;
      const su = meta.ships[s.id], lObj = s.lights.find(x => x.id === su.eqLight) || s.lights[0];
      const reqTxt = [`${s.cost} ◈`, ...Object.entries(s.req).map(([rk, rv]) => `${rv} ${RELICS[rk].sym}`)].join(' + ');
      const canBuy = !own && rev && meta.shards >= s.cost && Object.entries(s.req).every(([rk, rv]) => (meta[rk] || 0) >= rv);
      return `<div class="flex gap-3 py-3 px-1.5 border-b border-slate-800/90 items-start">
        <div class="w-[72px] h-[72px] border border-cyan-400/25 rounded-xl bg-slate-950/95 flex-shrink-0 flex items-center justify-center shadow-[inset_0_1px_8px_rgba(0,0,0,.85)]"><canvas width="72" height="72" data-portrait="${rev ? s.id : 'HIDDEN'}"></canvas></div>
        <div class="flex-1 min-w-0 flex flex-col gap-0.5">
          <div class="flex justify-between items-center gap-1.5 flex-wrap">
            <span class="font-orb font-extrabold text-sm" style="color:${rev ? s.col : '#64748b'}">${rev ? s.name : '???'}</span>
            <span class="font-orb text-[10px] px-2 py-0.5 rounded border border-amber-400/50 text-amber-300 bg-amber-400/10">${cap ? 'CAPTURED' : (rev ? s.tag : 'CLASSIFIED')}</span>
          </div>
          <div class="text-xs text-slate-300">Weapon type: <b>${rev ? s.wpn : '???'}</b></div>
          <div class="text-xs text-slate-300">Equipped light: <b class="text-cyan-400">${rev ? lObj.name : '???'}</b></div>
          <div class="text-xs text-slate-400 mb-1">Description: ${rev ? s.desc : 'Encrypted anomalous hull signature.'}</div>
          ${vLock ? `<div class="text-[11px] text-amber-300/90 mb-1">Unlock &amp; rescue hull first</div>` : ''}
          <div class="flex gap-2">
            ${!rev ? `<button type="button" class="abtn" disabled>CLASSIFIED</button>` :
              (!own ? `<button type="button" class="abtn" data-act="buy-ship" data-id="${s.id}" ${canBuy ? '' : 'disabled'}>BUY (${reqTxt})</button>` :
              `<button type="button" class="abtn ${eq ? 'eq' : ''}" data-act="sel-ship" data-id="${s.id}" ${cap || eq ? 'disabled' : ''}>${cap ? 'CAPTURED' : (eq ? '✓ SELECTED' : 'SELECT')}</button>
               <button type="button" class="abtn up" data-act="open-eng" data-id="${s.id}" ${vLock ? 'disabled' : ''}>${vLock ? 'LOCKED PRE-RESCUE' : 'UPGRADE'}</button>`)}
          </div>
        </div>
      </div>`;
    }).join('');

    showModal(`<div class="card-m border-2 border-slate-700/90">
      <div class="rivet-bar"><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i></div>
      <div class="font-orb font-black text-xl sm:text-2xl tracking-[7px] text-center py-2 px-3 text-slate-100 bg-gradient-to-b from-[#111c36] to-[#0a1122] relative shadow-[inset_0_1px_0_rgba(255,255,255,.1)]">
        HANGAR <button type="button" class="abtn pk !w-auto absolute right-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 tracking-normal" data-act="close">✕ BACK</button>
      </div>
      <div class="rivet-bar"><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i><i class="rivet"></i></div>
      <div class="flex flex-wrap gap-1.5 justify-center py-1.5 px-2.5 bg-slate-950/90 border-b border-slate-800 font-orb text-[11px] font-bold">${curBadges()}</div>
      <div class="font-orb font-extrabold text-xs tracking-[6px] text-center py-1 text-sky-400 border-b border-slate-800 bg-[#080e1d]">STARFIGHTER BAYS</div>
      <div class="m-bd">${rows}</div>
    </div>`);

    modalRoot.querySelectorAll('canvas[data-portrait]').forEach(cv => {
      const id = cv.dataset.portrait, g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      if (id !== 'HIDDEN' && SPR[id]) { const sp = SPR[id], sc = Math.min(58 / sp.width, 58 / sp.height); g.drawImage(sp, (72 - sp.width * sc) / 2, (72 - sp.height * sc) / 2, sp.width * sc, sp.height * sc); }
      else { g.fillStyle = '#475569'; g.font = 'bold 20px Orbitron'; g.fillText('???', 16, 43); }
    });
  }

  function openEngineering(id, silent) {
    if (id === 'VIPER' && !meta.rescueDone) {
      playUiBack();
      showToast('UNLOCK & RESCUE HULL FIRST');
      openHangar(true);
      return;
    }
    if (silent !== true) playUiOpen();
    ND.curEngId = id; const s = SHIPS[id], su = meta.ships[id];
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
      <div class="m-hdr flex justify-between items-center flex-wrap gap-2">
        <span class="font-orb font-black text-sm sm:text-base tracking-wider" style="color:${s.col}">${s.name} // ENGINEERING</span>
        <div class="flex gap-1.5 flex-wrap font-orb text-xs font-bold">${curBadges()}</div>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">PERMANENT HANGAR UPGRADES & HEAVY ABILITY</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${statCards}${hvyCard}</div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">SELECTABLE LIGHT ABILITY LOADOUT</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">${lightCards}</div>
      </div>
      <div class="m-ftr flex justify-center"><button type="button" class="pbtn" data-act="open-hangar">← BACK TO HANGAR</button></div>
    </div>`);
  }

  function openArmory(silent) {
    const player = ND.player;
    if (!player) return;
    if (silent !== true) playUiOpen();
    const s = SHIPS[player.id], arm = ARMORY_DEFS[player.id], runUpg = ND.runUpg || {};
    let pips = '';
    for (let i = 0; i < player.maxHp; i++) pips += `<i class="pip ${i >= player.hp ? 'lost' : (player.hp <= 3 ? 'crit' : '')}"></i>`;
    const coreHtml = arm.core.map((u, idx) => {
      const lv = runUpg[u.k] || 0, mx = lv >= u.p.length, cost = u.p[lv] || 0;
      return `<div class="icard ${mx ? 'on' : ''}"><div><div class="flex justify-between items-center gap-1"><b class="font-orb text-xs text-cyan-300">${idx + 1}. ${u.n}</b><span class="text-[11px] font-orb text-amber-300">Lv ${lv}/${u.p.length}</span></div><p class="text-xs text-slate-400 mt-1">${u.d}</p></div>
        <button type="button" class="abtn" data-act="buy-arm" data-id="${u.k}" ${mx || (ND.credits || 0) < cost ? 'disabled' : ''}>${mx ? 'MAXED OUT' : `UPGRADE — ${cost} CR`}</button></div>`;
    }).join('');
    const modHtml = arm.mods.map((u, idx) => {
      const lv = runUpg[u.k] || 0, mx = lv >= 1, cost = u.p[0];
      return `<div class="icard ${mx ? 'on' : ''}"><div><div class="flex justify-between items-center gap-1"><b class="font-orb text-xs text-amber-300">${arm.core.length + idx + 1}. ${u.n}</b><span class="text-[11px] font-orb ${mx ? 'text-emerald-400' : 'text-slate-400'}">${mx ? 'INSTALLED' : 'ONE-TIME'}</span></div><p class="text-xs text-slate-400 mt-1">${u.d}</p></div>
        <button type="button" class="abtn ${mx ? 'eq' : 'up'}" data-act="buy-arm" data-id="${u.k}" ${mx || (ND.credits || 0) < cost ? 'disabled' : ''}>${mx ? 'INSTALLED' : `INSTALL — ${cost} CR`}</button></div>`;
    }).join('');

    showModal(`<div class="card-m border-amber-400/60">
      <div class="m-hdr flex justify-between items-center flex-wrap gap-2">
        <span class="font-orb font-black text-amber-400 text-sm sm:text-base tracking-wider">${s.name} // ARMORY</span>
        <div class="flex items-center gap-2.5 flex-wrap">
          <div class="flex gap-1">${pips}</div>
          <span class="px-2.5 py-0.5 rounded-full border border-emerald-400/40 bg-emerald-500/10 text-emerald-400 font-orb text-xs font-bold">CR ${(ND.credits || 0).toLocaleString()}</span>
          ${meta.debugUnlocked ? `<button type="button" class="abtn pk !w-auto px-2.5 py-1" data-act="open-dbg">DEV</button>` : ''}
        </div>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">SECTION 1 — CORE UPGRADES</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${coreHtml}</div>
        <div class="font-orb text-xs text-amber-400 border-l-2 border-amber-400 pl-2 mt-1">SECTION 2 — SHIP MODS</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">${modHtml}</div>
      </div>
      <div class="m-ftr flex justify-center gap-2.5 flex-wrap">
        <button type="button" class="pbtn ext" data-act="open-ext">EXTRACT & BANK RUN</button>
        <button type="button" class="pbtn" data-act="close">RESUME FLIGHT</button>
      </div>
    </div>`);
  }

  function openExtractConfirm(silent) {
    if (silent !== true) playUiOpen();
    showModal(`<div class="card-m max-w-md border-emerald-400/70">
      <div class="m-hdr"><span class="font-orb font-black text-emerald-400 text-base tracking-wider">EXTRACTION TELEMETRY</span></div>
      <div class="m-bd text-center">
        <p class="text-xs text-slate-300">Confirm warp extraction to Hangar? Collected Warp Shards and Boss Relics are permanently banked.</p>
        <div class="icard items-center"><b class="font-orb text-cyan-300 text-lg">${(ND.score || 0).toLocaleString()} PTS</b><span class="font-orb text-purple-400 text-xs">+${ND.runShards || 0} ◈ BANKED</span></div>
      </div>
      <div class="m-ftr flex justify-center gap-2.5">
        <button type="button" class="abtn cy !w-auto px-4" data-act="open-arm">KEEP FLYING</button>
        <button type="button" class="pbtn ext" data-act="do-ext">CONFIRM & BANK</button>
      </div>
    </div>`);
  }

  function openDebug(silent) {
    if (silent !== true) playUiOpen();
    const eTypes = [['SCOUT','Scout'],['GATLING','Gatling'],['SEEKER','Seeker'],['AEGIS','Aegis'],['SENTINEL','Sentinel'],['KAMI','Kamikaze'],['SNIPER','Sniper'],['MORTAR','Mortar'],['BEAMC','Beam Cruiser'],['RAVAGER','Ravager']];
    const shipToggles = Object.values(SHIPS).map(s => `<button type="button" class="abtn ${meta.unlocked.includes(s.id) ? 'eq' : 'pk'}" data-act="dbg-ship" data-id="${s.id}">${s.id}: ${meta.unlocked.includes(s.id) ? 'OWNED' : 'LOCKED'}</button>`).join('');
    showModal(`<div class="card-m border-pink-500/80">
      <div class="m-hdr flex justify-between items-center">
        <span class="font-orb font-black text-pink-500 text-sm sm:text-base tracking-wider">DEVELOPER DEBUG CONSOLE (v6.6.0)</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ CLOSE</button>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">1. LIVE COMBAT CHEATS</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button type="button" class="abtn" data-act="dbg-heal">FULL HEAL + 3x SHIELD</button>
          <button type="button" class="abtn up" data-act="dbg-maxarm">MAX IN-RUN ARMORY</button>
          <button type="button" class="abtn ${ND.dbg.god ? 'eq' : ''}" data-act="dbg-god">GOD MODE: ${ND.dbg.god ? 'ON' : 'OFF'}</button>
          <button type="button" class="abtn ${ND.dbg.zeroCd ? 'eq' : ''}" data-act="dbg-cd">ZERO COOLDOWNS: ${ND.dbg.zeroCd ? 'ON' : 'OFF'}</button>
          <button type="button" class="abtn ${ND.dbg.superDps ? 'eq' : ''}" data-act="dbg-dps">10x SUPER DPS: ${ND.dbg.superDps ? 'ON' : 'OFF'}</button>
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
          <button type="button" class="abtn pk" data-act="dbg-sb" data-id="WARDEN">STORY: WARDEN</button>
          <button type="button" class="abtn pk" data-act="dbg-sb" data-id="OVERLORD">STORY: OVERLORD</button>
          <button type="button" class="abtn pk" data-act="dbg-allb">SPAWN ALL 7 BOSSES</button>
          <button type="button" class="abtn up" data-act="dbg-clr">CLEAR ARENA</button>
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

  function openMedals(silent) {
    if (silent !== true) playUiOpen();
    const cards = MEDALS.map(m => {
      const got = meta.medals.includes(m.id), hide = m.secret && !got;
      return `<div class="icard ${got ? 'on' : ''}"><div><div class="flex justify-between"><b class="font-orb text-xs" style="color:${got ? '#00f59b' : (hide ? '#ff007f' : '#f8fafc')}">${hide ? '??? CLASSIFIED' : m.n}</b><span class="text-[10px] font-orb text-amber-300">${got ? '✓ UNLOCKED' : `+${m.s} ◈`}</span></div><p class="text-xs text-slate-400 mt-1">${hide ? 'Complete a classified objective to decrypt.' : m.d}</p></div></div>`;
    }).join('');
    const gotCount = MEDALS.filter(m => meta.medals.includes(m.id)).length;
    showModal(`<div class="card-m">
      <div class="m-hdr flex justify-between items-center">
        <span class="font-orb font-black text-amber-400 text-base tracking-wider">🏆 SERVICE MEDALS (${gotCount}/${MEDALS.length})</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ BACK</button>
      </div>
      <div class="m-bd"><div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${cards}</div></div>
    </div>`);
  }

  function openSettings(silent) {
    if (silent !== true) playUiOpen();
    const kNames = { up: 'Thrust Up', down: 'Thrust Down', left: 'Thrust Left', right: 'Thrust Right', fire: 'Fire / Slash', dash: 'Phase Dash', skill: 'Light Ability', ult: 'Heavy Ability', shop: 'Open Armory' };
    const kRows = Object.entries(kNames).map(([act, lbl]) => `<button type="button" class="abtn cy" data-act="rebind" data-id="${act}">${lbl}: ${ND.rebindKey === act ? 'PRESS KEY...' : meta.set.keys[act]}</button>`).join('');
    const mVol = meta.set.mVol ?? 70;
    showModal(`<div class="card-m max-w-2xl">
      <div class="m-hdr flex justify-between items-center">
        <span class="font-orb font-black text-cyan-400 text-base tracking-wider">SETTINGS & CONTROLS</span>
        <button type="button" class="abtn pk !w-auto px-3 py-1" data-act="close">✕ SAVE</button>
      </div>
      <div class="m-bd">
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">DIFFICULTY: <span id="dlbl" class="text-amber-300">${D_MAP[meta.diff]}</span></div>
        <input type="range" id="s-diff" min="1" max="3" value="${meta.diff}" class="w-full accent-cyan-400">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="flex flex-col gap-1">
            <span class="font-orb text-[11px] text-emerald-400">SFX VOLUME (<span id="vlbl">${meta.set.vol}</span>%)</span>
            <input type="range" id="s-vol" min="0" max="100" value="${meta.set.vol}" class="w-full accent-emerald-400">
          </div>
          <div class="flex flex-col gap-1">
            <span class="font-orb text-[11px] text-purple-300">MUSIC VOLUME (<span id="mvlbl">${mVol}</span>%)</span>
            <input type="range" id="s-mvol" min="0" max="100" value="${mVol}" class="w-full accent-purple-400">
          </div>
          <div class="flex flex-col gap-1">
            <span class="font-orb text-[11px] text-amber-300">TOUCH SCALE (<span id="tlbl">${meta.set.tScale}</span>%)</span>
            <input type="range" id="s-tsc" min="75" max="145" value="${meta.set.tScale}" class="w-full accent-amber-400">
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button type="button" class="abtn" data-act="tog-shk">SCREEN SHAKE: ${meta.set.shake}</button>
          <button type="button" class="abtn" data-act="tog-hpb">ENEMY HP BARS: ${meta.set.hpBars ? 'ON' : 'OFF'}</button>
          <button type="button" class="abtn eq" data-act="tog-fs">⛶ TOGGLE FULLSCREEN</button>
        </div>
        <div class="font-orb text-xs text-cyan-400 border-l-2 border-cyan-400 pl-2">KEYBINDS (TAP TO REBIND)</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">${kRows}</div>
        <div class="font-orb text-xs text-amber-400 border-l-2 border-amber-400 pl-2">COMPACT SAVE CODES (BACKUP / TRANSFER)</div>
        <div class="flex gap-2 flex-col sm:flex-row">
          <input type="text" id="save-code-in" placeholder="Paste ND7-... or ND6-... save code" class="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-cyan-200 select-text" style="user-select:text;-webkit-user-select:text">
          <button type="button" class="abtn eq !w-auto px-3" data-act="save-exp">COPY CODE</button>
          <button type="button" class="abtn up !w-auto px-3" data-act="save-imp">LOAD CODE</button>
        </div>
        <div class="font-orb text-xs text-pink-500 border-l-2 border-pink-500 pl-2">TWO-STEP SAVE DATA RESET</div>
        <button type="button" class="abtn pk" data-act="wipe-arm">STEP 1: ARM SAVE WIPE</button>
        <input type="range" id="wipe-2" class="hidden w-full accent-pink-500" min="0" max="100" value="0">
      </div>
    </div>`);
  }

  function updateHUD() {
    const player = ND.player;
    if (!player) return;
    document.getElementById('h-score').textContent = (ND.score || 0).toLocaleString();
    document.getElementById('h-sec').textContent = ND.mode === 'PATROL' ? `SEC ${ND.wave || 1}` : ND.mode;
    document.getElementById('h-cr').textContent = (ND.credits || 0).toLocaleString();
    document.getElementById('h-sh').textContent = meta.shards.toLocaleString();
    document.getElementById('h-mult').textContent = `${(ND.combo || 1).toFixed(1)}x`;
    document.getElementById('h-pow').textContent = player.shields > 0 ? `SHIELD [${player.shields}/3]` : (player.pow || '');
    let pHtml = '';
    for (let i = 0; i < player.maxHp; i++) pHtml += `<i class="pip ${i >= player.hp ? 'lost' : (player.hp <= 3 ? 'crit' : '')}"></i>`;
    document.getElementById('h-pips').innerHTML = pHtml;
  }

  function handleModalAct(act, ds, btn) {
    const id = ds.id;
    const player = ND.player;
    if (act === 'close') { playUiBack(); closeModal(); }
    else if (act === 'start') { playUiTap(); closeModal(); if (ND.startGame) ND.startGame(id); }
    else if (act === 'open-hangar') openHangar();
    else if (act === 'open-eng') {
      if (id === 'VIPER' && !meta.rescueDone) { playUiBack(); showToast('UNLOCK & RESCUE HULL FIRST'); return; }
      openEngineering(id);
    }
    else if (act === 'open-arm') openArmory();
    else if (act === 'open-ext') openExtractConfirm();
    else if (act === 'do-ext') { playUiTap(); closeModal(); if (ND.finishRun) ND.finishRun(true); }
    else if (act === 'open-dbg') openDebug();
    else if (act === 'sel-ship') { meta.selected = id; save(); playUiTap(); openHangar(true); }
    else if (act === 'buy-ship') {
      const s = SHIPS[id]; meta.shards -= s.cost; Object.entries(s.req).forEach(([rk, rv]) => meta[rk] -= rv);
      meta.unlocked.push(s.id); meta.selected = s.id; save(); playUiBuy();
      if (s.id === 'TITAN') unlockMedal('m_titan'); if (s.id === 'TEMPEST') unlockMedal('m_temp');
      if (s.id === 'PYRO') unlockMedal('m_pyro'); if (s.id === 'REAPER') unlockMedal('m_reap');
      if (Object.keys(SHIPS).every(k => meta.unlocked.includes(k))) unlockMedal('m_all');
      openHangar(true);
    } else if (act === 'buy-eng') {
      if (ND.curEngId === 'VIPER' && !meta.rescueDone) return;
      const s = SHIPS[ND.curEngId], su = meta.ships[ND.curEngId], lv = su[id] || 0, sh = [55, 110, 190][lv], rKey = lv >= 2 ? (Object.keys(s.req)[0] || 'plasma') : null;
      meta.shards -= sh; if (rKey) meta[rKey]--; su[id] = lv + 1; save(); playUiBuy();
      if (HANGAR_TREES.every(t => (su[t.k] || 0) >= t.max) && su.hvy) unlockMedal('m_max');
      openEngineering(ND.curEngId, true);
    } else if (act === 'buy-hvy') {
      if (ND.curEngId === 'VIPER' && !meta.rescueDone) return;
      const s = SHIPS[ND.curEngId], su = meta.ships[ND.curEngId];
      meta.shards -= s.heavy.cost; Object.entries(s.heavy.req).forEach(([k, v]) => meta[k] -= v);
      su.hvy = true; save(); playUiBuy();
      if (HANGAR_TREES.every(t => (su[t.k] || 0) >= t.max) && su.hvy) unlockMedal('m_max');
      openEngineering(ND.curEngId, true);
    } else if (act === 'buy-light') {
      if (ND.curEngId === 'VIPER' && !meta.rescueDone) return;
      const s = SHIPS[ND.curEngId], su = meta.ships[ND.curEngId], l = s.lights.find(x => x.id === id);
      meta.shards -= l.cost; su.lights.push(l.id); su.eqLight = l.id; save(); playUiBuy(); openEngineering(ND.curEngId, true);
    } else if (act === 'eq-light') { meta.ships[ND.curEngId].eqLight = id; save(); playUiTap(); openEngineering(ND.curEngId, true); }
    else if (act === 'buy-arm') {
      if (!player) return;
      const arm = ARMORY_DEFS[player.id], all = [...arm.core, ...arm.mods], u = all.find(x => x.k === id);
      const lv = ND.runUpg[u.k] || 0, cost = u.p[lv];
      if (u && ND.credits >= cost) {
        ND.credits -= cost; ND.runUpg[u.k] = lv + 1;
        if (u.k === 'plating') { player.maxHp += 1; player.hp = Math.min(player.maxHp, player.hp + 2); }
        if (ND.giveShards) ND.giveShards(1.5);
        if (all.every(d => (ND.runUpg[d.k] || 0) >= d.p.length)) unlockMedal('m_arm');
        playUiBuy(); updateHUD(); openArmory(true);
      }
    } else if (act === 'save-exp') {
      const code = exportSaveCode();
      const inp = document.getElementById('save-code-in');
      if (inp) inp.value = code;
      try { navigator.clipboard.writeText(code); } catch (e) {}
      playUiTap();
      btn.textContent = '✓ COPIED!';
    } else if (act === 'save-imp') {
      const inp = document.getElementById('save-code-in');
      if (inp && importSaveCode(inp.value)) { playUiBuy(); showToast('✓ SAVE CODE LOADED'); openSettings(true); }
      else { playUiBack(); btn.textContent = '✕ INVALID CODE'; }
    } else if (act === 'dbg-heal') {
      if (player) { player.hp = player.maxHp; player.shields = 3; playUiBuy(); updateHUD(); closeModal(); }
      else playUiTap();
    } else if (act === 'dbg-maxarm') {
      if (player) {
        const s = SHIPS[player.id], arm = ARMORY_DEFS[s.id];
        [...arm.core, ...arm.mods].forEach(u => ND.runUpg[u.k] = u.p.length);
        player.maxHp = s.hp + (meta.ships[s.id].hull || 0) + (ND.runUpg.plating || 0); player.hp = player.maxHp;
        playUiBuy(); updateHUD(); closeModal();
      } else playUiTap();
    } else if (act === 'dbg-god') { ND.dbg.god = !ND.dbg.god; playUiTap(); openDebug(true); }
    else if (act === 'dbg-cd') { ND.dbg.zeroCd = !ND.dbg.zeroCd; playUiTap(); openDebug(true); }
    else if (act === 'dbg-dps') { ND.dbg.superDps = !ND.dbg.superDps; playUiTap(); openDebug(true); }
    else if (act === 'dbg-2hp') { playUiTap(); if (player) { player.hp = Math.min(player.maxHp, 2); updateHUD(); closeModal(); } }
    else if (act === 'dbg-cr') { ND.credits = (ND.credits || 0) + 1000; playUiTap(); updateHUD(); }
    else if (act === 'dbg-sh') { meta.shards += 250; save(); playUiTap(); updateHUD(); }
    else if (act === 'dbg-rel') { meta.plasma += 5; meta.arc += 5; meta.siege += 5; meta.void += 5; save(); playUiTap(); }
    else if (act === 'dbg-abil') { Object.keys(SHIPS).forEach(k => { meta.ships[k].hvy = true; meta.ships[k].lights = SHIPS[k].lights.map(l => l.id); }); save(); playUiTap(); openDebug(true); }
    else if (act === 'dbg-ship') {
      if (id === 'VIPER') return;
      if (meta.unlocked.includes(id)) { meta.unlocked = meta.unlocked.filter(x => x !== id); if (meta.selected === id) meta.selected = 'VIPER'; }
      else meta.unlocked.push(id);
      save(); playUiTap(); openDebug(true);
    } else if (act === 'dbg-se') {
      playUiTap();
      if (!player) showToast('LAUNCH A RUN FIRST');
      else if (ND.spawnEnemy) { ND.spawnEnemy(id); updateHUD(); showToast('SPAWNED IN ARENA'); }
    } else if (act === 'dbg-sb') {
      playUiTap();
      if (!player) showToast('LAUNCH A RUN FIRST');
      else if (ND.spawnBoss) { ND.spawnBoss(isNaN(+id) ? id : +id); updateHUD(); showToast('SPAWNED IN ARENA'); }
    } else if (act === 'dbg-allb') {
      playUiTap();
      if (!player) showToast('LAUNCH A RUN FIRST');
      else if (ND.spawnBoss) { for (let i = 0; i < BOSS_DEFS.length; i++) ND.spawnBoss(i); updateHUD(); showToast('SPAWNED IN ARENA'); }
    } else if (act === 'dbg-clr') {
      playUiTap();
      if (ND.enemies) ND.enemies.length = 0;
      if (ND.bosses) ND.bosses.length = 0;
      if (ND.eBullets) ND.eBullets.length = 0;
      updateHUD(); closeModal();
    }
    else if (act === 'dbg-abd') { playUiTap(); meta.abductionDone = false; if (meta.unlocked.length < 2) meta.unlocked.push('TITAN'); save(); closeModal(); if (ND.state === 'PLAYING' && player && ND.startAbduction) ND.startAbduction(); }
    else if (act === 'dbg-resc') { playUiTap(); if (meta.unlocked.length < 2) meta.unlocked.push('TITAN'); meta.captured = 'VIPER'; meta.rescueDone = false; save(); syncTitleUI(); closeModal(); }
    else if (act === 'dbg-raid') { playUiTap(); meta.raidUnlocked = true; meta.raidDone = false; save(); syncTitleUI(); closeModal(); }
    else if (act === 'tog-shk') { meta.set.shake = meta.set.shake === 'FULL' ? 'LOW' : (meta.set.shake === 'LOW' ? 'OFF' : 'FULL'); save(); playUiTap(); openSettings(true); }
    else if (act === 'tog-hpb') { meta.set.hpBars = !meta.set.hpBars; save(); playUiTap(); openSettings(true); }
    else if (act === 'tog-fs') { playUiTap(); toggleFullscreen(); }
    else if (act === 'rebind') { ND.rebindKey = id; playUiTap(); openSettings(true); }
    else if (act === 'wipe-arm') { playUiTap(); const w2 = document.getElementById('wipe-2'); if (w2) { w2.classList.remove('hidden'); w2.disabled = true; setTimeout(() => w2.disabled = false, 1800); } }
  }

  let lastModalTap = 0;
  const onModalEvent = e => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const now = Date.now(); if (now - lastModalTap < 180) return; lastModalTap = now;
    if (e.type === 'touchend' && e.cancelable) e.preventDefault();
    unlockAudio(); handleModalAct(btn.dataset.act, btn.dataset, btn);
  };
  modalRoot.addEventListener('click', onModalEvent);
  modalRoot.addEventListener('touchend', onModalEvent, { passive: false });
  modalRoot.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 's-diff') { meta.diff = +t.value; const el = document.getElementById('dlbl'); if (el) el.textContent = D_MAP[meta.diff]; save(); }
    else if (t.id === 's-vol') { meta.set.vol = +t.value; sfx.vol = meta.set.vol / 100; const el = document.getElementById('vlbl'); if (el) el.textContent = meta.set.vol; save(); }
    else if (t.id === 's-mvol') { meta.set.mVol = +t.value; syncMusicVol(); const el = document.getElementById('mvlbl'); if (el) el.textContent = meta.set.mVol; save(); }
    else if (t.id === 's-tsc') { meta.set.tScale = +t.value; applyTouchScale(); const el = document.getElementById('tlbl'); if (el) el.textContent = meta.set.tScale; save(); }
    else if (t.id === 'wipe-2' && +t.value >= 96) {
      try {
        ['neon_drift_v6_save', 'neon_drift_v5_save', 'neon_drift_v1_save'].forEach(k => localStorage.removeItem(k));
      } catch (err) {}
      location.reload();
    }
  });

  // 3. Bind Title, HUD & Touch Action Buttons
  tap(document.getElementById('btn-launch'), handleLaunch);
  tap(document.getElementById('btn-hangar'), () => openHangar());
  tap(document.getElementById('btn-medals'), () => openMedals());
  tap(document.getElementById('btn-settings'), () => openSettings());
  tap(document.getElementById('btn-fs-title'), () => { playUiTap(); toggleFullscreen(); });
  tap(document.getElementById('btn-fs-top'), () => { playUiTap(); toggleFullscreen(); });
  tap(document.getElementById('btn-dev-title'), () => openDebug());
  tap(document.getElementById('btn-shop'), () => openArmory());
  tap(document.getElementById('btn-pause-set'), () => openSettings());
  tap(document.getElementById('btn-dbg-top'), () => openDebug());
  tap(document.getElementById('tc-dsh'), () => ND.useDash && ND.useDash());
  tap(document.getElementById('tc-skl'), () => ND.useLight && ND.useLight());
  tap(document.getElementById('tc-ult'), () => ND.useHeavy && ND.useHeavy());
  tap(document.getElementById('slash-btn'), () => ND.firePrimary && ND.firePrimary());

  Object.assign(ND, {
    canAffordAnyShip, loadSave, save, applyTouchScale, toggleFullscreen, showToast, unlockMedal, tap,
    showModal, closeModal, syncTitleUI, openHangar, openEngineering, openArmory,
    openExtractConfirm, openDebug, openMedals, openSettings, updateHUD
  });
})();
