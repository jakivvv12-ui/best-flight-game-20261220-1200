// Emberline Air Mail — boot, screens and the main loop.
// Menu (with a living valley behind it) -> briefing -> flying -> results.
// Physics runs on a fixed 60 Hz step; rendering reads the same state the
// headless tests fly.

import { MISSIONS } from './config.js';
import { createPlane, stepPlane, scoreSortie } from './physics.js';
import { growProps, growClouds } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { drawHud, drawMenu, drawBriefing, drawResults, drawPause, menuLayout } from './hud.js';
import { parseShot, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const renderer = createRenderer(canvas);
const audio = createAudio();
const props = growProps();
const clouds = growClouds();

const STEP = 1 / 60;
let screen = 'menu';
let selected = 0;
let mission = MISSIONS[0];
let plane = createPlane(mission);
let score = null;
const best = [null, null, null];
let banner = null;
let endTimer = 0;
let lastStallWarn = -9;
let shotMode = false;
let menuTime = 0;

renderer.resize();
window.addEventListener('resize', () => renderer.resize());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const input = createInput(canvas, handleAction);

function setBanner(text, dur = 2.6) {
  banner = { text, t: dur, max: dur };
}

function startMission(index, toFlying = false) {
  selected = index;
  mission = MISSIONS[index];
  plane = createPlane(mission);
  score = null;
  endTimer = 0;
  banner = null;
  screen = toFlying ? 'flying' : 'briefing';
}

function finishSortie() {
  score = scoreSortie(plane, mission);
  const prev = best[selected];
  if (!prev || score.total > prev.total) best[selected] = { total: score.total, stars: score.stars };
  if (score.delivered) audio.fanfare();
  screen = 'results';
}

function handleAction(action, arg) {
  audio.unlock();
  if (action === 'mute') { audio.setMuted(!audio.muted); return; }
  if (action === 'gear') { input.state.gearToggle = true; return; }
  if (action === 'mission' && screen === 'menu') { selected = arg; return; }
  if (action === 'pause') {
    if (screen === 'flying') screen = 'paused';
    else if (screen === 'paused') screen = 'flying';
    return;
  }
  if (action === 'menu') { screen = 'menu'; return; }
  if (action === 'restart' && (screen === 'flying' || screen === 'paused' || screen === 'results')) {
    startMission(selected, true);
    return;
  }
  if (action === 'confirm') {
    if (screen === 'menu') startMission(selected);
    else if (screen === 'briefing') { screen = 'flying'; setBanner('FULL THROTTLE — ROTATE AT 40 KT', 3); }
    else if (screen === 'results') {
      if (selected < MISSIONS.length - 1) startMission(selected + 1);
      else screen = 'menu';
    }
  }
}

canvas.addEventListener('click', (e) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left, my = e.clientY - rect.top;
  const { W, H } = renderer.size;
  if (screen === 'menu') {
    const rects = menuLayout(W, H);
    rects.forEach((r, i) => {
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        if (selected === i) startMission(i);
        else selected = i;
      }
    });
  } else if (screen === 'briefing') {
    screen = 'flying';
    setBanner('FULL THROTTLE — ROTATE AT 40 KT', 3);
  } else if (screen === 'results') {
    handleAction('confirm');
  }
});

function drainEvents() {
  for (const ev of plane.events) {
    if (ev.type === 'ring') {
      setBanner(ev.low ? `RING ${ev.index + 1} — LOW BONUS +50` : `RING ${ev.index + 1} — MAIL ABOARD`);
      audio.ring(ev.low);
    } else if (ev.type === 'liftoff') {
      setBanner('AIRBORNE — GEAR UP WITH G WHEN READY');
    } else if (ev.type === 'touchdown') {
      const words = { greased: 'GREASED IT!', firm: 'FIRM ARRIVAL', hard: 'HARD LANDING', belly: 'BELLY LANDING!' };
      setBanner(words[ev.grade] || 'TOUCHDOWN');
      audio.touchdown(ev.grade);
      renderer.burst('smoke', plane.x, plane.alt, plane.z);
      renderer.addShake(ev.grade === 'greased' ? 0.15 : ev.grade === 'firm' ? 0.4 : 0.8);
      endTimer = 0.9;
    } else if (ev.type === 'gear') {
      audio.gear();
    } else if (ev.type === 'flameout') {
      setBanner('ENGINE OUT — GLIDE HER DOWN');
    } else if (ev.type === 'crash') {
      audio.crash();
      renderer.addShake(1.3);
      renderer.burst('smoke', plane.x, plane.alt, plane.z);
      endTimer = 1.4;
    } else if (ev.type === 'stopped') {
      endTimer = Math.min(endTimer || 0.9, 0.9);
    }
  }
  plane.events.length = 0;
}

// The menu backdrop: the mail plane cruising the valley on a gentle
// autopilot so the title screen is alive.
function stepMenuBackdrop(dt) {
  menuTime += dt;
  const targetAlt = 150;
  const pitchInput = Math.max(-0.5, Math.min(0.5, (targetAlt - plane.alt) * 0.01));
  const bankInput = Math.sin(menuTime * 0.22) * 0.34;
  stepPlane(plane, {
    throttleUp: false, throttleDown: false, throttleSet: 0.66,
    pitchInput, bankInput, brake: false, gearToggle: false,
  }, mission, dt);
  plane.events.length = 0;
  if (plane.z > 5400 || plane.phase === 'crashed' || plane.phase === 'landed') {
    plane = createPlane(mission);
    Object.assign(plane, { z: 900, alt: 150, speed: 36, throttle: 0.66, onGround: false, phase: 'air', gearDown: false });
  }
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const viewTime = shotMode ? 12.34 : nowMs / 1000;
  frame.acc = Math.min(0.25, (frame.acc || 0) + Math.min(0.1, (nowMs - (frame.last || nowMs)) / 1000));
  frame.last = nowMs;

  while (frame.acc >= STEP) {
    frame.acc -= STEP;
    if (shotMode) break;
    if (screen === 'flying') {
      stepPlane(plane, input.consume(), mission, STEP);
      drainEvents();
      if (plane.stalled && plane.time - lastStallWarn > 1.2) { audio.stallWarn(); lastStallWarn = plane.time; }
      if (endTimer > 0) {
        endTimer -= STEP;
        if (endTimer <= 0 && (plane.phase === 'landed' || plane.phase === 'crashed')) finishSortie();
      }
    } else if (screen === 'menu') {
      stepMenuBackdrop(STEP);
    }
    if (banner) banner.t -= STEP;
  }

  const { W, H } = renderer.size;
  renderer.draw({
    plane, mission, props, clouds, time: viewTime,
    bankInput: input.state.bankInput, pitchInput: input.state.pitchInput,
  });
  if (screen === 'flying' || screen === 'paused') {
    drawHud(ctx, W, H, { plane, mission, banner, time: viewTime });
  }
  if (screen === 'menu') drawMenu(ctx, W, H, { missions: MISSIONS, selected, best });
  else if (screen === 'briefing') drawBriefing(ctx, W, H, { mission });
  else if (screen === 'paused') drawPause(ctx, W, H);
  else if (screen === 'results') drawResults(ctx, W, H, { score, mission, plane, hasNext: selected < MISSIONS.length - 1 });

  audio.engine(plane.throttle, plane.speed, screen === 'flying' || screen === 'menu');
}

// Screenshot staging (?shot=cover etc.) parks a composed sortie moment.
const shot = parseShot(window.location.search);
if (shot) {
  shotMode = true;
  stageShot(shot.name, {
    startMission: (i) => startMission(i, true),
    plane: () => plane,
    settle: (steps, inp) => {
      const full = { throttleUp: false, throttleDown: false, throttleSet: null, pitchInput: 0, bankInput: 0, brake: false, gearToggle: false, ...inp };
      for (let i = 0; i < steps; i++) stepPlane(plane, full, mission, STEP);
      plane.events.length = 0;
    },
    showResults: () => { score = scoreSortie(plane, mission); screen = 'results'; },
  });
  if (shot.name === 'cover') setBanner('RING 5 — MAIL ABOARD', 2.6);
  if (banner) banner.t = 2.2;
} else {
  // Menu backdrop starts mid-valley.
  Object.assign(plane, { z: 900, alt: 150, speed: 36, throttle: 0.66, onGround: false, phase: 'air', gearDown: false });
}

requestAnimationFrame(frame);
