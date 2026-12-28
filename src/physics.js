// Arcade car physics + lateral clamp (Phase 0A: logic identical to v1).
// updatePhysics(dt, rawInput) mutates car state only; mesh sync happens in car.js.

import * as THREE from 'three';
import {
  MAX_SPEED, MAX_REVERSE, ACCELERATION, BRAKE_FORCE, DRAG, ROLLING_RESIST,
  TURN_RATE, OFFTRACK_MAX_FACTOR, WALL_MARGIN, STEER_ATTACK, STEER_RELEASE,
} from './config.js';

export function createPhysics(car, track) {
  let offTrack = false;

  // rawInput: { steerTarget: -1..1, throttle: boolean, brake: boolean }
  function updatePhysics(dt, input) {
    // Eased steering: approach the target instead of snapping to it.
    const rate = input.steerTarget !== 0 ? STEER_ATTACK : STEER_RELEASE;
    const delta = THREE.MathUtils.clamp(input.steerTarget - car.steer, -rate * dt, rate * dt);
    car.steer += delta;

    const info = track.nearestTrackInfo(car.pos.x, car.pos.z);
    offTrack = info.dist > track.halfW;
    const effectiveMax = offTrack ? MAX_SPEED * OFFTRACK_MAX_FACTOR : MAX_SPEED;

    if (input.throttle) {
      car.speed += ACCELERATION * dt;
    } else if (input.brake) {
      if (car.speed > 0.5) {
        car.speed -= BRAKE_FORCE * dt; // braking
      } else {
        car.speed -= ACCELERATION * 0.6 * dt; // reverse
      }
    } else {
      // Natural drag + rolling resistance so the car coasts to a stop.
      car.speed -= DRAG * car.speed * dt;
      if (Math.abs(car.speed) > 0.001) {
        car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), ROLLING_RESIST * dt);
      }
      if (Math.abs(car.speed) < 0.4) car.speed = 0;
    }

    // Slamming into the off-road speed cap bleeds speed fast but smoothly.
    if (car.speed > effectiveMax) {
      car.speed = Math.max(effectiveMax, car.speed - 60 * dt);
    }
    car.speed = THREE.MathUtils.clamp(car.speed, -MAX_REVERSE, MAX_SPEED);

    // Speed-dependent steering: no turning at standstill, damped at top speed.
    // Negative speed (reverse) naturally inverts the steering feel.
    const speedRatio = car.speed / MAX_SPEED;
    const highSpeedDamp = 1 - 0.45 * Math.min(Math.abs(car.speed) / MAX_SPEED, 1);
    car.yaw += car.steer * TURN_RATE * speedRatio * highSpeedDamp * dt;

    const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    car.pos.addScaledVector(fwd, car.speed * dt);

    // Lateral clamp: keep the car near the track (soft wall scrape).
    const after = track.nearestTrackInfo(car.pos.x, car.pos.z);
    const maxLat = track.halfW + WALL_MARGIN;
    if (after.dist > maxLat) {
      const k = maxLat / after.dist;
      car.pos.x = after.center.x + (car.pos.x - after.center.x) * k;
      car.pos.z = after.center.z + (car.pos.z - after.center.z) * k;
      car.speed *= Math.max(0, 1 - 2.0 * dt);
    }
    car.pos.y = 0;

    return after;
  }

  return { updatePhysics, isOffTrack: () => offTrack };
}
