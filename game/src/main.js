// Ember Coast Grand Prix — boot and game loop. Wires input, race, render,
// HUD and audio together, runs a fixed-clamp frame loop, and exposes a small
// debug handle (window.__race) so automated play-tests can read the state.
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createRace, startRace, updateRace, togglePause } from './race.js';
import { drawHud, drawMenu, drawResults } from './hud.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const AUTOPILOT = params.get('autopilot') === '1';

const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);
const race = createRace();
race.autopilot = AUTOPILOT;

const state = {
  race,
  track: race.track,
  cars: race.cars,
  player: race.player,
  mouse: { x: 0, y: 0 },
};

function syncState() {
  state.race = race;
  state.track = race.track;
  state.cars = race.cars;
  state.player = race.player;
  state.mouse = input.mouse();
}

// Test/debug handle: lap counts, phase, speed and positions, live.
window.__race = {
  state: () => ({
    phase: race.phase,
    lap: race.player.lap,
    lapCount: race.player.lapTimes.length,
    position: race.position,
    speedKmh: Math.round(Math.abs(race.player.speed) * 0.42),
    elapsed: race.elapsed,
    finished: race.player.finished,
    finishTime: race.player.finishTime,
    bestLap: race.player.bestLap,
    offTrack: race.player.offTrack,
    totalProgress: race.player.totalProgress,
    autopilot: race.autopilot,
    trackLength: race.track.length,
  }),
  cars: () =>
    race.cars.map((c) => ({
      name: c.name,
      x: Math.round(c.x),
      y: Math.round(c.y),
      speed: Math.round(c.speed),
      s: Math.round(c.s),
      progress: Math.round(c.totalProgress),
      angle: +c.angle.toFixed(2),
      finished: c.finished,
      offTrack: c.offTrack,
    })),
  start: () => startRace(race),
  restart: () => startRace(race),
};

let last = performance.now();
let menuButton = null;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  syncState();

  // Global keys.
  if (input.pressed('mute')) audio.setMuted(!audio.isMuted());
  if (input.pressed('pause')) {
    if (race.phase === 'racing' || race.phase === 'paused') togglePause(race);
  }
  if (input.pressed('restart')) {
    if (race.phase !== 'menu') startRace(race);
  }

  const clicks = input.takeClicks();
  const startPressed = input.pressed('start') || input.takeAnyKey();

  if (race.phase === 'menu') {
    audio.idle();
    // Autopilot demo: start on its own so a recording can just watch.
    if (race.autopilot) {
      audio.unlock();
      startRace(race);
    }
    // Clicking the START button (or anywhere on the track) begins the race.
    let clickedStart = false;
    for (const c of clicks) {
      if (menuButton && c.x >= menuButton.x && c.x <= menuButton.x + menuButton.w && c.y >= menuButton.y && c.y <= menuButton.y + menuButton.h) {
        clickedStart = true;
      }
    }
    if (clickedStart || startPressed) {
      audio.unlock();
      startRace(race);
    }
    renderer.update(dt);
    renderer.draw(state, dt);
    menuButton = drawMenu(renderer.ctx, state);
  } else if (race.phase === 'finished') {
    updateRace(race, input, audio, renderer, dt);
    renderer.update(dt);
    renderer.draw(state, dt);
    drawHud(renderer.ctx, state);
    renderer.drawMinimap(state);
    drawResults(renderer.ctx, state);
    let clicked = clicks.length > 0;
    if (clicked || input.pressed('start')) startRace(race);
  } else {
    // countdown / racing / paused
    if (race.phase === 'racing') audio.unlock();
    updateRace(race, input, audio, renderer, dt);
    renderer.update(dt);
    renderer.draw(state, dt);
    drawHud(renderer.ctx, state);
    if (race.phase !== 'paused') renderer.drawMinimap(state);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
