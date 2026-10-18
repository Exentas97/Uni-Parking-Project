import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildCar, disposeObject } from './car-builder';

/**
 * The home hero: bay B-04 in the dark. A glossy graphite floor, lime bay lines that draw
 * themselves, a light cone from above, drifting dust and the lime toy car. `intro` (0..1)
 * runs the opening shot, `pointer` steers the car, `scroll` (0..1 across the hero) drives
 * it out of frame.
 */

export const LIME = '#C8E35A';
const BG = '#0E0F12';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function label(text: string, color: string, size = 150, w = 512, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.font = `${size}px Anton, Impact, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export interface HeroWorld {
  setIntro(t: number): void;
  setPointer(x: number, y: number): void;
  setScroll(t: number): void;
  resize(w: number, h: number): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

export async function createHeroWorld(canvas: HTMLCanvasElement): Promise<HeroWorld> {
  if ('fonts' in document) await document.fonts.load('100px Anton').catch(() => undefined);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.FogExp2(BG, 0.045);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
  const own: { dispose(): void }[] = [env, pmrem];
  const keep = <T extends { dispose(): void }>(x: T) => (own.push(x), x);

  // ───────── floor ─────────
  const floor = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(200, 200)),
    keep(new THREE.MeshStandardMaterial({ color: '#16181D', roughness: 0.34, metalness: 0.35 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // ───────── bay lines: they draw themselves (uDraw) ─────────
  const lineUniforms = { uDraw: { value: 0 }, uColor: { value: new THREE.Color('#9BA1AD') }, uGlow: { value: 0.55 } };
  const lineMat = keep(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: lineUniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uDraw; uniform vec3 uColor; uniform float uGlow; varying vec2 vUv;
        void main(){ float on = step(vUv.y, uDraw); float tip = smoothstep(uDraw - 0.08, uDraw, vUv.y) * on;
        gl_FragColor = vec4(uColor * (uGlow + tip * 1.2), on * 0.8); }`,
    }),
  );
  const BAY_W = 2.9;
  const BAY_L = 5.6;
  const lineGeo = keep(new THREE.PlaneGeometry(0.09, BAY_L));
  for (let i = -3; i <= 4; i++) {
    const l = new THREE.Mesh(lineGeo, lineMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set((i - 0.5) * BAY_W, 0.01, -0.2);
    scene.add(l);
  }
  const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(BAY_W * 8, 0.09)), lineMat);
  back.rotation.x = -Math.PI / 2;
  back.position.set(BAY_W * 0.5 - BAY_W * 0.5, 0.01, -0.2 - BAY_L / 2);
  scene.add(back);
  const bayLabels: THREE.Mesh[] = [];
  for (let i = -3; i <= 3; i++) {
    const mine = i === 0;
    const mat = keep(new THREE.MeshBasicMaterial({ map: keep(label(`B-0${i + 4}`, mine ? LIME : '#5A5E68', mine ? 170 : 130)), transparent: true, opacity: 0, depthWrite: false }));
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(mine ? 2.2 : 1.6, mine ? 1.1 : 0.8)), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(i * BAY_W, 0.012, 2.05);
    scene.add(m);
    bayLabels.push(m);
  }

  // ───────── light cone from above ─────────
  const spot = new THREE.SpotLight('#F4F7FF', 0, 30, 0.42, 0.55, 1.2);
  spot.position.set(0, 12, 0.6);
  spot.target.position.set(0, 0, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.bias = -0.0002;
  scene.add(spot, spot.target);
  const coneUniforms = { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#D9DEE8') } };
  const cone = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(0.25, 4.9, 12, 48, 1, true)),
    keep(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: coneUniforms,
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(abs(dot(vN, vV)), 1.6); float fade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y)); gl_FragColor = vec4(uColor, uOpacity * rim * fade * 0.16); }',
      }),
    ),
  );
  cone.position.set(0, 6, 0.6);
  scene.add(cone);
  const pool = new THREE.Mesh(
    keep(new THREE.CircleGeometry(4.6, 64)),
    keep(new THREE.MeshBasicMaterial({ color: '#2A2E38', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.005, 0.4);
  scene.add(pool);
  const rim = new THREE.DirectionalLight('#8EA2FF', 0.6);
  rim.position.set(-8, 4, -6);
  scene.add(rim);
  const fill = new THREE.HemisphereLight('#3A4050', '#0E0F12', 0.5);
  scene.add(fill);

  // ───────── dust ─────────
  const N = 1400;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 1] = Math.random() * 9;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    seed[i] = Math.random();
  }
  const dustGeo = keep(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const dustUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPx: { value: renderer.getPixelRatio() } };
  const dust = new THREE.Points(
    dustGeo,
    keep(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: dustUniforms,
        vertexShader: `uniform float uTime; uniform float uPx; attribute float aSeed; varying float vA;
          void main(){ vec3 p = position; p.y = mod(p.y + uTime * (0.05 + aSeed * 0.12), 9.0); p.x += sin(uTime * 0.3 + aSeed * 40.0) * 0.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (1.0 + aSeed * 2.4) * uPx * (18.0 / -mv.z); gl_Position = projectionMatrix * mv;
          float inCone = 1.0 - smoothstep(1.5, 5.5, length(p.xz - vec2(0.0, 0.6)));
          vA = (0.12 + inCone * 0.75) * (0.4 + 0.6 * sin(uTime * 1.3 + aSeed * 20.0) * 0.5 + 0.3); }`,
        fragmentShader: 'uniform float uOpacity; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), a * vA * uOpacity); }',
      }),
    ),
  );
  scene.add(dust);

  // ───────── the car ─────────
  const pivot = new THREE.Group();
  scene.add(pivot);
  const car = buildCar({ body: 'sedan', color: '#E9E6E0' });
  car.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  car.rotation.y = -Math.PI / 2; // nose (+x) → towards camera (+z)
  pivot.add(car);
  const wheels: THREE.Object3D[] = [];
  car.traverse((o) => o.name === 'wheel' && wheels.push(o));
  const lamps: THREE.MeshStandardMaterial[] = [];
  car.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && !Array.isArray(m) && m.emissive && m.emissiveIntensity > 0 && !lamps.includes(m)) lamps.push(m);
  });
  const lampBase = lamps.map((m) => m.emissiveIntensity);
  const head = new THREE.SpotLight('#F2FFD0', 0, 22, 0.5, 0.6, 1.4);
  head.position.set(0, 0.7, 2.1);
  head.target.position.set(0, 0, 12);
  pivot.add(head, head.target);

  // ───────── post ─────────
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.18, 0.4, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ───────── state ─────────
  let intro = 0;
  let scroll = 0;
  const pointer = new THREE.Vector2();
  const look = new THREE.Vector2();
  const clock = new THREE.Clock();
  let raf = 0;
  let running = false;
  let elapsed = 0;

  const camFrom = { pos: new THREE.Vector3(0.01, 30, 0.6), look: new THREE.Vector3(0, 0, 0.4) };
  const camTo = { pos: new THREE.Vector3(5.6, 2.35, 9.6), look: new THREE.Vector3(-2.6, 0.95, 0) };
  const tmpP = new THREE.Vector3();
  const tmpL = new THREE.Vector3();

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    const t = elapsed;

    // opening: lines draw → lights → camera swoops
    lineUniforms.uDraw.value = ease(smooth(0.0, 0.35, intro)) * 1.02;
    bayLabels.forEach((m) => ((m.material as THREE.MeshBasicMaterial).opacity = smooth(0.25, 0.45, intro) * (m === bayLabels[3] ? 1 : 0.8)));
    const lightsUp = smooth(0.3, 0.42, intro);
    const flicker = intro > 0.3 && intro < 0.42 ? (Math.sin(t * 60) > 0 ? 1 : 0.3) : 1;
    spot.intensity = lightsUp * flicker * 38;
    coneUniforms.uOpacity.value = lightsUp * flicker * 0.22;
    (pool.material as THREE.MeshBasicMaterial).opacity = lightsUp * 0.28;
    dustUniforms.uOpacity.value = smooth(0.35, 0.7, intro) * 0.5;
    const headOn = smooth(0.45, 0.5, intro);
    head.intensity = headOn * 14;
    lamps.forEach((m, i) => (m.emissiveIntensity = lampBase[i]! * (0.25 + headOn * 0.6)));
    bloom.strength = 0.16 + (intro > 0.45 && intro < 0.56 ? Math.sin(((intro - 0.45) / 0.11) * Math.PI) * 0.25 : 0);

    const swoop = ease(smooth(0.42, 1, intro));
    tmpP.lerpVectors(camFrom.pos, camTo.pos, swoop);
    tmpL.lerpVectors(camFrom.look, camTo.look, swoop);
    // pointer parallax once the hero is live
    look.lerp(pointer, 0.06);
    tmpP.x += look.x * 0.9 * swoop;
    tmpP.y += look.y * 0.45 * swoop;
    // scrolling away: the camera rises, the car pulls forward
    tmpP.y += scroll * 3.2;
    tmpP.z += scroll * 2;
    camera.position.copy(tmpP);
    camera.lookAt(tmpL);

    // car turns towards the cursor and breathes
    const yaw = look.x * 0.55;
    pivot.rotation.y += (yaw - pivot.rotation.y) * 0.08;
    pivot.position.y = Math.sin(t * 1.6) * 0.015;
    pivot.position.z = ease(scroll) * 7;
    for (const w of wheels) w.rotation.z -= (scroll > 0.001 ? 4 : 0) * dt;

    dustUniforms.uTime.value = t;
    composer.render();
    if (running) raf = requestAnimationFrame(frame);
  }

  return {
    setIntro: (v) => (intro = clamp01(v)),
    setPointer: (x, y) => pointer.set(x, y),
    setScroll: (v) => (scroll = clamp01(v)),
    resize: (w, h) => {
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloom.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w / h < 0.8 ? 48 : 32;
      const narrow = w / h < 0.8;
      camTo.pos.set(narrow ? 4.2 : 5.6, narrow ? 4.4 : 2.35, narrow ? 13 : 9.6);
      camTo.look.set(narrow ? 0.2 : -2.6, narrow ? -0.6 : 0.95, 0);
      camera.updateProjectionMatrix();
      if (!running) frame();
    },
    start: () => {
      if (running) return;
      running = true;
      clock.getDelta();
      raf = requestAnimationFrame(frame);
    },
    stop: () => {
      running = false;
      cancelAnimationFrame(raf);
    },
    dispose: () => {
      running = false;
      cancelAnimationFrame(raf);
      disposeObject(car);
      own.forEach((d) => d.dispose());
      composer.dispose();
      renderer.dispose();
    },
  };
}
