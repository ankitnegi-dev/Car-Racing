// Chase camera (frame-rate independent smoothing) + orbiting menu camera.
// Math is identical to v1 (Phase 0A).

import * as THREE from 'three';

export function createCameraRig(camera, car) {
  const camTarget = new THREE.Vector3();
  let camInit = false;
  let menuAngle = 0;

  function updateChase(dt) {
    const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    const desired = car.pos.clone().addScaledVector(fwd, -9.5).add(new THREE.Vector3(0, 4.6, 0));
    const lookAt = car.pos.clone().addScaledVector(fwd, 6).add(new THREE.Vector3(0, 1.6, 0));
    if (!camInit) {
      camera.position.copy(desired);
      camTarget.copy(lookAt);
      camInit = true;
      return;
    }
    // 1 - exp(-k*dt) keeps smoothing consistent across framerates.
    const posK = 1 - Math.exp(-5.0 * dt);
    const lookK = 1 - Math.exp(-7.0 * dt);
    camera.position.lerp(desired, posK);
    camTarget.lerp(lookAt, lookK);
    camera.lookAt(camTarget);
  }

  function updateMenu(dt) {
    menuAngle += dt * 0.15;
    camera.position.set(Math.cos(menuAngle) * 150, 70, Math.sin(menuAngle) * 150);
    camera.lookAt(0, 0, 0);
  }

  // Called whenever the car is snapped back to the grid (was camInit = false).
  function reset() {
    camInit = false;
  }

  return { updateChase, updateMenu, reset };
}
