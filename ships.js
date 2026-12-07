// NEON DRIFT v6.6.0 — Ships, Armories, Bosses & Medals Data (ships.js)
window.ND = window.ND || {};

const RELICS = {
  plasma: { sym: '⬡', col: '#ff5400', name: 'Plasma Core' },
  arc:    { sym: '⚡', col: '#00f3ff', name: 'Arc Cap' },
  siege:  { sym: '❖', col: '#ffbe0b', name: 'Siege Core' },
  void:   { sym: '✦', col: '#ff007f', name: 'Void Crystal' }
};

const ARMORY_DEFS = {
  VIPER: {
    core: [
      { k: 'dmg',     n: 'WEAPON DAMAGE',           d: 'Increases pulse laser damage (+20% per level).', p: [65, 115, 185, 285, 420] },
      { k: 'rate',    n: 'FIRE RATE',               d: 'Increases pulse laser fire rate (+13% per level).', p: [60, 105, 170, 265, 390] },
      { k: 'split',   n: 'SPLIT BARRELS',           d: 'Adds extra laser streams (1 → 2 → 3 → 4 → 5 → 6).', p: [110, 190, 290, 410, 550] },
      { k: 'spd',     n: 'ION THRUSTERS',           d: 'Increases starfighter speed & drift handling (+11% per level).', p: [60, 110, 175, 260] },
      { k: 'plating', n: 'REINFORCED HULL PLATING', d: 'Grants +1 Max Hull Pip and repairs +2 Hull HP on purchase.', p: [95, 165, 260, 390] }
    ],
    mods: [
      { k: 'm_pierce', n: 'PIERCING ROUNDS',    d: 'Shots pierce +1 extra enemy without double-hitting.', p: [220] },
      { k: 'm_chain',  n: 'CHAIN LIGHTNING',    d: 'Hits arc lightning to up to 3 nearby enemies.', p: [260] },
      { k: 'm_seeker', n: 'SEEKER MISSILE POD', d: 'Fires a homing missile every 4th primary shot.', p: [240] }
    ]
  },
  TITAN: {
    core: [
      { k: 'dmg',     n: 'PROJECTILE DAMAGE',       d: 'Increases heavy plasma slug damage (+22% per level).', p: [70, 125, 195, 295, 435] },
      { k: 'size',    n: 'PROJECTILE SIZE',         d: 'Increases slug visual size & hit radius (+22% per level).', p: [75, 135, 215, 320] },
      { k: 'rate',    n: 'CANNON CYCLING',          d: 'Modest +6% fire rate per level so it stays heavy & deliberate.', p: [65, 115, 180, 270] },
      { k: 'spd',     n: 'ION THRUSTERS',           d: 'Increases starfighter speed & drift handling (+11% per level).', p: [60, 110, 175, 260] },
      { k: 'plating', n: 'REINFORCED HULL PLATING', d: 'Grants +1 Max Hull Pip and repairs +2 Hull HP on purchase.', p: [95, 165, 260, 390] }
    ],
    mods: [
      { k: 'm_quad',   n: 'QUAD BARREL ARRAY',    d: 'Upgrades primary from 3 streams to 4 heavy bullet streams.', p: [260] },
      { k: 'm_exp',    n: 'EXPLOSIVE SLUGS',      d: 'Heavy slugs detonate in a small AoE blast on impact.', p: [250] },
      { k: 'm_pierce', n: 'ARMOR-PIERCING SLUGS', d: 'Heavy slugs pierce +1 enemy and deal heavy knockback.', p: [225] }
    ]
  },
  TEMPEST: {
    core: [
      { k: 'dmg',     n: 'BEAM VOLTAGE',            d: 'Increases continuous electric beam DPS (+22% per level).', p: [65, 115, 185, 285, 420] },
      { k: 'targets', n: 'MULTI-TARGET ARC',        d: 'Upgrades simultaneous enemies hit at once (2 → 3 → 4 → 5).', p: [145, 260, 410] },
      { k: 'reach',   n: 'BEAM WIDTH & REACH',      d: 'Widens the electric beam & extends lock range (+12%/lv).', p: [80, 140, 225, 340] },
      { k: 'spd',     n: 'ION THRUSTERS',           d: 'Increases starfighter speed & drift handling (+11% per level).', p: [60, 110, 175, 260] },
      { k: 'plating', n: 'REINFORCED HULL PLATING', d: 'Grants +1 Max Hull Pip and repairs +2 Hull HP on purchase.', p: [95, 165, 260, 390] }
    ],
    mods: [
      { k: 'm_twin', n: 'TWIN EMITTER BEAMS', d: 'Fires a dual-core electric beam (1.45x beam ticks & double strands).', p: [265] },
      { k: 'm_pen',  n: 'SHIELD PENETRATION', d: 'Shreds/bypasses shields at 2x efficiency and chains through targets.', p: [245] },
      { k: 'm_pop',  n: 'STATIC OVERLOAD',    d: 'Continuous beam ticks trigger mini static burst sparks on targets.', p: [240] }
    ]
  },
  PYRO: {
    core: [
      { k: 'dmg',     n: 'WARHEAD YIELD',           d: 'Increases direct & explosion damage (+22% per level).', p: [70, 120, 195, 295, 430] },
      { k: 'barrels', n: 'MULTI-BARREL LAUNCHER',   d: 'Upgrades launcher barrels from 1 → 2 → 3 max.', p: [185, 350] },
      { k: 'blast',   n: 'BLAST RADIUS & RELOAD',   d: '+14% explosion radius & +8% faster reload per level.', p: [75, 135, 215, 325] },
      { k: 'spd',     n: 'ION THRUSTERS',           d: 'Increases starfighter speed & drift handling (+11% per level).', p: [60, 110, 175, 260] },
      { k: 'plating', n: 'REINFORCED HULL PLATING', d: 'Grants +1 Max Hull Pip and repairs +2 Hull HP on purchase.', p: [95, 165, 260, 390] }
    ],
    mods: [
      { k: 'm_napalm', n: 'NAPALM PAYLOAD',    d: 'Every 3rd shot is a Napalm Bomb leaving a 3.0s burning pool.', p: [240] },
      { k: 'm_shrap',  n: 'CLUSTER SHRAPNEL',  d: 'Explosions burst into 5 short-range shrapnel sparks.', p: [230] },
      { k: 'm_thermo', n: 'THERMOBARIC CORE',  d: '+35% boss/miniboss blast damage & shockwave knockback.', p: [255] }
    ]
  },
  REAPER: {
    core: [
      { k: 'dmg',     n: 'SAWTOOTH DAMAGE',         d: 'Increases melee lunge & saw damage (+24% per level).', p: [70, 120, 195, 295, 430] },
      { k: 'lunge',   n: 'LUNGE THRUSTERS',         d: '+18% lunge distance & dash velocity per level.', p: [75, 135, 215, 325] },
      { k: 'shield',  n: 'DEFLECTOR SHIELD SIZE',   d: '+20% frontal bullet-deflecting saw arc & hit radius/lv.', p: [80, 145, 230, 345] },
      { k: 'spd',     n: 'ION THRUSTERS',           d: 'Increases starfighter speed & drift handling (+11% per level).', p: [60, 110, 175, 260] },
      { k: 'plating', n: 'REINFORCED HULL PLATING', d: 'Grants +1 Max Hull Pip and repairs +2 Hull HP on purchase.', p: [95, 165, 260, 390] }
    ],
    mods: [
      { k: 'm_turret', n: 'AUTO-GUN TURRET',  d: 'Mounts 1 balanced ranged pulse gun turret (shoots every 0.45s).', p: [255] },
      { k: 'm_wave',   n: 'SLASH SHOCKWAVE',  d: 'Each lunge launches a medium-range crescent energy wave forward.', p: [235] },
      { k: 'm_siphon', n: 'SIPHON PLATING',   d: 'Every 12 kills restores +1 Hull HP if damaged.', p: [250] }
    ]
  }
};

const HANGAR_TREES = [
  { k: 'hull', n: 'CHASSIS HULL PLATING',   d: '+1 Starting Max Hull Pip per rank.', max: 3 },
  { k: 'dmg',  n: 'PRIMARY OUTPUT CORE',    d: '+12% Base Weapon & Ability Damage per rank.', max: 3 },
  { k: 'cd',   n: 'TACTICAL COOLDOWNS',     d: '-7% Light & Heavy Ability Cooldown per rank.', max: 3 },
  { k: 'mag',  n: 'TRACTOR SALVAGE MAGNET', d: '+22% Pickup Magnet Radius & +7% Credits per rank.', max: 3 }
];

const SHIPS = {
  VIPER: {
    id: 'VIPER', name: 'VIPER INTERCEPTOR', tag: 'AGILE STRIKER', col: '#00f3ff', hp: 4, spd: 1.08, dmg: 1.0, cost: 0, req: {},
    wpn: 'Rapid Pulse Vector Cannon', desc: 'Balanced interceptor with crisp drift handling and a high-cadence pulse laser upgradable to 6 barrels.',
    lights: [
      { id: 'v_bomb', name: 'Cluster Bomb', cd: 9.5, cost: 0, desc: 'Fires an unguided warhead bursting into 6 radial explosive bombs.' },
      { id: 'v_seek', name: 'Quad Seeker', cd: 10.5, cost: 90, desc: 'Fires 4 homing missiles alternating Left-Right-Left-Right.' },
      { id: 'v_pierce', name: 'Target-Lock Piercer', cd: 8.5, cost: 130, desc: 'Locks onto nearest target and fires a high-damage piercing rail shot.' }
    ],
    heavy: { name: 'Carpet Barrage', cd: 28, cost: 140, req: { plasma: 1 }, desc: 'Launches 12 sweeping homing missiles across the sector.' }
  },
  TITAN: {
    id: 'TITAN', name: 'TITAN JUGGERNAUT', tag: 'HEAVY ARTILLERY', col: '#ff5400', hp: 5, spd: 0.86, dmg: 1.65, cost: 120, req: { plasma: 1 },
    wpn: '3-Stream Heavy Plasma Cannon Slugs', desc: 'Armored dreadnought firing 3 heavy, high-damage plasma slugs at a punchy cadence.',
    lights: [
      { id: 't_nova', name: 'Nova Shockwave', cd: 12.0, cost: 0, desc: 'Radial shockwave damaging enemies & clearing nearby enemy bullets.' },
      { id: 't_torp', name: 'Goliath Torpedo', cd: 10.5, cost: 110, desc: 'Launches 1 massive high-damage homing warhead with big AoE.' }
    ],
    heavy: { name: 'Siege Rail-Beam', cd: 30, cost: 180, req: { plasma: 1, siege: 1 }, desc: 'Sustained wide piercing railgun beam for 2.4s that tracks your aim.' }
  },
  TEMPEST: {
    id: 'TEMPEST', name: 'TEMPEST ARC-STRIKER', tag: 'TESLA PROTOTYPE', col: '#c77dff', hp: 4, spd: 1.15, dmg: 1.15, cost: 220, req: { arc: 1 },
    wpn: 'Continuous Multi-Target Electric Beam', desc: 'Projects crackling electric lightning beams in your aim cone, zapping multiple foes at once.',
    lights: [
      { id: 'e_drones', name: 'Coil Turrets', cd: 13.0, cost: 0, desc: 'Spawns 2 orbiting coil drones for 6s that rapidly zap nearby targets (CD starts after).' },
      { id: 'e_shield', name: 'Capacitor Shield', cd: 14.5, cost: 120, desc: 'Grants +2 shield charges (up to 3) and releases a static pulse.' },
      { id: 'e_zap',    name: 'Area Electrocute', cd: 10.0, cost: 140, desc: 'Pulses a 225px target ring; all hostiles inside are electrocuted & stunned.' }
    ],
    heavy: { name: 'Overload Storm', cd: 30, cost: 220, req: { arc: 2 }, desc: 'Calls down 10 massive chain-lightning strikes across enemies over 2.5s.' }
  },
  PYRO: {
    id: 'PYRO', name: 'PYRO DEMOLISHER', tag: 'HEAVY BOMBER', col: '#ffbe0b', hp: 5, spd: 0.96, dmg: 1.55, cost: 300, req: { siege: 1 },
    wpn: 'Single Heavy High-Explosive Launcher', desc: 'Deliberate heavy siege bomber firing high-damage explosive warheads.',
    lights: [
      { id: 'p_mine',  name: 'Proximity Mines', cd: 12.0, cost: 0, desc: 'Drops 4 armed proximity concussion mines around your ship.' },
      { id: 'p_c4',    name: 'Remote Sticky C4', cd: 9.5, cost: 130, desc: '1st press throws sticky C4; 2nd press detonates it for massive AoE!' },
      { id: 'p_flame', name: 'Inferno Flamethrower', cd: 11.5, cost: 150, desc: 'Sustained 2.2s cone of searing fire stream in aim direction.' }
    ],
    heavy: { name: 'Doomsday Nuke', cd: 32, cost: 260, req: { siege: 2, plasma: 1 }, desc: 'Launches a nuclear warhead detonating in a huge blast + lingering scorch zone.' }
  },
  REAPER: {
    id: 'REAPER', name: 'REAPER SAW-WING', tag: 'MELEE WARSHIP', col: '#ff007f', hp: 5, spd: 1.22, dmg: 2.25, cost: 450, req: { void: 1, plasma: 1, arc: 1, siege: 1 }, secret: true,
    wpn: 'Melee Plasma Buzzsaw Lunge', desc: 'Lunges forward to shred foes along its path and deflect frontal bullets.',
    lights: [
      { id: 'r_spin', name: 'Frenzy Mode', cd: 12.0, cost: 0, desc: '3.5s spinning 360° saw/deflector aura + speed boost.' },
      { id: 'r_dmg',  name: 'Executioner 1.75x', cd: 12.5, cost: 150, desc: '4.5s overdrive multiplying all strikes by 1.75x damage.' },
      { id: 'r_nova', name: 'Sawtooth Shockwave', cd: 10.5, cost: 160, desc: 'Unleashes an instant radial slash burst explosion.' }
    ],
    heavy: { name: 'Ricochet Ripper Storm', cd: 30, cost: 350, req: { void: 2 }, desc: 'Launches 5 giant glowing plasma buzzsaws that ricochet off screen edges for 5.0s!' }
  }
};

const SHIP_SPAWN_PROFILE = {
  VIPER:   { rateMult: 0.92, aegisShare: 0.18, shieldBias: -0.08 },
  TITAN:   { rateMult: 1.02, aegisShare: 0.24, shieldBias:  0.02 },
  TEMPEST: { rateMult: 1.04, aegisShare: 0.27, shieldBias:  0.05 },
  PYRO:    { rateMult: 1.06, aegisShare: 0.25, shieldBias:  0.03 },
  REAPER:  { rateMult: 0.96, aegisShare: 0.21, shieldBias: -0.03 }
};

const BOSS_DEFS = [
  { kind: 'VALKYRIE',   name: 'VALKYRIE INTERCEPTOR', col: '#38bdf8', relic: 'plasma', hp: 410 },
  { kind: 'GOLIATH',    name: 'VANGUARD GOLIATH',     col: '#ff5400', relic: 'plasma', hp: 540 },
  { kind: 'SOVEREIGN',  name: 'STORM SOVEREIGN',      col: '#00f3ff', relic: 'arc',    hp: 670 },
  { kind: 'OBSIDIAN',   name: 'OBSIDIAN DREADNOUGHT', col: '#ffbe0b', relic: 'siege',  hp: 800 },
  { kind: 'LEVIATHAN',  name: 'APEX LEVIATHAN',       col: '#ff007f', relic: 'void',   hp: 930 },
  { kind: 'TESLA_CORE', name: 'CHRONO TESLA-CORE',    col: '#c77dff', relic: 'arc',    hp: 1070 },
  { kind: 'BASTION',    name: 'BASTION FORTRESS',     col: '#ff5400', relic: 'siege',  hp: 1250 }
];

const MEDALS = [
  { id: 'm_50',    n: 'FIRST VECTOR',         d: 'Destroy 50 hostiles in a single run.', s: 40 },
  { id: 'm_titan', n: 'HEAVY METAL',          d: 'Unlock the Titan Juggernaut.', s: 60 },
  { id: 'm_temp',  n: 'STORMBRINGER',         d: 'Unlock the Tempest Arc-Wing.', s: 80 },
  { id: 'm_pyro',  n: 'ORDNANCE EXPERT',      d: 'Unlock the Pyro Demolisher.', s: 100 },
  { id: 'm_reap',  n: 'CLASSIFIED PROTOTYPE', d: 'Decrypt and unlock the classified 5th hull.', s: 200, secret: true },
  { id: 'm_all',   n: 'GRAND ADMIRAL',        d: 'Own all 5 starfighter classes in the Hangar.', s: 350 },
  { id: 'm_max',   n: 'MASTER ENGINEER',      d: 'Max out Hangar upgrades & Heavy Ability on any ship.', s: 300 },
  { id: 'm_arm',   n: 'OVERCLOCKED',          d: 'Max out all Armory Core Upgrades & Ship Mods in a run.', s: 220 },
  { id: 'm_500k',  n: 'SECTOR ACE',           d: 'Reach 500,000 points in a single run.', s: 160 },
  { id: 'm_boss6', n: 'TITAN SLAYER',         d: 'Defeat all 7 unique Patrol Dreadnoughts.', s: 320 },
  { id: 'm_resc',  n: 'OPERATION JAILBREAK',  d: 'Complete the Rescue Gauntlet to free a captured ship.', s: 280, secret: true },
  { id: 'm_raid',  n: 'CITADEL BREAKER',      d: 'Conquer the offensive Base Raid Assault mission.', s: 350, secret: true },
  { id: 'm_logo',  n: 'NEON OVERDRIVE',       d: 'Overload the NEON DRIFT holo-sign on the Title Screen.', s: 50, secret: true },
  { id: 'm_dbg',   n: 'BACKDOOR ACCESS',      d: 'Breach the 7-tap developer terminal override.', s: 75, secret: true }
];

const DEF_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Space', dash: 'ShiftLeft', skill: 'KeyE', ult: 'KeyR', shop: 'KeyB' };
const D_MAP = {
  1: '1: CADET (0.75x Spawns • 1.0x Shards)',
  2: '2: VETERAN (1.0x Spawns • 1.15x Shards)',
  3: '3: ACE (1.30x Spawns • 1.35x Shards)'
};

window.RELICS = RELICS;
window.ARMORY_DEFS = ARMORY_DEFS;
window.HANGAR_TREES = HANGAR_TREES;
window.SHIPS = SHIPS;
window.SHIP_SPAWN_PROFILE = SHIP_SPAWN_PROFILE;
window.BOSS_DEFS = BOSS_DEFS;
window.MEDALS = MEDALS;
window.DEF_KEYS = DEF_KEYS;
window.D_MAP = D_MAP;
