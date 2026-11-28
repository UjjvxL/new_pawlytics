import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  CAUTION,
  CAUTION_RADIUS,
  DIRECT_PATH,
  END,
  FOLLOW_UPS,
  REPORT,
  RISK,
  RISK_PINS,
  RISK_RADIUS,
  ROUNDABOUT_RADIUS,
  SAFE_ROUTE,
  START,
  TEAM_PATH,
  WARD,
  buildCity,
  type Point,
} from "./layout";

export type LabelKey = "start" | "end" | "report" | "checked" | "hotspot" | "ward" | "team";
export type LabelFrame = { key: LabelKey; x: number; y: number; opacity: number };
export type Hover = { id: "caution" | "risk"; x: number; y: number } | null;

export type WorldOptions = {
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  lowPower: boolean;
  playIntro: boolean;
  /** 0 = hero, 1–4 = the four story steps, 5 = past the story. */
  getProgress: () => number;
  onFrame: (labels: LabelFrame[], progress: number) => void;
  onHover: (hover: Hover) => void;
  onFirstFrame: () => void;
};

export type World = {
  start(): void;
  stop(): void;
  resize(): void;
  pointer(clientX: number, clientY: number, over: boolean): void;
  dispose(): void;
};

const COLORS = {
  paper: "#edf1ef",
  ground: "#f6f8f7",
  plinth: "#e2e8e4",
  park: "#d2e3d8",
  tree: "#a6cbb5",
  buildingLight: "#ffffff",
  buildingShade: "#e3eae6",
  teal: "#136f63",
  amber: "#e49b00",
  red: "#b3261e",
  ink: "#17221f",
  pinAmber: "#9a6500",
  pinRed: "#8c1d17",
  path: "#5e6e68",
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number, from: number, to: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
function easeOutBounce(x: number) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}
const toVector = (point: Point, y = 0) => new THREE.Vector3(point[0], y, point[1]);

const DOME_VERTEX = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPositionW;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPositionW = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const DOME_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec3 vNormalW;
varying vec3 vPositionW;
void main() {
  vec3 view = normalize(cameraPosition - vPositionW);
  float rim = pow(1.0 - abs(dot(normalize(vNormalW), view)), 2.0);
  float sweep = smoothstep(0.88, 1.0, 0.5 + 0.5 * sin(vPositionW.y * 1.3 - uTime * 1.6));
  float alpha = uOpacity * (0.07 + 0.58 * rim + 0.12 * sweep);
  gl_FragColor = vec4(uColor * (0.9 + 0.3 * rim), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BAND_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const BAND_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFade;
varying vec2 vUv;
void main() {
  float band = mix(smoothstep(0.0, 0.4, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y)), 1.0 - vUv.y, uFade);
  gl_FragColor = vec4(uColor, uOpacity * band);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A street-following path with rounded corners, so the route tube turns like a walker would. */
function roundedPath(points: Point[], radius: number, y: number) {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let previous = toVector(points[0], y);
  for (let i = 1; i < points.length; i++) {
    const current = toVector(points[i], y);
    if (i === points.length - 1) {
      path.add(new THREE.LineCurve3(previous, current));
      break;
    }
    const next = toVector(points[i + 1], y);
    const into = current.clone().sub(previous).normalize();
    const out = next.clone().sub(current).normalize();
    const r = Math.min(radius, current.distanceTo(previous) / 2, next.distanceTo(current) / 2);
    const cornerStart = current.clone().addScaledVector(into, -r);
    const cornerEnd = current.clone().addScaledVector(out, r);
    path.add(new THREE.LineCurve3(previous, cornerStart));
    path.add(new THREE.QuadraticBezierCurve3(cornerStart, current, cornerEnd));
    previous = cornerEnd;
  }
  return path;
}

/** Point at fraction t along a polyline, plus its heading. */
function alongPolyline(points: Point[], t: number) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let remaining = clamp01(t) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] ? Math.min(1, remaining / lengths[i]) : 0;
      const [ax, az] = points[i];
      const [bx, bz] = points[i + 1];
      return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, heading: Math.atan2(bx - ax, bz - az) };
    }
    remaining -= lengths[i];
  }
  const last = points[points.length - 1];
  return { x: last[0], z: last[1], heading: 0 };
}

export function createWorld(options: WorldOptions): World {
  const { canvas, reducedMotion, lowPower } = options;
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const shadows = !lowPower;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COLORS.paper, 180, 420);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 1000);

  scene.add(new THREE.HemisphereLight("#ffffff", "#cbd7d1", 2.0));
  const sun = new THREE.DirectionalLight("#fff5e8", 2.7);
  sun.position.set(-95, 170, 85);
  scene.add(sun, sun.target);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const shadowCamera = sun.shadow.camera;
    shadowCamera.left = -135;
    shadowCamera.right = 135;
    shadowCamera.top = 115;
    shadowCamera.bottom = -115;
    shadowCamera.near = 20;
    shadowCamera.far = 460;
    shadowCamera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.45;
    sun.shadow.radius = 4;
  }

  // ---- The city: ground, block plinths, buildings, parks ----
  const ground = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1000, 1000)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1 })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = shadows;
  scene.add(ground);

  const city = buildCity();
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const color = new THREE.Color();

  const plinths = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(1, 1, 1)),
    track(new THREE.MeshStandardMaterial({ roughness: 1 })),
    city.plinths.length,
  );
  city.plinths.forEach((plinth, i) => {
    plinths.setMatrixAt(i, matrix.compose(position.set(plinth.x, 0.25, plinth.z), rotation, scale.set(14, 0.5, 14)));
    plinths.setColorAt(i, color.set(plinth.park ? COLORS.park : COLORS.plinth));
  });
  plinths.receiveShadow = shadows;
  scene.add(plinths);

  const buildings = new THREE.InstancedMesh(
    track(new RoundedBoxGeometry(1, 1, 1, 2, 0.1)),
    track(new THREE.MeshStandardMaterial({ roughness: 0.92 })),
    city.buildings.length,
  );
  const buildingLight = new THREE.Color(COLORS.buildingLight);
  const buildingShade = new THREE.Color(COLORS.buildingShade);
  city.buildings.forEach((building, i) => {
    buildings.setMatrixAt(
      i,
      matrix.compose(position.set(building.x, 0.5 + building.h / 2, building.z), rotation, scale.set(building.w, building.h, building.d)),
    );
    buildings.setColorAt(i, color.copy(buildingLight).lerp(buildingShade, building.tone * 0.75));
  });
  buildings.castShadow = shadows;
  buildings.receiveShadow = shadows;
  scene.add(buildings);

  const trees = new THREE.InstancedMesh(
    track(new THREE.IcosahedronGeometry(1, 1)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.tree, roughness: 1, flatShading: true })),
    city.trees.length,
  );
  city.trees.forEach((tree, i) => {
    trees.setMatrixAt(
      i,
      matrix.compose(position.set(tree.x, 0.5 + tree.s * 1.15, tree.z), rotation, scale.set(tree.s * 1.4, tree.s * 1.75, tree.s * 1.4)),
    );
  });
  trees.castShadow = shadows;
  scene.add(trees);

  const plaza = new THREE.Mesh(
    track(new THREE.CircleGeometry(12, 64)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1 })),
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(END[0], 0.52, END[1]);
  plaza.receiveShadow = shadows;
  const island = new THREE.Mesh(
    track(new THREE.CylinderGeometry(ROUNDABOUT_RADIUS - 0.4, ROUNDABOUT_RADIUS, 0.9, 48)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.park, roughness: 1 })),
  );
  island.position.set(END[0], 0.45, END[1]);
  island.receiveShadow = shadows;
  scene.add(plaza, island);

  // ---- Hotspots: translucent domes with a ground disc, a rim and radar pulses ----
  function makeHotspot(center: Point, radius: number, hex: string) {
    const tint = new THREE.Color(hex);
    const group = new THREE.Group();
    group.position.set(center[0], 0.56, center[1]);
    const domeMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: tint.clone() }, uOpacity: { value: 1 }, uTime: { value: 0 } },
        vertexShader: DOME_VERTEX,
        fragmentShader: DOME_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2)), domeMaterial);
    dome.scale.setScalar(radius);
    dome.renderOrder = 3;
    const discMaterial = track(new THREE.MeshBasicMaterial({ color: tint.clone(), transparent: true, opacity: 0.16, depthWrite: false }));
    const disc = new THREE.Mesh(track(new THREE.CircleGeometry(1, 64)), discMaterial);
    disc.rotation.x = -Math.PI / 2;
    disc.scale.setScalar(radius);
    disc.position.y = 0.02;
    disc.renderOrder = 1;
    const rimMaterial = track(new THREE.MeshBasicMaterial({ color: tint.clone(), transparent: true, opacity: 0.85, depthWrite: false }));
    const rim = new THREE.Mesh(track(new THREE.RingGeometry(0.975, 1, 96)), rimMaterial);
    rim.rotation.x = -Math.PI / 2;
    rim.scale.setScalar(radius);
    rim.position.y = 0.04;
    rim.renderOrder = 2;
    const pulses = [0, 1].map(() => {
      const material = track(new THREE.MeshBasicMaterial({ color: tint.clone(), transparent: true, opacity: 0, depthWrite: false }));
      const ring = new THREE.Mesh(track(new THREE.RingGeometry(0.955, 1, 96)), material);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.renderOrder = 2;
      group.add(ring);
      return { ring, material };
    });
    group.add(disc, rim, dome);
    scene.add(group);
    return { group, dome, domeMaterial, discMaterial, rimMaterial, pulses, radius };
  }
  const caution = makeHotspot(CAUTION, CAUTION_RADIUS, COLORS.amber);
  const risk = makeHotspot(RISK, RISK_RADIUS, COLORS.red);

  // ---- Report pins ----
  const stemGeometry = track(new THREE.CylinderGeometry(0.13, 0.13, 3.4, 10));
  const headGeometry = track(new THREE.SphereGeometry(0.95, 24, 16));
  function makePin(hex: string) {
    const material = track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 }));
    const group = new THREE.Group();
    const stem = new THREE.Mesh(stemGeometry, material);
    stem.position.y = 1.7;
    const head = new THREE.Mesh(headGeometry, material);
    head.position.y = 3.6;
    stem.castShadow = head.castShadow = shadows;
    group.add(stem, head);
    scene.add(group);
    return { group, material };
  }
  const reportPin = makePin(COLORS.ink);
  const followUpPins = FOLLOW_UPS.map(() => makePin(COLORS.pinAmber));
  const riskPins = RISK_PINS.map(() => makePin(COLORS.pinRed));

  const ripple = new THREE.Mesh(
    track(new THREE.RingGeometry(0.9, 1, 64)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true, opacity: 0, depthWrite: false })),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.set(REPORT[0], 0.6, REPORT[1]);
  scene.add(ripple);

  // ---- Paths: the dotted direct path through the hotspot and the teal route around it ----
  const directStart = toVector(DIRECT_PATH[0]);
  const directEnd = toVector(DIRECT_PATH[1]);
  const dotCount = Math.floor(directStart.distanceTo(directEnd) / 2.6);
  const directDots = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.42, 10, 8)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.path, transparent: true })),
    dotCount,
  );
  for (let i = 0; i < dotCount; i++) {
    directDots.setMatrixAt(i, matrix.compose(position.lerpVectors(directStart, directEnd, i / (dotCount - 1)).setY(0.75), rotation, scale.set(1, 1, 1)));
  }
  scene.add(directDots);

  const routePath = roundedPath(SAFE_ROUTE, 3.2, 0.75);
  const routeSegments = 520;
  const routeRadial = 10;
  const route = new THREE.Mesh(
    track(new THREE.TubeGeometry(routePath, routeSegments, 0.62, routeRadial, false)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true })),
  );
  const routeGlow = new THREE.Mesh(
    track(new THREE.TubeGeometry(routePath, routeSegments, 1.6, routeRadial, false)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true, opacity: 0.14, depthWrite: false })),
  );
  const routeHead = new THREE.Mesh(
    track(new THREE.SphereGeometry(1.05, 20, 14)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true })),
  );
  scene.add(routeGlow, route, routeHead);

  const startMarker = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.7, 0.45, 12, 40)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.teal, roughness: 0.5 })),
  );
  startMarker.rotation.x = -Math.PI / 2;
  startMarker.position.copy(toVector(START, 0.9));
  const endMarker = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.5, 1.5, 1.4, 32)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.teal, roughness: 0.5 })),
  );
  endMarker.position.copy(toVector(SAFE_ROUTE[SAFE_ROUTE.length - 1], 1.1));
  endMarker.castShadow = shadows;
  scene.add(startMarker, endMarker);

  // ---- Verification scan ----
  const bandMaterial = track(
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(COLORS.teal) }, uOpacity: { value: 0 }, uFade: { value: 0 } },
      vertexShader: BAND_VERTEX,
      fragmentShader: BAND_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const scanBand = new THREE.Mesh(track(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)), bandMaterial);
  scanBand.scale.set(5.2, 1.1, 5.2);
  const beamMaterial = track(
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(COLORS.teal) }, uOpacity: { value: 0 }, uFade: { value: 1 } },
      vertexShader: BAND_VERTEX,
      fragmentShader: BAND_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const scanBeam = new THREE.Mesh(track(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)), beamMaterial);
  scanBeam.scale.set(5.2, 12, 5.2);
  scanBeam.position.set(REPORT[0], 6.6, REPORT[1]);
  const scanFloor = new THREE.Mesh(
    track(new THREE.CircleGeometry(5.2, 48)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true, opacity: 0, depthWrite: false })),
  );
  scanFloor.rotation.x = -Math.PI / 2;
  scanFloor.position.set(REPORT[0], 0.58, REPORT[1]);
  scene.add(scanBeam, scanBand, scanFloor);

  // ---- Ward boundary and the field team ----
  const wardShape = new THREE.Shape(WARD.map(([x, z]) => new THREE.Vector2(x, -z)));
  const wardFill = new THREE.Mesh(
    track(new THREE.ShapeGeometry(wardShape)),
    track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true, opacity: 0, depthWrite: false })),
  );
  wardFill.rotation.x = -Math.PI / 2;
  wardFill.position.y = 0.58;
  scene.add(wardFill);
  const wardEdgeMaterial = track(new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true, opacity: 0 }));
  const wardEdges = WARD.map((corner, i) => {
    const next = WARD[(i + 1) % WARD.length];
    const length = Math.hypot(next[0] - corner[0], next[1] - corner[1]);
    const edge = new THREE.Mesh(track(new THREE.BoxGeometry(length + 0.9, 0.35, 0.9)), wardEdgeMaterial);
    edge.position.set((corner[0] + next[0]) / 2, 0.7, (corner[1] + next[1]) / 2);
    edge.rotation.y = -Math.atan2(next[1] - corner[1], next[0] - corner[0]);
    scene.add(edge);
    return edge;
  });

  const team = new THREE.Group();
  const teamBody = new THREE.Mesh(
    track(new RoundedBoxGeometry(2.3, 1.7, 4.4, 2, 0.4)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.teal, roughness: 0.55 })),
  );
  teamBody.position.y = 1.35;
  const teamRoof = new THREE.Mesh(
    track(new RoundedBoxGeometry(2.1, 0.6, 2.6, 2, 0.25)),
    track(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 })),
  );
  teamRoof.position.set(0, 2.45, -0.5);
  teamBody.castShadow = teamRoof.castShadow = shadows;
  team.add(teamBody, teamRoof);
  scene.add(team);

  // ---- Camera path: one keyframe per story step ----
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const cameraPositions = new THREE.CatmullRomCurve3(
    [
      at(-62, 92, 128),
      at(REPORT[0] - 27, 25, REPORT[1] + 35),
      at(REPORT[0] + 25, 20, REPORT[1] + 31),
      at(-50, 80, 106),
      at(-6, 132, 92),
      at(-10, 175, 152),
    ],
    false,
    "centripetal",
  );
  const cameraTargets = new THREE.CatmullRomCurve3(
    [
      at(4, 0, -6),
      at(REPORT[0] - 2, 1.5, REPORT[1]),
      at(REPORT[0], 2.5, REPORT[1]),
      at(CAUTION[0] + 8, 0, CAUTION[1] - 4),
      at(8, 0, 14),
      at(4, 0, 6),
    ],
    false,
    "centripetal",
  );
  const introFrom = at(-24, 200, 236);

  // ---- Labels the page draws in HTML ----
  const labelPoints: Record<LabelKey, THREE.Vector3> = {
    start: toVector(START, 3),
    end: toVector(SAFE_ROUTE[SAFE_ROUTE.length - 1], 4),
    report: toVector(REPORT, 6.8),
    checked: toVector(REPORT, 6.8),
    hotspot: toVector(CAUTION, CAUTION_RADIUS * 0.82),
    ward: at((WARD[0][0] + WARD[1][0]) / 2, 1.5, WARD[0][1]),
    team: at(0, 5.5, 0),
  };

  const amber = new THREE.Color(COLORS.amber);
  const red = new THREE.Color(COLORS.red);
  const teal = new THREE.Color(COLORS.teal);
  const ink = new THREE.Color(COLORS.ink);
  const pinAmber = new THREE.Color(COLORS.pinAmber);
  const tealPin = new THREE.Color(COLORS.teal);

  const size = { width: 1, height: 1 };
  const desiredPosition = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointerTarget = { x: 0, y: 0 };
  const pointerNow = { x: 0, y: 0 };
  let pointerOver = false;
  let pointerClient = { x: 0, y: 0 };
  let hovered: "caution" | "risk" | null = null;

  let progress = options.getProgress();
  let introStart = -1;
  let frame = 0;
  let running = false;
  let lastTime = 0;
  let firstFrameSent = false;

  function resize() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    size.width = width;
    size.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width / height < 0.85 ? 44 : 30;
  }

  function setPinState(pin: { group: THREE.Group }, point: Point, drop: number, visible: number) {
    pin.group.visible = visible > 0.01 && drop > 0;
    pin.group.position.set(point[0], 0.5 + (1 - easeOutBounce(clamp01(drop))) * 26, point[1]);
    pin.group.scale.setScalar(Math.max(0.001, visible));
  }

  function setHotspot(spot: ReturnType<typeof makeHotspot>, amount: number, time: number, tint: THREE.Color) {
    spot.group.visible = amount > 0.01;
    spot.group.scale.setScalar(Math.max(0.001, easeOutCubic(amount)));
    spot.domeMaterial.uniforms.uTime.value = time;
    spot.domeMaterial.uniforms.uOpacity.value = amount;
    (spot.domeMaterial.uniforms.uColor.value as THREE.Color).copy(tint);
    spot.discMaterial.color.copy(tint);
    spot.discMaterial.opacity = 0.16 * amount;
    spot.rimMaterial.color.copy(tint);
    spot.rimMaterial.opacity = 0.85 * amount;
    spot.pulses.forEach(({ ring, material }, i) => {
      if (reducedMotion) {
        material.opacity = 0;
        return;
      }
      const phase = (time * 0.42 + i * 0.5) % 1;
      ring.scale.setScalar(spot.radius * (0.2 + 0.95 * phase));
      material.color.copy(tint);
      material.opacity = (1 - phase) * 0.5 * amount;
    });
  }

  function update(now: number) {
    const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 0.016);
    lastTime = now;
    const time = reducedMotion ? 0 : now / 1000;

    const target = options.getProgress();
    if (reducedMotion) progress = Math.round(target);
    else progress += (target - progress) * (1 - Math.exp(-dt * 6.5));
    const f = progress;

    if (introStart < 0) introStart = now;
    const intro = !options.playIntro || reducedMotion ? 1 : clamp01((now - introStart) / 2800);

    // Camera: ease into each step's view, then parallax and a slow drift.
    const clamped = Math.min(4.999, Math.max(0, f));
    const step = Math.floor(clamped);
    const shaped = (step + easeInOutSine(clamped - step)) / 5;
    cameraPositions.getPoint(shaped, desiredPosition);
    cameraTargets.getPoint(shaped, desiredTarget);
    if (intro < 1) desiredPosition.lerpVectors(introFrom, desiredPosition, easeOutCubic(clamp01(intro / 0.85)));
    camera.position.copy(desiredPosition);
    if (!reducedMotion) {
      pointerNow.x += (pointerTarget.x - pointerNow.x) * (1 - Math.exp(-dt * 4));
      pointerNow.y += (pointerTarget.y - pointerNow.y) * (1 - Math.exp(-dt * 4));
      camera.lookAt(desiredTarget);
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const reach = camera.position.distanceTo(desiredTarget) * 0.035;
      camera.position.addScaledVector(right, pointerNow.x * reach).addScaledVector(up, -pointerNow.y * reach * 0.6);
      camera.position.x += Math.sin(time * 0.13) * 1.4;
      camera.position.y += Math.sin(time * 0.17) * 0.9;
    }
    camera.lookAt(desiredTarget);
    // Leave room for the text: on wide screens the city sits right of it; on phones it sits
    // below the hero copy, then above the step panels, which dock at the bottom.
    const portrait = size.width / size.height < 0.85;
    const offset = 1 - smooth(f, 4.3, 5);
    const portraitShift = -0.2 + 0.4 * smooth(f, 0.3, 0.9);
    camera.setViewOffset(
      size.width,
      size.height,
      portrait ? 0 : -size.width * 0.17 * offset,
      portrait ? size.height * portraitShift * offset : 0,
      size.width,
      size.height,
    );

    // Story state.
    const heroLeave = smooth(f, 0.2, 0.55);
    const introSpots = smooth(intro, 0.15, 0.48);
    const introPins = clamp01((intro - 0.1) / 0.32);
    const handled = smooth(f, 3.9, 4.35) * 0.6;
    const cautionTint = color.copy(amber).lerp(teal, handled);
    setHotspot(caution, clamp01((1 - heroLeave) * introSpots + smooth(f, 2.45, 2.95)), time, cautionTint);
    setHotspot(risk, clamp01((1 - heroLeave) * introSpots + smooth(f, 2.6, 3.1)), time, red);

    const reportDrop = f < 0.5 ? introPins : smooth(f, 0.55, 0.95);
    setPinState(reportPin, REPORT, reportDrop, f < 0.5 ? 1 - heroLeave : 1);
    const pinColor = f < 0.5 ? pinAmber : ink.clone().lerp(tealPin, smooth(f, 1.75, 2.05)).lerp(pinAmber, smooth(f, 2.6, 2.95));
    reportPin.material.color.copy(pinColor);
    FOLLOW_UPS.forEach((point, i) => {
      const drop = f < 1 ? introPins : smooth(f, 2.25 + i * 0.1, 2.6 + i * 0.1);
      setPinState(followUpPins[i], point, drop, f < 1 ? 1 - heroLeave : 1);
    });
    RISK_PINS.forEach((point, i) => {
      const visible = clamp01((1 - heroLeave) * introSpots + smooth(f, 2.6, 3.1));
      setPinState(riskPins[i], point, f < 1 ? introPins : smooth(f, 2.55 + i * 0.08, 2.9 + i * 0.08), visible);
    });

    const rippleT = clamp01((f - 0.95) / 0.4);
    ripple.visible = rippleT > 0 && rippleT < 1;
    ripple.scale.setScalar(1 + rippleT * 7);
    (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - rippleT) * 0.55;

    const routeVisible = f < 2.6 ? 1 - heroLeave : 1 - 0.65 * smooth(f, 3.35, 3.75);
    const routeDraw = f < 1.5 ? smooth(intro, 0.55, 0.95) : smooth(f, 2.65, 3.25);
    const drawn = Math.floor(routeSegments * routeDraw) * routeRadial * 6;
    route.geometry.setDrawRange(0, drawn);
    routeGlow.geometry.setDrawRange(0, drawn);
    (route.material as THREE.MeshBasicMaterial).opacity = routeVisible;
    (routeGlow.material as THREE.MeshBasicMaterial).opacity = 0.14 * routeVisible;
    route.visible = routeGlow.visible = routeVisible > 0.01 && routeDraw > 0;
    routeHead.visible = route.visible && routeDraw > 0.01 && routeDraw < 0.995;
    routePath.getPointAt(Math.max(0.001, routeDraw), routeHead.position);
    (routeHead.material as THREE.MeshBasicMaterial).opacity = routeVisible;
    const markers = route.visible ? routeVisible : 0;
    startMarker.visible = endMarker.visible = markers > 0.01;
    startMarker.scale.setScalar(Math.max(0.001, markers));
    endMarker.scale.setScalar(Math.max(0.001, markers * smooth(routeDraw, 0.9, 1)));

    const directVisible = f < 2.6 ? 1 - heroLeave : smooth(f, 2.55, 2.9) * (1 - 0.7 * smooth(f, 3.35, 3.75));
    const directDraw = f < 1.5 ? smooth(intro, 0.36, 0.6) : smooth(f, 2.55, 2.95);
    directDots.count = Math.floor(dotCount * directDraw);
    directDots.visible = directVisible > 0.01;
    (directDots.material as THREE.MeshBasicMaterial).opacity = directVisible;

    const scanOn = smooth(f, 1.3, 1.5) * (1 - smooth(f, 2.0, 2.2));
    const sweep = clamp01((f - 1.4) / 0.6);
    scanBand.visible = scanBeam.visible = scanFloor.visible = scanOn > 0.01;
    scanBand.position.set(REPORT[0], 0.6 + (1 - easeInOutSine(sweep)) * 8.5, REPORT[1]);
    bandMaterial.uniforms.uOpacity.value = 0.55 * scanOn;
    beamMaterial.uniforms.uOpacity.value = 0.22 * scanOn;
    (scanFloor.material as THREE.MeshBasicMaterial).opacity = 0.16 * scanOn;

    const ward = smooth(f, 3.35, 3.8);
    (wardFill.material as THREE.MeshBasicMaterial).opacity = 0.1 * ward;
    wardEdgeMaterial.opacity = ward;
    wardFill.visible = ward > 0.01;
    wardEdges.forEach((edge) => (edge.visible = ward > 0.01));

    const teamShow = smooth(f, 3.35, 3.55);
    const drive = alongPolyline(TEAM_PATH, easeInOutSine(smooth(f, 3.45, 4.25)));
    team.visible = teamShow > 0.01;
    team.scale.setScalar(Math.max(0.001, teamShow));
    team.position.set(drive.x, 0.5, drive.z);
    team.rotation.y = drive.heading;
    labelPoints.team.set(drive.x, 6, drive.z);

    // Labels for the page to draw.
    const intoLabels = smooth(intro, 0.78, 0.98);
    const ends = (1 - heroLeave) * intoLabels + smooth(f, 2.95, 3.15) * (1 - smooth(f, 3.45, 3.7));
    const opacities: Record<LabelKey, number> = {
      start: ends,
      end: ends * (f < 1 ? 1 : smooth(routeDraw, 0.9, 1)),
      report: smooth(f, 0.85, 1.0) * (1 - smooth(f, 1.4, 1.55)),
      checked: smooth(f, 1.95, 2.1) * (1 - smooth(f, 2.45, 2.6)),
      hotspot: smooth(f, 2.85, 3.05) * (1 - smooth(f, 3.4, 3.55)),
      ward: smooth(f, 3.6, 3.8) * (1 - smooth(f, 4.5, 4.7)),
      team: smooth(f, 3.7, 3.9) * (1 - smooth(f, 4.5, 4.7)),
    };
    camera.updateMatrixWorld();
    const labels: LabelFrame[] = (Object.keys(opacities) as LabelKey[]).map((key) => {
      projected.copy(labelPoints[key]).project(camera);
      const visible = projected.z < 1 && opacities[key] > 0.01;
      return {
        key,
        x: ((projected.x + 1) / 2) * size.width,
        y: ((1 - projected.y) / 2) * size.height,
        opacity: visible ? opacities[key] : 0,
      };
    });
    options.onFrame(labels, f);

    // Hover over a hotspot.
    let nextHover: "caution" | "risk" | null = null;
    if (pointerOver) {
      raycaster.setFromCamera(ndc, camera);
      const candidates = [caution, risk].filter((spot) => spot.group.visible && spot.group.scale.x > 0.6);
      const hit = raycaster.intersectObjects(candidates.map((spot) => spot.dome), false)[0];
      if (hit) nextHover = hit.object === caution.dome ? "caution" : "risk";
    }
    if (nextHover !== hovered) hovered = nextHover;
    options.onHover(hovered ? { id: hovered, x: pointerClient.x, y: pointerClient.y } : null);
  }

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    update(now);
    renderer.render(scene, camera);
    if (!firstFrameSent) {
      firstFrameSent = true;
      options.onFirstFrame();
    }
  }

  resize();

  return {
    start() {
      if (running) return;
      running = true;
      lastTime = 0;
      frame = requestAnimationFrame(loop);
    },
    stop() {
      running = false;
      cancelAnimationFrame(frame);
    },
    resize,
    pointer(clientX, clientY, over) {
      const rect = canvas.getBoundingClientRect();
      pointerTarget.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerTarget.y = ((clientY - rect.top) / rect.height) * 2 - 1;
      ndc.set(pointerTarget.x, -pointerTarget.y);
      pointerClient = { x: clientX, y: clientY };
      pointerOver = over;
    },
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
    },
  };
}
