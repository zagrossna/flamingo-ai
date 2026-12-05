import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Frozen-lab scene: a crystal flamingo on an ice plate, wrapped in a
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

  // ---------- crystal flamingo ----------
  const flamingo = new THREE.Group();
  const ice = new THREE.MeshPhysicalMaterial({
    color: 0xff9cc4,
    roughness: 0.15,
    metalness: 0,
    transmission: 0.65,
    thickness: 1.2,
    ior: 1.31,
    flatShading: true,
    emissive: 0xff4f93,
    emissiveIntensity: 0,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });

  function crystal(geo, pos, rot, scale) {
    const m = new THREE.Mesh(geo, ice);
    if (pos) m.position.copy(pos);
    if (rot) m.rotation.set(rot.x, rot.y, rot.z);
    if (scale) m.scale.copy(scale);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), edgeMat));
    flamingo.add(m);
    return m;
  }

  // body
  crystal(new THREE.IcosahedronGeometry(1, 1), new THREE.Vector3(0, 2.6, 0), new THREE.Euler(0, 0, -0.25), new THREE.Vector3(1.5, 0.95, 0.95));
  // tail feathers
  crystal(new THREE.ConeGeometry(0.5, 1.3, 5), new THREE.Vector3(-1.75, 2.85, 0), new THREE.Euler(0, 0, 1.9));
  // wing
  crystal(new THREE.IcosahedronGeometry(0.8, 0), new THREE.Vector3(-0.2, 2.75, 0.55), new THREE.Euler(0.2, 0, -0.3), new THREE.Vector3(1.4, 0.5, 0.35));
  // S-curved neck
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.1, 3.0, 0),
    new THREE.Vector3(1.6, 3.9, 0),
    new THREE.Vector3(1.1, 4.8, 0),
    new THREE.Vector3(1.0, 5.7, 0),
    new THREE.Vector3(1.5, 6.3, 0),
  ]);
  crystal(new THREE.TubeGeometry(neckCurve, 24, 0.2, 6, false));
  // head + beak
  crystal(new THREE.IcosahedronGeometry(0.38, 0), new THREE.Vector3(1.6, 6.35, 0));
  const beak = crystal(new THREE.ConeGeometry(0.16, 0.7, 5), new THREE.Vector3(2.05, 6.15, 0), new THREE.Euler(0, 0, 2.3));
  beak.material = beak.material.clone();
  beak.material.color.set(0x2a2f36);
  beak.material.transmission = 0.3;
  // legs: one straight, one tucked
  crystal(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 5), new THREE.Vector3(0.15, 1.0, 0.15));
  crystal(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 5), new THREE.Vector3(0.3, 1.75, -0.15), new THREE.Euler(0, 0, 1.0));
  crystal(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 5), new THREE.Vector3(0.55, 1.55, -0.15), new THREE.Euler(0, 0, -0.6));
  flamingo.position.set(0, 0, 0);
  scene.add(flamingo);

  // ice plate
  const plateGeo = new THREE.CylinderGeometry(2.3, 2.6, 0.35, 9);
  const plate = new THREE.Mesh(plateGeo, new THREE.MeshStandardMaterial({ color: 0xf4f8fb, roughness: 0.55, flatShading: true }));
  plate.position.y = -0.17;
  plate.add(new THREE.LineSegments(new THREE.EdgesGeometry(plateGeo), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })));
  scene.add(plate);

  // low wall of ice bricks around the plate (staggered courses, like a frozen nest)
  const brickGeo = new THREE.BoxGeometry(0.95, 0.42, 0.55);
  const brickMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f7fb, roughness: 0.35, transmission: 0.25, thickness: 0.6, flatShading: true,
  });
  const COURSES = 3;
  const PER = 20;
  const bricks = new THREE.InstancedMesh(brickGeo, brickMat, COURSES * PER);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  let bi = 0;
  for (let c = 0; c < COURSES; c++) {
    const R = 3.05 - c * 0.12;
    for (let k = 0; k < PER; k++) {
      // leave a doorway gap facing the camera's start angle
      const a = ((k + (c % 2) * 0.5) / PER) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - 0.75), Math.cos(a - 0.75))) < 0.35) continue;
      pos.set(Math.sin(a) * R, 0.22 + c * 0.44, Math.cos(a) * R);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
      sc.set(1 - c * 0.08, 1, 1);
      bricks.setMatrixAt(bi++, m4.compose(pos, q, sc));
    }
  }
  bricks.count = bi;
  scene.add(bricks);

  // snow dust ring around the plate
  const dustCount = 2500;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.pow(Math.random(), 2) * 5;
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
    [0.75, 7.5, 17, 2.8],   // intro: hero 3/4 view
    [-0.35, 3.5, 12, 3.6],  // create: close, low
    [-1.6, 12, 22, 2],      // archive: high wide
    [-2.8, 5, 26, 2],       // samples: far side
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

    // flamingo idle + busy pulse
    const spin = reduceMotion ? 0 : 0.15 + busy * 1.6;
    flamingo.rotation.y += dt * spin;
    flamingo.position.y = Math.sin(t * 1.2) * 0.08 + busy * 0.4;
    ice.emissiveIntensity = busy * (0.35 + Math.sin(t * 6) * 0.15);
    edgeMat.opacity = 0.55 + busy * 0.4;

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
