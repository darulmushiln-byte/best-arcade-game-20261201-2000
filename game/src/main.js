// Main: the frame loop and the state machine. Fixed-timestep updates
// (the game reads game time, never wall time) so a hidden tab or a
// slow frame cannot change the simulation, and frame-stepping tests
// stay honest. Input is buffered during hit-stop, never eaten.
import { GAME, KEYS } from './config.js';
import { AudioManager } from './audio.js';
import { Input } from './input.js';
import { createWorld, loadBest, startGame, updateWorld, firePulse, PHASE } from './world.js';
import { draw } from './render.js';
import { buildShot, shotName, shotSeed } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = GAME.canvasWidth;
canvas.height = GAME.canvasHeight;

const audio = new AudioManager();
const input = new Input(canvas);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A silent stand-in for the shot scenes: the screenshot pass must not
// need an AudioContext, and no sound may play without a gesture.
const silentAudio = {
  init() {}, startMusic() {}, stopMusic() {}, setMuted() {},
  deflect() {}, score() {}, pulse() {}, breach() {}, split() {},
  waveStart() {}, gameOver() {}, click() {},
};

let world;
const shot = shotName();
if (shot) {
  audio.muted = true;
  world = buildShot(shot, shotSeed(), silentAudio);
  world.reducedMotion = true; // screenshots never shake
  draw(ctx, world);
  document.title = `SPARKWARDEN — ${shot}`;
} else {
  world = createWorld((Date.now() % 2147483647) | 0);
  world.reducedMotion = reducedMotion;
  loadBest(world);
  requestAnimationFrame(loop);
}

input.onKey = (code) => {
  if (KEYS.mute.includes(code)) {
    audio.init();
    audio.setMuted(!audio.muted);
    world.muted = audio.muted;
    return;
  }
  if (world.phase === PHASE.TITLE && KEYS.start.includes(code)) {
    audio.init();
    audio.click();
    startGame(world, audio);
    return;
  }
  if (world.phase === PHASE.OVER && (KEYS.restart.includes(code) || KEYS.start.includes(code))) {
    audio.init();
    audio.click();
    startGame(world, audio);
    return;
  }
  if (KEYS.restart.includes(code) && world.phase === PHASE.PLAYING) {
    startGame(world, audio);
    return;
  }
  if (KEYS.pause.includes(code) && (world.phase === PHASE.PLAYING || world.phase === PHASE.PAUSED)) {
    world.phase = world.phase === PHASE.PLAYING ? PHASE.PAUSED : PHASE.PLAYING;
  }
};

let lastTime = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function loop(now) {
  requestAnimationFrame(loop);
  const frameDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  world.muted = audio.muted;

  // Aim: the mouse sets the angle directly; arrow keys rotate it.
  // The mouse wins whenever it moves — keyboard-only play still works.
  const dx = input.mouse.x - GAME.arena.x;
  const dy = input.mouse.y - GAME.arena.y;
  if (Math.hypot(dx, dy) > 24) world.aimAngle = Math.atan2(dy, dx);
  if (input.held(KEYS.rotateLeft)) world.aimAngle -= 2.6 * frameDt;
  if (input.held(KEYS.rotateRight)) world.aimAngle += 2.6 * frameDt;

  // A click anywhere starts the game from the title or restarts from
  // game over; during play it queues a pulse.
  if (input.clicked) {
    if (world.phase === PHASE.TITLE || world.phase === PHASE.OVER) {
      audio.init();
      audio.click();
      startGame(world, audio);
    } else if (world.phase === PHASE.PLAYING) {
      input.pulseQueued = true;
    }
  }
  if ((input.pulseQueued || input.held(KEYS.pulse)) && world.phase === PHASE.PLAYING) {
    if (firePulse(world, audio)) input.pulseQueued = false;
  }

  if (world.phase === PHASE.PLAYING) {
    accumulator += frameDt;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      updateWorld(world, STEP, audio);
      accumulator -= STEP;
      steps++;
    }
    if (steps === 5) accumulator = 0; // a long hitch drops time, never spirals
  } else if (world.phase === PHASE.TITLE || world.phase === PHASE.OVER) {
    // The title and game-over screens keep their own slow time so the
    // background sparks drift and the prompts blink. Spawning, scoring
    // and breaches are all gated on PLAYING inside updateWorld.
    updateWorld(world, frameDt, audio);
  }

  draw(ctx, world);
  input.endFrame();
}
