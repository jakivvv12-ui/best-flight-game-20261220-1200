// Emberline Air Mail — the flight model.
// A small arcade-honest model: throttle and pitch trade speed for height,
// bank turns and raises the stall, wind drifts the aeroplane off the line,
// and landings are graded on sink rate, alignment and where the wheels
// touch. Pure state stepping — no DOM — so the headless tests fly it too.

import { PLANE, ROUTE, SCORE } from './config.js';
import { terrainHeight, onDestRunway, onRunway, isRiver } from './world.js';

const DEG = Math.PI / 180;
const RING_RADIUS_M = 16;

export function createPlane(mission) {
  return {
    x: 0, z: 30, alt: 0,
    headingDeg: 0, speed: 0, pitchDeg: 0, bankDeg: 0,
    throttle: 0, fuel: mission.fuel, vsi: 0,
    onGround: true, gearDown: true, damage: 0, stalled: false,
    ringsTaken: mission.rings.map(() => false),
    lowBonuses: 0, time: 0, phase: 'roll',
    windXNow: mission.windX, flameout: false, outOfBounds: false,
    touchdown: null, crashReason: null, events: [],
  };
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function approach(v, target, rate, dt) {
  const d = target - v;
  const step = rate * dt;
  return Math.abs(d) <= step ? target : v + Math.sign(d) * step;
}

// Advance the aeroplane one fixed step. input: {throttleUp, throttleDown,
// throttleSet, pitchInput (-1..1, up positive), bankInput (-1..1, right
// positive), brake, gearToggle}.
export function stepPlane(s, input, mission, dt) {
  if (s.phase === 'landed' || s.phase === 'crashed') return;
  s.time += dt;
  const prevZ = s.z, prevX = s.x, prevAlt = s.alt;

  // Wind: steady mission wind plus slow gusts.
  s.windXNow = mission.windX + mission.gust * (Math.sin(s.time * 0.7) + Math.sin(s.time * 1.9 + 1.3)) * 0.5;

  // Throttle and fuel.
  if (input.throttleSet != null) s.throttle = clamp(input.throttleSet, 0, 1);
  if (input.throttleUp) s.throttle = clamp(s.throttle + 0.55 * dt, 0, 1);
  if (input.throttleDown) s.throttle = clamp(s.throttle - 0.65 * dt, 0, 1);
  if (s.fuel > 0) {
    s.fuel = Math.max(0, s.fuel - (PLANE.fuelBurnIdle + s.throttle * PLANE.fuelBurnFull) * dt);
    if (s.fuel === 0 && !s.flameout) { s.flameout = true; s.events.push({ type: 'flameout' }); }
  }
  if (s.flameout) s.throttle = 0;

  // Gear.
  if (input.gearToggle && (!s.onGround || s.speed < 2)) {
    s.gearDown = !s.gearDown;
    s.events.push({ type: 'gear', down: s.gearDown });
  }

  // Pitch and bank answer the controls with a little lag, and settle to
  // trimmed flight when released.
  const pitchTarget = s.stalled ? -13 : input.pitchInput * PLANE.maxPitchDeg;
  s.pitchDeg = approach(s.pitchDeg, pitchTarget, s.stalled ? 70 : 52, dt);
  const bankTarget = input.bankInput * PLANE.maxBankDeg;
  s.bankDeg = approach(s.bankDeg, bankTarget, input.bankInput !== 0 ? 75 : 42, dt);
  if (s.onGround) {
    s.bankDeg = 0;
    if (s.speed < PLANE.rotateSpeed) s.pitchDeg = Math.min(s.pitchDeg, 2);
  }

  // Speed: thrust against drag and the gravity component along the path.
  const thrust = s.throttle * PLANE.maxThrustAccel * clamp(1 - s.speed / 95, 0.12, 1);
  // Induced drag: hauling the nose up at low speed bleeds energy fast,
  // which is what makes a flare settle instead of floating forever.
  const induced = s.onGround ? 1 : 1 + Math.max(0, s.pitchDeg - 4) * 0.055 + (s.stalled ? 0.5 : 0);
  const drag = PLANE.dragCoef * s.speed * s.speed * (s.gearDown ? 1.3 : 1) * induced;
  let accel = thrust - drag - PLANE.gravity * Math.sin(s.pitchDeg * DEG) * 0.92;
  if (s.onGround) {
    accel -= 0.55;                       // rolling resistance
    if (input.brake) accel -= 4.6;
    if (s.speed <= 0 && accel < 0) accel = 0;
  }
  s.speed = Math.max(0, s.speed + accel * dt);

  // Turn: bank rolls the lift vector; slower flight turns tighter.
  if (!s.onGround) {
    const turnRate = s.bankDeg * 0.62 * clamp(26 / Math.max(s.speed, 14), 0.55, 1.5);
    s.headingDeg += turnRate * dt;
  } else {
    s.headingDeg += input.bankInput * Math.min(s.speed * 0.22, 7) * dt; // rudder steering
  }
  if (s.headingDeg > 180) s.headingDeg -= 360;
  if (s.headingDeg < -180) s.headingDeg += 360;

  // Climb and stall. Bank raises the stall speed; a stalled wing drops the
  // nose and sinks until speed returns.
  const bankRad = s.bankDeg * DEG;
  const stallNow = PLANE.stallSpeed / Math.sqrt(Math.max(0.35, Math.cos(bankRad)));
  if (!s.onGround) {
    const wasStalled = s.stalled;
    s.stalled = s.speed < stallNow;
    if (s.stalled && !wasStalled) s.events.push({ type: 'stall' });
    let climb = Math.sin(s.pitchDeg * DEG) * s.speed * 0.88;
    if (s.stalled) climb -= (stallNow - s.speed) * 1.7 + 1.2;
    const ground = terrainHeight(s.x, s.z);
    if (s.alt - ground < 4 && climb < 0) climb *= 0.8;   // ground effect cushion
    s.vsi = climb;
    if (s.alt > 880 && s.vsi > 0) s.vsi = 0;              // service ceiling
  } else {
    s.vsi = 0;
    s.stalled = false;
  }

  // Move.
  const hRad = s.headingDeg * DEG;
  const groundSpeed = s.speed * Math.cos(s.pitchDeg * DEG);
  s.x += Math.sin(hRad) * groundSpeed * dt + (s.onGround ? 0 : s.windXNow * dt);
  s.z += Math.cos(hRad) * groundSpeed * dt;
  s.alt += s.vsi * dt;

  // Liftoff.
  if (s.onGround && s.speed > PLANE.rotateSpeed && s.pitchDeg > 6) {
    s.onGround = false;
    s.phase = 'air';
    s.alt = Math.max(s.alt, terrainHeight(s.x, s.z) + 0.4);
    s.events.push({ type: 'liftoff' });
  }

  // Rings: crossing the ring's plane within its hoop.
  if (!s.onGround) {
    mission.rings.forEach((ring, i) => {
      if (s.ringsTaken[i]) return;
      const dz = s.z - prevZ;
      if (dz === 0) return;
      const t = (ring.z - prevZ) / dz;
      if (t < 0 || t > 1) return;
      const ix = prevX + (s.x - prevX) * t;
      const iy = prevAlt + (s.alt - prevAlt) * t;
      if (Math.hypot(ix - ring.x, iy - ring.y) <= RING_RADIUS_M) {
        s.ringsTaken[i] = true;
        const low = mission.ceilingM != null && iy <= mission.ceilingM;
        if (low) s.lowBonuses++;
        s.events.push({ type: 'ring', index: i, low });
      }
    });
  }

  // Ground contact.
  const ground = terrainHeight(s.x, s.z);
  if (!s.onGround && s.alt <= ground) {
    touchdown(s, mission, ground);
  }
  if (s.onGround) {
    s.alt = ground;
    if (ground > 6 || isRiver(s.x, s.z)) return crash(s, ground > 6 ? 'You rolled into the hillside.' : 'You ditched in the river.');
    if (!onRunway(s.x, s.z) && s.speed > 15) s.damage += dt * 1.6;   // rough field rollout
    if (s.speed < 0.4 && s.phase === 'air') {
      s.phase = 'landed';
      s.events.push({ type: 'stopped' });
    } else if (s.speed < 0.4 && s.phase === 'roll' && s.time > 2 && s.throttle === 0) {
      // Sat on the start strip without taking off: not an ending, just idle.
    }
  }

  if (s.damage >= 100) return crash(s, 'The airframe gave up.');
  if (!s.outOfBounds && (s.z > 6750 || s.z < -550 || Math.abs(s.x) > 1550)) {
    s.outOfBounds = true;
    s.events.push({ type: 'outofbounds' });
  }
}

function touchdown(s, mission, ground) {
  const sink = -s.vsi;
  const onDest = onDestRunway(s.x, s.z);
  const onStrip = onRunway(s.x, s.z);
  if (ground > 25) return crash(s, 'You flew into the mountain.');
  if (sink > 4.2) return crash(s, 'You hit the ground far too hard.');
  if (s.speed < PLANE.stallSpeed * 0.72 && sink > 2.6) return crash(s, 'You stalled in from height.');

  let grade = sink <= 1.3 ? 'greased' : sink <= 2.6 ? 'firm' : 'hard';
  if (grade === 'hard') s.damage += 18;
  if (!s.gearDown) {
    s.damage += 55;
    grade = 'belly';
    if (sink > 3) return crash(s, 'A belly landing that hard breaks aeroplanes.');
  }
  if (Math.abs(s.windXNow) > 7 && onStrip) {
    s.damage += (Math.abs(s.windXNow) - 7) * 2;
    if (grade === 'greased') grade = 'firm';
  }
  if (Math.abs(s.headingDeg) > 25 && onStrip) {
    s.damage += 20;
    grade = 'hard';
  }
  if (s.damage >= 100) return crash(s, 'The landing broke the aeroplane.');

  s.onGround = true;
  s.alt = ground;
  s.touchdown = { grade, sink, offset: Math.abs(s.x), onDest, onStrip, speed: s.speed };
  s.events.push({ type: 'touchdown', grade, onDest });
}

function crash(s, reason) {
  s.phase = 'crashed';
  s.crashReason = reason;
  s.events.push({ type: 'crash', reason });
}

// Score the sortie once the aeroplane stops (or crashes).
export function scoreSortie(s, mission) {
  const rings = s.ringsTaken.filter(Boolean).length;
  const ringPoints = rings * SCORE.ringPoints;
  const lowPoints = s.lowBonuses * SCORE.lowBonusPoints;
  let landingPoints = 0;
  if (s.touchdown && s.phase !== 'crashed') {
    if (s.touchdown.onDest) {
      landingPoints = { greased: SCORE.landingGreased, firm: SCORE.landingFirm, hard: SCORE.landingHard, belly: 60 }[s.touchdown.grade] ?? 0;
    } else {
      landingPoints = SCORE.landingField;
    }
  }
  const delivered = !!(s.touchdown && s.touchdown.onDest && s.phase === 'landed');
  const fuelPoints = delivered ? Math.round(s.fuel * SCORE.fuelPointPerUnit) : 0;
  const timePoints = delivered ? Math.min(SCORE.timeBonusCap, Math.max(0, Math.round((mission.parTimeS - s.time) * SCORE.timePointPerSecond))) : 0;
  const damagePenalty = Math.round(s.damage * SCORE.damagePenaltyPerPoint);
  const total = Math.max(0, ringPoints + lowPoints + landingPoints + fuelPoints + timePoints - damagePenalty);
  const stars = mission.starScores.filter((t) => total >= t).length;
  return { rings, ringPoints, lowPoints, landingPoints, fuelPoints, timePoints, damagePenalty, total, stars, delivered };
}

export function nextRingIndex(s, mission) {
  for (let i = 0; i < mission.rings.length; i++) if (!s.ringsTaken[i]) return i;
  return -1;
}
