// Cars — what a car is, how the AI drives one, and how each one looks.
// The player car is "Ember" (red #7, the home favourite); the three rivals
// are Milo in teal, Sable in amber and Fern in violet, each with its own
// top speed, acceleration and cornering nerve, so the field plays differently.
import { stepCarPhysics } from './physics.js';
import { pointAt, curvatureAhead, TRACK_WIDTH } from './track.js';

export const RIVALS = [
  { name: 'Milo', color: '#2fb3a6', dark: '#1d7d74', number: 12, topSpeed: 545, accel: 430, nerve: 0.92, wobble: 0.9 },
  { name: 'Sable', color: '#e8a13a', dark: '#a86f1d', number: 27, topSpeed: 560, accel: 450, nerve: 1.0, wobble: 1.4 },
  { name: 'Fern', color: '#8a5fd0', dark: '#5f3d99', number: 44, topSpeed: 530, accel: 470, nerve: 0.85, wobble: 0.6 },
];

export function makeCar(def, x, y, angle) {
  return {
    name: def.name,
    color: def.color,
    dark: def.dark,
    number: def.number,
    isPlayer: !!def.isPlayer,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    speed: 0,
    lateralSpeed: 0,
    topSpeed: def.topSpeed,
    accel: def.accel,
    nerve: def.nerve ?? 1,
    wobble: def.wobble ?? 1,
    trackIndex: 0,
    lap: 0,
    s: 0,
    prevS: 0,
    totalProgress: 0,
    finished: false,
    finishTime: null,
    drifting: false,
    offTrack: false,
    lapTimes: [],
    lapStart: 0,
    bestLap: null,
    wrongWay: false,
    wrongWayTime: 0,
  };
}

export function makePlayerCar(x, y, angle) {
  return makeCar(
    { name: 'Ember', color: '#e8402f', dark: '#9c2418', number: 7, topSpeed: 575, accel: 470, nerve: 1, isPlayer: true },
    x,
    y,
    angle,
  );
}

function angleDifference(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Drive a rival: aim at a point up the road, brake for the corner ahead,
// and run a slightly different racing line from the other cars.
export function driveAiCar(car, dt, track, raceTime, playerProgress) {
  const lookahead = 70 + Math.abs(car.speed) * 0.42;
  const target = pointAt(track, car.s + lookahead);
  // Each rival takes its own line through the corner.
  const lineOffset = Math.sin(raceTime * 0.35 * car.wobble + car.number) * 26;
  const nx = -Math.sin(target.heading);
  const ny = Math.cos(target.heading);
  const tx = target.x + nx * lineOffset;
  const ty = target.y + ny * lineOffset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, angleDifference(desired, car.angle) * 2.8));

  // Corner speed: the tighter the road ahead, the slower the target. Sample
  // two distances ahead so a tight corner is caught early and the car brakes
  // before it, not in it.
  const tightness = Math.max(curvatureAhead(track, car.s, 120), curvatureAhead(track, car.s, 240));
  let targetSpeed = car.topSpeed;
  if (tightness > 0.004) targetSpeed = Math.min(targetSpeed, 420);
  if (tightness > 0.010) targetSpeed = Math.min(targetSpeed, 310);
  if (tightness > 0.018) targetSpeed = Math.min(targetSpeed, 230);
  targetSpeed *= car.nerve;

  // Rubber band: a rival far behind the player finds a little extra pace,
  // one far ahead eases off, so the field stays close for a whole race.
  const gap = playerProgress - car.totalProgress;
  if (gap > 500) targetSpeed *= 1.05;
  else if (gap < -500) targetSpeed *= 0.96;

  const input = {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 25 ? 1 : 0,
    steer,
    handbrake: false,
  };
  stepCarPhysics(car, input, dt, track);
  return input;
}

// Keep a rival from ramming the car directly ahead of it: lift off when
// another car is close in front, so the field does not pile up in corners.
export function aiLiftForTraffic(car, cars) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * fx + dy * fy;
    const side = Math.abs(dx * -fy + dy * fx);
    if (ahead > 0 && ahead < 58 && side < 26) return true;
  }
  return false;
}

// Drive the player car from the keyboard, or from the autopilot when the
// page was opened with ?autopilot=1 (used for demos and screenshots).
export function drivePlayerCar(car, input, dt, track) {
  return stepCarPhysics(car, input, dt, track);
}

export function autopilotInput(car, dt, track, raceTime) {
  const lookahead = 80 + Math.abs(car.speed) * 0.45;
  const target = pointAt(track, car.s + lookahead);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleDifference(desired, car.angle) * 2.8));
  const tightness = Math.max(curvatureAhead(track, car.s, 120), curvatureAhead(track, car.s, 240));
  let targetSpeed = car.topSpeed;
  if (tightness > 0.004) targetSpeed = Math.min(targetSpeed, 420);
  if (tightness > 0.010) targetSpeed = Math.min(targetSpeed, 310);
  if (tightness > 0.018) targetSpeed = Math.min(targetSpeed, 230);
  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 25 ? 1 : 0,
    steer,
    handbrake: false,
  };
}

// Draw one car top-down: body, nose, windshield, spoiler and number roundel.
// Silhouettes differ: the player car carries a rear wing, Milo a rounded nose,
// Sable a long bonnet, Fern a roof fin.
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -17, -10, 36, 22, 7);
  ctx.fill();
  ctx.translate(0, -1.5);
  // Body.
  ctx.fillStyle = car.color;
  if (car.number === 12) {
    // Milo: rounded nose.
    ctx.beginPath();
    ctx.moveTo(-17, -10);
    ctx.lineTo(8, -11);
    ctx.quadraticCurveTo(20, -8, 20, 0);
    ctx.quadraticCurveTo(20, 8, 8, 11);
    ctx.lineTo(-17, 10);
    ctx.quadraticCurveTo(-20, 0, -17, -10);
    ctx.fill();
  } else if (car.number === 27) {
    // Sable: long bonnet, square tail.
    ctx.beginPath();
    ctx.moveTo(-16, -9);
    ctx.lineTo(14, -10);
    ctx.lineTo(21, -4);
    ctx.lineTo(21, 4);
    ctx.lineTo(14, 10);
    ctx.lineTo(-16, 9);
    ctx.closePath();
    ctx.fill();
  } else {
    roundRect(ctx, -18, -10, 38, 20, 6);
    ctx.fill();
  }
  // Dark outline.
  ctx.strokeStyle = car.dark;
  ctx.lineWidth = 2;
  if (car.number === 12) {
    ctx.beginPath();
    ctx.moveTo(-17, -10);
    ctx.lineTo(8, -11);
    ctx.quadraticCurveTo(20, -8, 20, 0);
    ctx.quadraticCurveTo(20, 8, 8, 11);
    ctx.lineTo(-17, 10);
    ctx.quadraticCurveTo(-20, 0, -17, -10);
    ctx.stroke();
  } else if (car.number === 27) {
    ctx.beginPath();
    ctx.moveTo(-16, -9);
    ctx.lineTo(14, -10);
    ctx.lineTo(21, -4);
    ctx.lineTo(21, 4);
    ctx.lineTo(14, 10);
    ctx.lineTo(-16, 9);
    ctx.closePath();
    ctx.stroke();
  } else {
    roundRect(ctx, -18, -10, 38, 20, 6);
    ctx.stroke();
  }
  // Windshield and rear window.
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, 2, -8, 8, 16, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(140,190,230,0.5)';
  roundRect(ctx, 3, -8, 3, 16, 2);
  ctx.fill();
  // Racing stripe down the middle.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-18, -1.6, 36, 3.2);
  // Player wing / Fern fin.
  if (car.isPlayer) {
    ctx.fillStyle = car.dark;
    ctx.fillRect(-21, -12, 4, 24);
    ctx.fillStyle = car.color;
    ctx.fillRect(-22, -12, 2, 24);
  } else if (car.number === 44) {
    ctx.fillStyle = car.dark;
    ctx.beginPath();
    ctx.moveTo(-6, -1.5);
    ctx.lineTo(-16, -1.5);
    ctx.lineTo(-12, -8);
    ctx.closePath();
    ctx.fill();
  }
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(18, -8, 2.5, 4);
  ctx.fillRect(18, 4, 2.5, 4);
  // Number roundel on the roof.
  ctx.fillStyle = '#f2ede0';
  ctx.beginPath();
  ctx.arc(-4, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16181c';
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -4, 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
