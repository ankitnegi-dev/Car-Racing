// Car state + mesh sync.
// The car state (pos/yaw/speed/steer) lives apart from the mesh; syncMesh()
// reflects it every frame. Phase 1 swaps the placeholder boxes for the
// procedural detailed model in car-model.js without changing the state shape,
// the wheel radius (0.42 u) or the mesh footprint envelope.

import * as THREE from 'three';
import { buildCarModel, WHEEL_RADIUS } from './car-model.js';

export function createCar(scene) {
  const model = buildCarModel();
  const carMesh = model.group;
  const wheels = model.wheels;
  const frontPivots = model.frontPivots;

  // Soft contact shadow used when a preset has real sun shadows switched off.
  const blobShadow = (() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 6.2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.055;
    mesh.renderOrder = 1;
    mesh.visible = false;
    carMesh.add(mesh);
    return mesh;
  })();
  scene.add(carMesh);

  // Car state lives apart from the mesh; the mesh reflects it every frame.
  const state = {
    pos: new THREE.Vector3(),
    yaw: 0,
    speed: 0,
    steer: 0, // eased -1..1
  };

  // Reflect state onto the mesh + animate wheels (was inside updatePhysics in v1).
  function syncMesh(dt) {
    carMesh.position.copy(state.pos);
    carMesh.rotation.y = state.yaw;
    for (const p of frontPivots) p.rotation.y = state.steer * 0.45;
    const spin = (state.speed / WHEEL_RADIUS) * dt;
    for (const w of wheels) w.rotation.x += spin;
  }

  // Reset state + mesh to a pose (used by resetCarToStart).
  function place(pos, yaw) {
    state.pos.copy(pos);
    state.yaw = yaw;
    state.speed = 0;
    state.steer = 0;
    carMesh.position.copy(state.pos);
    carMesh.rotation.y = state.yaw;
  }

  return {
    mesh: carMesh, state, wheels, frontPivots, syncMesh, place, WHEEL_RADIUS,
    blobShadow, stats: model.stats,
  };
}
