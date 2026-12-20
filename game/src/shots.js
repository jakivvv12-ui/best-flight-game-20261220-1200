// Emberline Air Mail — screenshot staging.
// Loading the game with ?shot=cover (or takeoff, approach, results) parks
// the aeroplane in a composed moment of a real sortie so the maker's
// screenshots are honest renders of the game's own code: the same physics
// settles the scene, then the frame holds still for the camera.

export function parseShot(search) {
  const params = new URLSearchParams(search);
  const name = params.get('shot');
  if (!name) return null;
  return { name, seed: Number(params.get('seed') || 1) };
}

// api: { startMission(index), plane(), settle(steps, input), showResults() }
export function stageShot(name, api) {
  if (name === 'cover') {
    // Dusk Express, mid-route: banked gently toward the next ring with
    // Larkspur's strip lights far ahead and the valley glowing.
    api.startMission(2);
    const s = api.plane();
    Object.assign(s, {
      x: -52, z: 4380, alt: 152, headingDeg: 5, speed: 38.5,
      pitchDeg: 2, bankDeg: 11, throttle: 0.72, fuel: 41, time: 148,
      gearDown: false, onGround: false, phase: 'air', vsi: 1.4,
    });
    s.ringsTaken = [true, true, true, true, false, false];
    api.settle(24, { pitchInput: 0.08, bankInput: 0.22, throttleSet: 0.72 });
    return;
  }
  if (name === 'takeoff') {
    // First Post, just unstuck: nose high, gear still down, the strip
    // falling away beneath and the first ring waiting up the valley.
    api.startMission(0);
    const s = api.plane();
    Object.assign(s, {
      x: 2, z: 372, alt: 9, headingDeg: 0, speed: 25.5,
      pitchDeg: 12, bankDeg: 0, throttle: 1, fuel: 97, time: 14,
      gearDown: true, onGround: false, phase: 'air', vsi: 4.6,
    });
    api.settle(10, { pitchInput: 0.45, bankInput: 0, throttleSet: 1 });
    return;
  }
  if (name === 'approach') {
    // First Post, on final: gear down, PAPI lit, the strip filling the
    // windscreen and every ring behind us.
    api.startMission(0);
    const s = api.plane();
    Object.assign(s, {
      x: -14, z: 5680, alt: 16, headingDeg: 1, speed: 23,
      pitchDeg: -2, bankDeg: -2, throttle: 0.3, fuel: 61, time: 186,
      gearDown: true, onGround: false, phase: 'air', vsi: -1.8,
    });
    s.ringsTaken = [true, true, true];
    api.settle(10, { pitchInput: -0.12, bankInput: -0.05, throttleSet: 0.34 });
    return;
  }
  if (name === 'results') {
    // Parked at Larkspur after a greased arrival: the score card over the
    // strip at rest.
    api.startMission(0);
    const s = api.plane();
    Object.assign(s, {
      x: 1, z: 5960, alt: 0, headingDeg: 0, speed: 0,
      pitchDeg: 0, bankDeg: 0, throttle: 0, fuel: 58, time: 168,
      gearDown: true, onGround: true, phase: 'landed', vsi: 0, damage: 0,
    });
    s.ringsTaken = [true, true, true];
    s.touchdown = { grade: 'greased', sink: 0.9, offset: 1, onDest: true, onStrip: true, speed: 21 };
    api.showResults();
    return;
  }
  api.startMission(0);
}
