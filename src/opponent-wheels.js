// Instanced wheels shared by all AI opponents: four draw calls total (front/rear
// tyre + rim) while keeping per-wheel spin and front steering visuals in sync
// with each opponent's car state.

import * as THREE from 'three';
import { getOpponentWheelGeometries, WHEEL_RADIUS } from './car-model.js';

export function createOpponentWheels(scene, opponents) {
  const templates = getOpponentWheelGeometries();
  const group = new THREE.Group();
  group.name = 'opponent-wheels';
  group.visible = false;
  scene.add(group);

  const count = opponents.length * 2;
  const kinds = {};
  for (const kind of ['front', 'rear']) {
    const t = templates[kind];
    const makeMesh = (geo, material, name) => {
      const mesh = new THREE.InstancedMesh(geo, material, count);
      mesh.name = `opp-wheels-${kind}-${name}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Instance matrices span the whole track; keep the shared mesh un-culled.
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      return mesh;
    };
    kinds[kind] = {
      halfW: t.halfW,
      trackX: t.trackX,
      z: t.z,
      isFront: kind === 'front',
      rubber: makeMesh(t.rubber, templates.materials.rubber, 'tyre'),
      rim: makeMesh(t.rim, templates.materials.rim, 'rim'),
    };
  }

  const spinAngles = opponents.map(() => 0);
  const carMatrix = new THREE.Matrix4();
  const localMatrix = new THREE.Matrix4();
  const worldMatrix = new THREE.Matrix4();
  const rotY = new THREE.Matrix4();
  const rotX = new THREE.Matrix4();
  const flipY = new THREE.Matrix4().makeRotationY(Math.PI);

  function sync(dt) {
    if (!group.visible) return;
    for (let ci = 0; ci < opponents.length; ci++) {
      const state = opponents[ci].state;
      spinAngles[ci] += (state.speed / WHEEL_RADIUS) * dt;
      carMatrix.makeRotationY(state.yaw);
      carMatrix.setPosition(state.pos.x, state.pos.y, state.pos.z);
      for (const kind of ['front', 'rear']) {
        const k = kinds[kind];
        for (const side of [-1, 1]) {
          const index = ci * 2 + (side > 0 ? 1 : 0);
          const wx = side * (k.trackX - k.halfW);
          localMatrix.makeTranslation(wx, WHEEL_RADIUS, k.z);
          if (k.isFront) {
            rotY.makeRotationY(state.steer * 0.45);
            localMatrix.multiply(rotY);
          }
          rotX.makeRotationX(spinAngles[ci]);
          localMatrix.multiply(rotX);
          if (side < 0) localMatrix.multiply(flipY);
          worldMatrix.multiplyMatrices(carMatrix, localMatrix);
          k.rubber.setMatrixAt(index, worldMatrix);
          k.rim.setMatrixAt(index, worldMatrix);
        }
      }
    }
    for (const kind of ['front', 'rear']) {
      kinds[kind].rubber.instanceMatrix.needsUpdate = true;
      kinds[kind].rim.instanceMatrix.needsUpdate = true;
    }
  }

  function setVisible(visible) {
    group.visible = !!visible;
  }

  return {
    group,
    sync,
    setVisible,
    getSpinAngles: () => spinAngles.slice(),
  };
}
