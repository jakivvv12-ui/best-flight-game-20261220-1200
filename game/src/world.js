// Emberline Air Mail — the valley the mail flies over.
// Deterministic terrain: a flat patchwork valley floor, a winding river,
// mountains closing in on both sides, two grass strips, scattered pines and
// farmhouses. Pure functions of (x, z) so physics and rendering agree.

import { ROUTE } from './config.js';

// Small seeded RNG so every load grows the same valley.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stable 2D hash for field colours and scatter, in [0, 1).
export function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The river wanders down the valley; its centre line at distance z.
export function riverCenterX(z) {
  return 150 * Math.sin(z / 880) + 60 * Math.sin(z / 317 + 1.7);
}

export function isRiver(x, z) {
  // The river fades in from the south fields and out before Larkspur.
  const taper = Math.min(1, Math.max(0, (z - 500) / 220)) * Math.min(1, Math.max(0, (5600 - z) / 220));
  return Math.abs(x - riverCenterX(z)) < 26 * taper && taper > 0.25;
}

// Ground height in metres. Valley floor is 0; beyond the valley walls the
// ground climbs into ridges, and the far north closes with a headwall.
export function terrainHeight(x, z) {
  const ax = Math.abs(x);
  let h = 0;
  if (ax > ROUTE.valleyHalfWidthM) {
    const t = (ax - ROUTE.valleyHalfWidthM) / 700;
    h = 260 * t * t + 90 * t * Math.sin(z / 640 + (x > 0 ? 0 : 2.1));
    h = Math.max(0, h);
  }
  if (z > 6800) h = Math.max(h, Math.min(260, (z - 6800) * 0.18) * (0.75 + 0.35 * Math.sin(x / 430 + 1.3)));
  if (z < -500) h = Math.max(h, (-500 - z) * 0.3);
  return h;
}

// True when (x, z) sits on either grass strip, including its shoulders.
export function onRunway(x, z) {
  const inStrip = (r) => Math.abs(x) <= ROUTE.runwayHalfWidthM && z >= r.z0 && z <= r.z1;
  return inStrip(ROUTE.startRunway) || inStrip(ROUTE.destRunway);
}

export function onDestRunway(x, z) {
  const r = ROUTE.destRunway;
  return Math.abs(x) <= ROUTE.runwayHalfWidthM && z >= r.z0 && z <= r.z1;
}

// Patchwork field palette: wheat, pasture, plough, hay, young crop.
export const FIELD_COLORS = ['#c9a44e', '#7fa653', '#8a6a42', '#d9bc6a', '#5f9448', '#b5a05a', '#6f9e57'];

export function fieldColorAt(x, z) {
  const cell = 120;
  const ix = Math.floor(x / cell);
  const iz = Math.floor(z / cell);
  if (isRiver(x, z)) return hash2(ix, iz) > 0.5 ? '#4d7fa8' : '#568bb4';
  const h = terrainHeight(x, z);
  if (h > 120) return '#7d7468';
  if (h > 40) return '#6d7a52';
  if (h > 8) return '#7c8a58';
  return FIELD_COLORS[Math.floor(hash2(ix, iz) * FIELD_COLORS.length) % FIELD_COLORS.length];
}

// Scattered pines and farmhouses, grown once from the seed. Each prop is a
// billboard the renderer plants on the terrain.
export function growProps(seed = 20261220) {
  const rng = makeRng(seed);
  const props = [];
  for (let i = 0; i < 900; i++) {
    const z = -200 + rng() * 6800;
    const side = rng() < 0.5 ? -1 : 1;
    const x = side * (40 + rng() * 900);
    if (onRunway(x, z) || isRiver(x, z)) continue;
    const kind = rng() < 0.82 ? 'pine' : 'house';
    props.push({ x, z, kind, size: 0.8 + rng() * 0.7, tone: rng() });
  }
  // A few landmark farmhouses near the strips so the ends read at a glance.
  props.push({ x: 90, z: 300, kind: 'house', size: 1.4, tone: 0.2 });
  props.push({ x: -110, z: 5900, kind: 'house', size: 1.4, tone: 0.7 });
  props.push({ x: 130, z: 6050, kind: 'house', size: 1.2, tone: 0.4 });
  props.sort((a, b) => b.z - a.z);
  return props;
}

// Drifting cloud puffs between 260 m and 480 m.
export function growClouds(seed = 777) {
  const rng = makeRng(seed);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 2600,
      y: 260 + rng() * 220,
      z: rng() * 6800,
      w: 120 + rng() * 260,
      drift: 1.5 + rng() * 2.5,
    });
  }
  return clouds;
}
