// Placeholder car mesh + car state (Phase 0A: unchanged box car from v1).
// The state lives apart from the mesh; syncMesh() reflects state each frame.

import * as THREE from 'three';

const WHEEL_RADIUS = 0.42;

export function createCar(scene) {
  // ==================== Placeholder car =====================================
  const carMesh = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd23b3b, roughness: 0.5, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.7 });
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 4.2), bodyMat);
    body.position.y = 0.65;
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.9), darkMat);
    cabin.position.set(0, 1.2, -0.3);
    cabin.castShadow = true;
    carMesh.add(body, cabin);
  }
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.4, 14);
  const wheels = [];
  const frontPivots = [];
  for (const [x, z, front] of [[-1.15, 1.4, true], [1.15, 1.4, true], [-1.15, -1.4, false], [1.15, -1.4, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.42, z);
    const wheel = new THREE.Mesh(wheelGeo, darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.castShadow = true;
    pivot.add(wheel);
    carMesh.add(pivot);
    wheels.push(wheel);
    if (front) frontPivots.push(pivot);
  }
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

  return { mesh: carMesh, state, wheels, frontPivots, syncMesh, place, WHEEL_RADIUS, blobShadow };
}
