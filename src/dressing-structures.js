// Bridge and tunnel set pieces along the Dusk Valley Circuit (Phase 0B).
// The bridge crosses the river/lake on the west straight; the tunnel carries the
// final straight back under the city to the start/finish line.

import * as THREE from 'three';
import {
  canvasTexture, addBox, addCyl, addGeo, mergeParts, coloredMaterial, mulberry32,
} from './dressing-utils.js';

const FONT = "'Segoe UI', Arial, sans-serif";

const BRIDGE_START = 955;
const BRIDGE_END = 1075;
export const TUNNEL_START = 1109;
export const TUNNEL_END = 1186;

function frameMid(track, s0, s1) {
  const N = track.TRACK_SAMPLES;
  const a = track.centerSamples[s0 % N];
  const b = track.centerSamples[s1 % N];
  const midSample = Math.round((s0 + s1) / 2) % N;
  const p = track.centerSamples[midSample];
  const t = track.tangentSamples[midSample];
  const along = (b.x - a.x) * t.x + (b.z - a.z) * t.z;
  // The two ends are measured against the mid tangent. If the corridor curves
  // (bridge), take the span along the mean chord instead of over-estimating.
  const chord = Math.hypot(b.x - a.x, b.z - a.z);
  return { p, t, yaw: Math.atan2(t.x, t.z), length: Math.abs(along), chord, a, b };
}

function makeTunnelLinerTexture() {
  return canvasTexture(512, 256, (g, w, h) => {
    // Vertical wall liner in pre-tiled bands (v: 0 bottom -> 1 top).
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#2b303c');
    grad.addColorStop(0.5, '#343b49');
    grad.addColorStop(1, '#1b1f2a');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // Lower hazard band.
    g.fillStyle = '#e7b21c'; g.fillRect(0, h - 34, w, 22);
    g.fillStyle = '#16181d';
    for (let x = -40; x < w + 40; x += 40) {
      g.beginPath();
      g.moveTo(x, h - 34); g.lineTo(x + 20, h - 34); g.lineTo(x + 40, h - 12); g.lineTo(x + 20, h - 12);
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, h - 12, w, 12);
    // Tile grid.
    g.strokeStyle = 'rgba(8,10,15,0.55)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h - 34); g.stroke(); }
    for (let y = 16; y < h - 34; y += 42) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // Scuffs / damp streaks.
    const rand = mulberry32(0x7117);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(0,0,0,${0.04 + rand() * 0.08})`;
      const x = rand() * w, y = rand() * (h - 50);
      g.fillRect(x, y, 2 + rand() * 5, 20 + rand() * 50);
    }
    // Concrete cap line at top.
    g.fillStyle = '#171a22'; g.fillRect(0, 0, w, 16);
  }, { repeat: true, anisotropy: 8 });
}

function makeHazardTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#e9b41e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#15171c';
    for (let x = -h; x < w + h; x += 48) {
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + 24, 0); g.lineTo(x + 24 + h, h); g.lineTo(x + h, h);
      g.closePath(); g.fill();
    }
  }, { repeat: true, anisotropy: 4 });
}

function makeTunnelSignTexture() {
  return canvasTexture(1024, 176, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#101b36'); grad.addColorStop(1, '#0a1226');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd75e'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
    g.font = `900 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f4f7ff';
    g.fillText('D U S K   T U N N E L', w / 2, h / 2 + 4);
  });
}

export function buildStructures({ scene, track }) {
  const group = new THREE.Group();
  group.name = 'structures';
  scene.add(group);
  const stats = { bridgeLength: 0, bridgePiers: 0, bridgePosts: 0, tunnelLength: 0, tunnelFixtures: 0 };
  const dummy = new THREE.Object3D();
  const wallMat = coloredMaterial({ roughness: 0.9, metalness: 0.04 });
  const concrete = 0x4a5160, concreteDark = 0x2c323e, steel = 0x2a303c, steelLight = 0x69717f;

  // ================================== BRIDGE ==================================
  {
    const bf = frameMid(track, BRIDGE_START, BRIDGE_END);
    const L = bf.chord + 5; // slight overhang past the abutments
    stats.bridgeLength = +L.toFixed(1);
    const bridge = new THREE.Group();
    bridge.name = 'bridge';
    bridge.position.set((bf.a.x + bf.b.x) / 2, 0, (bf.a.z + bf.b.z) / 2);
    bridge.rotation.y = bf.yaw;
    group.add(bridge);

    const parts = [];
    // Deck slab (top just under the road surface), slightly wider than the rails.
    addBox(parts, 40.4, 0.5, L, 0, -0.3, 0, 0x343a47);
    // Side girders + pale parapet plinth.
    for (const sx of [-1, 1]) {
      addBox(parts, 1.05, 1.45, L, sx * 19.4, 0.25, 0, concrete);
      addBox(parts, 1.25, 0.22, L, sx * 19.4, 1.02, 0, 0x7a8292);
    }
    // Abutment blocks at both ends — kept below road/ground level so nothing
    // protrudes across the racing surface.
    for (const sz of [-1, 1]) {
      addBox(parts, 42.5, 2.6, 4.2, 0, -1.55, sz * (L / 2 + 0.6), concreteDark);
      addBox(parts, 43.2, 0.35, 4.8, 0, -0.42, sz * (L / 2 + 0.6), concrete);
    }
    // Piers (pairs of columns + cap beam) standing in the water.
    const pierZ = [-L * 0.34, -L * 0.12, L * 0.12, L * 0.34];
    for (const z of pierZ) {
      for (const sx of [-1, 1]) {
        addCyl(parts, 2.5, 8.2, sx * 11.5, -4.75, z, concreteDark);
        addCyl(parts, 2.9, 0.6, sx * 11.5, -0.95, z, concrete);
      }
      addBox(parts, 27.5, 1.0, 2.4, 0, -0.95, z, concrete);
      stats.bridgePiers++;
    }
    // Four art-deco pylons at the bridge ends.
    const lampPts = [];
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        const px = sx * 21.6, pz = sz * (L / 2 - 3.2);
        addBox(parts, 2.4, 1.1, 3.0, px, 0.3, pz, concreteDark);
        addBox(parts, 1.7, 5.6, 2.0, px, 3.4, pz, concrete);
        addBox(parts, 2.0, 0.4, 2.3, px, 6.2, pz, 0x7a8292);
        addBox(parts, 0.5, 1.1, 0.5, px, 6.9, pz, steel);
        lampPts.push({ x: px, y: 7.5, z: pz });
      }
    }
    const merged = new THREE.Mesh(mergeParts(parts), wallMat);
    merged.castShadow = true; merged.receiveShadow = true;
    bridge.add(merged);

    // Railings: two continuous rails per side + instanced posts.
    const railParts = [];
    for (const sx of [-1, 1]) {
      addBox(railParts, 0.16, 0.15, L, sx * 17.95, 1.52, 0, steelLight);
      addBox(railParts, 0.12, 0.12, L, sx * 17.95, 1.1, 0, steel);
      addBox(railParts, 0.12, 0.12, L, sx * 17.95, 0.62, 0, steel);
    }
    const railMesh = new THREE.Mesh(mergeParts(railParts), coloredMaterial({ roughness: 0.42, metalness: 0.62 }));
    railMesh.castShadow = true;
    bridge.add(railMesh);

    const postGeo = new THREE.BoxGeometry(0.18, 1.7, 0.18);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4d5563, roughness: 0.5, metalness: 0.55 });
    const postCount = Math.floor(L / 4.2);
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount * 2);
    let pi = 0;
    for (let i = 0; i < postCount; i++) {
      const z = -L / 2 + 2 + (i / (postCount - 1)) * (L - 4);
      for (const sx of [-1, 1]) {
        dummy.position.set(sx * 17.95, 0.62, z);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(pi++, dummy.matrix);
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    posts.castShadow = true;
    posts.name = 'bridge-posts';
    bridge.add(posts);
    stats.bridgePosts = pi;

    // Warm pylon lanterns (instanced emissive boxes).
    const lampGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x4b3a1c, emissive: 0xffc36b, emissiveIntensity: 3.6, roughness: 0.4 });
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampPts.length);
    lampPts.forEach((lp, i) => {
      dummy.position.set(lp.x, lp.y, lp.z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lamps.setMatrixAt(i, dummy.matrix);
    });
    lamps.instanceMatrix.needsUpdate = true;
    lamps.name = 'bridge-pylon-lamps';
    bridge.add(lamps);
  }

  // ================================== TUNNEL ==================================
  const tunnelParts = { fixturesCeil: null, fixturesWall: [] };
  {
    const tf = frameMid(track, TUNNEL_START, TUNNEL_END);
    const L = tf.chord + 2.5;
    stats.tunnelLength = +L.toFixed(1);
    const tunnel = new THREE.Group();
    tunnel.name = 'tunnel';
    tunnel.position.set((tf.a.x + tf.b.x) / 2, 0, (tf.a.z + tf.b.z) / 2);
    tunnel.rotation.y = tf.yaw;
    group.add(tunnel);

    const INNER = 17.4; // inner half-width; car clamp is 16, so never clips
    const WALL_H = 7.5;
    const ROOF_Y = 7.25; // underside of roof slab
    const parts = [];
    const shellCol = 0x39404e, shellDark = 0x262b36;
    // Outer shell walls + roof.
    for (const sx of [-1, 1]) {
      addBox(parts, 1.4, WALL_H + 0.35, L, sx * (INNER + 0.7), (WALL_H - 0.25) / 2, 0, shellCol);
    }
    addBox(parts, (INNER + 1.4) * 2, 0.95, L, 0, ROOF_Y + 0.475, 0, shellDark);
    // Roof ribs every ~12 u for visual rhythm from outside / above.
    for (let z = -L / 2 + 6; z <= L / 2 - 6; z += 12) {
      addBox(parts, (INNER + 1.7) * 2, 0.35, 0.7, 0, ROOF_Y + 1.08, z, 0x4c5464);
    }
    // Portals at both ends: two pylons + lintel.
    for (const sz of [-1, 1]) {
      const pz = sz * (L / 2);
      for (const sx of [-1, 1]) {
        addBox(parts, 3.1, 10.4, 2.8, sx * (INNER + 1.55), 4.95, pz, shellCol);
        addBox(parts, 3.7, 0.55, 3.3, sx * (INNER + 1.55), 10.3, pz, 0x596274);
      }
      addBox(parts, (INNER + 1.55) * 2 + 3.5, 2.9, 2.9, 0, 8.85, pz, shellCol);
      addBox(parts, (INNER + 1.55) * 2 + 4.2, 0.5, 3.4, 0, 10.45, pz, 0x596274);
      addBox(parts, (INNER + 1.55) * 2 + 4.2, 0.45, 3.4, 0, 7.38, pz, shellDark);
    }
    const shell = new THREE.Mesh(mergeParts(parts), wallMat);
    shell.castShadow = true; shell.receiveShadow = true;
    tunnel.add(shell);

    // Tiled interior liner on both walls.
    const linerTex = makeTunnelLinerTexture();
    linerTex.repeat.set(L / 9, 1);
    const linerMat = new THREE.MeshStandardMaterial({
      map: linerTex, emissive: 0xffffff, emissiveMap: linerTex, emissiveIntensity: 0.42,
      roughness: 0.82, metalness: 0.05,
    });
    for (const sx of [-1, 1]) {
      const liner = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.4, WALL_H - 0.15), linerMat);
      liner.position.set(sx * (INNER - 0.02), (WALL_H - 0.15) / 2 - 0.22, 0);
      liner.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      tunnel.add(liner);
    }
    // Dark ceiling liner.
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x20242e, roughness: 0.95 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(INNER * 2 - 0.2, L - 0.4), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = ROOF_Y - 0.03;
    tunnel.add(ceil);

    // Hazard bands wrapping the entry portal pylons (front faces).
    const hazardTex = makeHazardTexture();
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.75 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const band = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.15), hazardMat);
        band.position.set(sx * (INNER + 1.55), 1.55, sz * (L / 2 + 1.43));
        band.rotation.y = sz > 0 ? 0 : Math.PI;
        tunnel.add(band);
      }
    }

    // "DUSK TUNNEL" sign over the entrance (local -Z faces approaching cars).
    {
      const signTex = makeTunnelSignTexture();
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex, emissive: 0xffffff, emissiveMap: signTex,
        emissiveIntensity: 0.9, roughness: 0.55,
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(19.5, 3.35), signMat);
      sign.position.set(0, 8.85, -(L / 2 + 1.49));
      sign.rotation.y = Math.PI;
      tunnel.add(sign);
    }

    // ---- interior lights ----
    // Ceiling fixtures: one warm bar every ~11 u on the centreline.
    const ceilFixtureMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cf, emissive: 0xffdca0, emissiveIntensity: 4.6, roughness: 0.4,
    });
    const ceilGeo = new THREE.BoxGeometry(4.8, 0.14, 0.62);
    const ceilZ = [];
    for (let z = -L / 2 + 8; z <= L / 2 - 8; z += 11) ceilZ.push(z);
    const ceilMesh = new THREE.InstancedMesh(ceilGeo, ceilFixtureMat, ceilZ.length);
    ceilZ.forEach((z, i) => {
      dummy.position.set(0, ROOF_Y - 0.1, z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ceilMesh.setMatrixAt(i, dummy.matrix);
    });
    ceilMesh.instanceMatrix.needsUpdate = true;
    ceilMesh.name = 'tunnel-ceiling-lights';
    tunnel.add(ceilMesh);
    tunnelParts.fixturesCeil = ceilMesh;

    // Wall strip lights: both walls, between ceiling fixtures.
    const wallMatLight = new THREE.MeshStandardMaterial({
      color: 0xffe6b8, emissive: 0xffc274, emissiveIntensity: 3.6, roughness: 0.4,
    });
    const wallGeo = new THREE.BoxGeometry(0.12, 0.2, 2.4);
    const wallItems = [];
    for (const sx of [-1, 1]) {
      for (let z = -L / 2 + 13; z <= L / 2 - 13; z += 11) wallItems.push({ sx, z });
    }
    // Interleave sides so a reduced instance count (Low preset) keeps both walls lit.
    wallItems.sort((a, b) => (a.z - b.z) || (a.sx - b.sx));
    const wallMesh = new THREE.InstancedMesh(wallGeo, wallMatLight, wallItems.length);
    wallItems.forEach((it, i) => {
      dummy.position.set(it.sx * (INNER - 0.08), 4.95, it.z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallMesh.setMatrixAt(i, dummy.matrix);
    });
    wallMesh.instanceMatrix.needsUpdate = true;
    wallMesh.name = 'tunnel-wall-lights';
    tunnel.add(wallMesh);
    tunnelParts.fixturesWall = wallMesh;

    // Portal marker lights (amber) on the outer face of each lintel.
    const markerMat = new THREE.MeshStandardMaterial({
      color: 0x4a2c0a, emissive: 0xffa63a, emissiveIntensity: 3.4, roughness: 0.4,
    });
    const markerGeo = new THREE.BoxGeometry(0.42, 0.42, 0.16);
    const markers = [];
    for (const sz of [-1, 1]) {
      for (let k = -3; k <= 3; k++) markers.push({ x: k * 6.2, z: sz * (L / 2 + 1.47), face: sz });
    }
    const markerMesh = new THREE.InstancedMesh(markerGeo, markerMat, markers.length);
    markers.forEach((m, i) => {
      dummy.position.set(m.x, 10.45, m.z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      markerMesh.setMatrixAt(i, dummy.matrix);
    });
    markerMesh.instanceMatrix.needsUpdate = true;
    markerMesh.name = 'tunnel-portal-markers';
    tunnel.add(markerMesh);

    stats.tunnelFixtures = ceilZ.length + wallItems.length;
  }

  function applyPreset(p) {
    if (tunnelParts.fixturesWall) {
      const n = tunnelParts.fixturesWall.instanceMatrix.count;
      tunnelParts.fixturesWall.count = Math.max(4, Math.round(n * (p.tunnelSideLights ?? 1)));
    }
  }

  // Update tunnel wall-light visibility count in low/medium/high.
  return { group, applyPreset, stats, update() {} };
}
