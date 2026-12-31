// Phase 2: CC0 environment + PBR texture loading (Poly Haven, CC0).
//
// Every file is bundled locally under assets/ (no runtime network access).
// loadAssets() is awaited once at boot so materials are created with their
// final maps and the PMREM environment is ready before the first frame.

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export const ASSET_MANIFEST = {
  environment: 'assets/hdri/rooftop_night_2k.hdr',
  textures: {
    asphalt: {
      map: 'assets/textures/asphalt_pit_lane/asphalt_pit_lane_diff_1k.jpg',
      normalMap: 'assets/textures/asphalt_pit_lane/asphalt_pit_lane_nor_gl_1k.jpg',
      armMap: 'assets/textures/asphalt_pit_lane/asphalt_pit_lane_arm_1k.jpg',
    },
    concrete: {
      map: 'assets/textures/concrete_floor_worn_001/concrete_floor_worn_001_diff_1k.jpg',
      normalMap: 'assets/textures/concrete_floor_worn_001/concrete_floor_worn_001_nor_gl_1k.jpg',
      armMap: 'assets/textures/concrete_floor_worn_001/concrete_floor_worn_001_arm_1k.jpg',
    },
    metal: {
      map: 'assets/textures/blue_metal_plate/blue_metal_plate_diff_1k.jpg',
      normalMap: 'assets/textures/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg',
      armMap: 'assets/textures/blue_metal_plate/blue_metal_plate_arm_1k.jpg',
    },
  },
};

function configureTexture(tex, name, { srgb = false, anisotropy = 8 } = {}) {
  tex.name = name;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Fetch the HDR with plain fetch() and parse it with RGBELoader.parse().
// three r160's FileLoader wraps fetch bodies in a manual ReadableStream, which
// Chromium reports as ERR_ABORTED for this large chunked response (the data
// still arrives, but it leaves a failed request in the network log).
async function loadHDR(url) {
  let res;
  try {
    res = await fetch(url, { credentials: 'same-origin' });
  } catch (err) {
    throw new Error(`Failed to fetch HDRI ${url}: ${err && err.message ? err.message : err}`);
  }
  if (!res.ok) throw new Error(`Failed to load HDRI ${url}: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const data = new RGBELoader().parse(buf);
  const tex = new THREE.DataTexture(
    data.data, data.width, data.height, THREE.RGBAFormat, data.type,
  );
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = true;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

export async function loadAssets(renderer, { onProgress } = {}) {
  const t0 = performance.now();
  const manager = new THREE.LoadingManager();
  const urls = [ASSET_MANIFEST.environment];
  for (const set of Object.values(ASSET_MANIFEST.textures)) urls.push(...Object.values(set));
  let done = 0;
  const tick = () => {
    done++;
    if (onProgress) onProgress(Math.min(1, done / urls.length));
  };
  manager.onProgress = tick;

  const texLoader = new THREE.TextureLoader(manager);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const [hdr, asphaltRaw, concreteRaw, metalRaw] = await Promise.all([
    loadHDR(ASSET_MANIFEST.environment).then((t) => { tick(); return t; }),
    (async () => {
      const s = ASSET_MANIFEST.textures.asphalt;
      const [map, normalMap, armMap] = await Promise.all([
        texLoader.loadAsync(s.map), texLoader.loadAsync(s.normalMap), texLoader.loadAsync(s.armMap),
      ]);
      return { map, normalMap, armMap };
    })(),
    (async () => {
      const s = ASSET_MANIFEST.textures.concrete;
      const [map, normalMap, armMap] = await Promise.all([
        texLoader.loadAsync(s.map), texLoader.loadAsync(s.normalMap), texLoader.loadAsync(s.armMap),
      ]);
      return { map, normalMap, armMap };
    })(),
    (async () => {
      const s = ASSET_MANIFEST.textures.metal;
      const [map, normalMap, armMap] = await Promise.all([
        texLoader.loadAsync(s.map), texLoader.loadAsync(s.normalMap), texLoader.loadAsync(s.armMap),
      ]);
      return { map, normalMap, armMap };
    })(),
  ]);

  const configureSet = (set, name) => ({
    map: configureTexture(set.map, `${name}-diffuse`, { srgb: true, anisotropy: maxAniso }),
    normalMap: configureTexture(set.normalMap, `${name}-normal`),
    armMap: configureTexture(set.armMap, `${name}-arm`),
  });
  const textures = {
    asphalt: configureSet(asphaltRaw, 'asphalt-pit-lane'),
    concrete: configureSet(concreteRaw, 'concrete-worn'),
    metal: configureSet(metalRaw, 'blue-metal-plate'),
  };

  const hdrSize = [hdr.image.width, hdr.image.height];
  // Equirectangular HDR -> PMREM cubeUV environment for IBL + reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(hdr);
  const envMap = envRT.texture;
  envMap.name = 'env-rooftop-night-2k';
  hdr.dispose();
  pmrem.dispose();

  const loadMs = Math.round(performance.now() - t0);
  return {
    envMap,
    envRT,
    textures,
    stats: {
      loadMs,
      files: urls.length,
      hdrSize,
      envMapType: envMap.constructor.name,
      textureSize: [textures.asphalt.map.image.width, textures.asphalt.map.image.height],
      sets: Object.keys(textures),
    },
  };
}

// Attach the IBL environment to the whole scene. World materials get a subtle
// default intensity (the dusk sky/lights stay dominant); materials with an
// explicit `userData.envMapIntensity` (car paint, chrome, glass, gantry steel,
// ...) keep their own stronger value.
export function applyEnvironment(scene, envMap, defaultIntensity = 0.22) {
  scene.environment = envMap;
  const seen = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m) || !m.isMeshStandardMaterial) continue;
      seen.add(m);
      const override = m.userData && m.userData.envMapIntensity;
      m.envMapIntensity = typeof override === 'number' ? override : defaultIntensity;
    }
  });
  return seen.size;
}
