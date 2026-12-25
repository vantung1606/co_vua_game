import * as THREE from 'three';
import { paint, seeded, TAU } from './kit.js';

const wobble = (ctx, rnd, x, y, len, angle, steps, jitter) => {
  ctx.beginPath();
  ctx.moveTo(x, y);
  let a = angle;
  for (let i = 0; i < steps; i++) {
    a += (rnd() - 0.5) * jitter;
    x += Math.cos(a) * (len / steps);
    y += Math.sin(a) * (len / steps);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
};

/** Repeats a mark across the edges it crosses, so the texture tiles. */
const wrapped = (x, y, reach, s, draw) => {
  for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
    const [px, py] = [x + dx, y + dy];
    if (px + reach > 0 && px - reach < s && py + reach > 0 && py - reach < s) draw(px, py);
  }
};

const blotch = (ctx, rnd, s, colors, count, rMin, rMax, alpha) => {
  for (let i = 0; i < count; i++) {
    const r = rMin + rnd() * (rMax - rMin);
    const x = rnd() * s;
    const y = rnd() * s;
    const color = colors[Math.floor(rnd() * colors.length)];
    ctx.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    wrapped(x, y, r, s, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, color);
      g.addColorStop(1, color.startsWith('#') ? `${color}00` : 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  ctx.globalAlpha = 1;
};

const grain = (ctx, rnd, s, count, light, dark) => {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rnd() > 0.5 ? light : dark;
    const r = 0.6 + rnd() * 1.8;
    ctx.fillRect(rnd() * s, rnd() * s, r, r);
  }
};

/** Polished stone with soft clouds and thin veins. */
export const marble = (base, cloud, vein, seed = 1, repeat = [0.28, 0.28], veins = 11) => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  blotch(ctx, rnd, s, cloud, 34, 40, 150, 0.4);
  ctx.strokeStyle = vein;
  ctx.lineCap = 'round';
  for (let i = 0; i < veins; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const a = 0.6 + rnd() * 0.7;
    [[7, 0.1], [2.4, 0.3], [1, 0.55]].forEach(([w, alpha]) => {
      ctx.lineWidth = w;
      ctx.globalAlpha = alpha;
      wrapped(x, y, 420, s, (px, py) => wobble(ctx, seeded(seed * 97 + i), px, py, 420, a, 26, 0.75));
    });
  }
  ctx.globalAlpha = 1;
}, { repeat });

/** Long-grained timber. The grain runs along U. */
export const timber = (base, dark, light, seed = 1, repeat = [0.3, 0.3]) => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 150; i++) {
    ctx.strokeStyle = rnd() > 0.42 ? dark : light;
    ctx.globalAlpha = 0.08 + rnd() * 0.2;
    ctx.lineWidth = 0.8 + rnd() * 4;
    const y = rnd() * s;
    const amp = rnd() * 9;
    const f = 1 + Math.floor(rnd() * 2);
    const p = rnd() * TAU;
    ctx.beginPath();
    for (let x = 0; x <= s; x += 16) ctx.lineTo(x, y + Math.sin((x / s) * TAU * f + p) * amp);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const x = 60 + rnd() * (s - 120);
    const y = 40 + rnd() * (s - 80);
    for (let r = 17; r > 2; r -= 4) {
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.9, r * 0.8, 0, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}, { repeat });

/** Rough stone, sand, plaster, moss: clouds plus speckle. */
export const mineral = (base, clouds, seed = 1, repeat = [0.3, 0.3], speck = 5000, cracks = 0, crackColor = 'rgba(0,0,0,0.5)') => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  blotch(ctx, rnd, s, clouds, 60, 18, 110, 0.36);
  grain(ctx, rnd, s, speck, 'rgba(255,255,255,0.10)', 'rgba(0,0,0,0.13)');
  ctx.strokeStyle = crackColor;
  for (let i = 0; i < cracks; i++) {
    ctx.lineWidth = 0.8 + rnd() * 2;
    const [x, y, len, a] = [rnd() * s, rnd() * s, 130 + rnd() * 220, rnd() * TAU];
    wrapped(x, y, len, s, (px, py) => wobble(ctx, seeded(seed * 53 + i), px, py, len, a, 13, 1.5));
  }
}, { repeat });

/** Frozen water: pale haze, white fracture lines, trapped bubbles. */
export const frost = (base, haze, seed = 1, repeat = [0.22, 0.22]) => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  blotch(ctx, rnd, s, haze, 34, 40, 170, 0.45);
  for (let i = 0; i < 15; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const a = rnd() * TAU;
    [[6, 0.09], [1.5, 0.75]].forEach(([w, alpha]) => {
      const twin = seeded(seed * 31 + i);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = w;
      ctx.globalAlpha = alpha;
      wobble(ctx, twin, x, y, 170 + (i % 4) * 90, a, 9, 1.3);
    });
  }
  for (let i = 0; i < 110; i++) {
    ctx.globalAlpha = 0.15 + rnd() * 0.35;
    ctx.beginPath();
    ctx.arc(rnd() * s, rnd() * s, 0.8 + rnd() * 2.6, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}, { repeat });

/** Printed circuit traces with pads. */
export const circuit = (base, trace, seed = 1, repeat = [0.31, 0.31], density = 46) => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  const u = 16;
  ctx.strokeStyle = trace;
  ctx.fillStyle = trace;
  for (let i = 0; i < density; i++) {
    ctx.globalAlpha = 0.12 + rnd() * 0.32;
    ctx.lineWidth = rnd() > 0.8 ? 3 : 1.5;
    let x = Math.floor(rnd() * 32) * u;
    let y = Math.floor(rnd() * 32) * u;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      const len = (1 + Math.floor(rnd() * 5)) * u * (rnd() > 0.5 ? 1 : -1);
      const pick = Math.floor(rnd() * 3);
      if (pick !== 1) x += len;
      if (pick !== 0) y += len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}, { repeat });

/** Night enamel sprinkled with stars and a few constellations. */
export const starlit = (base, ink, seed = 1, repeat = [0.31, 0.31]) => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  blotch(ctx, rnd, s, [ink], 12, 60, 170, 0.12);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  for (let i = 0; i < 170; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.7;
    ctx.beginPath();
    ctx.arc(rnd() * s, rnd() * s, rnd() > 0.92 ? 3.2 : 0.7 + rnd(), 0, TAU);
    ctx.fill();
  }
  for (let c = 0; c < 5; c++) {
    let x = rnd() * s;
    let y = rnd() * s;
    for (let k = 0; k < 4; k++) {
      const nx = x + (rnd() - 0.5) * 150;
      const ny = y + (rnd() - 0.5) * 150;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(nx, ny, 3.4, 0, TAU);
      ctx.fill();
      x = nx;
      y = ny;
    }
  }
  ctx.globalAlpha = 1;
}, { repeat });

/** Coursed masonry: `rows` courses per repeat, joints offset. */
export const masonry = (base, joint, clouds, seed = 1, repeat = [0.25, 0.25], rows = 4, perRow = 3) => paint(512, (ctx, s) => {
  const rnd = seeded(seed);
  ctx.fillStyle = joint;
  ctx.fillRect(0, 0, s, s);
  const h = s / rows;
  const w = s / perRow;
  const c = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    for (let i = -1; i <= perRow; i++) {
      const wrapped = seeded(seed * 13 + r * 31 + ((i + perRow) % perRow));
      c.set(base).offsetHSL(0, 0, (wrapped() - 0.5) * 0.1);
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.beginPath();
      ctx.roundRect(i * w + (r % 2) * (w / 2) + 3, r * h + 3, w - 6, h - 6, 7);
      ctx.fill();
    }
  }
  blotch(ctx, rnd, s, clouds, 40, 20, 90, 0.25);
  grain(ctx, rnd, s, 3600, 'rgba(255,255,255,0.10)', 'rgba(0,0,0,0.13)');
}, { repeat });
