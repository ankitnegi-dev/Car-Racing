// Renderer, dusk sky dome, lights, fog and ground (Phase 0B).
// The sky/lighting establish the approved "dusk into night" mood. Heavier
// post-processing (bloom, ACES, height fog, rain) is intentionally left for the
// later approved phases.

import * as THREE from 'three';

const SKY_RADIUS = 4000;
const SHADOW_EXTENT = 95; // half-size of the shadow camera's coverage around the car
const SUN_OFFSET = new THREE.Vector3(-135, 150, 85); // low warm sun from the west-south-west

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#283d33';
  g.fillRect(0, 0, 512, 512);
  // Soft organic blotches so the huge plane does not read as flat paint.
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 18 + Math.random() * 55;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = Math.random() < 0.5 ? '40,66,52' : '31,51,42';
    grad.addColorStop(0, `rgba(${tone},0.35)`);
    grad.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine grass speckle.
  for (let i = 0; i < 9000; i++) {
    const v = 35 + Math.random() * 38;
    g.fillStyle = `rgba(${v + 5},${v + 22},${v + 12},${0.16 + Math.random() * 0.22})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createScene(container) {
  // ============================ Renderer / scene ===========================
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const FOG_COLOR = 0x332c50;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101332);
  scene.fog = new THREE.Fog(FOG_COLOR, 330, 2650);

  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.3, 6000);
  camera.position.set(0, 60, 120);

  // ============================== Dusk sky dome ==============================
  const skyUniforms = {
    uZenith: { value: new THREE.Color(0x050817) },
    uUpper: { value: new THREE.Color(0x12183f) },
    uMid: { value: new THREE.Color(0x4a376e) },
    uHorizon: { value: new THREE.Color(0xdc7a63) },
    uFog: { value: new THREE.Color(FOG_COLOR) },
    uGlow: { value: new THREE.Color(0xff9a57) },
    uGlowDir: { value: new THREE.Vector3(-135, 0, 85).normalize() },
    uMoonDir: { value: new THREE.Vector3(0.42, 0.56, 0.42).normalize() },
    uTime: { value: 0 },
  };
  {
    const skyGeo = new THREE.SphereGeometry(SKY_RADIUS, 48, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uZenith, uUpper, uMid, uHorizon, uFog, uGlow, uGlowDir, uMoonDir;
        uniform float uTime;
        varying vec3 vDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          float t = clamp(h, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.17, t));
          col = mix(col, uUpper, smoothstep(0.10, 0.44, t));
          col = mix(col, uZenith, smoothstep(0.36, 0.88, t));
          col = mix(uFog, col, smoothstep(-0.05, 0.025, h));

          // Warm sunset glow hugging the horizon in the sun's direction.
          vec2 dh = normalize(d.xz + vec2(1e-5));
          vec2 gh = normalize(uGlowDir.xz);
          float az = max(dot(dh, gh), 0.0);
          float glow = pow(az, 4.0) * exp(-max(h, 0.0) * 8.0);
          col += uGlow * glow * 0.62;
          col += vec3(1.0, 0.74, 0.48) * pow(az, 22.0) * exp(-max(h, 0.0) * 15.0) * 0.55;

          // Long thin dusk cloud streaks lit from below.
          float streak = sin(h * 82.0 + sin(d.x * 8.0 + d.z * 6.0) * 2.3 + uTime * 0.008);
          streak = smoothstep(0.74, 0.97, streak * 0.5 + 0.5);
          float cloudMask = smoothstep(0.035, 0.10, h) * (1.0 - smoothstep(0.20, 0.36, h));
          col = mix(col, vec3(0.92, 0.46, 0.44), streak * cloudMask * (0.16 + 0.30 * pow(az, 2.0)));

          // Sparse stars high above the sunset glow.
          vec3 sp = d * 140.0;
          vec3 cell = floor(sp);
          vec3 f = fract(sp) - 0.5;
          float rnd = hash31(cell);
          float star = smoothstep(0.9915, 1.0, rnd) * smoothstep(0.42, 0.24, length(f));
          star *= smoothstep(0.20, 0.50, h) * (0.72 + 0.28 * sin(uTime * 1.7 + rnd * 55.0));
          col += vec3(0.85, 0.90, 1.0) * star * 0.85;

          // Soft moon with a faint halo.
          float md = max(dot(d, uMoonDir), 0.0);
          float moonDisc = smoothstep(0.99955, 0.99978, md);
          float moonHalo = pow(md, 240.0) * 0.28 + pow(md, 24.0) * 0.07;
          col += vec3(0.95, 0.90, 0.82) * (moonDisc * 0.95 + moonHalo);
          // Subtle crescent shadow carved from the disc.
          float shade = smoothstep(0.99962, 0.99980, dot(d, normalize(uMoonDir + vec3(0.018, 0.012, 0.0))));
          col -= vec3(0.55, 0.56, 0.66) * shade * moonDisc * 0.55;

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
  }

  // ============================ Sun + ambient ================================
  const sun = new THREE.DirectionalLight(0xffb27a, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -SHADOW_EXTENT;
  sun.shadow.camera.right = SHADOW_EXTENT;
  sun.shadow.camera.top = SHADOW_EXTENT;
  sun.shadow.camera.bottom = -SHADOW_EXTENT;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 480;
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  const hemisphere = new THREE.HemisphereLight(0x8fa2ff, 0x3a2c3a, 1.15);
  scene.add(hemisphere);
  // Very low cool fill from the opposite side so unlit faces keep readable form.
  const skyFill = new THREE.DirectionalLight(0x6f7fd6, 0.35);
  skyFill.position.set(90, 60, -120);
  scene.add(skyFill);

  // Shadow frustum follows the car: light position + target both move together,
  // so shadow direction stays constant while resolution stays concentrated
  // around the player instead of covering the whole 724x474 circuit.
  const shadowTarget = new THREE.Vector3();
  function updateShadow(focus) {
    shadowTarget.set(focus.x, 0, focus.z);
    sun.target.position.copy(shadowTarget);
    sun.position.copy(shadowTarget).add(SUN_OFFSET);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }
  updateShadow(new THREE.Vector3());

  // ================================= Ground ==================================
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.25;
  ground.receiveShadow = true;
  scene.add(ground);

  // ============================ Quality controls =============================
  function applyRendererQuality(preset) {
    const dpr = window.devicePixelRatio || 1;
    const ratio = Math.max(0.6, Math.min(dpr, preset.pixelRatioCap) * preset.renderScale);
    renderer.setPixelRatio(ratio);
    renderer.setSize(window.innerWidth, window.innerHeight);

    const wantShadow = !!preset.shadows;
    if (sun.castShadow !== wantShadow) sun.castShadow = wantShadow;
    const size = preset.shadowMapSize;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    // Shadow map content must be re-rendered when quality changes mid-session.
    renderer.shadowMap.needsUpdate = true;
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function updateSky(time) {
    skyUniforms.uTime.value = time;
  }

  return {
    renderer, scene, camera, sun, hemisphere, ground,
    updateShadow, applyRendererQuality, updateSky,
    SHADOW_EXTENT, FOG_COLOR, skyUniforms,
  };
}
