// Renderer, scene, camera, sky dome, lights and ground.
// Phase 0B: scaled for the larger circuit — 6000u far plane, 4000u sky dome,
// 6000×6000 ground, fog pushed back, and a tighter shadow frustum that follows
// the car every frame.

import * as THREE from 'three';

const SKY_COLOR = 0x87ceeb;
const SHADOW_EXTENT = 95; // half-size of the shadow camera's coverage around the car
const SUN_OFFSET = new THREE.Vector3(120, 170, 70); // constant sun direction

export function createScene(container) {
  // ============================ Renderer / scene ===========================
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY_COLOR);
  scene.fog = new THREE.Fog(SKY_COLOR, 420, 1900);

  const camera = new THREE.PerspectiveCamera(
    70, window.innerWidth / window.innerHeight, 0.3, 6000
  );
  camera.position.set(0, 60, 120);

  // ================== Sky, lights, ground ====================================
  // Gradient sky dome so the world never shows an empty void.
  {
    const skyGeo = new THREE.SphereGeometry(4000, 32, 15);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x2f7fc4) },
        bottom: { value: new THREE.Color(0xd8f0fa) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 bottom; varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.6 + 0.25, 0.0, 1.0);
          gl_FragColor = vec4(mix(bottom, top, h), 1.0);
        }`,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));
  }

  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -SHADOW_EXTENT;
  sun.shadow.camera.right = SHADOW_EXTENT;
  sun.shadow.camera.top = SHADOW_EXTENT;
  sun.shadow.camera.bottom = -SHADOW_EXTENT;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 480;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));

  // Shadow frustum follows the car: light position + target both move together,
  // so shadow direction stays constant while resolution stays concentrated
  // around the player instead of covering the whole 720×475 circuit.
  const shadowTarget = new THREE.Vector3();
  function updateShadow(focus) {
    shadowTarget.set(focus.x, 0, focus.z);
    sun.target.position.copy(shadowTarget);
    sun.position.copy(shadowTarget).add(SUN_OFFSET);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }
  updateShadow(new THREE.Vector3());

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ color: 0x4d9e4f, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.25;
  ground.receiveShadow = true;
  scene.add(ground);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { renderer, scene, camera, sun, ground, updateShadow, SHADOW_EXTENT };
}
