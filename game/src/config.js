// Emberline Air Mail — tuning constants and the three mail sorties.
// Pure data: physics.js and world.js read these, nothing here touches the DOM.

export const PLANE = {
  maxThrustAccel: 7.2,      // m/s^2 at full throttle, still air, low speed
  dragCoef: 0.0026,         // dv/dt drag = dragCoef * v^2
  gravity: 9.81,
  stallSpeed: 17.5,         // m/s, wings level
  rotateSpeed: 21,          // m/s, nose can lift on the roll
  maxBankDeg: 48,
  maxPitchDeg: 26,
  fuelBurnIdle: 0.05,       // fuel units per second at idle
  fuelBurnFull: 0.32,       // extra burn at full throttle
};

export const ROUTE = {
  lengthM: 6200,            // start threshold z=0 to destination threshold
  valleyHalfWidthM: 520,    // flat floor out to here, mountains beyond
  runwayHalfWidthM: 16,
  startRunway: { z0: -40, z1: 420 },
  destRunway: { z0: 5780, z1: 6240 },
};

export const MISSIONS = [
  {
    id: 'first-post',
    name: 'First Post',
    brief: 'Take off from Emberline Field, thread the three mail rings over the valley, and land at Larkspur Strip. Calm air, full tank — learn the aeroplane.',
    rings: [
      { x: 0, y: 120, z: 1500 },
      { x: -140, y: 160, z: 2900 },
      { x: 120, y: 110, z: 4300 },
    ],
    fuel: 100,
    windX: 0.6,
    gust: 0.4,
    ceilingM: null,
    parTimeS: 210,
    sky: 'morning',
    starScores: [450, 700, 900],
  },
  {
    id: 'low-valley',
    name: 'Low Valley Run',
    brief: 'The valley post flies low. Five rings, and every ring must be taken below 130 m over the river bend for the low bonus. A gusty crosswind waits at Larkspur.',
    rings: [
      { x: -60, y: 80, z: 1300 },
      { x: 150, y: 95, z: 2300 },
      { x: -190, y: 70, z: 3300 },
      { x: 90, y: 105, z: 4300 },
      { x: -40, y: 85, z: 5200 },
    ],
    fuel: 100,
    windX: -3.4,
    gust: 1.8,
    ceilingM: 130,
    parTimeS: 240,
    sky: 'midday',
    starScores: [600, 900, 1150],
  },
  {
    id: 'dusk-express',
    name: 'Dusk Express',
    brief: 'Six rings against the failing light, a short tank, and a stiff wind off the ridge. Fly the throttle like you mean it — the strip lights come on at dusk.',
    rings: [
      { x: 80, y: 150, z: 1200 },
      { x: -220, y: 110, z: 2100 },
      { x: 200, y: 170, z: 3000 },
      { x: -120, y: 95, z: 3900 },
      { x: 160, y: 140, z: 4700 },
      { x: -60, y: 100, z: 5400 },
    ],
    fuel: 52,
    windX: 4.6,
    gust: 2.6,
    ceilingM: null,
    parTimeS: 230,
    sky: 'dusk',
    starScores: [700, 1000, 1300],
  },
];

export const SCORE = {
  ringPoints: 100,
  lowBonusPoints: 50,
  landingGreased: 400,
  landingFirm: 250,
  landingHard: 100,
  landingField: 80,
  fuelPointPerUnit: 2,
  timePointPerSecond: 2,
  timeBonusCap: 200,
  damagePenaltyPerPoint: 3,
};
