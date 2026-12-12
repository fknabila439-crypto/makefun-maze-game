// Rendering: the maze under a flickering lantern. Explored corridors stay
// dimly remembered, unexplored dark is true black, and the exit beacon
// pierces the fog so the goal is always worth walking toward. The minimap
// inks in only the corridors the player has actually seen.

import { TILE, LANTERN_RADIUS, PALETTE } from './config.js';
import { cellKey } from './maze.js';

function cellVisible(game, x, y) {
  const dx = x + 0.5 - game.player.x / TILE;
  const dy = y + 0.5 - game.player.y / TILE;
  return dx * dx + dy * dy <= (LANTERN_RADIUS + 0.6) ** 2;
}

function drawFloor(ctx, game, view) {
  const { maze } = game;
  const x0 = Math.max(0, Math.floor(view.camX / TILE));
  const y0 = Math.max(0, Math.floor(view.camY / TILE));
  const x1 = Math.min(maze.cols - 1, Math.ceil((view.camX + view.w) / TILE));
  const y1 = Math.min(maze.rows - 1, Math.ceil((view.camY + view.h) / TILE));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const seen = game.explored.has(cellKey(x, y));
      const lit = cellVisible(game, x, y);
      if (!seen && !lit) continue;
      const sx = x * TILE - view.camX;
      const sy = y * TILE - view.camY;
      ctx.fillStyle = lit
        ? ((x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt)
        : PALETTE.floorSeen;
      ctx.fillRect(sx, sy, TILE, TILE);
      // A worn stone dot in each lit cell keeps the floor from reading flat.
      if (lit) {
        ctx.fillStyle = 'rgba(255, 220, 170, 0.05)';
        ctx.beginPath();
        ctx.arc(sx + TILE / 2, sy + TILE / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function wallSegment(ctx, x, y, w, h, lit) {
  ctx.fillStyle = lit ? PALETTE.wallFace : '#241a42';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = lit ? PALETTE.wallTop : '#2e2154';
  const cap = Math.min(5, h);
  ctx.fillRect(x, y, w, cap);
  ctx.fillStyle = lit ? PALETTE.wallEdge : 'rgba(107, 84, 168, 0.35)';
  ctx.fillRect(x, y, w, 1.6);
}

function drawWalls(ctx, game, view) {
  const { maze } = game;
  const thick = 9;
  const x0 = Math.max(0, Math.floor(view.camX / TILE) - 1);
  const y0 = Math.max(0, Math.floor(view.camY / TILE) - 1);
  const x1 = Math.min(maze.cols - 1, Math.ceil((view.camX + view.w) / TILE) + 1);
  const y1 = Math.min(maze.rows - 1, Math.ceil((view.camY + view.h) / TILE) + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const seen = game.explored.has(cellKey(x, y));
      const lit = cellVisible(game, x, y);
      if (!seen && !lit) continue;
      const cell = maze.cells[y][x];
      const sx = x * TILE - view.camX;
      const sy = y * TILE - view.camY;
      if (cell.n) wallSegment(ctx, sx - thick / 2, sy - thick / 2, TILE + thick, thick, lit);
      if (cell.s) wallSegment(ctx, sx - thick / 2, sy + TILE - thick / 2, TILE + thick, thick, lit);
      if (cell.w) wallSegment(ctx, sx - thick / 2, sy - thick / 2, thick, TILE + thick, lit);
      if (cell.e) wallSegment(ctx, sx + TILE - thick / 2, sy - thick / 2, thick, TILE + thick, lit);
    }
  }
}

function glowDot(ctx, x, y, radius, color, alpha) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStar(ctx, x, y, r, now) {
  const pulse = 1 + Math.sin(now / 280 + x) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(now / 900 + x * 0.01) * 0.25);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = PALETTE.amberHot;
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKey(ctx, x, y, now) {
  const bob = Math.sin(now / 320 + x * 0.02) * 2.5;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = PALETTE.violet;
  ctx.fillStyle = PALETTE.violet;
  ctx.shadowColor = PALETTE.violet;
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(-5, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, 0);
  ctx.moveTo(9, 0);
  ctx.lineTo(9, 6);
  ctx.moveTo(13, 0);
  ctx.lineTo(13, 7);
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, sx, sy, now) {
  const shimmer = 0.75 + Math.sin(now / 240) * 0.25;
  ctx.save();
  ctx.globalAlpha = shimmer;
  ctx.fillStyle = 'rgba(120, 84, 255, 0.20)';
  ctx.fillRect(sx + 3, sy + 3, TILE - 6, TILE - 6);
  ctx.strokeStyle = PALETTE.violet;
  ctx.lineWidth = 3;
  ctx.shadowColor = PALETTE.violet;
  ctx.shadowBlur = 10;
  for (let i = 0; i < 4; i++) {
    const bx = sx + 8 + i * ((TILE - 16) / 3);
    ctx.beginPath();
    ctx.moveTo(bx, sy + 5);
    ctx.lineTo(bx, sy + TILE - 5);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(sx + 4, sy + TILE / 2);
  ctx.lineTo(sx + TILE - 4, sy + TILE / 2);
  ctx.stroke();
  ctx.restore();
}

function drawPortal(ctx, x, y, now, hue) {
  ctx.save();
  ctx.translate(x, y);
  for (let ring = 0; ring < 3; ring++) {
    ctx.save();
    ctx.rotate(now / (700 + ring * 260) * (ring % 2 ? -1 : 1));
    ctx.strokeStyle = hue;
    ctx.globalAlpha = 0.85 - ring * 0.22;
    ctx.lineWidth = 3 - ring * 0.6;
    ctx.shadowColor = hue;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, 13 - ring * 3.4, ring * 0.9, ring * 0.9 + Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawExit(ctx, game, view, now) {
  const { exit } = game.maze;
  const x = (exit.x + 0.5) * TILE - view.camX;
  const y = (exit.y + 0.5) * TILE - view.camY;
  const lit = cellVisible(game, exit.x, exit.y);
  // The beacon: a column of light and a halo that pierce the fog, so the
  // goal glows on the horizon long before its corridor is found.
  ctx.save();
  const beam = ctx.createLinearGradient(x, y - 150, x, y + 10);
  beam.addColorStop(0, 'rgba(77, 227, 194, 0)');
  beam.addColorStop(1, 'rgba(77, 227, 194, 0.30)');
  ctx.fillStyle = beam;
  ctx.fillRect(x - 9, y - 150, 18, 160);
  ctx.restore();
  glowDot(ctx, x, y, 66 + Math.sin(now / 300) * 8, 'rgba(77, 227, 194, 0.55)', 0.8);
  if (!lit && !game.explored.has(cellKey(exit.x, exit.y))) return;
  // The doorway itself: an arch with steps and a teal flame.
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0d2b26';
  ctx.strokeStyle = PALETTE.teal;
  ctx.lineWidth = 3;
  ctx.shadowColor = PALETTE.teal;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(-13, 16);
  ctx.lineTo(-13, -6);
  ctx.arc(0, -6, 13, Math.PI, 0);
  ctx.lineTo(13, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const flick = Math.sin(now / 130) * 1.6;
  ctx.fillStyle = '#b8fff0';
  ctx.beginPath();
  ctx.moveTo(0, -12 + flick);
  ctx.quadraticCurveTo(6, -2, 3.4, 6);
  ctx.quadraticCurveTo(0, 10, -3.4, 6);
  ctx.quadraticCurveTo(-6, -2, 0, -12 + flick);
  ctx.fill();
  ctx.fillStyle = 'rgba(184, 255, 240, 0.85)';
  ctx.font = '700 10px "Avenir Next", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', 0, 29);
  ctx.restore();
}

function drawSentry(ctx, sentry, view, now) {
  const x = sentry.x - view.camX;
  const y = sentry.y - view.camY;
  const bob = Math.sin(now / 300 + sentry.phase) * 1.8;
  ctx.save();
  ctx.translate(x, y + bob);
  glowDot(ctx, 0, 0, 34, 'rgba(255, 107, 138, 0.35)', 0.55);
  // Robe
  ctx.fillStyle = '#2a1440';
  ctx.strokeStyle = 'rgba(255, 107, 138, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.quadraticCurveTo(12, -8, 11, 13);
  ctx.quadraticCurveTo(0, 17, -11, 13);
  ctx.quadraticCurveTo(-12, -8, 0, -15);
  ctx.fill();
  ctx.stroke();
  // Pale mask with one watching eye, turned toward its patrol heading.
  ctx.fillStyle = '#e8ddff';
  ctx.beginPath();
  ctx.ellipse(sentry.faceX * 2.5, -7, 6.4, 7.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.rose;
  ctx.shadowColor = PALETTE.rose;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(sentry.faceX * 4.5, -7, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, game, view, now) {
  const p = game.player;
  const x = p.x - view.camX;
  const y = p.y - view.camY;
  const bob = p.moving ? Math.abs(Math.sin(now / 95)) * 2.2 : Math.sin(now / 600) * 0.8;
  ctx.save();
  ctx.translate(x, y - bob);
  // Cloak
  ctx.fillStyle = '#7a3b1e';
  ctx.strokeStyle = 'rgba(255, 196, 110, 0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.quadraticCurveTo(11, -7, 10, 12);
  ctx.quadraticCurveTo(0, 16, -10, 12);
  ctx.quadraticCurveTo(-11, -7, 0, -14);
  ctx.fill();
  ctx.stroke();
  // Hood and face in shadow
  ctx.fillStyle = '#93502a';
  ctx.beginPath();
  ctx.arc(p.faceX * 2, -8, 7.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b1608';
  ctx.beginPath();
  ctx.ellipse(p.faceX * 3.4, -7.4, 4.6, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.amberHot;
  ctx.beginPath();
  ctx.arc(p.faceX * 4.6 - 1.8, -8, 1.05, 0, Math.PI * 2);
  ctx.arc(p.faceX * 4.6 + 1.8, -8, 1.05, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward the facing side, swinging as you walk.
  const swing = p.moving ? Math.sin(now / 150) * 3 : Math.sin(now / 700) * 1.2;
  const lx = p.faceX * 13 + swing * 0.4;
  const ly = 3 + Math.abs(swing) * 0.5;
  ctx.strokeStyle = 'rgba(255, 217, 138, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(p.faceX * 6, -2);
  ctx.lineTo(lx, ly - 6);
  ctx.stroke();
  glowDot(ctx, lx, ly, 30, 'rgba(255, 184, 77, 0.8)', 0.9);
  ctx.fillStyle = '#3a2a12';
  ctx.fillRect(lx - 4.4, ly - 6, 8.8, 11);
  ctx.fillStyle = PALETTE.amberHot;
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 16;
  ctx.fillRect(lx - 2.8, ly - 4, 5.6, 7.4);
  ctx.restore();
}

function drawHintPath(ctx, game, view, now) {
  if (!game.hintPath || game.hintUntil < now) return;
  const fade = Math.min(1, (game.hintUntil - now) / 600);
  ctx.save();
  ctx.globalAlpha = 0.85 * fade;
  ctx.strokeStyle = PALETTE.amberHot;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([2, 13]);
  ctx.lineDashOffset = -now / 28;
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  game.hintPath.forEach((cell, i) => {
    const x = (cell.x + 0.5) * TILE - view.camX;
    const y = (cell.y + 0.5) * TILE - view.camY;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawFog(ctx, game, view, now) {
  const px = game.player.x - view.camX;
  const py = game.player.y - view.camY;
  const flicker = Math.sin(now / 170) * 4 + Math.sin(now / 61) * 2.4;
  const radius = LANTERN_RADIUS * TILE + flicker;
  const grad = ctx.createRadialGradient(px, py, radius * 0.34, px, py, radius * 1.62);
  grad.addColorStop(0, 'rgba(5, 3, 16, 0)');
  grad.addColorStop(0.55, 'rgba(5, 3, 16, 0.42)');
  grad.addColorStop(0.82, 'rgba(5, 3, 16, 0.88)');
  grad.addColorStop(1, 'rgba(5, 3, 16, 0.985)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  // Warm heart of the lantern light.
  glowDot(ctx, px, py, radius * 0.85, 'rgba(255, 176, 84, 0.20)', 1);
}

export function drawScene(ctx, game, view, now) {
  ctx.fillStyle = PALETTE.fog;
  ctx.fillRect(0, 0, view.w, view.h);
  drawFloor(ctx, game, view);

  const { maze } = game;
  for (const star of game.starsLeft) {
    if (!cellVisible(game, star.x, star.y)) continue;
    drawStar(ctx, (star.x + 0.5) * TILE - view.camX, (star.y + 0.5) * TILE - view.camY, 10, now);
  }
  for (const key of game.keysLeft) {
    if (!cellVisible(game, key.x, key.y)) continue;
    drawKey(ctx, (key.x + 0.5) * TILE - view.camX, (key.y + 0.5) * TILE - view.camY, now);
  }
  for (const portal of maze.portals) {
    for (const end of [portal.a, portal.b]) {
      if (!cellVisible(game, end.x, end.y)) continue;
      drawPortal(ctx, (end.x + 0.5) * TILE - view.camX, (end.y + 0.5) * TILE - view.camY, now, PALETTE.teal);
    }
  }
  drawWalls(ctx, game, view);
  for (const gate of game.gatesShut) {
    if (!cellVisible(game, gate.x, gate.y) && !game.explored.has(cellKey(gate.x, gate.y))) continue;
    drawGate(ctx, gate.x * TILE - view.camX, gate.y * TILE - view.camY, now);
  }
  drawHintPath(ctx, game, view, now);

  // Ember trail: fading footprints of lamplight where you have just walked.
  for (const ember of game.embers) {
    const t = 1 - ember.age / ember.life;
    if (t <= 0) continue;
    glowDot(ctx, ember.x - view.camX, ember.y - view.camY, 13 * t + 3, 'rgba(255, 166, 66, 0.5)', t * 0.5);
  }
  for (const sentry of game.sentries) {
    const cellX = Math.floor(sentry.x / TILE);
    const cellY = Math.floor(sentry.y / TILE);
    if (cellVisible(game, cellX, cellY)) drawSentry(ctx, sentry, view, now);
  }
  drawPlayer(ctx, game, view, now);

  for (const p of game.particles) {
    const t = 1 - p.age / p.life;
    if (t <= 0) continue;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x - view.camX, p.y - view.camY, p.size * t + 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawFog(ctx, game, view, now);
  drawExit(ctx, game, view, now);
}

// The map that fills as you go: parchment-dark, corridors inked in amber
// where explored, the exit marked once seen, you a bright dot.
export function drawMinimap(ctx, game, w, h) {
  const { maze } = game;
  ctx.fillStyle = '#0a0716';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w / maze.cols, h / maze.rows);
  const ox = (w - maze.cols * scale) / 2;
  const oy = (h - maze.rows * scale) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!game.explored.has(cellKey(x, y))) continue;
      const cell = maze.cells[y][x];
      const sx = ox + x * scale;
      const sy = oy + y * scale;
      ctx.fillStyle = 'rgba(255, 196, 110, 0.20)';
      ctx.fillRect(sx, sy, scale, scale);
      ctx.strokeStyle = 'rgba(255, 217, 138, 0.75)';
      ctx.lineWidth = Math.max(1, scale * 0.16);
      ctx.beginPath();
      if (cell.n) { ctx.moveTo(sx, sy); ctx.lineTo(sx + scale, sy); }
      if (cell.s) { ctx.moveTo(sx, sy + scale); ctx.lineTo(sx + scale, sy + scale); }
      if (cell.w) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + scale); }
      if (cell.e) { ctx.moveTo(sx + scale, sy); ctx.lineTo(sx + scale, sy + scale); }
      ctx.stroke();
    }
  }
  for (const star of game.starsLeft) {
    if (!game.explored.has(cellKey(star.x, star.y))) continue;
    ctx.fillStyle = PALETTE.amberHot;
    ctx.beginPath();
    ctx.arc(ox + (star.x + 0.5) * scale, oy + (star.y + 0.5) * scale, Math.max(1.8, scale * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const gate of game.gatesShut) {
    if (!game.explored.has(cellKey(gate.x, gate.y))) continue;
    ctx.fillStyle = PALETTE.violet;
    ctx.fillRect(ox + gate.x * scale + 1, oy + gate.y * scale + 1, scale - 2, scale - 2);
  }
  if (game.explored.has(cellKey(maze.exit.x, maze.exit.y))) {
    const ex = ox + (maze.exit.x + 0.5) * scale;
    const ey = oy + (maze.exit.y + 0.5) * scale;
    ctx.fillStyle = PALETTE.teal;
    ctx.shadowColor = PALETTE.teal;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(2.6, scale * 0.34), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  const px = ox + (game.player.x / TILE) * scale;
  const py = oy + (game.player.y / TILE) * scale;
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.8, scale * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}
