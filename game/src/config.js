// SPARKWARDEN — configuration: every tunable number in one place.
// A circular defense arcade game: guard the core, deflect the sparks,
// score when they fly back out through the ring. Original game, no
// borrowed names, art, music or levels.
export const GAME = {
  title: 'SPARKWARDEN',
  canvasWidth: 1280,
  canvasHeight: 720,
  // Arena geometry: the core sits in the middle, the ring is the edge.
  arena: { x: 640, y: 392, radius: 320, coreRadius: 34 },
  deflector: {
    orbitRadius: 152,
    arcHalfAngle: 0.62, // radians either side of the aim
    pulseRange: 350, // how far the shockwave ring travels
    pulseSpeed: 1500, // px per second the ring expands
    pulseThickness: 30,
    cooldownSeconds: 0.38,
  },
  lives: 3,
  comboCap: 8,
  grazeRadius: 132, // deflecting a spark this close to the core pays x3
  grazeMultiplier: 3,
};

// Palette: near-black navy ground, one hot accent per meaning, white text.
// High contrast on purpose — the nearest threat must read at a glance.
export const PALETTE = {
  bg: '#070b14',
  bgGlow: '#0b1526',
  arenaRing: '#1e3a5f',
  arenaGrid: '#12233d',
  core: '#22d3ee',
  coreHot: '#a5f3fc',
  deflector: '#fbbf24',
  pulse: '#fde68a',
  text: '#e2e8f0',
  textDim: '#94a3b8',
  danger: '#f43f5e',
  good: '#4ade80',
  gold: '#facc15',
};

// One spark type, one job: speed, size, points, behaviour. A new type
// must be readable at a glance — colour plus shape, never colour alone.
export const SPARK_TYPES = {
  ember: { speed: [46, 72], radius: 11, points: 10, color: '#fb923c', shape: 'dot' },
  swift: { speed: [96, 138], radius: 9, points: 25, color: '#f43f5e', shape: 'dart' },
  splitter: { speed: [52, 78], radius: 13, points: 15, color: '#a78bfa', shape: 'hex' },
  armored: { speed: [38, 54], radius: 15, points: 40, color: '#facc15', shape: 'ring' },
};

// Wave plan: each wave spawns more sparks, faster, and unlocks a new
// type on a fixed schedule so wave 1 teaches the one rule in ten seconds.
export const WAVES = {
  baseCount: 8, // sparks in wave 1
  perWave: 4, // extra sparks per wave
  spawnIntervalStart: 1.15, // seconds between spawns, wave 1
  spawnIntervalStep: 0.08, // faster each wave
  spawnIntervalMin: 0.34,
  speedStep: 5, // px/s added per wave, per type
  speedCap: 190,
  unlock: { swift: 2, splitter: 3, armored: 4 },
  clearBonusPerWave: 50, // points times the wave number
  betweenWavesSeconds: 2.6,
};

// Keys: mouse aims, click or Space pulses, arrows rotate for keyboard-only
// play, P pauses, M mutes, R restarts instantly. Nothing else is needed.
export const KEYS = {
  pulse: ['Space'],
  rotateLeft: ['ArrowLeft', 'KeyA'],
  rotateRight: ['ArrowRight', 'KeyD'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  start: ['Space', 'Enter'],
};

export const BEST_KEY = 'sparkwarden-best-score';
