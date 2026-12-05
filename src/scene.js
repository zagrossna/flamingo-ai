import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Frozen-lab scene: an ice-brick igloo on a snow patch, wrapped in a
// floating wireframe lattice and drifting snow dust. Camera follows scroll.
export function initScene(canvas) {
  const BG = 0xa9b0b7;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(BG, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 14, 46);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a96a3, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(6, 10, 4);
  scene.add(sun);

  // ---------- ice-brick igloo ----------
  const igloo = new THREE.Group();
  const ice = new THREE.MeshPhysicalMaterial({
    color: 0xaab5bf,
    roughness: 0.42,
    metalness: 0,
    transmission: 0.18,
    thickness: 0.5,
    flatShading: true,
    emissive: 0xbfe3ff,
    emissiveIntensity: 0,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });

  const DOOR_ANGLE = 0.75; // faces the camera's starting orbit angle
  const brickGeo = new THREE.BoxGeometry(1, 1, 1);
  const brickEdges = new THREE.EdgesGeometry(brickGeo).attributes.position.array;
  const matrices = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  // dome: rings of bricks shrinking toward the top
  const R = 2.7;
  const ROWS = 9;
  const GAP = 0.06;
  for (let r = 0; r < ROWS; r++) {
    const phi = ((r + 0.5) / ROWS) * (Math.PI / 2) * 0.94;
    const ringR = R * Math.cos(phi);
    const y = R * Math.sin(phi);
    const rowH = ((Math.PI / 2) * R) / ROWS;
    const count = Math.max(5, Math.round((2 * Math.PI * ringR) / 0.85));
    const len = (2 * Math.PI * ringR) / count;
    for (let k = 0; k < count; k++) {
      const a = ((k + (r % 2) * 0.5) / count) * Math.PI * 2;
      if (y < 1.25 && angDiff(a, DOOR_ANGLE) < 0.36) continue; // doorway
      pos.set(Math.sin(a) * ringR, y, Math.cos(a) * ringR);
      qa.setFromAxisAngle(Y, a);
      qb.setFromAxisAngle(X, -phi);
      q.copy(qa).multiply(qb);
      sc.set(len - GAP, rowH - GAP, 0.42);
      matrices.push(m4.clone().compose(pos, q, sc));
    }
  }
  // cap stone
  matrices.push(m4.clone().compose(new THREE.Vector3(0, R - 0.02, 0), new THREE.Quaternion(), new THREE.Vector3(0.7, 0.18, 0.7)));

  // entrance tunnel: half-ring arches stepping outward through the doorway
  const TR = 0.95;
  for (let s = 0; s < 4; s++) {
    const dist = R * 0.82 + s * 0.42;
    const cx = Math.sin(DOOR_ANGLE) * dist;
    const cz = Math.cos(DOOR_ANGLE) * dist;
    const segs = 7;
    for (let k = 0; k < segs; k++) {
      const t = ((k + (s % 2) * 0.5 + 0.5) / (segs + 0.5)) * Math.PI;
      const lx = Math.cos(t) * TR;
      const ly = Math.sin(t) * TR;
      pos.set(cx + Math.cos(DOOR_ANGLE) * lx, ly, cz - Math.sin(DOOR_ANGLE) * lx);
      qa.setFromAxisAngle(Y, DOOR_ANGLE);
      qb.setFromAxisAngle(new THREE.Vector3(0, 0, 1), t - Math.PI / 2);
      q.copy(qa).multiply(qb);
      sc.set(0.4, 0.38, 0.4);
      matrices.push(m4.clone().compose(pos, q, sc));
    }
  }

  const bricks = new THREE.InstancedMesh(brickGeo, ice, matrices.length);
  const edgePos = new Float32Array(matrices.length * brickEdges.length);
  const v = new THREE.Vector3();
  matrices.forEach((mat, i) => {
    bricks.setMatrixAt(i, mat);
    for (let j = 0; j < brickEdges.length; j += 3) {
      v.set(brickEdges[j], brickEdges[j + 1], brickEdges[j + 2]).applyMatrix4(mat);
      edgePos.set([v.x, v.y, v.z], i * brickEdges.length + j);
    }
  });
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
  igloo.add(bricks, new THREE.LineSegments(edgeGeo, edgeMat));
  scene.add(igloo);

  // snowy ground patch under the igloo
  const fadeCanvas = document.createElement('canvas');
  fadeCanvas.width = fadeCanvas.height = 256;
  const fc = fadeCanvas.getContext('2d');
  const grad = fc.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  fc.fillStyle = grad;
  fc.fillRect(0, 0, 256, 256);
  const groundGeo = new THREE.PlaneGeometry(11, 11);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fadeCanvas), transparent: true, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.005;
  scene.add(ground);

  // snow dust ring around the plate
  const dustCount = 2500;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 4.2 + Math.pow(Math.random(), 2) * 5;
    dustPos.set([Math.cos(a) * r, Math.random() * 0.25, Math.sin(a) * r], i * 3);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.04, transparent: true, opacity: 0.85 })));

  // ---------- wireframe lattice ----------
  const S = 4;
  const N = 6;
  const seg = [];
  const nodes = [];
  const rand = mulberry32(7);
  for (let x = -N; x <= N; x++)
    for (let y = -2; y <= 4; y++)
      for (let z = -N; z <= N; z++) {
        if (Math.abs(x) < 2 && Math.abs(z) < 2 && y < 3) continue; // keep the center clear
        if (rand() > 0.55) continue;
        const p = new THREE.Vector3(x * S, y * S, z * S);
        nodes.push(p);
        const dirs = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1], [1, -1, 0]];
        for (const d of dirs) {
          if (rand() > 0.4) continue;
          seg.push(p.x, p.y, p.z, p.x + d[0] * S, p.y + d[1] * S, p.z + d[2] * S);
        }
      }
  const latticeGeo = new THREE.BufferGeometry();
  latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  const lattice = new THREE.LineSegments(latticeGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  lattice.position.y = -2;
  scene.add(lattice);

  const nodeGeo = new THREE.BufferGeometry().setFromPoints(nodes);
  const nodePts = new THREE.Points(nodeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12 }));
  nodePts.position.y = -2;
  scene.add(nodePts);

  // falling snow
  const snowCount = 1400;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos.set([(Math.random() - 0.5) * 50, Math.random() * 30 - 5, (Math.random() - 0.5) * 50], i * 3);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.8, depthWrite: false }));
  scene.add(snow);

  // ---------- camera path driven by scroll ----------
  // [orbit angle, height, distance, lookY]
  const KEYS = [
    [0.95, 9, 19, 1.2],    // intro: high 3/4 view onto the doorway
    [-0.35, 3, 11, 1.6],    // create: close, low
    [-1.6, 12, 22, 1],      // archive: high wide
    [-2.8, 5, 26, 1],       // samples: far side
  ];
  let scroll = 0;
  let scrollSmooth = 0;
  const mouse = new THREE.Vector2();
  const mouseSmooth = new THREE.Vector2();
  window.addEventListener('pointermove', (e) => {
    mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  });

  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    scroll = max > 0 ? scrollY / max : 0;
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  let distScale = 1;
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // on wide screens push the sculpture left so the RTL text on the right stays clear
    if (camera.aspect > 1.2) camera.setViewOffset(innerWidth, innerHeight, innerWidth * 0.2, 0, innerWidth, innerHeight);
    else camera.clearViewOffset();
    distScale = Math.max(1, 1.25 / camera.aspect);
    camera.updateProjectionMatrix();
    onScroll();
  }
  window.addEventListener('resize', resize);
  resize();

  let busy = 0;
  let busyTarget = 0;
  let introStart = null;
  let introP = 0;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  const look = new THREE.Vector3();

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    scrollSmooth += (scroll - scrollSmooth) * (reduceMotion ? 1 : 0.06);
    mouseSmooth.lerp(mouse, 0.05);
    busy += (busyTarget - busy) * 0.06;

    // interpolate camera keyframes
    const f = scrollSmooth * (KEYS.length - 1);
    const i = Math.min(Math.floor(f), KEYS.length - 2);
    const k = smooth(f - i);
    const [a, h, d, ly] = KEYS[i].map((v, j) => v + (KEYS[i + 1][j] - v) * k);
    const ang = a + mouseSmooth.x * 0.12 + (reduceMotion ? 0 : t * 0.02);
    // intro fly-in: from high & far, spiralling down after "enter"
    if (introStart !== null) introP = Math.min(1, (t - introStart) / 3.2);
    const e = 1 - Math.pow(1 - introP, 3);
    const dd = d * distScale * (1 + (1 - e) * 1.6);
    const angI = ang + (1 - e) * 1.4;
    camera.position.set(Math.sin(angI) * dd, (h + (1 - e) * 16) * distScale - mouseSmooth.y * 0.8, Math.cos(angI) * dd);
    lattice.material.opacity = 0.15 + 0.4 * e;
    look.set(0, ly, 0);
    camera.lookAt(look);

    // igloo glows from inside while an image renders
    ice.emissiveIntensity = busy * (0.45 + Math.sin(t * 5) * 0.2);
    edgeMat.opacity = 0.85 + busy * 0.15;

    lattice.rotation.y = t * 0.01;
    nodePts.rotation.y = lattice.rotation.y;

    if (!reduceMotion) {
      const p = snowGeo.attributes.position;
      for (let s = 0; s < snowCount; s++) {
        let y = p.getY(s) - dt * (0.4 + (s % 7) * 0.08);
        if (y < -5) y = 25;
        p.setY(s, y);
        p.setX(s, p.getX(s) + Math.sin(t + s) * dt * 0.1);
      }
      p.needsUpdate = true;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  tick();

  return {
    setBusy(v) { busyTarget = v ? 1 : 0; },
    intro() {
      if (reduceMotion) introP = 1;
      else introStart = clock.elapsedTime;
    },
  };
}

function smooth(x) { return x * x * (3 - 2 * x); }
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
