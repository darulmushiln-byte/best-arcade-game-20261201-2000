// Shots: deterministic scenes for the four screenshots, driven by the
// URL query (?shot=start|play|wave|end&seed=1). Each one builds a real
// game state with the seeded RNG, steps the simulation a fixed number
// of frames, and leaves the frame to be captured. Nothing here is a
// mock: the screenshots are the game's own code, mid-play.
import { GAME, SPARK_TYPES } from './config.js';
import { createWorld, loadBest, updateWorld, PHASE } from './world.js';

function placeSpark(world, type, angleDeg, radius, speedScale) {
  const def = SPARK_TYPES[type];
  const a = (angleDeg * Math.PI) / 180;
  const cx = GAME.arena.x;
  const cy = GAME.arena.y;
  const spark = {
    type,
    x: cx + Math.cos(a) * radius,
    y: cy + Math.sin(a) * radius,
    vx: 0, vy: 0,
    speed: def.speed[0] * speedScale,
    radius: def.radius,
    points: def.points,
    color: def.color,
    shape: def.shape,
    hits: type === 'armored' ? 2 : 1,
    grazed: false,
    wobble: 0.7,
    wobbleSpeed: 1.1,
    trail: [],
  };
  world.sparks.push(spark);
  return spark;
}

// Step the world a fixed number of 60fps frames with no input, so a
// shot's sparks sit mid-flight with trails drawn.
function stepFrames(world, frames, audio) {
  for (let i = 0; i < frames; i++) updateWorld(world, 1 / 60, audio);
}

export function buildShot(name, seed, audio) {
  const world = createWorld(seed);
  loadBest(world);
  world.reducedMotion = false;
  world.muted = true; // screenshots are silent: no AudioContext needed
  const cx = GAME.arena.x;
  const cy = GAME.arena.y;

  if (name === 'start') {
    world.phase = PHASE.TITLE;
    world.best = 3120; // same saved best as the game-over shot: one session
    // A few decorative sparks drifting in, for a title with life.
    placeSpark(world, 'ember', -55, 300, 1);
    placeSpark(world, 'swift', -120, 320, 1);
    placeSpark(world, 'splitter', -10, 320, 1);
    placeSpark(world, 'ember', 160, 280, 1);
    stepFrames(world, 12, audio);
    world.phase = PHASE.TITLE; // stepping must not leave the title
    return world;
  }

  if (name === 'play') {
    world.phase = PHASE.PLAYING;
    world.score = 1250;
    world.lives = 3;
    world.wave = 2;
    world.combo = 6;
    world.multiplier = 3;
    world.scorePop = world.time + 0.15;
    world.aimAngle = -0.9;
    placeSpark(world, 'ember', -50, 300, 1);
    placeSpark(world, 'ember', -75, 260, 1);
    placeSpark(world, 'swift', -110, 290, 1);
    placeSpark(world, 'splitter', -20, 330, 1);
    placeSpark(world, 'ember', 140, 250, 1);
    const armored = placeSpark(world, 'armored', -140, 310, 1);
    armored.cracked = true; // hit once already: darkened gold + crack
    world.spawnLeft = 4;
    stepFrames(world, 55, audio);
    // A fresh pulse ring, mid-flight, aimed at the incoming pack.
    world.pulses.push({ r: 210, max: 350 });
    return world;
  }

  if (name === 'wave') {
    world.phase = PHASE.PLAYING;
    world.score = 2310;
    world.lives = 2;
    world.wave = 4;
    world.combo = 9;
    world.multiplier = 4;
    world.aimAngle = 0.6;
    // Set the wave up by hand (startWave would count it as wave 5):
    // wave 4, nine sparks still to spawn, banner mid-display.
    world.wave = 4;
    world.spawnLeft = 9;
    world.spawnTimer = 0.4;
    world.banner = { text: 'WAVE 4', sub: 'new sparks inbound', until: world.time + 1.2 };
    placeSpark(world, 'ember', 30, 290, 1.2);
    placeSpark(world, 'swift', 55, 260, 1.2);
    placeSpark(world, 'swift', 80, 310, 1.2);
    placeSpark(world, 'splitter', 10, 330, 1.2);
    placeSpark(world, 'armored', 120, 280, 1.2);
    placeSpark(world, 'ember', 150, 240, 1.2);
    placeSpark(world, 'ember', -30, 200, 1.2);
    world.spawnLeft = 9;
    stepFrames(world, 45, audio);
    world.pulses.push({ r: 190, max: 350 });
    return world;
  }

  // end: the game-over screen with a final score, wave and best.
  world.phase = PHASE.OVER;
  world.score = 2840;
  world.best = 3120;
  world.lives = 0;
  world.wave = 5;
  world.deflected = 47;
  world.breached = 3;
  world.newBest = false;
  world.overAt = world.time;
  placeSpark(world, 'ember', -60, 300, 1);
  placeSpark(world, 'swift', 100, 270, 1);
  stepFrames(world, 30, audio);
  world.phase = PHASE.OVER;
  return world;
}

export function shotName() {
  const q = new URLSearchParams(window.location.search);
  return q.get('shot') || '';
}

export function shotSeed() {
  const q = new URLSearchParams(window.location.search);
  return parseInt(q.get('seed') || '1', 10) || 1;
}
