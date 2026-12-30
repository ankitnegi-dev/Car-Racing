// Forest dressing: clustered low-poly pines with instanced high/low LOD levels.
// Each cluster is a THREE.LOD whose near level holds two InstancedMeshes (trunks
// + layered foliage) and whose far level is a single-instance-mesh silhouette.

import * as THREE from 'three';
import { mulberry32, addCyl, addGeo, mergeParts, coloredMaterial } from './dressing-utils.js';

const CLUSTERS = [
  { name: 'East Esses', cx: 432, cz: 32, rx: 66, rz: 190, max: 270, seed: 11 },
  { name: 'Hairpin edge', cx: 412, cz: -236, rx: 70, rz: 57, max: 170, seed: 22 },
  { name: 'Ridge north', cx: 20, cz: -252, rx: 258, rz: 56, max: 285, seed: 33 },
  { name: 'Central park', cx: 0, cz: -48, rx: 238, rz: 44, max: 230, seed: 44 },
  { name: 'West bends', cx: -318, cz: -188, rx: 76, rz: 52, max: 150, seed: 55 },
];

function makePineHighGeometry() {
  const parts = [];
  addGeo(parts, new THREE.ConeGeometry(2.7, 4.4, 7), 0, 3.65, 0, 1, 1, 1, 0x274632);
  addGeo(parts, new THREE.ConeGeometry(2.15, 3.9, 7), 0, 5.65, 0, 1, 1, 1, 0x30523c);
  addGeo(parts, new THREE.ConeGeometry(1.5, 3.4, 7), 0, 7.6, 0, 1, 1, 1, 0x3a6148);
  return mergeParts(parts);
}

function makePineLowGeometry() {
  const parts = [];
  addGeo(parts, new THREE.ConeGeometry(2.65, 8.2, 5), 0, 5.25, 0, 1, 1, 1, 0x2c4a38);
  addCyl(parts, 0.55, 2.3, 0, 1.1, 0, 0x3b2a20);
  return mergeParts(parts);
}

function makeTrunkGeometry() {
  const g = new THREE.CylinderGeometry(0.22, 0.4, 3.5, 6);
  g.translate(0, 1.75, 0);
  return g;
}

export function buildForestDressing({ scene, track, billboardSites = [], standCircles = [], preset, buildingCountMax = 0 }) {
  const group = new THREE.Group();
  group.name = 'forest-dressing';
  scene.add(group);
  const halfW = track.halfW;
  const rand = mulberry32(0xF02E57);
  const stats = { clusters: CLUSTERS.length, maxTrees: 0, perPreset: { low: 0, medium: 0, high: 0 } };

  const blockedByBillboard = (x, z) => {
    for (const b of billboardSites) {
      const dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz < (b.radius + 2.4) * (b.radius + 2.4)) return true;
    }
    return false;
  };
  const blockedByStand = (x, z) => {
    for (const c of standCircles) {
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz < (c.r + 2) * (c.r + 2)) return true;
    }
    return false;
  };

  function canPlaceTree(x, z) {
    // River / lake.
    if (x < -278 && z > -58 && z < 202) return false;
    // South city/pavement block.
    if (z > 258 && x > -365 && x < 425) return false;
    // North city block + T1 approach.
    if (x < 262 && z > 58 && z < 222) return false;
    // Tunnel approach / city corridor.
    if (z > 212 && x > -350 && x < 270) return false;
    if (blockedByBillboard(x, z) || blockedByStand(x, z)) return false;
    // Nearest road sample lookup (cheap enough at build time).
    const near = track.nearestTrackInfo(x, z);
    if (near.dist < halfW + 15.2) return false; // leaves room for signs + billboards on the verge
    if (near.dist < halfW + 19 && rand() < 0.6) return false;
    return true;
  }

  const highFolGeo = makePineHighGeometry();
  const lowGeo = makePineLowGeometry();
  const trunkGeo = makeTrunkGeometry();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 0.95 });
  const foliageMat = coloredMaterial({ roughness: 0.95, flatShading: true });
  const lowMat = coloredMaterial({ roughness: 0.98, flatShading: true });
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const clusterObjs = [];
  let maxTotal = 0;
  const countByPresetFactor = { low: 0, medium: 0, high: 0 };

  for (const c of CLUSTERS) {
    const points = [];
    let attempts = 0;
    while (points.length < c.max && attempts < c.max * 26) {
      attempts++;
      // Uniform-ish point inside ellipse; sqrt for area-uniform radial spread.
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand());
      const x = c.cx + Math.cos(ang) * rad * c.rx;
      const z = c.cz + Math.sin(ang) * rad * c.rz;
      if (!canPlaceTree(x, z)) continue;
      // Avoid overly tight clumps: reject points close to an existing trunk.
      let tooClose = false;
      for (let k = Math.max(0, points.length - 60); k < points.length; k++) {
        const dx = points[k].x - x, dz = points[k].z - z;
        if (dx * dx + dz * dz < 9.5) { tooClose = true; break; }
      }
      if (tooClose) continue;
      points.push({
        x, z,
        yaw: rand() * Math.PI * 2,
        scale: 0.72 + rand() * 0.62,
        tone: 0.82 + rand() * 0.32,
        warm: rand() < 0.14,
      });
    }
    if (!points.length) continue;
    maxTotal += points.length;

    const highGroup = new THREE.Group();
    const highTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, points.length);
    const highFol = new THREE.InstancedMesh(highFolGeo, foliageMat, points.length);
    const low = new THREE.InstancedMesh(lowGeo, lowMat, points.length);
    highTrunk.castShadow = true; highTrunk.receiveShadow = true;
    highFol.castShadow = true; highFol.receiveShadow = true;
    low.castShadow = false; low.receiveShadow = false;

    points.forEach((p, i) => {
      dummy.position.set(p.x - c.cx, 0, p.z - c.cz);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      highTrunk.setMatrixAt(i, dummy.matrix);
      highFol.setMatrixAt(i, dummy.matrix);
      low.setMatrixAt(i, dummy.matrix);
      if (p.warm) {
        color.setRGB(0.95 * p.tone, 0.82 * p.tone, 0.56 * p.tone);
      } else {
        color.setRGB(0.74 * p.tone, 0.96 * p.tone, 0.84 * p.tone);
      }
      highFol.setColorAt(i, color);
      // Far silhouette slightly darker/cooler to sit back in the haze.
      color.multiplyScalar(0.86);
      low.setColorAt(i, color);
    });
    highTrunk.instanceMatrix.needsUpdate = true;
    highFol.instanceMatrix.needsUpdate = true;
    low.instanceMatrix.needsUpdate = true;
    if (highFol.instanceColor) highFol.instanceColor.needsUpdate = true;
    if (low.instanceColor) low.instanceColor.needsUpdate = true;
    highTrunk.computeBoundingSphere();
    highFol.computeBoundingSphere();
    low.computeBoundingSphere();
    highTrunk.name = c.name + ':trunks';
    highFol.name = c.name + ':foliage-high';
    low.name = c.name + ':foliage-low';

    highGroup.add(highTrunk, highFol);
    const lod = new THREE.LOD();
    lod.addLevel(highGroup, 0);
    lod.addLevel(low, 190);
    lod.position.set(c.cx, 0, c.cz);
    lod.name = 'forest-lod:' + c.name;
    group.add(lod);

    clusterObjs.push({ lod, highTrunk, highFol, low, total: points.length, name: c.name });
  }

  function applyPreset(p) {
    let total = 0;
    for (const c of clusterObjs) {
      const n = Math.max(4, Math.round(c.total * p.treesPerCluster));
      c.highTrunk.count = n;
      c.highFol.count = n;
      c.low.count = n;
      c.lod.levels[1].distance = p.treeLod;
      total += n;
    }
    stats.perPreset[p.id] = total;
  }
  for (const id of ['low', 'medium', 'high']) {
    const factor = id === 'low' ? 0.34 : id === 'medium' ? 0.64 : 1;
    let t = 0;
    for (const c of clusterObjs) t += Math.max(4, Math.round(c.total * factor));
    stats.perPreset[id] = t;
  }
  stats.maxTrees = maxTotal;
  stats.treesByCluster = clusterObjs.map((c) => ({ name: c.name, count: c.total }));

  return { group, clusters: clusterObjs, applyPreset, stats, update() {} };
}
