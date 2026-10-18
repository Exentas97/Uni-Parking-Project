import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCar, disposeObject, type CarSpec } from './car-builder';

/**
 * "Stop circling": night-time Gulshan as one world. Traffic is a river of light on a street
 * grid; at the centre stands SmartPark Central, which can pull apart into its floors, each bay
 * a light (lime = free, grey = taken) fed from the live API. Everything is driven by `p`
 * (0..1, scroll through the story) plus real time for the traffic.
 */

export const ACCENT = '#C8E35A';
const BG = '#0A0B0E';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = THREE.MathUtils.lerp;
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// city layout
const BLOCK = 15; // block size
const ROAD = 8; // road width
const PITCH = BLOCK + ROAD;
const N = 15; // blocks per side (odd → a centre block)
const HALF = (N * PITCH) / 2;
const roadsAt = Array.from({ length: N + 1 }, (_, i) => -HALF + i * PITCH - ROAD / 2 + ROAD / 2); // road centre lines

// SmartPark Central: the centre block
const LEVELS = [0, 1, 2, 3];
const LEVEL_H = 3.2;
const SP_W = 13;
const SP_D = 13;
const BAY_COLS = 8;
const BAY_ROWS = 4;

export interface ZoneDot {
  level: number;
  free: number;
  total: number;
}

export interface CityWorld {
  update(p: number): void;
  setZones(z: ZoneDot[]): void;
  resize(w: number, h: number): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

export function createCityWorld(canvas: HTMLCanvasElement): CityWorld {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.FogExp2(BG, 0.0042);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 2000);
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (own.push(x), x);

  scene.add(new THREE.HemisphereLight('#6F7C9C', '#0A0B0E', 0.55));
  const moon = new THREE.DirectionalLight('#AFC0E8', 0.8);
  moon.position.set(-120, 200, 80);
  scene.add(moon);

  // ───────── ground ─────────
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(2000, 2000)), keep(new THREE.MeshStandardMaterial({ color: '#0D0F13', roughness: 0.95 })));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  // faint road grid
  const gridMat = keep(new THREE.LineBasicMaterial({ color: '#1C2028', transparent: true, opacity: 0.9 }));
  const gpts: number[] = [];
  for (const r of roadsAt) {
    gpts.push(r, 0.02, -HALF, r, 0.02, HALF, -HALF, 0.02, r, HALF, 0.02, r);
  }
  const gridGeo = keep(new THREE.BufferGeometry());
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gpts, 3));
  scene.add(new THREE.LineSegments(gridGeo, gridMat));

  // ───────── buildings (instanced, with lit windows in the shader) ─────────
  const rand = rng(7);
  const boxes: THREE.Matrix4[] = [];
  const centre = Math.floor(N / 2);
  for (let bx = 0; bx < N; bx++)
    for (let bz = 0; bz < N; bz++) {
      if (bx === centre && bz === centre) continue;
      const cx = -HALF + bx * PITCH + ROAD / 2 + BLOCK / 2;
      const cz = -HALF + bz * PITCH + ROAD / 2 + BLOCK / 2;
      const dist = Math.hypot(bx - centre, bz - centre);
      const lots = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < lots; k++) {
        const w = BLOCK / (lots === 1 ? 1.15 : 2.1) - rand() * 2;
        const d = BLOCK / 1.25 - rand() * 4;
        const h = 4 + Math.pow(rand(), 2.4) * Math.max(10, 46 - dist * 2.6);
        const ox = lots === 1 ? 0 : (k - (lots - 1) / 2) * (BLOCK / lots);
        boxes.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + ox, h / 2, cz + (rand() - 0.5) * 2), new THREE.Quaternion(), new THREE.Vector3(w, Math.max(h, 4), d)));
      }
    }
  const bMat = keep(new THREE.MeshStandardMaterial({ color: '#16191F', roughness: 0.8, metalness: 0.1 }));
  const winUniform = { value: 1 };
  bMat.onBeforeCompile = (sh) => {
    sh.uniforms.uWin = winUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNormal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wp = instanceMatrix * vec4(transformed,1.0); wp = modelMatrix * wp; vWPos = wp.xyz; vWNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNormal; uniform float uWin;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (abs(vWNormal.y) < 0.5) {
          vec2 uv = vec2(dot(vWPos.xz, vec2(abs(vWNormal.z), abs(vWNormal.x))), vWPos.y);
          vec2 cell = floor(uv / vec2(1.6, 2.4));
          vec2 f = fract(uv / vec2(1.6, 2.4));
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.75);
          float on = step(0.72, h21(cell + floor(vWPos.xz * 0.1)));
          float warm = h21(cell * 1.7);
          vec3 c = mix(vec3(1.0, 0.78, 0.5), vec3(0.75, 0.85, 1.0), step(0.7, warm));
          totalEmissiveRadiance += c * win * on * 0.55 * uWin * smoothstep(1.0, 4.0, vWPos.y);
        }
        // roof edge highlight
        totalEmissiveRadiance += vec3(0.018, 0.02, 0.026) * step(0.5, vWNormal.y);`,
      );
  };
  const bGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const buildings = new THREE.InstancedMesh(bGeo, bMat, boxes.length);
  boxes.forEach((m, i) => buildings.setMatrixAt(i, m));
  scene.add(buildings);

  // ───────── traffic: points that run along the road grid ─────────
  const CARS = 9000;
  const tPos = new Float32Array(CARS * 3);
  const aLane = new Float32Array(CARS * 4); // axis (0=x,1=z), road coord, offset, dir
  const aSpeed = new Float32Array(CARS);
  const r2 = rng(99);
  for (let i = 0; i < CARS; i++) {
    const axis = r2() < 0.5 ? 0 : 1;
    const road = roadsAt[Math.floor(r2() * roadsAt.length)]!;
    const dir = r2() < 0.5 ? 1 : -1;
    aLane.set([axis, road + dir * 1.6, r2() * HALF * 2, dir], i * 4);
    aSpeed[i] = 6 + r2() * 10;
  }
  const tGeo = keep(new THREE.BufferGeometry());
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tGeo.setAttribute('aLane', new THREE.BufferAttribute(aLane, 4));
  tGeo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1));
  const tUniforms = { uTime: { value: 0 }, uJam: { value: 0 }, uHalf: { value: HALF }, uPx: { value: renderer.getPixelRatio() }, uFocus: { value: new THREE.Vector2(0, 0) }, uHide: { value: 0 } };
  const traffic = new THREE.Points(
    tGeo,
    keep(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: tUniforms,
        vertexShader: `
          attribute vec4 aLane; attribute float aSpeed;
          uniform float uTime; uniform float uJam; uniform float uHalf; uniform float uPx; uniform vec2 uFocus; uniform float uHide;
          varying vec3 vColor; varying float vA;
          void main(){
            float L = uHalf * 2.0;
            // near the centre the traffic jams: slower and denser
            float along0 = mod(aLane.z + uTime * aSpeed * aLane.w, L) - uHalf;
            vec2 p0 = aLane.x < 0.5 ? vec2(along0, aLane.y) : vec2(aLane.y, along0);
            float near = 1.0 - smoothstep(20.0, 110.0, length(p0 - uFocus));
            float speed = aSpeed * mix(1.0, 0.12, uJam * near);
            float along = mod(aLane.z + uTime * speed * aLane.w, L) - uHalf;
            vec3 pos = aLane.x < 0.5 ? vec3(along, 0.35, aLane.y) : vec3(aLane.y, 0.35, along);
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(uPx * (2.6 + near * uJam * 1.4) * (420.0 / -mv.z), uPx * 1.6, uPx * 9.0);
            vec3 head = vec3(1.0, 0.93, 0.8);
            vec3 tail = vec3(1.0, 0.25, 0.18);
            vColor = mix(head, tail, step(0.0, aLane.w) * 0.85 + uJam * near * 0.6);
            vA = (0.65 + near * uJam * 0.35) * (1.0 - uHide * (1.0 - smoothstep(90.0, 160.0, length(pos.xz - uFocus))));
          }`,
        fragmentShader: `varying vec3 vColor; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vColor * (0.6 + a), a * vA); }`,
      }),
    ),
  );
  traffic.frustumCulled = false;
  scene.add(traffic);

  // ───────── SmartPark Central ─────────
  const sp = new THREE.Group();
  scene.add(sp);
  const slabMat = keep(new THREE.MeshStandardMaterial({ color: '#1B1F26', roughness: 0.7, metalness: 0.2 }));
  const edgeMat = keep(new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85 }));
  const slabGeo = keep(new THREE.BoxGeometry(SP_W, 0.35, SP_D));
  const slabEdges = keep(new THREE.EdgesGeometry(slabGeo));
  const levels: THREE.Group[] = [];
  // every bay is either a lime pad (free) or a little parked car (taken)
  const padGeo = keep(new THREE.PlaneGeometry(1.12, 1.9));
  padGeo.rotateX(-Math.PI / 2);
  const padMat = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.92 }));
  const parkedGeo = keep(
    mergeGeometries([
      new THREE.BoxGeometry(0.84, 0.3, 1.72).translate(0, 0.27, 0),
      new THREE.BoxGeometry(0.72, 0.27, 0.92).translate(0, 0.55, -0.06),
    ])!,
  );
  const parkedMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.25 }));
  const PARKED_COLORS = ['#E9E6E0', '#2B2E35', '#9FB7D9', '#C9534A', '#E0B04B', '#6F8F7A', '#3E5A8C', '#8C8F98', '#F2F2F2'].map((c) => new THREE.Color(c));
  const pads: THREE.InstancedMesh[] = [];
  const parked: THREE.InstancedMesh[] = [];
  const bayAt: THREE.Vector3[] = [];
  for (let r = 0; r < BAY_ROWS; r++)
    for (let c = 0; c < BAY_COLS; c++) bayAt.push(new THREE.Vector3(-SP_W / 2 + 1.4 + c * ((SP_W - 2.8) / (BAY_COLS - 1)), 0.19, -SP_D / 2 + 2.2 + r * ((SP_D - 4.4) / (BAY_ROWS - 1))));
  const free = new THREE.Color(ACCENT).multiplyScalar(1.05);
  const lineMat = keep(new THREE.MeshBasicMaterial({ color: '#4A505C' }));
  const lineGeo = keep(new THREE.PlaneGeometry(0.06, 2.1));
  lineGeo.rotateX(-Math.PI / 2);
  for (const lv of LEVELS) {
    const g = new THREE.Group();
    g.position.y = lv * LEVEL_H + 0.2;
    g.add(new THREE.Mesh(slabGeo, slabMat));
    g.add(new THREE.LineSegments(slabEdges, edgeMat));
    const pad = new THREE.InstancedMesh(padGeo, padMat, bayAt.length);
    const car = new THREE.InstancedMesh(parkedGeo, parkedMat, bayAt.length);
    const lines = new THREE.InstancedMesh(lineGeo, lineMat, bayAt.length);
    bayAt.forEach((v, i) => {
      pad.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v.x, v.y, v.z));
      pad.setColorAt(i, free);
      car.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      car.setColorAt(i, PARKED_COLORS[i % PARKED_COLORS.length]!);
      lines.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v.x + 0.73, v.y + 0.01, v.z));
    });
    g.add(pad, car, lines);
    pads.push(pad);
    parked.push(car);
    sp.add(g);
    levels.push(g);
  }
  // the shell you see when the building is whole: columns, ramps, facade fins, roof sign
  const shell = new THREE.Group();
  sp.add(shell);
  const colGeo = keep(new THREE.BoxGeometry(0.45, LEVEL_H * 3 + 0.4, 0.45));
  const cols = new THREE.InstancedMesh(colGeo, slabMat, 8);
  [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([x, z], i) => cols.setMatrixAt(i, new THREE.Matrix4().makeTranslation((x! * SP_W) / 2.08, (LEVEL_H * 3) / 2 + 0.2, (z! * SP_D) / 2.08)));
  shell.add(cols);
  const finMat = keep(new THREE.MeshStandardMaterial({ color: '#232832', roughness: 0.6, metalness: 0.3 }));
  const finGeo = keep(new THREE.BoxGeometry(0.12, LEVEL_H * 3 - 0.6, 0.5));
  const finCount = 2 * Math.floor(SP_W / 0.9) + 2 * Math.floor(SP_D / 0.9);
  const fins = new THREE.InstancedMesh(finGeo, finMat, finCount);
  let fi = 0;
  const finY = (LEVEL_H * 3) / 2 + 0.5;
  for (let x = -SP_W / 2 + 0.6; x <= SP_W / 2 - 0.4 && fi < finCount; x += 0.9) {
    if (Math.abs(x + 2.2) < 1.6) continue; // entrance gap
    fins.setMatrixAt(fi++, new THREE.Matrix4().compose(new THREE.Vector3(x, finY, SP_D / 2 + 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
    fins.setMatrixAt(fi++, new THREE.Matrix4().compose(new THREE.Vector3(x, finY, -SP_D / 2 - 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
  }
  for (let z = -SP_D / 2 + 0.6; z <= SP_D / 2 - 0.4 && fi < finCount - 1; z += 0.9) {
    fins.setMatrixAt(fi++, new THREE.Matrix4().makeTranslation(SP_W / 2 + 0.3, finY, z));
    fins.setMatrixAt(fi++, new THREE.Matrix4().makeTranslation(-SP_W / 2 - 0.3, finY, z));
  }
  fins.count = fi;
  shell.add(fins);
  const rampMat = keep(new THREE.MeshStandardMaterial({ color: '#2A2F38', roughness: 0.8 }));
  for (let lv = 0; lv < 3; lv++) {
    const len = Math.hypot(SP_D - 5, LEVEL_H);
    const ramp = new THREE.Mesh(keep(new THREE.BoxGeometry(2, 0.2, len)), rampMat);
    ramp.position.set(lv % 2 ? -SP_W / 2 + 1.4 : SP_W / 2 - 1.4, lv * LEVEL_H + 0.2 + LEVEL_H / 2, 0);
    ramp.rotation.x = (lv % 2 ? 1 : -1) * Math.atan2(LEVEL_H, SP_D - 5);
    shell.add(ramp);
  }
  // roof sign
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 192;
  {
    const g = signCanvas.getContext('2d')!;
    g.fillStyle = '#0A0B0E';
    g.fillRect(0, 0, 1024, 192);
    g.fillStyle = ACCENT;
    g.font = '120px Anton, Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SMARTPARK  ·  P', 512, 102);
  }
  const signTex = keep(new THREE.CanvasTexture(signCanvas));
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(9, 1.7)), keep(new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })));
  sign.position.set(0, LEVEL_H * 3 + 1.6, SP_D / 2 + 0.35);
  shell.add(sign);
  // your bay: B-04 on level 2
  const YOUR = { level: 2, index: 3 };
  const yourMat = keep(new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, toneMapped: false }));
  const yourRing = new THREE.Mesh(keep(new THREE.RingGeometry(1.4, 1.6, 48)), yourMat);
  yourRing.rotation.x = -Math.PI / 2;
  const yourPos = new THREE.Vector3(-SP_W / 2 + 1.4 + YOUR.index * ((SP_W - 2.8) / (BAY_COLS - 1)), 0.32, -SP_D / 2 + 2.2);
  yourRing.position.copy(yourPos);
  levels[YOUR.level]!.add(yourRing);
  const pin = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.06, 4.6, 12)), yourMat);
  pin.position.copy(yourPos).add(new THREE.Vector3(0, 2.6, 0));
  levels[YOUR.level]!.add(pin);
  const pinHead = new THREE.Mesh(keep(new THREE.SphereGeometry(0.3, 20, 14)), yourMat);
  pinHead.position.copy(yourPos).add(new THREE.Vector3(0, 5, 0));
  levels[YOUR.level]!.add(pinHead);
  // the beam marking the building
  const beamU = { uO: { value: 0 }, uC: { value: new THREE.Color(ACCENT) } };
  const beam = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(SP_W * 0.5, SP_W * 0.62, 140, 48, 1, true)),
    keep(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: beamU,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform float uO; uniform vec3 uC; varying vec2 vUv; void main(){ gl_FragColor = vec4(uC, uO * pow(1.0 - vUv.y, 2.5) * 0.22); }',
      }),
    ),
  );
  beam.position.y = 70;
  sp.add(beam);

  // ───────── the cars: you, and the jam you're stuck in ─────────
  const spCentre = new THREE.Vector3(-HALF + centre * PITCH + ROAD / 2 + BLOCK / 2, 0, -HALF + centre * PITCH + ROAD / 2 + BLOCK / 2);
  sp.position.copy(spCentre);
  const CAR_S = 0.42;
  const LANE = PITCH / 2 + 1.6; // your lane, heading +x
  const LANE_B = PITCH / 2 - 1.6; // the other way
  const carsOwned: THREE.Object3D[] = [];
  const addCar = (spec: CarSpec) => {
    const c = buildCar(spec);
    c.scale.setScalar(CAR_S);
    scene.add(c);
    carsOwned.push(c);
    return c;
  };
  const hero = addCar({ body: 'sedan', color: '#D8F55E' });
hero.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && !Array.isArray(m) && m.color && m.color.getHexString() === 'd8f55e') { m.emissive = new THREE.Color('#8FB020'); m.emissiveIntensity = 0.35; } });
  const under = new THREE.PointLight(ACCENT, 0, 14, 1.2);
  under.position.set(0, 1.2, 0);
  hero.add(under);
  const COLORS = ['#E9E6E0', '#2B2E35', '#9FB7D9', '#C9534A', '#E0B04B', '#6F8F7A', '#F2F2F2', '#3E5A8C', '#8C8F98'];
  const BODIES: CarSpec['body'][] = ['sedan', 'hatch', 'suv', 'van', 'coupe', 'hatch', 'sedan', 'suv', 'pickup'];
  const HERO_X0 = -PITCH * 3;
  const jamA: { car: THREE.Object3D; base: number }[] = [];
  const jamB: { car: THREE.Object3D; base: number }[] = [];
  let ci = 0;
  for (let x = -HALF * 0.62; x < -7; x += 3.3) {
    if (Math.abs(x - HERO_X0) < 2.2) continue;
    jamA.push({ car: addCar({ body: BODIES[ci % 9]!, color: COLORS[(ci * 5) % 9]! }), base: x });
    ci++;
  }
  for (let x = -HALF * 0.62; x < -14; x += 4.6) {
    jamB.push({ car: addCar({ body: BODIES[(ci + 3) % 9]!, color: COLORS[(ci * 7) % 9]! }), base: x });
    ci++;
  }

  // the entrance barrier
  const GATE_Z = SP_D / 2 + 1.8;
  const barrier = new THREE.Group();
  const post = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 1.1, 0.5)), keep(new THREE.MeshStandardMaterial({ color: '#2A2E36', roughness: 0.6 })));
  post.position.set(1.4, 0.55, GATE_Z);
  barrier.add(post);
  const scanMat = keep(new THREE.MeshBasicMaterial({ color: '#FF5A4E', toneMapped: false }));
  const scanLight = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.2, 0.05)), scanMat);
  scanLight.position.set(1.4, 0.85, GATE_Z + 0.27);
  barrier.add(scanLight);
  const arm = new THREE.Group();
  arm.position.set(1.2, 0.95, GATE_Z);
  for (let k = 0; k < 4; k++) {
    const seg = new THREE.Mesh(keep(new THREE.BoxGeometry(1, 0.14, 0.1)), keep(new THREE.MeshStandardMaterial({ color: k % 2 ? '#F2F0EA' : '#D0463C', roughness: 0.5 })));
    seg.position.x = -0.5 - k;
    arm.add(seg);
  }
  barrier.add(arm);
  sp.add(barrier);

  // ───────── post ─────────
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.38, 0.5, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ───────── camera keyframes (relative to SmartPark Central; `follow` rides with your car) ─────────
  type Key = { p: number; pos?: [number, number, number]; look?: [number, number, number]; follow?: [number, number, number] };
  const L2 = () => levels[YOUR.level]!.position.y + 0.25;
  const KEYS: Key[] = [
    { p: 0.0, pos: [-150, 190, 230], look: [0, 0, 0] },
    { p: 0.07, pos: [-120, 120, 170], look: [0, 0, 0] },
    { p: 0.15, pos: [-110, 55, 85], look: [-60, 0, 12] },
    { p: 0.22, follow: [-7, 3.2, 6] },
    { p: 0.3, follow: [4.5, 2.2, 6.5] },
    { p: 0.39, follow: [5, 2.6, 7.5] },
    { p: 0.46, follow: [-9, 5, 9] },
    { p: 0.52, pos: [9, 4.5, 21], look: [-1, 1, GATE_Z] },
    { p: 0.59, pos: [7, 3.4, 16], look: [-1.5, 1, GATE_Z - 1] },
    { p: 0.66, pos: [-30, 30, 40], look: [0, 8, 0] },
    { p: 0.74, pos: [26, 28, 36], look: [0, 10, 0] },
    { p: 0.83, pos: [yourPos.x + 5, 2 * LEVEL_H + 2 * 4.2 + 3.6, yourPos.z + 17], look: [yourPos.x, 2 * LEVEL_H + 2 * 4.2 + 0.4, yourPos.z] },
    { p: 0.88, pos: [yourPos.x + 3.5, 2 * LEVEL_H + 2 * 4.2 + 3.0, yourPos.z + 13], look: [yourPos.x, 2 * LEVEL_H + 2 * 4.2 + 0.4, yourPos.z] },
    { p: 1.0, pos: [150, 210, -170], look: [0, 0, 0] },
  ];
  const camP = new THREE.Vector3();
  const camL = new THREE.Vector3();
  const pointer = new THREE.Vector2();
  const look = new THREE.Vector2();
  const onMove = (e: PointerEvent) => pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  window.addEventListener('pointermove', onMove, { passive: true });

  let p = 0;
  let explodeLevel = 0;
  const clock = new THREE.Clock();
  let elapsed = 0;
  let running = false;
  let raf = 0;
  const heroRel = new THREE.Vector3();
  // stop-go that only ever moves forward: little pulses of progress
  const jamCreep = (q: number) => {
    const t = clamp01(q / 0.4) * 9;
    return (Math.floor(t) + smooth(0.55, 1, t - Math.floor(t))) * 0.8;
  };

  /** Your car's position (relative to SmartPark Central) and heading at story time q. */
  const breakOut = () =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(HERO_X0 + jamCreep(0.4), 0, LANE),
      new THREE.Vector3(HERO_X0 + jamCreep(0.4) + 1.2, 0, LANE - 0.4),
      new THREE.Vector3(HERO_X0 + jamCreep(0.4) + 3.2, 0, PITCH / 2),
      new THREE.Vector3(-PITCH * 1.2, 0, PITCH / 2),
      new THREE.Vector3(-6, 0, PITCH / 2),
      new THREE.Vector3(-2.6, 0, PITCH / 2 - 2.6),
      new THREE.Vector3(-2.2, 0, GATE_Z + 2.4),
    ]);
  const climb = () =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.2, 0, SP_D / 2 - 2.5),
      new THREE.Vector3(-1.6, L2() * 0.45, -0.2),
      new THREE.Vector3(yourPos.x - 1.2, L2(), yourPos.z + 4.4),
      new THREE.Vector3(yourPos.x, L2(), yourPos.z + 2.6),
      new THREE.Vector3(yourPos.x, L2(), yourPos.z),
    ]);
  const flat = new THREE.Vector3();
  function heroAt(q: number, out: THREE.Vector3): number {
    if (q < 0.4) {
      out.set(HERO_X0 + jamCreep(q), 0, LANE);
      return 0;
    }
    if (q < 0.52) {
      const c = breakOut();
      const u = ease(smooth(0.4, 0.52, q));
      out.copy(c.getPointAt(u));
      c.getTangentAt(Math.min(0.999, Math.max(0.001, u)), flat);
      return Math.atan2(-flat.z, flat.x);
    }
    if (q < 0.6) {
      out.set(-2.2, 0, lerp(GATE_Z + 2.4, SP_D / 2 - 2.5, ease(smooth(0.555, 0.6, q))));
      return Math.PI / 2;
    }
    const c = climb();
    const u = ease(smooth(0.6, 0.84, q));
    out.copy(c.getPointAt(u));
    c.getTangentAt(Math.min(0.999, Math.max(0.001, u)), flat);
    return Math.atan2(-flat.z, flat.x);
  }

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    tUniforms.uTime.value = elapsed;
    tUniforms.uFocus.value.set(spCentre.x, spCentre.z);

    // story state from p
    tUniforms.uJam.value = smooth(0.05, 0.15, p) * (1 - smooth(0.6, 0.75, p) * 0.5);
    // street-level scenes: the real 3D cars take over from the light particles
    tUniforms.uHide.value = smooth(0.13, 0.18, p) * (1 - smooth(0.62, 0.7, p));
    winUniform.value = 1 - smooth(0.6, 0.7, p) * 0.5 + smooth(0.9, 1, p) * 0.5;
    beamU.uO.value = smooth(0.4, 0.46, p) * (1 - smooth(0.62, 0.72, p)) + smooth(0.9, 1, p) * 0.8;
    explodeLevel = ease(smooth(0.6, 0.7, p)) * (1 - ease(smooth(0.9, 0.97, p)));
    levels.forEach((g, i) => (g.position.y = i * LEVEL_H + 0.2 + explodeLevel * i * 4.2));
    shell.visible = explodeLevel < 0.05;
    arm.rotation.z = ease(smooth(0.535, 0.56, p)) * 1.35 * (1 - smooth(0.62, 0.66, p));
    scanMat.color.set(p > 0.53 ? '#7CE05A' : '#FF5A4E');

    // the jam crawls; the other lane trickles past
    const creep = jamCreep(p);
    for (const j of jamA) {
      j.car.position.set(spCentre.x + j.base + creep, 0, spCentre.z + LANE);
      j.car.rotation.y = 0;
    }
    const span = HALF * 0.62 - 14; // westbound traffic stays west of the entrance
    for (const j of jamB) {
      const x = ((((j.base + HALF * 0.62 - elapsed * 1.4) % span) + span) % span) - HALF * 0.62;
      j.car.position.set(spCentre.x + x, 0, spCentre.z + LANE_B);
      j.car.rotation.y = Math.PI;
    }

    // you
    hero.rotation.y = heroAt(p, heroRel);
    hero.position.copy(heroRel).add(spCentre);
    under.intensity = 14 + smooth(0.4, 0.46, p) * 10;
    yourMat.opacity = smooth(0.74, 0.82, p) * (0.6 + Math.sin(elapsed * 4) * 0.4);
    yourRing.scale.setScalar(1.4 + Math.sin(elapsed * 4) * 0.15);

    // camera between keys
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1]!.p) i++;
    const a = KEYS[i]!;
    const b = KEYS[i + 1]!;
    const k = ease(clamp01((p - a.p) / (b.p - a.p)));
    const resolve = (key: Key, pos: THREE.Vector3, lk: THREE.Vector3) => {
      if (key.follow) {
        pos.copy(heroRel).add(new THREE.Vector3(...key.follow));
        lk.copy(heroRel).add(new THREE.Vector3(0, 0.6, 0));
      } else {
        pos.set(...key.pos!);
        lk.set(...key.look!);
      }
    };
    const pa = new THREE.Vector3();
    const la = new THREE.Vector3();
    const pb = new THREE.Vector3();
    const lb = new THREE.Vector3();
    resolve(a, pa, la);
    resolve(b, pb, lb);
    camP.lerpVectors(pa, pb, k);
    camL.lerpVectors(la, lb, k);
    const orbit = (1 - smooth(0.0, 0.14, p)) * elapsed * 0.04;
    camP.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);
    look.lerp(pointer, 0.05);
    const dist = camP.distanceTo(camL);
    camP.x += look.x * dist * 0.03;
    camP.y -= look.y * dist * 0.02;
    camera.position.copy(camP).add(spCentre);
    camera.lookAt(camL.add(spCentre));

    if (import.meta.env.DEV) (window as unknown as { __city?: object }).__city = { hero: hero.position.toArray(), rel: heroRel.toArray(), l2: L2(), p };
    composer.render();
    if (running) raf = requestAnimationFrame(frame);
  }

  return {
    update: (v) => (p = clamp01(v)),
    setZones: (zones) => {
      LEVELS.forEach((lv) => {
        const zs = zones.filter((z) => z.level === lv);
        const total = zs.reduce((s, z) => s + z.total, 0);
        const fr = zs.reduce((s, z) => s + z.free, 0);
        const n = bayAt.length;
        const lit = total ? Math.round((fr / total) * n) : 0;
        const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => ((x * 7919) % 13) - ((y * 7919) % 13));
        const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
        order.forEach((idx, j) => {
          const isFree = j < lit || (lv === YOUR.level && idx === YOUR.index);
          const v = bayAt[idx]!;
          pads[lv]!.setMatrixAt(idx, isFree ? new THREE.Matrix4().makeTranslation(v.x, v.y, v.z) : hidden);
          parked[lv]!.setMatrixAt(idx, isFree ? hidden : new THREE.Matrix4().compose(new THREE.Vector3(v.x, v.y, v.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (idx * 31) % 7 === 0 ? 0.04 : -0.02, 0)), new THREE.Vector3(1, 1, 1)));
        });
        pads[lv]!.instanceMatrix.needsUpdate = true;
        parked[lv]!.instanceMatrix.needsUpdate = true;
      });
    },
    resize: (w, h) => {
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w / h < 0.8 ? 55 : 38;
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
      window.removeEventListener('pointermove', onMove);
      carsOwned.forEach(disposeObject);
      own.forEach((d) => d.dispose());
      [...pads, ...parked].forEach((b) => b.dispose());
      fins.dispose();
      buildings.dispose();
      cols.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
