// Emberline Air Mail — chase-view renderer.
// A pseudo-3D valley drawn with plain canvas paths: patchwork fields and a
// river below, ridges closing in on both sides, mail rings and grass strips
// ahead, and the little mail plane large in frame with its shadow on the
// ground. The camera rolls part-way with the bank so turns feel flown.

import { ROUTE } from './config.js';
import { terrainHeight, fieldColorAt, hash2, riverCenterX } from './world.js';

const DEG = Math.PI / 180;

const SKIES = {
  morning: { top: '#6ea8dd', mid: '#c8dfef', horizon: '#f7dcab', sun: '#fff3c4', sunY: 0.30, fog: '#e9dfc4', ridgeFar: '#8fa8c8', ridgeNear: '#6d86a8' },
  midday: { top: '#4f9fe0', mid: '#b9dcf4', horizon: '#eef3dc', sun: '#fffbe8', sunY: 0.16, fog: '#dfead8', ridgeFar: '#93b4cc', ridgeNear: '#718fae' },
  dusk: { top: '#35436e', mid: '#a8668a', horizon: '#f79c5e', sun: '#ffb347', sunY: 0.46, fog: '#c99a7e', ridgeFar: '#6a5f86', ridgeNear: '#4c4468' },
  night: { top: '#141c38', mid: '#2c3358', horizon: '#6a4a5e', sun: '#ffb347', sunY: 0.52, fog: '#4a4058', ridgeFar: '#3c3a5c', ridgeNear: '#2c2a44' },
};

function parseColor(color) {
  if (color[0] === '#') {
    return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  }
  const m = color.match(/\d+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
}
function mix(a, b, t) {
  const ca = parseColor(a), cb = parseColor(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(ca[2] + (cb[2] - ca[2]) * t)})`;
}
function shade(color, f) {
  const c = parseColor(color);
  return `rgb(${Math.min(255, Math.round(c[0] * f))},${Math.min(255, Math.round(c[1] * f))},${Math.min(255, Math.round(c[2] * f))})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 800;
  const particles = [];
  let shake = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(kind, x, alt, z) {
    const n = kind === 'smoke' ? 26 : 14;
    for (let i = 0; i < n; i++) {
      particles.push({
        kind, x: x + (Math.random() - 0.5) * 6, y: alt + Math.random() * 1.5, z: z + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 3,
        life: 0, maxLife: 0.9 + Math.random() * 0.9, size: 1.4 + Math.random() * 2.2,
      });
    }
    if (particles.length > 260) particles.splice(0, particles.length - 260);
  }

  function draw(view) {
    const { plane: s, mission, props, clouds, time } = view;
    shake = Math.max(0, shake - 0.02);
    const skyName = mission.sky;
    let sky = SKIES[skyName];
    let duskT = 0;
    if (skyName === 'dusk') {
      duskT = Math.min(1, s.time / 320);
      sky = {
        top: mix(SKIES.dusk.top, SKIES.night.top, duskT),
        mid: mix(SKIES.dusk.mid, SKIES.night.mid, duskT),
        horizon: mix(SKIES.dusk.horizon, SKIES.night.horizon, duskT),
        sun: SKIES.dusk.sun, sunY: SKIES.dusk.sunY + duskT * 0.08,
        fog: mix(SKIES.dusk.fog, SKIES.night.fog, duskT),
        ridgeFar: mix(SKIES.dusk.ridgeFar, SKIES.night.ridgeFar, duskT),
        ridgeNear: mix(SKIES.dusk.ridgeNear, SKIES.night.ridgeNear, duskT),
      };
    }

    const hRad = s.headingDeg * DEG;
    const sinH = Math.sin(hRad), cosH = Math.cos(hRad);
    const cam = {
      x: s.x - sinH * 26,
      z: s.z - cosH * 26,
      y: Math.max(s.alt + 9, terrainHeight(s.x, s.z) + 3),
    };
    const cx = W / 2, cy = H / 2;
    const focal = H * 0.95;
    const camPitch = (-s.pitchDeg * 0.32 + 6.5) * DEG;
    const horizonY = cy + Math.tan(camPitch) * focal;
    const worldRoll = -s.bankDeg * 0.55 * DEG;
    const shX = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
    const shY = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0;

    function project(x, y, z) {
      const dx = x - cam.x, dz = z - cam.z;
      const fwd = dx * sinH + dz * cosH;
      if (fwd < 2) return null;
      const right = dx * cosH - dz * sinH;
      const scale = focal / fwd;
      return { x: cx + right * scale, y: horizonY - (y - cam.y) * scale, scale, fwd };
    }

    // ---- Sky, sun, far ridges (screen space, gentle parallax) ----
    const grad = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    grad.addColorStop(0, sky.top); grad.addColorStop(0.62, sky.mid); grad.addColorStop(1, sky.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(cx + shX, cy + shY);
    ctx.rotate(worldRoll);
    ctx.translate(-cx, -cy);

    const sunX = cx + Math.sin(hRad * 0.4) * -W * 0.18 + W * 0.16;
    const sunY = horizonY - H * (0.5 - sky.sunY) * 0.55;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
    sunGlow.addColorStop(0, sky.sun); sunGlow.addColorStop(0.25, 'rgba(255,220,150,0.55)'); sunGlow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, skyName === 'dusk' ? 30 : 20, 0, Math.PI * 2); ctx.fill();

    drawRidge(sky.ridgeFar, 0.55, 26, cam, s);
    drawRidge(sky.ridgeNear, 0.85, 46, cam, s);

    // ---- Terrain mesh, far bands first ----
    const zBands = [];
    let zd = -30;
    while (zd < 3600) { zBands.push(zd); zd += 16 + Math.max(0, zd) * 0.05; }
    for (let bi = zBands.length - 2; bi >= 0; bi--) {
      const z0 = cam.z + zBands[bi], z1 = cam.z + zBands[bi + 1];
      const fwdMid = zBands[bi];
      const fogT = Math.min(0.92, Math.max(0, fwdMid / 3000));
      for (let gx = -1320; gx < 1320; gx += 88) {
        const wx = Math.round((cam.x + gx) / 88) * 88;
        const c00 = project(wx, terrainHeight(wx, z0), z0);
        const c10 = project(wx + 88, terrainHeight(wx + 88, z0), z0);
        const c11 = project(wx + 88, terrainHeight(wx + 88, z1), z1);
        const c01 = project(wx, terrainHeight(wx, z1), z1);
        if (!c00 || !c10 || !c11 || !c01) continue;
        const mx = wx + 44, mz = (z0 + z1) / 2;
        let col = fieldColorAt(mx, mz);
        const vary = 0.97 + hash2(Math.floor(mx / 88), Math.floor(mz / 88)) * 0.06;
        col = shade(col, vary);
        if (fogT > 0.02) col = mix(col, sky.fog, fogT);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(c00.x, c00.y); ctx.lineTo(c10.x, c10.y); ctx.lineTo(c11.x, c11.y); ctx.lineTo(c01.x, c01.y);
        ctx.closePath(); ctx.fill();
      }
    }

    drawRunway(ROUTE.startRunway, false, project, s, duskT);
    drawRunway(ROUTE.destRunway, true, project, s, duskT);

    // ---- Props, far to near ----
    const visible = [];
    for (const p of props) {
      const dx = p.x - cam.x, dz = p.z - cam.z;
      const fwd = dx * sinH + dz * cosH;
      if (fwd < 4 || fwd > 1150) continue;
      const right = dx * cosH - dz * sinH;
      if (Math.abs(right) > fwd * 1.35) continue;
      visible.push({ p, fwd });
    }
    visible.sort((a, b) => b.fwd - a.fwd);
    for (const { p } of visible) drawProp(p, project);

    // ---- Clouds: soft, high, never filling the windscreen ----
    for (const c of clouds) {
      const driftedX = c.x + ((time * c.drift) % 400);
      const pr = project(driftedX, c.y, c.z);
      if (!pr || pr.fwd > 2400 || pr.fwd < 380) continue;
      const w = Math.min(340, c.w * pr.scale);
      if (w < 14) continue;
      const top = skyName === 'dusk' ? 'rgba(255,216,196,0.66)' : 'rgba(255,255,255,0.7)';
      const under = skyName === 'dusk' ? 'rgba(150,110,140,0.4)' : 'rgba(190,205,225,0.45)';
      ctx.fillStyle = under;
      ellipse(pr.x, pr.y + w * 0.06, w * 0.46, w * 0.12);
      ctx.fillStyle = top;
      ellipse(pr.x, pr.y, w * 0.5, w * 0.15);
      ellipse(pr.x - w * 0.26, pr.y - w * 0.045, w * 0.28, w * 0.11);
      ellipse(pr.x + w * 0.28, pr.y - w * 0.03, w * 0.3, w * 0.115);
    }

    // ---- Mail rings ----
    const nextIdx = mission.rings.findIndex((_, i) => !s.ringsTaken[i]);
    mission.rings.forEach((ring, i) => {
      const pr = project(ring.x, ring.y, ring.z);
      if (!pr || pr.fwd > 2600) return;
      const r = Math.max(3, 16 * pr.scale);
      const squash = 0.3 + 0.7 * Math.abs(cosH);
      const taken = s.ringsTaken[i];
      const isNext = i === nextIdx;
      if (isNext) {
        const beam = ctx.createLinearGradient(0, pr.y - r * 4, 0, pr.y + r * 4);
        beam.addColorStop(0, 'rgba(255,210,90,0)');
        beam.addColorStop(0.5, 'rgba(255,210,90,0.20)');
        beam.addColorStop(1, 'rgba(255,210,90,0)');
        ctx.fillStyle = beam;
        ctx.fillRect(pr.x - r * 0.35, pr.y - r * 4, r * 0.7, r * 8);
      }
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.scale(1, squash);
      const pulse = isNext ? 0.75 + Math.sin(time * 4) * 0.25 : 1;
      ctx.strokeStyle = taken ? 'rgba(110,220,140,0.4)' : `rgba(255,196,64,${0.95 * pulse})`;
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = taken ? 'rgba(180,255,200,0.25)' : 'rgba(255,244,200,0.9)';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      if (isNext && r > 14) {
        ctx.fillStyle = 'rgba(255,220,120,0.95)';
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y - r * squash - 12);
        ctx.lineTo(pr.x - 7, pr.y - r * squash - 22);
        ctx.lineTo(pr.x + 7, pr.y - r * squash - 22);
        ctx.closePath(); ctx.fill();
      }
    });

    // ---- Particles, then the plane with its ground shadow ----
    drawParticles(project, s, time);
    ctx.restore();

    if (!s.onGround && s.alt < 240) {
      const a = 0.3 * (1 - s.alt / 260);
      const rx = 86 - Math.min(s.alt, 220) * 0.2;
      ctx.fillStyle = `rgba(20,30,20,${a})`;
      ellipse(cx - s.bankDeg * 1.1, H * 0.71 + 88 + Math.min(s.alt, 220) * 0.32, rx, rx * 0.3);
    }
    drawPlane(s, view, cx, cy, time);
  }

  function drawRidge(color, amp, base, cam, s) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-80, H);
    for (let x = -80; x <= W + 80; x += 40) {
      const n = Math.sin((x + cam.x * amp * 0.4 + s.headingDeg * 3) * 0.008) * 0.5
        + Math.sin((x + cam.z * amp * 0.05) * 0.021) * 0.3
        + Math.sin(x * 0.045 + amp * 7) * 0.2;
      const y = H * 0.52 - base - Math.abs(n) * 90 * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 80, H);
    ctx.closePath(); ctx.fill();
  }

  function drawRunway(r, isDest, project, s, duskT) {
    const hw = ROUTE.runwayHalfWidthM;
    const quad = (x0, z0, x1, z1, y, fill) => {
      const a = project(x0, y, z0), b = project(x1, y, z0), c = project(x1, y, z1), d = project(x0, y, z1);
      if (!a || !b || !c || !d) return;
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    };
    // Shoulder and strip in 40 m segments, so the part behind the camera
    // never takes the whole strip with it.
    for (let z = r.z0 - 8; z < r.z1 + 8; z += 40) {
      quad(-hw - 6, z, hw + 6, Math.min(z + 40, r.z1 + 8), 0.12, '#5d7a45');
    }
    for (let z = r.z0; z < r.z1; z += 40) {
      quad(-hw, z, hw, Math.min(z + 40, r.z1), 0.22, isDest ? '#454b54' : '#4a4f57');
    }
    // Threshold bars at both ends.
    for (const zend of [r.z0 + 14, r.z1 - 14]) {
      for (let i = -2; i <= 2; i++) quad(i * 5.4 - 1.4, zend - 7, i * 5.4 + 1.4, zend + 7, 0.3, '#e8e6da');
    }
    // Centreline dashes and touchdown-zone marks.
    for (let z = r.z0 + 40; z < r.z1 - 30; z += 46) quad(-0.7, z, 0.7, z + 20, 0.3, '#ddd9c8');
    for (const zoff of [70, 110, 150]) {
      quad(-6.5, r.z0 + zoff, -3.4, r.z0 + zoff + 16, 0.3, '#e8e6da');
      quad(3.4, r.z0 + zoff, 6.5, r.z0 + zoff + 16, 0.3, '#e8e6da');
    }
    // Edge lights.
    const lightsOn = duskT > 0.25 || isDest;
    for (let z = r.z0; z <= r.z1; z += 58) {
      for (const sx of [-hw - 1.5, hw + 1.5]) {
        const p = project(sx, 0.8, z);
        if (!p) continue;
        const rPx = Math.min(7, Math.max(1.2, 0.55 * p.scale));
        ctx.fillStyle = lightsOn ? '#ffd98a' : '#cfd4d8';
        ctx.beginPath(); ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (isDest) {
      drawPapi(r, project, s);
      // Windsock beside the threshold.
      const wp = project(hw + 12, 0, r.z0 + 30);
      if (wp) {
        const hPx = 6 * wp.scale;
        ctx.strokeStyle = '#e8e6da'; ctx.lineWidth = Math.max(1, 0.3 * wp.scale);
        ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wp.x, wp.y - hPx); ctx.stroke();
        const dir = s.windXNow >= 0 ? 1 : -1;
        const droop = Math.max(0.15, 1 - Math.abs(s.windXNow) / 9);
        ctx.fillStyle = '#e8734a';
        ctx.beginPath();
        ctx.moveTo(wp.x, wp.y - hPx);
        ctx.lineTo(wp.x + dir * 3.4 * wp.scale, wp.y - hPx + droop * 1.6 * wp.scale);
        ctx.lineTo(wp.x, wp.y - hPx + 1.1 * wp.scale);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawPapi(r, project, s) {
    const base = project(-ROUTE.runwayHalfWidthM - 7, 0.6, r.z0 + 60);
    if (!base) return;
    const dist = Math.max(30, (r.z0 + 60) - s.z);
    const angleDeg = Math.atan2(Math.max(0, s.alt), dist) / DEG;
    const dev = angleDeg - 3;
    const whites = dev > 0.9 ? 4 : dev > 0.3 ? 3 : dev > -0.3 ? 2 : dev > -0.9 ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const p = project(-ROUTE.runwayHalfWidthM - 7 - i * 3.2, 0.6, r.z0 + 60);
      if (!p) continue;
      const sz = Math.max(2, 1.1 * p.scale);
      ctx.fillStyle = i < whites ? '#fff6d8' : '#ff5a4a';
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
  }

  function drawProp(p, project) {
    const g = terrainHeight(p.x, p.z);
    const base = project(p.x, g, p.z);
    if (!base) return;
    if (p.kind === 'pine') {
      const hPx = 9.5 * p.size * base.scale;
      const wPx = 3.4 * p.size * base.scale;
      if (hPx < 2) return;
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(base.x - wPx * 0.07, base.y - hPx * 0.16, wPx * 0.14, hPx * 0.16);
      ctx.fillStyle = p.tone > 0.5 ? '#2f5d33' : '#38683c';
      for (let i = 0; i < 3; i++) {
        const ty = base.y - hPx * (0.12 + i * 0.26);
        const tw = wPx * (1 - i * 0.24);
        ctx.beginPath();
        ctx.moveTo(base.x - tw / 2, ty); ctx.lineTo(base.x + tw / 2, ty); ctx.lineTo(base.x, ty - hPx * 0.4);
        ctx.closePath(); ctx.fill();
      }
    } else {
      const wPx = 11 * p.size * base.scale;
      const hPx = 5.2 * p.size * base.scale;
      if (wPx < 3) return;
      ctx.fillStyle = '#efe3c8';
      ctx.fillRect(base.x - wPx / 2, base.y - hPx, wPx, hPx);
      ctx.fillStyle = '#a8442f';
      ctx.beginPath();
      ctx.moveTo(base.x - wPx * 0.58, base.y - hPx);
      ctx.lineTo(base.x + wPx * 0.58, base.y - hPx);
      ctx.lineTo(base.x, base.y - hPx * 1.55);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(base.x - wPx * 0.09, base.y - hPx * 0.55, wPx * 0.18, hPx * 0.55);
    }
  }

  function drawParticles(project, s, time) {
    // Exhaust puffs trail the aeroplane while the engine works.
    if (s.throttle > 0.25 && s.phase !== 'crashed' && Math.random() < 0.5) {
      particles.push({
        kind: 'exhaust', x: s.x, y: s.alt + 0.4, z: s.z - 3,
        vx: (Math.random() - 0.5) * 1.2, vy: 0.4, vz: -2,
        life: 0, maxLife: 0.7 + Math.random() * 0.5, size: 0.7 + Math.random(),
      });
    }
    const dt = 1 / 60;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life > p.maxLife) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const pr = project(p.x, p.y, p.z);
      if (!pr || pr.fwd < 45) continue;
      const t = p.life / p.maxLife;
      const r = Math.min(24, p.size * (0.6 + t * 1.8) * pr.scale);
      ctx.fillStyle = p.kind === 'smoke' ? `rgba(240,240,238,${0.5 * (1 - t)})` : `rgba(90,90,95,${0.32 * (1 - t)})`;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(1, r), 0, Math.PI * 2); ctx.fill();
    }
  }

  function ellipse(x, y, rx, ry) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2); ctx.fill();
  }

  // The mail plane, seen from behind and slightly above: cream fuselage with
  // a red cheatline, high wing with struts, big tail, spinning prop disc.
  function drawPlane(s, view, cx, cy, time) {
    const span = Math.min(W * 0.32, 430);
    const px = cx;
    const py = H * 0.71 - s.pitchDeg * 2.0 + Math.sin(time * 2.1) * (s.onGround ? 0 : 1.6);
    const buffet = s.stalled ? (Math.random() - 0.5) * 5 : 0;
    ctx.save();
    ctx.translate(px + buffet, py + buffet * 0.6);
    ctx.rotate(s.bankDeg * 0.5 * DEG);
    const u = span / 400; // unit: design width 400

    // Prop disc and blades at the far end, mostly hidden by the fuselage.
    ctx.save();
    ctx.translate(0, -52 * u);
    ctx.fillStyle = 'rgba(35,35,40,0.06)';
    ctx.beginPath(); ctx.ellipse(0, 0, 42 * u, 48 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(time * 38);
    ctx.fillStyle = 'rgba(35,35,40,0.10)';
    ctx.fillRect(-3.4 * u, -46 * u, 6.8 * u, 92 * u);
    ctx.restore();

    // Wing (behind fuselage top, drawn first so fuselage overlaps centre).
    const wingY = -30 * u;
    ctx.fillStyle = '#f3e9d2';
    ctx.beginPath();
    ctx.moveTo(-200 * u, wingY + 6 * u);
    ctx.lineTo(-30 * u, wingY - 4 * u);
    ctx.lineTo(30 * u, wingY - 4 * u);
    ctx.lineTo(200 * u, wingY + 6 * u);
    ctx.lineTo(200 * u, wingY + 20 * u);
    ctx.lineTo(-200 * u, wingY + 20 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c23b2a';
    ctx.fillRect(-200 * u, wingY + 6 * u, 34 * u, 14 * u);
    ctx.fillRect(166 * u, wingY + 6 * u, 34 * u, 14 * u);
    // Ailerons deflect against the bank input.
    const ail = view.bankInput * 7 * u;
    ctx.fillStyle = '#e2d3ae';
    ctx.fillRect(-196 * u, wingY + 20 * u, 52 * u, 6 * u + ail);
    ctx.fillRect(144 * u, wingY + 20 * u, 52 * u, 6 * u - ail);

    // Fuselage.
    const fus = ctx.createLinearGradient(-30 * u, 0, 30 * u, 0);
    fus.addColorStop(0, '#d9c9a4'); fus.addColorStop(0.5, '#f7efdb'); fus.addColorStop(1, '#d9c9a4');
    ctx.fillStyle = fus;
    ctx.beginPath();
    ctx.moveTo(0, -64 * u);
    ctx.bezierCurveTo(20 * u, -60 * u, 27 * u, -30 * u, 28 * u, 0);
    ctx.bezierCurveTo(28 * u, 30 * u, 20 * u, 52 * u, 0, 62 * u);
    ctx.bezierCurveTo(-20 * u, 52 * u, -28 * u, 30 * u, -28 * u, 0);
    ctx.bezierCurveTo(-27 * u, -30 * u, -20 * u, -60 * u, 0, -64 * u);
    ctx.fill();
    ctx.fillStyle = '#c23b2a';
    ctx.fillRect(-28 * u, 6 * u, 56 * u, 7 * u);
    // Cabin glass.
    ctx.fillStyle = '#274b63';
    ctx.beginPath();
    ctx.ellipse(0, -34 * u, 15 * u, 13 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,225,245,0.5)';
    ctx.beginPath(); ctx.ellipse(-5 * u, -38 * u, 6 * u, 4 * u, -0.5, 0, Math.PI * 2); ctx.fill();

    // Struts.
    ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3.4 * u;
    ctx.beginPath();
    ctx.moveTo(-24 * u, 16 * u); ctx.lineTo(-118 * u, wingY + 16 * u);
    ctx.moveTo(24 * u, 16 * u); ctx.lineTo(118 * u, wingY + 16 * u);
    ctx.stroke();

    // Tail: stabiliser and fin.
    ctx.fillStyle = '#f3e9d2';
    ctx.beginPath();
    ctx.moveTo(-82 * u, 44 * u); ctx.lineTo(82 * u, 44 * u); ctx.lineTo(70 * u, 58 * u); ctx.lineTo(-70 * u, 58 * u);
    ctx.closePath(); ctx.fill();
    const elev = view.pitchInput * 6 * u;
    ctx.fillStyle = '#e2d3ae';
    ctx.fillRect(-70 * u, 58 * u, 140 * u, 5 * u + elev);
    ctx.fillStyle = '#c23b2a';
    ctx.beginPath();
    ctx.moveTo(-4 * u, 62 * u); ctx.lineTo(4 * u, 62 * u); ctx.lineTo(4 * u, 14 * u); ctx.lineTo(-4 * u, 14 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7efdb';
    ctx.font = `bold ${Math.max(7, 11 * u)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('EL-1', 0, 34 * u);

    // Gear.
    if (s.gearDown) {
      ctx.strokeStyle = '#5c5648'; ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.moveTo(-16 * u, 34 * u); ctx.lineTo(-34 * u, 66 * u);
      ctx.moveTo(16 * u, 34 * u); ctx.lineTo(34 * u, 66 * u);
      ctx.stroke();
      ctx.fillStyle = '#26262a';
      ctx.beginPath(); ctx.ellipse(-36 * u, 70 * u, 7 * u, 10 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(36 * u, 70 * u, 7 * u, 10 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 66 * u, 4 * u, 6 * u, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Navigation lights and strobe.
    const strobe = (time % 1.1) < 0.07;
    ctx.fillStyle = '#ff4a3d';
    ctx.beginPath(); ctx.arc(-199 * u, wingY + 12 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3dff7a';
    ctx.beginPath(); ctx.arc(199 * u, wingY + 12 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
    if (strobe) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(0, 60 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  return {
    resize,
    draw,
    burst,
    addShake(amount) { shake = Math.min(1.4, shake + amount); },
    get size() { return { W, H }; },
  };
}
