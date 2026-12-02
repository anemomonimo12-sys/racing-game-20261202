// Race — the state machine and the rules: grid, countdown, laps, positions,
// the finish, and the restart. One job: own everything that makes a race a
// race, and leave drawing to render/hud and driving to car/physics.
import { buildTrack, pointAt, nearestOnTrack, TRACK_WIDTH } from './track.js';
import { makeCar, makePlayerCar, driveAiCar, drivePlayerCar, autopilotInput, aiLiftForTraffic, RIVALS } from './car.js';
import { resolveCarCollision } from './physics.js';

export const TOTAL_LAPS = 3;

export function createRace() {
  const track = buildTrack();
  const race = {
    phase: 'menu', // menu | countdown | racing | paused | finished
    track,
    cars: [],
    player: null,
    totalLaps: TOTAL_LAPS,
    elapsed: 0,
    countdown: 3,
    countdownTimer: 0,
    position: 4,
    gapAhead: null,
    message: '',
    messageColor: '#ffd34d',
    messageTimer: 0,
    pausedFrom: null,
    autopilot: false,
  };
  resetGrid(race);
  return race;
}

function resetGrid(race) {
  const track = race.track;
  // Grid: two rows of two, just BEHIND the start line, player last on the
  // outside — so the first crossing starts lap 1 and every lap is a full loop.
  const slots = [
    { s: track.length - 30, lateral: -26 },
    { s: track.length - 30, lateral: 26 },
    { s: track.length - 78, lateral: -26 },
    { s: track.length - 78, lateral: 26 },
  ];
  const defs = [RIVALS[1], RIVALS[0], RIVALS[2]];
  const cars = [];
  for (let i = 0; i < 3; i++) {
    const slot = slots[i];
    const p = pointAt(track, slot.s);
    const nx = -Math.sin(p.heading);
    const ny = Math.cos(p.heading);
    cars.push(makeCar(defs[i], p.x + nx * slot.lateral, p.y + ny * slot.lateral, p.heading));
  }
  const slot = slots[3];
  const p = pointAt(track, slot.s);
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  const player = makePlayerCar(p.x + nx * slot.lateral, p.y + ny * slot.lateral, p.heading);
  cars.push(player);
  race.cars = cars;
  race.player = player;
  for (const car of cars) {
    car.lap = 0;
    car.s = slotS(car, track);
    car.prevS = car.s;
    car.totalProgress = car.s;
    car.finished = false;
    car.finishTime = null;
    car.lapTimes = [];
    car.lapStart = 0;
    car.bestLap = null;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
  }
  race.elapsed = 0;
  race.position = 4;
  race.gapAhead = null;
  race.message = '';
  race.messageTimer = 0;
}

function slotS(car, track) {
  return nearestOnTrack(track, car.x, car.y, 0).s;
}

export function startRace(race) {
  resetGrid(race);
  race.phase = 'countdown';
  race.countdown = 3;
  race.countdownTimer = 0;
}

export function updateRace(race, input, audio, renderer, dt) {
  if (race.phase === 'paused') return;
  if (race.phase === 'countdown') {
    race.countdownTimer += dt;
    const prev = race.countdown;
    race.countdown = 3 - Math.floor(race.countdownTimer / 0.8);
    if (race.countdown !== prev) {
      audio.countBeep(race.countdown <= 0);
    }
    if (race.countdownTimer >= 2.4) {
      race.phase = 'racing';
      race.elapsed = 0;
      for (const car of race.cars) car.lapStart = 0;
      showMessage(race, 'GO!', '#37d67a', 0.9);
    }
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finished') return;

  race.elapsed += dt;
  const player = race.player;

  // Drive every car.
  for (const car of race.cars) {
    if (car.finished) continue;
    if (car.isPlayer) {
      const drive = race.autopilot ? autopilotInput(car, dt, race.track, race.elapsed) : input.drive();
      drivePlayerCar(car, drive, dt, race.track);
    } else {
      const drive = driveAiCar(car, dt, race.track, race.elapsed, player.totalProgress);
      if (aiLiftForTraffic(car, race.cars) && drive.throttle > 0) {
        // Lift off rather than ram the car ahead; the physics step already
        // ran, so bleed a little speed directly.
        car.vx *= 1 - 1.6 * dt;
        car.vy *= 1 - 1.6 * dt;
      }
    }
  }

  // Car-to-car contact.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      const impact = resolveCarCollision(race.cars[i], race.cars[j]);
      if (impact > 120) {
        const a = race.cars[i];
        const b = race.cars[j];
        renderer.addSparks((a.x + b.x) / 2, (a.y + b.y) / 2, 6);
        if (a.isPlayer || b.isPlayer) {
          renderer.addShake(Math.min(8, impact * 0.03));
          audio.bump(Math.min(1, impact / 300));
        }
      }
    }
  }

  // Skid marks, dust and rumble for the player.
  if (player.drifting) {
    renderer.addSkid(player.x, player.y, player.angle);
  }
  if (player.offTrack && Math.abs(player.speed) > 120) {
    renderer.addDust(player.x, player.y, 2);
    renderer.addShake(1.2);
  }

  // Lap and progress bookkeeping.
  for (const car of race.cars) {
    if (car.finished) continue;
    const near = nearestOnTrack(race.track, car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    car.prevS = car.s;
    car.s = near.s;
    let ds = car.s - car.prevS;
    if (ds < -race.track.length / 2) ds += race.track.length; // crossed the line forward
    else if (ds > race.track.length / 2) ds -= race.track.length; // crossed backward
    car.totalProgress += ds;
    // Wrong-way: moving fast but losing progress.
    if (car.isPlayer) {
      if (car.speed > 60 && ds < -0.5) {
        car.wrongWayTime += dt;
        car.wrongWay = car.wrongWayTime > 0.7;
      } else {
        car.wrongWayTime = 0;
        car.wrongWay = false;
      }
    }
    // Lap bookkeeping. `lap` here is the floor of total progress: it becomes
    // 1 at the FIRST crossing, which is the START of lap 1, not its end.
    // A lap time is recorded only when a crossing ends a lap that began at
    // an earlier crossing, so lap 1 is a full loop and the race is 3 laps.
    const lap = Math.floor(car.totalProgress / race.track.length);
    if (lap > car.lap) {
      if (car.lap >= 1) {
        const lapTime = race.elapsed - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      car.lapStart = race.elapsed;
      car.lap = lap;
      if (car.isPlayer) {
        if (lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = race.elapsed;
          audio.finish();
          showMessage(race, race.position === 1 ? 'YOU WIN!' : 'FINISH!', '#37d67a', 2.5);
        } else if (lap === TOTAL_LAPS) {
          showMessage(race, 'FINAL LAP', '#f2ede0', 1.6);
        } else if (lap > 1) {
          showMessage(race, `LAP ${lap}`, '#f2ede0', 1.2);
        }
      } else if (lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = race.elapsed;
      }
    }
  }

  // Positions by total progress (finished cars first, by finish time).
  const ranked = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  race.position = ranked.indexOf(player) + 1;
  const ahead = ranked[race.position - 2];
  race.gapAhead = ahead && !ahead.finished ? (ahead.totalProgress - player.totalProgress) / 520 : null;

  // Engine and skid sound follow the player (silent while paused/finished).
  if (race.phase === 'racing') {
    audio.engine(
      Math.min(1, Math.abs(player.speed) / player.topSpeed),
      input.drive().throttle,
      Math.min(1, Math.abs(player.lateralSpeed) / 260),
    );
  }

  if (race.messageTimer > 0) {
    race.messageTimer -= dt;
    if (race.messageTimer <= 0) race.message = '';
  }

  // Everyone home: show the results.
  if (race.cars.every((c) => c.finished)) {
    race.phase = 'finished';
    audio.idle();
  }
}

function showMessage(race, text, color, seconds) {
  race.message = text;
  race.messageColor = color;
  race.messageTimer = seconds;
}

export function togglePause(race) {
  if (race.phase === 'racing') {
    race.pausedFrom = 'racing';
    race.phase = 'paused';
  } else if (race.phase === 'paused') {
    race.phase = race.pausedFrom || 'racing';
  }
}
