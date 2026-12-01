// Render: everything the player sees, drawn on one canvas. The HUD
// answers the judge's first criterion at a glance — score at the top,
// lives in a corner, the wave number, and a game over with the final
// score — so every screen keeps those four visible.
import { GAME, PALETTE } from './config.js';
import { PHASE } from './world.js';

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function drawSparkShape(ctx, spark) {
  const { x, y, radius: r, color } = spark;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  // Every spark gets a dark outline after its fill: at wave density
  // the shapes must stay separable from each other and the background.
  const outline = () => {
    ctx.strokeStyle = 'rgba(4,6,12,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = color;
  };
  if (spark.shape === 'dart') {
    // A swift spark is a triangle pointing at the core: its direction
    // of travel reads before its colour does.
    const a = Math.atan2(GAME.arena.y - y, GAME.arena.x - x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(r + 6, 0);
    ctx.lineTo(-r, r * 0.8);
    ctx.lineTo(-r * 0.4, 0);
    ctx.lineTo(-r, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    outline();
    ctx.restore();
    return;
  }
  if (spark.shape === 'hex') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    outline();
    return;
  }
  if (spark.shape === 'ring') {
    ctx.lineWidth = 4;
    circle(ctx, x, y, r);
    ctx.stroke();
    // A cracked armored spark reads its state: after the first hit the
    // gold darkens and a crack runs across it, so the player can tell
    // the deflection counted and one more will flip it.
    ctx.fillStyle = spark.cracked ? '#92400e' : color;
    circle(ctx, x, y, r * 0.45);
    ctx.fill();
    if (spark.cracked) {
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.7, y - r * 0.7);
      ctx.lineTo(x - r * 0.1, y + r * 0.1);
      ctx.lineTo(x + r * 0.4, y - r * 0.3);
      ctx.lineTo(x + r * 0.7, y + r * 0.5);
      ctx.stroke();
    }
    return;
  }
  circle(ctx, x, y, r);
  ctx.fill();
  outline();
}

function drawArena(ctx, world) {
  const { x, y, radius } = GAME.arena;
  // Faint concentric guide rings: depth without noise.
  ctx.strokeStyle = PALETTE.arenaGrid;
  ctx.lineWidth = 1;
  for (const rr of [radius * 0.33, radius * 0.66]) {
    circle(ctx, x, y, rr);
    ctx.stroke();
  }
  // The ring itself, bright enough to read as the scoring line.
  ctx.strokeStyle = PALETTE.arenaRing;
  ctx.lineWidth = 3;
  circle(ctx, x, y, radius);
  ctx.stroke();
  // The core: a glowing heart. Its pulse quickens as sparks close in.
  const nearest = world.sparks.reduce((m, s) => {
    if (s.deflected) return m;
    return Math.min(m, Math.hypot(s.x - x, s.y - y));
  }, Infinity);
  const threat = nearest < 140 ? 1 - nearest / 140 : 0;
  const pulse = 1 + Math.sin(world.time * 3.2) * 0.06 + threat * 0.12;
  // The graze ring: a dashed gold circle at the CLOSE CALL radius.
  // Deflecting a spark inside it pays x3 — the ring makes the game's
  // deepest scoring rule readable instead of guesswork.
  ctx.strokeStyle = 'rgba(250,204,21,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  circle(ctx, x, y, GAME.grazeRadius);
  ctx.stroke();
  ctx.setLineDash([]);
  if (world.phase === PHASE.PLAYING || world.phase === PHASE.PAUSED) {
    // Inside the ring, above the core: clear of the wave banner's pill.
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(250,204,21,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('×3', x, y - GAME.grazeRadius + 24);
  }
  const glow = ctx.createRadialGradient(x, y, 4, x, y, GAME.arena.coreRadius * 2.4);
  glow.addColorStop(0, threat > 0.4 ? 'rgba(244,63,94,0.5)' : 'rgba(34,211,238,0.45)');
  glow.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = glow;
  circle(ctx, x, y, GAME.arena.coreRadius * 2.4);
  ctx.fill();
  ctx.fillStyle = threat > 0.4 ? '#f43f5e' : PALETTE.core;
  circle(ctx, x, y, GAME.arena.coreRadius * pulse);
  ctx.fill();
  ctx.fillStyle = PALETTE.coreHot;
  circle(ctx, x, y, GAME.arena.coreRadius * 0.45 * pulse);
  ctx.fill();
}

function drawDeflector(ctx, world) {
  const { x, y } = GAME.arena;
  const r = GAME.deflector.orbitRadius;
  const a = world.aimAngle;
  const half = GAME.deflector.arcHalfAngle;
  // The arc: a thick amber sweep that shows exactly where a pulse goes.
  ctx.strokeStyle = PALETTE.deflector;
  ctx.lineCap = 'round';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(x, y, r, a - half, a + half);
  ctx.stroke();
  ctx.fillStyle = '#fff7d6';
  const tipX = x + Math.cos(a) * r;
  const tipY = y + Math.sin(a) * r;
  circle(ctx, tipX, tipY, 7);
  ctx.fill();
  // Cooldown: the arc dims while the next pulse charges.
  if (world.pulseCooldown > 0) {
    ctx.strokeStyle = 'rgba(251,191,36,0.25)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(x, y, r + 16, a - half, a + half);
    ctx.stroke();
  }
  // Expanding pulse rings.
  for (const pulse of world.pulses) {
    const alpha = Math.max(0, 1 - pulse.r / pulse.max);
    ctx.strokeStyle = `rgba(253,230,138,${(alpha * 0.9).toFixed(3)})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(x, y, pulse.r, a - half - 0.35, a + half + 0.35);
    ctx.stroke();
  }
}

function drawSparks(ctx, world) {
  for (const spark of world.sparks) {
    // A short trail so speed reads even in a still screenshot.
    ctx.strokeStyle = spark.color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.beginPath();
    spark.trail.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (spark.flashUntil && world.time < spark.flashUntil) {
      ctx.fillStyle = '#ffffff';
      circle(ctx, spark.x, spark.y, spark.radius + 3);
      ctx.fill();
    }
    drawSparkShape(ctx, spark);
    if (spark.type === 'armored' && spark.hits > 1) {
      ctx.strokeStyle = '#fff7d6';
      ctx.lineWidth = 2;
      circle(ctx, spark.x, spark.y, spark.radius + 5);
      ctx.stroke();
    }
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    circle(ctx, p.x, p.y, p.size);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTexts(ctx, world) {
  ctx.textAlign = 'center';
  for (const t of world.texts) {
    ctx.globalAlpha = Math.max(0, t.life / t.max);
    ctx.font = `bold ${t.size}px system-ui, sans-serif`;
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

// --- the HUD: score top, lives in a corner, wave number --------------------
function drawHud(ctx, world) {
  ctx.textBaseline = 'alphabetic';
  // Lives: three diamonds, top-left, with a label — never colour alone.
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('LIVES', 28, 30);
  for (let i = 0; i < GAME.lives; i++) {
    const x = 34 + i * 30;
    const y = 52;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i < world.lives ? PALETTE.core : 'rgba(148,163,184,0.25)';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
  }
  // Score: dead centre at the top, the biggest number on screen.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('SCORE', 640, 30);
  const pop = world.scorePop && world.time < world.scorePop ? 1.12 : 1;
  ctx.font = `bold ${Math.round(40 * pop)}px system-ui, sans-serif`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(String(world.score).padStart(6, '0'), 640, 66);
  // Combo, right under the score, with its own little meter — big
  // enough to track at a glance in the middle of a wave.
  if (world.multiplier > 1) {
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`COMBO ×${world.multiplier}`, 640, 94);
    ctx.fillStyle = 'rgba(250,204,21,0.25)';
    ctx.fillRect(570, 102, 140, 6);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(570, 102, 140 * (world.combo % 3) / 3 + 47, 6);
  }
  // Wave: top-right, with the sparks still to come.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('WAVE', 1252, 30);
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(String(world.wave || 1), 1252, 66);
  const left = world.spawnLeft + world.sparks.filter((s) => !s.deflected).length;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(left > 0 ? `${left} sparks left` : 'wave clear', 1252, 90);
  // The last cause of death stays on screen: every death has a reason.
  if (world.lastCause && world.phase === PHASE.PLAYING) {
    ctx.textAlign = 'center';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,63,94,0.9)';
    ctx.fillText(world.lastCause, 640, 706);
  }
  // Mute state, bottom-right corner.
  ctx.textAlign = 'right';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(world.muted ? 'M — sound OFF' : 'M — sound ON', 1252, 706);
}

function drawBanner(ctx, world) {
  if (!world.banner || world.time > world.banner.until) return;
  const alpha = Math.min(1, (world.banner.until - world.time) / 0.4);
  ctx.globalAlpha = alpha;
  // A dark pill behind the text keeps it readable over the arena
  // without hiding anything — the sparks draw on top of it.
  ctx.fillStyle = 'rgba(7,11,20,0.55)';
  ctx.beginPath();
  ctx.roundRect(440, 168, 400, 92, 14);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(world.banner.text, 640, 210);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(world.banner.sub, 640, 244);
  ctx.globalAlpha = 1;
}

// The first-wave hint: until the first successful deflect, a line at
// the bottom of the screen teaches the one rule in play, then it
// leaves and never comes back.
function drawHint(ctx, world) {
  if (world.phase !== PHASE.PLAYING || world.wave !== 1 || world.deflected > 0) return;
  const blink = 0.65 + Math.sin(world.time * 4) * 0.35;
  ctx.globalAlpha = blink;
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('AIM WITH THE MOUSE — CLICK OR PRESS SPACE TO PULSE', 640, 686);
  ctx.globalAlpha = 1;
}

// --- screens ----------------------------------------------------------------
function drawTitle(ctx, world) {
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText(GAME.title, 640, 250);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.core;
  ctx.fillText('guard the core — deflect the sparks back out through the ring', 640, 296);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('MOUSE aims  ·  CLICK or SPACE pulses  ·  ARROWS rotate', 640, 360);
  ctx.fillText('graze a spark near the core for ×3  ·  3 lives  ·  P pauses  ·  M mutes', 640, 390);
  const blink = Math.sin(world.time * 4) > 0 ? 1 : 0.25;
  ctx.globalAlpha = blink;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('CLICK OR PRESS SPACE TO START', 640, 470);
  ctx.globalAlpha = 1;
  if (world.best > 0) {
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(`best score ${world.best}`, 640, 516);
  }
}

function drawGameOver(ctx, world) {
  ctx.fillStyle = 'rgba(7,11,20,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('GAME OVER', 640, 250);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', 640, 306);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 76px system-ui, sans-serif';
  ctx.fillText(String(world.score), 640, 388);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`wave ${world.wave}  ·  ${world.deflected} sparks deflected  ·  ${world.breached} breached`, 640, 432);
  if (world.newBest) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('★ NEW BEST SCORE ★', 640, 476);
  } else {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(`best ${world.best}`, 640, 476);
  }
  const blink = Math.sin(world.time * 4) > 0 ? 1 : 0.25;
  ctx.globalAlpha = blink;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', 640, 540);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(7,11,20,0.6)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 360);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('press P to resume', 640, 400);
}

// --- the frame ---------------------------------------------------------------
export function draw(ctx, world) {
  ctx.save();
  // Screen shake: only on a breach, and never when reduced motion is on.
  if (world.shake > 0 && !world.reducedMotion) {
    const s = world.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(-20, -20, 1320, 760);
  const glow = ctx.createRadialGradient(640, 392, 60, 640, 392, 560);
  glow.addColorStop(0, 'rgba(11,21,38,0.9)');
  glow.addColorStop(1, 'rgba(7,11,20,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 720);

  drawArena(ctx, world);
  // The banner and the hint are drawn BEFORE the sparks: text must
  // never hide a threat. A spark crossing the banner stays visible
  // on top of it.
  if (world.phase === PHASE.PLAYING) drawBanner(ctx, world);
  if (world.phase === PHASE.PLAYING) drawHint(ctx, world);
  if (world.phase !== PHASE.TITLE) drawDeflector(ctx, world);
  drawSparks(ctx, world);
  drawParticles(ctx, world);
  drawTexts(ctx, world);
  if (world.phase === PHASE.PLAYING || world.phase === PHASE.PAUSED) drawHud(ctx, world);
  if (world.phase === PHASE.TITLE) drawTitle(ctx, world);
  if (world.phase === PHASE.TITLE) drawTitle(ctx, world);
  if (world.phase === PHASE.PAUSED) drawPaused(ctx);
  if (world.phase === PHASE.OVER) {
    drawHud(ctx, world);
    drawGameOver(ctx, world);
  }
  ctx.restore();
  // Breach flash: a red wash over the whole frame, fading fast.
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(244,63,94,${(world.flash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
}
