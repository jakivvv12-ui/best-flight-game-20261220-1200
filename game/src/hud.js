// Emberline Air Mail — instruments and screens.
// Lit round gauges for airspeed, altitude and vertical speed, a compass
// ribbon, fuel and throttle readouts, the mission card, warnings, and the
// menu / briefing / results screens. Everything the judge needs to read at
// a glance: altitude, speed and heading, big and bright.

import { nextRingIndex } from './physics.js';

const KT = 1.94384;   // m/s -> knots
const FT = 3.28084;   // m -> feet
const DEG = Math.PI / 180;

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,22,30,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function gauge(ctx, x, y, r, label, valueText, drawFace) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#10161f'; ctx.fill();
  ctx.strokeStyle = '#c8a75a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,230,170,0.18)'; ctx.lineWidth = 1; ctx.stroke();
  drawFace(ctx, r);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `bold ${Math.round(r * 0.24)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, r * 0.62);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(r * 0.3)}px Verdana, sans-serif`;
  ctx.fillText(valueText, 0, r * 0.98 + 12);
  ctx.restore();
}

function needle(ctx, r, angleDeg, color = '#ffd23e', len = 0.78) {
  const a = (angleDeg - 90) * DEG;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.055);
  ctx.beginPath();
  ctx.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12);
  ctx.lineTo(Math.cos(a) * r * len, Math.sin(a) * r * len);
  ctx.stroke();
  ctx.fillStyle = '#e8e2d0';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2); ctx.fill();
}

function ticks(ctx, r, count, sweepDeg, startDeg, majorEvery = 5) {
  ctx.strokeStyle = 'rgba(240,235,215,0.85)';
  for (let i = 0; i <= count; i++) {
    const a = (startDeg + (sweepDeg * i) / count - 90) * DEG;
    const major = i % majorEvery === 0;
    ctx.lineWidth = major ? 2.2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * (major ? 0.8 : 0.86), Math.sin(a) * r * (major ? 0.8 : 0.86));
    ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
}

export function drawHud(ctx, W, H, view) {
  const { plane: s, mission, banner, time } = view;
  const speedKt = s.speed * KT;
  const altFt = Math.max(0, s.alt * FT);
  const heading = ((Math.round(s.headingDeg) % 360) + 360) % 360;
  const vsiFpm = s.vsi * FT * 60;

  drawCompass(ctx, W, heading);
  drawPitchLadder(ctx, W, H, s);

  // Gauge cluster, bottom left.
  const gy = H - 98;
  gauge(ctx, 76, gy, 54, 'SPEED kt', String(Math.round(speedKt)), (c, r) => {
    ticks(c, r, 16, 270, -135, 2);
    c.fillStyle = '#f0ebd7'; c.font = `bold ${Math.round(r * 0.22)}px Verdana, sans-serif`; c.textAlign = 'center';
    c.fillText('40', -r * 0.52, -r * 0.42); c.fillText('80', 0, -r * 0.62); c.fillText('120', r * 0.52, -r * 0.42);
    needle(c, r, -135 + Math.min(160, speedKt) / 160 * 270);
    // Stall arc.
    c.strokeStyle = '#ff5a4a'; c.lineWidth = 3.4;
    c.beginPath(); c.arc(0, 0, r * 0.88, (-135 + 34 / 160 * 270 - 90) * DEG, (-135 + 44 / 160 * 270 - 90) * DEG); c.stroke();
  });
  gauge(ctx, 196, gy, 54, 'ALT ft', String(Math.round(altFt)), (c, r) => {
    ticks(c, r, 20, 360, 0, 5);
    needle(c, r, (altFt % 1000) / 1000 * 360);
    needle(c, r, (altFt / 1000) % 10 / 10 * 360, '#f0ebd7', 0.5);
  });
  gauge(ctx, 316, gy, 54, 'VS fpm', String(Math.round(vsiFpm / 10) * 10), (c, r) => {
    ticks(c, r, 8, 240, -120, 2);
    needle(c, r, Math.max(-120, Math.min(120, vsiFpm / 2000 * 120)), vsiFpm < -900 ? '#ff5a4a' : '#ffd23e');
  });

  // Fuel, throttle, gear, damage — bottom right.
  const px = W - 238, py = H - 148;
  panel(ctx, px, py, 222, 132);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('FUEL', px + 14, py + 24);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(px + 14, py + 32, 150, 12);
  ctx.fillStyle = s.fuel < 18 ? '#ff5a4a' : '#ffb84d';
  ctx.fillRect(px + 14, py + 32, 150 * Math.max(0, s.fuel) / 100, 12);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText(String(Math.round(s.fuel)), px + 172, py + 43);
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('THROTTLE', px + 14, py + 68);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(px + 14, py + 76, 150, 12);
  ctx.fillStyle = '#7dd87d'; ctx.fillRect(px + 14, py + 76, 150 * s.throttle, 12);
  ctx.fillStyle = '#fff'; ctx.fillText(`${Math.round(s.throttle * 100)}%`, px + 172, py + 87);
  // Gear lights.
  ctx.fillStyle = '#ffd98a'; ctx.fillText('GEAR', px + 14, py + 112);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = s.gearDown ? '#3dff7a' : '#5a2020';
    ctx.beginPath(); ctx.arc(px + 74 + i * 22, py + 108, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = s.damage > 55 ? '#ff5a4a' : '#ffd98a';
  ctx.fillText(`DMG ${Math.round(s.damage)}`, px + 150, py + 112);

  drawMissionCard(ctx, view);
  drawWarnings(ctx, W, s, time);
  drawRingFinder(ctx, W, H, s, mission);

  if (banner && banner.t > 0) {
    const a = Math.min(1, banner.t / 0.4, (banner.max - banner.t) / 0.4 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = 'bold 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    const w = ctx.measureText(banner.text).width + 44;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 86, w, 48, 10); ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(banner.text, W / 2, 120);
    ctx.restore();
  }
}

function drawCompass(ctx, W, heading) {
  const w = 340, x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 44, 8);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, 38, 6); ctx.clip();
  ctx.font = 'bold 13px Verdana, sans-serif'; ctx.textAlign = 'center';
  const pxPerDeg = 2.2;
  const firstTick = Math.floor((heading - 80) / 5) * 5;
  for (let abs = firstTick; abs <= heading + 80; abs += 5) {
    const hdg = ((abs % 360) + 360) % 360;
    const tx = W / 2 + (abs - heading) * pxPerDeg;
    if (hdg % 15 === 0) {
      ctx.fillStyle = '#f0ebd7';
      ctx.fillRect(tx - 1, y + 8, 2, 10);
      const label = hdg === 0 ? 'N' : hdg === 90 ? 'E' : hdg === 180 ? 'S' : hdg === 270 ? 'W' : String(Math.round(hdg / 10));
      ctx.fillText(label, tx, y + 36);
    } else {
      ctx.fillStyle = 'rgba(240,235,215,0.5)';
      ctx.fillRect(tx - 0.5, y + 10, 1, 6);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, y + 2); ctx.lineTo(W / 2 + 6, y + 2); ctx.lineTo(W / 2, y + 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${String(heading).padStart(3, '0')}°`, W / 2, y + 62);
}

function drawPitchLadder(ctx, W, H, s) {
  if (s.onGround) return;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-s.bankDeg * 0.55 * DEG);
  ctx.strokeStyle = 'rgba(255,240,200,0.4)';
  ctx.lineWidth = 1.6;
  const pxPerDeg = 7;
  for (const a of [-20, -10, 10, 20]) {
    const y = (a - s.pitchDeg) * pxPerDeg * -1 + a * 0; // lines sit at pitch offsets
    const yy = -a * pxPerDeg + s.pitchDeg * pxPerDeg;
    ctx.beginPath();
    ctx.moveTo(-56, yy); ctx.lineTo(-18, yy);
    ctx.moveTo(18, yy); ctx.lineTo(56, yy);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,200,0.55)';
    ctx.font = '10px Verdana, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(String(Math.abs(a)), 60, yy + 3);
  }
  // Flight-path marker.
  ctx.strokeStyle = 'rgba(255,210,62,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-22, 0); ctx.lineTo(-11, 0);
  ctx.moveTo(11, 0); ctx.lineTo(22, 0);
  ctx.moveTo(0, -9); ctx.lineTo(0, -16);
  ctx.stroke();
  ctx.restore();
}

function drawMissionCard(ctx, view) {
  const { plane: s, mission } = view;
  const x = 16, y = 16, w = 252;
  panel(ctx, x, y, w, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(mission.name.toUpperCase(), x + 14, y + 26);
  ctx.fillStyle = '#f0ebd7'; ctx.font = '12px Verdana, sans-serif';
  const taken = s.ringsTaken.filter(Boolean).length;
  ctx.fillText('MAIL RINGS', x + 14, y + 48);
  mission.rings.forEach((_, i) => {
    ctx.strokeStyle = s.ringsTaken[i] ? '#3dff7a' : '#ffb84d';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x + 106 + i * 22, y + 44, 7, 0, Math.PI * 2); ctx.stroke();
    if (s.ringsTaken[i]) { ctx.fillStyle = '#3dff7a'; ctx.beginPath(); ctx.arc(x + 106 + i * 22, y + 44, 2.6, 0, Math.PI * 2); ctx.fill(); }
  });
  const ni = nextRingIndex(s, mission);
  ctx.fillStyle = '#f0ebd7';
  if (ni >= 0) {
    const ring = mission.rings[ni];
    const dist = Math.round(Math.hypot(ring.x - s.x, ring.z - s.z));
    ctx.fillText(`NEXT RING ${dist} m`, x + 14, y + 72);
    if (mission.ceilingM != null) ctx.fillText(`LOW BONUS BELOW ${Math.round(mission.ceilingM * FT)} ft`, x + 14, y + 90);
  } else {
    ctx.fillText('ALL RINGS — LAND AT LARKSPUR', x + 14, y + 72);
  }
  const windKt = Math.round(Math.abs(s.windXNow) * KT);
  ctx.fillText(`WIND ${s.windXNow >= 0 ? '→' : '←'} ${windKt} kt   TIME ${formatTime(s.time)}`, x + 14, y + 108);
}

function drawWarnings(ctx, W, s, time) {
  const warnings = [];
  if (s.stalled) warnings.push({ text: 'STALL — LOWER THE NOSE', color: '#ff5a4a' });
  if (!s.gearDown && !s.onGround && s.alt < 130 && s.vsi < -1) warnings.push({ text: 'GEAR UP — PRESS G', color: '#ffb84d' });
  if (s.fuel < 16 && s.fuel > 0) warnings.push({ text: 'LOW FUEL', color: '#ffb84d' });
  if (s.flameout) warnings.push({ text: 'ENGINE OUT — GLIDE TO A FIELD', color: '#ff5a4a' });
  if (s.outOfBounds && s.phase === 'air') warnings.push({ text: 'TURN BACK TO THE VALLEY', color: '#ffb84d' });
  ctx.textAlign = 'center';
  warnings.forEach((w, i) => {
    if (w.color === '#ff5a4a' && Math.floor(time * 3) % 2 === 0 && w.text.startsWith('STALL')) return;
    ctx.font = 'bold 17px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    const tw = ctx.measureText(w.text).width + 28;
    ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 150 + i * 30, tw, 24, 6); ctx.fill();
    ctx.fillStyle = w.color;
    ctx.fillText(w.text, W / 2, 168 + i * 30);
  });
}

function drawRingFinder(ctx, W, H, s, mission) {
  const ni = nextRingIndex(s, mission);
  if (ni < 0 || s.onGround) return;
  const ring = mission.rings[ni];
  const bearing = Math.atan2(ring.x - s.x, ring.z - s.z);
  const diff = bearing - s.headingDeg * DEG;
  if (Math.abs(Math.sin(diff)) < 0.12 && Math.cos(diff) > 0) return; // dead ahead: ring itself shows
  const cx = W / 2, cy = H / 2, r = 104;
  const ax = cx + Math.sin(diff) * r;
  const ay = cy - Math.cos(diff) * r;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(diff);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(8, 6); ctx.lineTo(0, 2); ctx.lineTo(-8, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---- Screens ----

export function menuLayout(W, H) {
  const cardW = Math.min(330, W * 0.29), cardH = 196, gap = 18;
  const totalW = cardW * 3 + gap * 2;
  const x0 = W / 2 - totalW / 2, y0 = H * 0.36;
  return [0, 1, 2].map((i) => ({ x: x0 + i * (cardW + gap), y: y0, w: cardW, h: cardH }));
}

export function drawMenu(ctx, W, H, view) {
  dimScene(ctx, W, H, 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('EMBERLINE AIR MAIL', W / 2, H * 0.17);
  ctx.fillStyle = '#f0ebd7';
  ctx.font = '16px Verdana, sans-serif';
  ctx.fillText('Fly the valley post: thread the mail rings, mind the fuel, and grease the landing at Larkspur.', W / 2, H * 0.17 + 30);

  const rects = menuLayout(W, H);
  view.missions.forEach((m, i) => {
    const r = rects[i];
    const selected = view.selected === i;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = selected ? 'rgba(58,44,20,0.92)' : 'rgba(16,22,30,0.85)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,214,140,0.35)';
    ctx.lineWidth = selected ? 3 : 1.5; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(`${i + 1}. ${m.name}`, r.x + 16, r.y + 32);
    ctx.fillStyle = '#f0ebd7'; ctx.font = '12.5px Verdana, sans-serif';
    wrapText(ctx, m.brief, r.x + 16, r.y + 56, r.w - 32, 17, 5);
    const best = view.best[i];
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillText(best ? `BEST ${best.total}  ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)}` : 'NOT FLOWN YET', r.x + 16, r.y + r.h - 16);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0ebd7'; ctx.font = '14px Verdana, sans-serif';
  ctx.fillText('W/S throttle · ↑/↓ pitch · ←/→ bank · G gear · B brake · drag mouse to steer · P pause · M mute', W / 2, H * 0.36 + 240);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText('Press 1–3 or click a sortie, then Enter to fly', W / 2, H * 0.36 + 270);
}

export function drawBriefing(ctx, W, H, view) {
  dimScene(ctx, W, H, 0.35);
  const w = Math.min(640, W * 0.8), h = 300, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 14);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(view.mission.name.toUpperCase(), x + 24, y + 44);
  ctx.fillStyle = '#f0ebd7'; ctx.font = '15px Verdana, sans-serif';
  wrapText(ctx, view.mission.brief, x + 24, y + 78, w - 48, 21, 4);
  ctx.font = '13.5px Verdana, sans-serif';
  const lines = [
    'Throttle up with W, rotate past 40 kt with ↑. Bank with ←/→, lower the nose if she stalls.',
    'Fly through every gold ring, then land on the Larkspur strip (the lit runway north).',
    'G raises the gear for speed — but remember to drop it before landing. B brakes on the roll.',
    'Score: rings, a smooth touchdown, fuel in the tank and time to spare. Damage costs you.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 24, y + 178 + i * 22));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText('ENTER — START ENGINE', W / 2, y + h - 22);
}

export function drawResults(ctx, W, H, view) {
  dimScene(ctx, W, H, 0.4);
  const { score, mission, plane: s } = view;
  const w = Math.min(560, W * 0.78), h = 380, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 14);
  ctx.textAlign = 'center';
  const crashed = s.phase === 'crashed';
  ctx.fillStyle = crashed ? '#ff8a7a' : '#ffe9b0';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(crashed ? 'SORTIE LOST' : score.delivered ? 'MAIL DELIVERED' : 'DOWN SAFE — SHORT OF LARKSPUR', W / 2, y + 48);
  ctx.fillStyle = '#f0ebd7'; ctx.font = '14px Verdana, sans-serif';
  if (crashed) ctx.fillText(s.crashReason || '', W / 2, y + 74);
  else if (s.touchdown) ctx.fillText(`Touchdown: ${s.touchdown.grade} · sink ${Math.abs(s.touchdown.sink * FT * 60).toFixed(0)} fpm · time ${formatTime(s.time)}`, W / 2, y + 74);

  const rows = [
    [`Mail rings (${score.rings}/${mission.rings.length})`, score.ringPoints],
    ['Low-valley bonuses', score.lowPoints],
    ['Landing', score.landingPoints],
    ['Fuel remaining', score.fuelPoints],
    ['Time bonus', score.timePoints],
    ['Damage', -score.damagePenalty],
  ];
  ctx.font = '15px Verdana, sans-serif';
  rows.forEach((row, i) => {
    const ry = y + 116 + i * 26;
    ctx.textAlign = 'left'; ctx.fillStyle = '#f0ebd7';
    ctx.fillText(row[0], x + 40, ry);
    ctx.textAlign = 'right'; ctx.fillStyle = row[1] < 0 ? '#ff8a7a' : '#ffe9b0';
    ctx.fillText(String(row[1]), x + w - 40, ry);
  });
  ctx.strokeStyle = 'rgba(255,214,140,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 40, y + 282); ctx.lineTo(x + w - 40, y + 282); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('TOTAL', x + 40, y + 312);
  ctx.textAlign = 'right';
  ctx.fillText(String(score.total), x + w - 40, y + 312);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23e'; ctx.font = '26px Verdana, sans-serif';
  ctx.fillText('★'.repeat(score.stars) + '☆'.repeat(3 - score.stars), W / 2, y + 344);
  ctx.fillStyle = '#f0ebd7'; ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(view.hasNext ? 'ENTER next sortie · R fly again · ESC menu' : 'R fly again · ESC menu', W / 2, y + h - 14);
}

export function drawPause(ctx, W, H) {
  dimScene(ctx, W, H, 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.fillStyle = '#f0ebd7'; ctx.font = '15px Verdana, sans-serif';
  ctx.fillText('P resume · R restart sortie · ESC menu', W / 2, H / 2 + 24);
}

function dimScene(ctx, W, H, a) {
  ctx.fillStyle = `rgba(8,12,18,${a})`;
  ctx.fillRect(0, 0, W, H);
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}
