// Chase camera with frame-rate independent smoothing, plus the menu orbit camera.

import * as THREE from 'three';

// Menu orbit pulled back and raised to frame the whole 720×475 circuit.
// Starts south of the start/finish straight so the circuit sits in front of
// the menu panel; it then slowly orbits the track centre.
const MENU_RADIUS = 420;
const MENU_HEIGHT = 380;
const MENU_START_ANGLE = Math.PI / 2;

export function createCameraRig(camera, car) {
  const camTarget = new THREE.Vector3();
  let camInit = false;
  let menuAngle = MENU_START_ANGLE;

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
    camera.position.set(Math.cos(menuAngle) * MENU_RADIUS, MENU_HEIGHT, Math.sin(menuAngle) * MENU_RADIUS);
    camera.lookAt(0, 0, 0);
  }

  // Called whenever the car is snapped back to the grid (was camInit = false).
  function reset() {
    camInit = false;
  }

  return { updateChase, updateMenu, reset };
}
