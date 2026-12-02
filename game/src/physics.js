// Arcade car physics — one job: turn throttle, steering and the road under
// the wheels into a velocity. The car is a velocity vector split into forward
// and lateral parts: grip kills the lateral part fast on asphalt, slowly on
// grass, and barely at all while the handbrake is held, which is what makes
// a drift. Speed, grip and steering all change with the surface.
import { TRACK_WIDTH, isOnTrack, nearestOnTrack } from './track.js';

export const OFF_TRACK_GRIP = 3.2;
export const ON_TRACK_GRIP = 9.0;
export const DRIFT_GRIP = 1.6;

// Advance one car one frame. `input` is { throttle 0..1, brake 0..1,
// steer -1..1, handbrake bool }. Returns { drifting, offTrack, speedKmh }.
// Order matters: steer first (it needs the current speed), re-split the
// velocity against the new heading, and only then apply engine, braking
// and drag to the re-split forward speed — otherwise the throttle is added
// to a value the re-split overwrites and the car never moves.
export function stepCarPhysics(car, input, dt, track) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;

  let vForward = car.vx * fx + car.vy * fy;
  let vLateral = car.vx * rx + car.vy * ry;

  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex ?? 0);
  car.trackIndex = near.index;
  const offTrack = near.dist > TRACK_WIDTH / 2 + 6;
  car.offTrack = offTrack;

  const topSpeed = offTrack ? 250 : car.topSpeed;
  const accel = offTrack ? car.accel * 0.45 : car.accel;

  // Steering: sharper at low speed, lazier at full speed, reversed in reverse.
  const speedFactor = Math.min(Math.abs(vForward) / 150, 1);
  const highSpeedCalm = 1 - Math.min(Math.abs(vForward) / 1100, 0.5);
  const turnRate = input.steer * 3.1 * speedFactor * highSpeedCalm * (vForward >= 0 ? 1 : -1);
  car.angle += turnRate * dt;

  // Re-split the velocity against the new heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  vForward = car.vx * nfx + car.vy * nfy;
  vLateral = car.vx * nrx + car.vy * nry;

  // Engine and braking along the car's nose.
  if (input.throttle > 0 && vForward < topSpeed) {
    vForward += accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (vForward > 12) vForward -= 820 * input.brake * dt;
    else vForward -= 260 * input.brake * dt; // reverse
    if (vForward < -170) vForward = -170;
  }
  // Rolling drag and air drag.
  vForward -= vForward * (0.10 + Math.abs(vForward) * 0.00012) * dt;
  if (input.throttle <= 0 && input.brake <= 0) {
    vForward -= vForward * 0.35 * dt;
  }
  // Stop endless creep at very low speed with no input.
  if (Math.abs(vForward) < 3 && input.throttle <= 0 && input.brake <= 0) vForward = 0;

  // Grip bleeds the lateral part away: fast on asphalt, slow on grass, and
  // barely at all while the handbrake is held, which is what makes a drift.
  // A hard steer at speed leaves lateral speed behind, which is the drift.
  const grip = input.handbrake ? DRIFT_GRIP : offTrack ? OFF_TRACK_GRIP : ON_TRACK_GRIP;
  vLateral *= Math.exp(-grip * dt);
  // Handbrake also scrubs forward speed, so a drift costs pace.
  if (input.handbrake) vForward -= vForward * 0.55 * dt;

  car.vx = nfx * vForward + nrx * vLateral;
  car.vy = nfy * vForward + nry * vLateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = vForward;

  const drifting = Math.abs(vLateral) > 90 && Math.abs(vForward) > 180;
  car.drifting = drifting;
  car.lateralSpeed = vLateral;
  return { drifting, offTrack, speedKmh: Math.abs(vForward) * 0.42 };
}

// Keep two cars from overlapping: push them apart and trade a little speed.
export function resolveCarCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 34;
  if (dist >= minDist || dist === 0) return 0;
  const push = (minDist - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // Kill the closing speed along the impact normal.
  const relVx = b.vx - a.vx;
  const relVy = b.vy - a.vy;
  const closing = relVx * nx + relVy * ny;
  if (closing < 0) {
    const impulse = -closing * 0.55;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
    return Math.abs(closing);
  }
  return 0;
}
