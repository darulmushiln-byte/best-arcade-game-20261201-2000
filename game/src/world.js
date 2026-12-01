// World: the whole game state and its rules. One rule to learn —
// deflect the sparks before they reach the core — and one hundred
// rounds to master: escalating waves, new spark types, graze bonuses
// and a combo that pays for risk.
import { GAME, WAVES, SPARK_TYPES, BEST_KEY } from './config.js';
import { makeRandom } from './random.js';

export const PHASE = { TITLE: 'title', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' };

export function createWorld(seed) {
  const rng = makeRandom(seed);
  return {
    phase: PHASE.TITLE,
    seed,
    rng,
    time: 0,
    score: 0,
    best: 0,
    lives: GAME.lives,
    wave: 0,
    combo: 0,
    multiplier: 1,
    sparks: [],
    particles: [],
    texts: [],
    pulses: [], // expanding shockwave rings
    aimAngle: -Math.PI / 2, // deflector starts pointing up
    pulseCooldown: 0,
    spawnTimer: 0,
    spawnLeft: 0,
    betweenWaves: 0,
    banner: null, // { text, sub, until }
    shake: 0,
    flash: 0, // red flash strength after a breach
    hitStop: 0, // seconds the world freezes after a deflect
    deflected: 0,
    breached: 0,
    lastCause: '', // why the last life was lost, shown on the HUD
    newBest: false,
    overAt: 0,
  };
}

export function loadBest(world) {
  try {
    world.best = parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    world.best = 0;
  }
}

export function saveBest(world) {
  try {
    window.localStorage.setItem(BEST_KEY, String(world.best));
  } catch {
    // Storage may be unavailable (private mode, hosted sandbox): the
    // game plays on, the best score just does not persist.
  }
}

// --- waves -----------------------------------------------------------------
function waveTypes(wave) {
  const types = ['ember'];
  if (wave >= WAVES.unlock.swift) types.push('swift');
  if (wave >= WAVES.unlock.splitter) types.push('splitter');
  if (wave >= WAVES.unlock.armored) types.push('armored');
  return types;
}

export function startWave(world) {
  world.wave += 1;
  const count = WAVES.baseCount + WAVES.perWave * (world.wave - 1);
  world.spawnLeft = count;
  world.spawnTimer = 0.4;
  world.banner = {
    text: `WAVE ${world.wave}`,
    sub: waveTypes(world.wave).length > 1 ? 'new sparks inbound' : 'deflect them all',
    until: world.time + 1.2,
  };
}

function spawnInterval(world) {
  return Math.max(
    WAVES.spawnIntervalMin,
    WAVES.spawnIntervalStart - WAVES.spawnIntervalStep * (world.wave - 1),
  );
}

function spawnSpark(world) {
  const types = waveTypes(world.wave);
  // Later waves weight the new types in: the mix, not the count, is
  // what makes a wave feel different.
  const roll = world.rng.next();
  let type = 'ember';
  if (types.includes('armored') && roll > 0.9) type = 'armored';
  else if (types.includes('splitter') && roll > 0.78) type = 'splitter';
  else if (types.includes('swift') && roll > 0.55) type = 'swift';
  const def = SPARK_TYPES[type];
  const speed = world.rng.range(def.speed[0], def.speed[1])
    + Math.min(WAVES.speedCap, WAVES.speedStep * (world.wave - 1));
  const angle = world.rng.angle();
  const r = GAME.arena.radius + 18;
  return {
    type,
    x: GAME.arena.x + Math.cos(angle) * r,
    y: GAME.arena.y + Math.sin(angle) * r,
    vx: 0, vy: 0,
    speed,
    radius: def.radius,
    points: def.points,
    color: def.color,
    shape: def.shape,
    hits: type === 'armored' ? 2 : 1, // armored sparks take two deflections
    grazed: false,
    wobble: world.rng.range(0, Math.PI * 2),
    wobbleSpeed: world.rng.range(0.6, 1.6),
    trail: [],
  };
}

// --- scoring ---------------------------------------------------------------
export function addScore(world, basePoints, x, y, label) {
  const points = basePoints * world.multiplier;
  world.score += points;
  world.combo += 1;
  world.multiplier = Math.min(1 + Math.floor(world.combo / 3), GAME.comboCap);
  world.scorePop = world.time + 0.15; // the score number pops briefly
  world.texts.push({ x, y, text: `+${points}`, color: '#fde68a', life: 0.9, max: 0.9, size: 20 });
  if (label) {
    world.texts.push({ x, y: y - 26, text: label, color: '#22d3ee', life: 1.1, max: 1.1, size: 16 });
  }
}

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = world.rng.angle();
    const v = world.rng.range(speed * 0.4, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: world.rng.range(0.3, 0.7), max: 0.7,
      size: world.rng.range(2, 5), color,
    });
  }
}

// --- the pulse: deflect sparks inside the arc ------------------------------
export function firePulse(world, audio) {
  if (world.pulseCooldown > 0 || world.phase !== PHASE.PLAYING) return false;
  world.pulseCooldown = GAME.deflector.cooldownSeconds;
  world.pulses.push({ r: GAME.deflector.orbitRadius, max: GAME.deflector.pulseRange });
  audio.pulse();
  return true;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function deflectSpark(world, spark, audio) {
  const dx = spark.x - GAME.arena.x;
  const dy = spark.y - GAME.arena.y;
  const r = Math.hypot(dx, dy);
  spark.grazed = spark.grazed || r < GAME.grazeRadius;
  spark.hits -= 1;
  burst(world, spark.x, spark.y, spark.color, 10, 160);
  if (spark.hits > 0) {
    // Armored sparks stagger on the first hit: they slow, flash, and
    // crack — the second deflection is the one that pays.
    spark.speed *= 0.45;
    spark.flashUntil = world.time + 0.18;
    spark.cracked = true;
    audio.split();
    return;
  }
  // Flip the spark outward: it now flies for the ring, and scores when
  // it crosses it. A graze (deflected close to the core) pays triple.
  const outward = Math.atan2(dy, dx);
  spark.vx = Math.cos(outward) * 340;
  spark.vy = Math.sin(outward) * 340;
  spark.deflected = true;
  spark.scored = false;
  world.deflected += 1;
  world.hitStop = 0.055; // a short freeze on the hit, nothing else stops
  audio.deflect(spark.grazed);
  if (spark.type === 'splitter') {
    // A splitter breaks into two embers that keep coming in — the
    // deflection bought room, not safety.
    for (let i = 0; i < 2; i++) {
      const child = spawnSpark(world);
      child.type = 'ember';
      child.points = SPARK_TYPES.ember.points;
      child.color = SPARK_TYPES.ember.color;
      child.shape = 'dot';
      child.radius = SPARK_TYPES.ember.radius;
      child.x = spark.x + (i === 0 ? -14 : 14);
      child.y = spark.y;
      child.speed = SPARK_TYPES.ember.speed[0] + 20;
      world.sparks.push(child);
    }
    audio.split();
  }
}

// --- the frame update ------------------------------------------------------
export function updateWorld(world, dt, audio) {
  world.time += dt;
  if (world.pulseCooldown > 0) world.pulseCooldown -= dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 1.8);
  if (world.hitStop > 0) {
    world.hitStop -= dt;
    return; // the world freezes; particles and texts keep their own time
  }

  // Spawning, one spark at a time, until the wave's count is out.
  if (world.phase === PHASE.PLAYING && world.spawnLeft > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      world.sparks.push(spawnSpark(world));
      world.spawnLeft -= 1;
      world.spawnTimer = spawnInterval(world);
    }
  }

  // The pulse rings expand and deflect whatever they touch inside the arc.
  for (const pulse of world.pulses) pulse.r += GAME.deflector.pulseSpeed * dt;
  world.pulses = world.pulses.filter((p) => p.r < p.max + 40);
  for (const pulse of world.pulses) {
    for (const spark of world.sparks) {
      if (spark.deflected) continue;
      const dx = spark.x - GAME.arena.x;
      const dy = spark.y - GAME.arena.y;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const inBand = Math.abs(r - pulse.r) < GAME.deflector.pulseThickness + spark.radius;
      const inArc = Math.abs(angleDiff(ang, world.aimAngle)) < GAME.deflector.arcHalfAngle + 0.35;
      if (inBand && inArc) deflectSpark(world, spark, audio);
    }
  }

  // Move the sparks: inbound ones drift to the core with a wobble,
  // deflected ones fly straight out to the ring. Scoring and breaches
  // only happen while playing — on the title and game-over screens
  // the sparks are decoration and can never cost a life.
  const cx = GAME.arena.x;
  const cy = GAME.arena.y;
  const playing = world.phase === PHASE.PLAYING;
  const survivors = [];
  for (const spark of world.sparks) {
    if (spark.deflected) {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      const r = Math.hypot(spark.x - cx, spark.y - cy);
      if (playing && r > GAME.arena.radius + 14) {
        // Crossed the ring: it scores, with the graze bonus if earned.
        const mult = spark.grazed ? GAME.grazeMultiplier : 1;
        const label = spark.grazed ? 'CLOSE CALL ×3' : '';
        addScore(world, spark.points * mult, spark.x, spark.y, label);
        burst(world, spark.x, spark.y, spark.color, 8, 120);
        audio.score();
        continue;
      }
      if (r > GAME.arena.radius + 220) continue; // flew off, gone
      survivors.push(spark);
      continue;
    }
    const dx = cx - spark.x;
    const dy = cy - spark.y;
    const dist = Math.hypot(dx, dy) || 1;
    spark.wobble += spark.wobbleSpeed * dt;
    const wob = Math.sin(spark.wobble) * 22;
    const px = -dy / dist;
    const py = dx / dist;
    spark.x += (dx / dist) * spark.speed * dt + px * wob * dt;
    spark.y += (dy / dist) * spark.speed * dt + py * wob * dt;
    spark.trail.push({ x: spark.x, y: spark.y });
    if (spark.trail.length > 7) spark.trail.shift();
    if (playing && dist < GAME.arena.coreRadius + spark.radius) {
      breach(world, spark, audio);
      continue;
    }
    if (!playing && dist < GAME.arena.coreRadius + spark.radius) {
      // Decoration only: a spark that reaches the core on the title
      // or game-over screen loops back out to the rim.
      const a = world.rng.angle();
      spark.x = cx + Math.cos(a) * (GAME.arena.radius + 18);
      spark.y = cy + Math.sin(a) * (GAME.arena.radius + 18);
      spark.trail.length = 0;
    }
    survivors.push(spark);
  }
  world.sparks = survivors;

  // Particles and floating texts age out on their own clock.
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const t of world.texts) {
    t.y -= 34 * dt;
    t.life -= dt;
  }
  world.texts = world.texts.filter((t) => t.life > 0);

  // The wave is clear when nothing is left to spawn and nothing flies.
  if (world.phase === PHASE.PLAYING && world.spawnLeft === 0 && world.sparks.length === 0) {
    if (world.betweenWaves <= 0) {
      const bonus = WAVES.clearBonusPerWave * world.wave;
      world.score += bonus;
      world.texts.push({
        x: cx, y: cy - 120, text: `WAVE ${world.wave} CLEAR  +${bonus}`,
        color: '#4ade80', life: 1.6, max: 1.6, size: 24,
      });
      world.betweenWaves = WAVES.betweenWavesSeconds;
    } else {
      world.betweenWaves -= dt;
      if (world.betweenWaves <= 0) startWave(world);
    }
  }
}

function breach(world, spark, audio) {
  world.lives -= 1;
  world.breached += 1;
  world.combo = 0;
  world.multiplier = 1;
  world.shake = 9;
  world.flash = 0.85;
  const name = spark.type === 'ember' ? 'ember spark' : `${spark.type} spark`;
  world.lastCause = `a ${name} breached the core`;
  burst(world, spark.x, spark.y, '#f43f5e', 16, 220);
  world.texts.push({
    x: spark.x, y: spark.y - 20, text: 'BREACH!', color: '#f43f5e', life: 1.2, max: 1.2, size: 22,
  });
  audio.breach();
  if (world.lives <= 0) {
    world.phase = PHASE.OVER;
    world.overAt = world.time;
    world.newBest = world.score > world.best;
    if (world.newBest) {
      world.best = world.score;
      saveBest(world);
    }
    audio.stopMusic();
    audio.gameOver();
  }
}

export function startGame(world, audio) {
  world.phase = PHASE.PLAYING;
  world.score = 0;
  world.lives = GAME.lives;
  world.wave = 0;
  world.combo = 0;
  world.multiplier = 1;
  world.sparks = [];
  world.particles = [];
  world.texts = [];
  world.pulses = [];
  world.deflected = 0;
  world.breached = 0;
  world.lastCause = '';
  world.newBest = false;
  world.betweenWaves = 0;
  startWave(world);
  audio.init();
  audio.startMusic();
}
