import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RGBShiftShader } from 'three/examples/jsm/shaders/RGBShiftShader.js';

// Five scroll-driven stages, one per page section:
//   0 intro   – snowy mountains, an ice-brick igloo that opens up as you scroll
//   1 create  – quartz crystals; the big one opens the generator
//   2 archive – quartz crystals; the big one opens your saved images
//   3 history – a tunnel of ice rings toward a glowing core (passage only)
//   4 gallery – a stepped pedestal with 3D social icons
// Neighbouring stages dissolve into each other through an icy noise front.
const SECTION_IDS = ['intro', 'create', 'archive', 'history', 'gallery'];
const TAU = Math.PI * 2;

export function initScene(canvas) {
  const FOG = new THREE.Color(0xb3b9c2);

  // phones and small machines start lighter; the frame-time watchdog in tick() lowers it further if needed
  const LOW = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || Math.min(screen.width, screen.height) < 700;
  const MAX_PR = LOW ? 1.25 : 1.75;
  let pixelRatio = Math.min(devicePixelRatio, MAX_PR);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;

  const scene = new THREE.Scene();
  scene.background = FOG.clone();
  scene.fog = new THREE.FogExp2(FOG, 0.02);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x5f6874, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 1.25);
  sun.position.set(-30, 14, 18);
  scene.add(sun);

  const glowMats = []; // bright materials that feed the bloom
  const glow = (k) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(k), fog: false });
    m.userData.base = k;
    glowMats.push(m);
    return m;
  };

  const stages = SECTION_IDS.map(() => new THREE.Group());
  stages.forEach((g) => scene.add(g));

  // procedural, tileable surface detail (no image files)
  const grainTex = noiseTexture(256, 16, 5, 3, 1.6); // fine grain: snow, stone
  const blotchTex = noiseTexture(256, 4, 4, 9, 1.3); // large soft variation: frost
  const mistTex = puffTexture();
  // soft gradient + vignette backdrop for the floating stages
  const backdrop = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 0, 0, 256);
    lg.addColorStop(0, '#c6ccd4'); lg.addColorStop(0.55, '#b3b9c2'); lg.addColorStop(1, '#9ea5b0');
    g.fillStyle = lg;
    g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  // ---------- labels (DOM overlay) ----------
  const labelsRoot = document.getElementById('labels');
  const poly = labelsRoot.querySelector('polyline');
  const mkLabel = (html, cls = '', key = '') => {
    const el = document.createElement('div');
    el.className = 'lbl ' + cls;
    el.innerHTML = html;
    if (key) el.dataset.i18nHtml = key; // translated by main.js
    labelsRoot.appendChild(el);
    return el;
  };
  const pv = new THREE.Vector3();
  function place(el, world, alpha, cam) {
    pv.copy(world).project(cam);
    const x = (pv.x * 0.5 + 0.5) * innerWidth;
    const y = (-pv.y * 0.5 + 0.5) * innerHeight;
    el.style.opacity = pv.z < 1 && alpha > 0.01 ? alpha : 0;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    return [x, y];
  }

  // =========================================================
  // STAGE 0 — mountains + igloo
  // =========================================================
  const S0 = stages[0];
  const heightAt = (x, z) => {
    const d = Math.hypot(x, z);
    let h = (fbm(x * 0.045 + 10, z * 0.045) - 0.5) * 5 * smoothstep(7, 26, d);
    h += ridge(x * 0.016 + 3, z * 0.016) * 34 * smoothstep(20, 75, d);
    h += (fbm(x * 0.45, z * 0.45, 3) - 0.5) * 0.35;
    h += Math.pow(Math.max(0, 1 - d / 9), 2) * 0.7;
    h -= 0.7 * smoothstep(6, 14, d) * (1 - smoothstep(14, 30, d));
    return h;
  };
  const tGeo = new THREE.PlaneGeometry(340, 340, LOW ? 170 : 300, LOW ? 170 : 300);
  tGeo.rotateX(-Math.PI / 2);
  const tp = tGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i);
    // extra lumpy relief so close ground reads as wind-packed snow over rock
    const lump = (ridge(x * 0.11 + 7, z * 0.11, 3) - 0.35) * 1.3 * smoothstep(5, 12, Math.hypot(x, z));
    tp.setY(i, heightAt(x, z) + lump);
  }
  tGeo.computeVertexNormals();
  {
    const nrm = tGeo.attributes.normal;
    const col = new Float32Array(tp.count * 3);
    const rock = new THREE.Color(0x5d6570), snowC = new THREE.Color(0xc9ced5), c = new THREE.Color();
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), z = tp.getZ(i);
      const flat = smoothstep(0.86, 0.995, nrm.getY(i)); // snow settles on flat ground, rock shows on slopes
      const n = fbm(x * 0.35 + 4, z * 0.35, 4);
      const patch = smoothstep(0.42, 0.62, fbm(x * 0.06 + 11, z * 0.06, 3)); // larger bare patches
      c.copy(rock).lerp(snowC, clamp(flat * 0.9 + (n - 0.5) * 0.9 - (1 - patch) * 0.35, 0, 1));
      col.set([c.r, c.g, c.b], i * 3);
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const gTex = grainTex.clone();
  gTex.repeat.set(90, 90);
  gTex.needsUpdate = true;
  S0.add(new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, bumpMap: gTex, bumpScale: 2.2 })));

  // low drifting mist
  const mists = [];
  {
    const rm = mulberry32(5);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: 0xf2f5f8, transparent: true, opacity: 0.35 + rm() * 0.25, depthWrite: false }));
      const a = rm() * TAU, d = 9 + rm() * 26;
      m.position.set(Math.sin(a) * d, heightAt(Math.sin(a) * d, Math.cos(a) * d) + 0.6 + rm() * 2.2, Math.cos(a) * d);
      m.scale.set(16 + rm() * 18, 5 + rm() * 4, 1);
      m.userData.v = 0.25 + rm() * 0.4;
      mists.push(m);
      S0.add(m);
    }
  }

  const GY = heightAt(0, 0) - 0.08;
  const igloo = new THREE.Group();
  igloo.position.y = GY;
  S0.add(igloo);

  const DOOR = 0.75;
  const bricks = [];
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const Y = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const R = 2.7; // footprint radius
  const WALL = 2, WALL_H = 0.62; // straight courses under the dome
  const RV = 2.25; // dome height above the wall
  const ROWS = 8;
  const GAP = 0.1; // seams wide enough for the inner light to leak through
  const rnd = mulberry32(3);
  for (let r = 0; r < ROWS; r++) {
    let ringR, y, phi, rowH;
    if (r < WALL) {
      ringR = R; y = (r + 0.5) * WALL_H; phi = 0; rowH = WALL_H;
    } else {
      const k = (r - WALL + 0.5) / (ROWS - WALL);
      phi = k * (Math.PI / 2) * 0.9;
      ringR = R * Math.cos(phi);
      y = WALL * WALL_H + RV * Math.sin(phi);
      rowH = ((Math.PI / 2) * (R + RV) * 0.5) / (ROWS - WALL);
    }
    const count = Math.max(5, Math.round((TAU * ringR) / 1.05));
    const len = (TAU * ringR) / count;
    for (let k = 0; k < count; k++) {
      const a = ((k + (r % 2) * 0.5) / count) * TAU;
      if (y < 1.3 && angDiff(a, DOOR) < 0.38) continue;
      const q = new THREE.Quaternion().setFromAxisAngle(Y, a).multiply(new THREE.Quaternion().setFromAxisAngle(X, -phi));
      const p = new THREE.Vector3(Math.sin(a) * ringR, y, Math.cos(a) * ringR);
      bricks.push({ p, q, s: new THREE.Vector3(len - GAP, rowH - GAP, 0.46), a, row: r });
    }
  }
  bricks.push({ p: new THREE.Vector3(0, WALL * WALL_H + RV - 0.02, 0), q: new THREE.Quaternion(), s: new THREE.Vector3(0.8, 0.24, 0.8), a: 0, row: ROWS });
  for (let s = 0; s < 3; s++) {
    const dist = R * 0.8 + s * 0.5;
    const segs = 5;
    for (let k = 0; k < segs; k++) {
      const t = ((k + 0.5) / segs) * Math.PI;
      const lx = Math.cos(t) * 0.95;
      const p = new THREE.Vector3(Math.sin(DOOR) * dist + Math.cos(DOOR) * lx, Math.sin(t) * 0.95, Math.cos(DOOR) * dist - Math.sin(DOOR) * lx);
      const q = new THREE.Quaternion().setFromAxisAngle(Y, DOOR).multiply(new THREE.Quaternion().setFromAxisAngle(Z, t - Math.PI / 2));
      bricks.push({ p, q, s: new THREE.Vector3(0.46, 0.52 - GAP * 0.5, 0.46), a: DOOR, row: -1 });
    }
  }
  const center = new THREE.Vector3(0, 0.6, 0);
  bricks.forEach((b) => {
    b.dir = b.p.clone().sub(center).normalize();
    b.r1 = rnd(); b.r2 = rnd(); b.r3 = rnd();
    b.cur = b.p.clone();
    b.o = 0; // this brick's own (lagging) share of the opening
    b.ov = 0;
    // idle breathing: every brick slides in and out on its own rhythm
    b.amp = 0.035 + b.r1 * 0.075;
    b.freq = 0.45 + b.r2 * 0.75;
    b.phase = b.r3 * TAU;
    // the opening is concentrated on the door side and the crown, like a lid being lifted
    const side = smoothstep(1.9, 0.3, angDiff(b.a, DOOR + 0.35));
    const crown = b.row >= ROWS - 2 ? 0.8 : 0;
    b.w = clamp(0.12 + Math.max(side, crown) * 0.95, 0, 1);
  });
  const bTex = grainTex.clone();
  bTex.repeat.set(1.5, 1.5);
  bTex.needsUpdate = true;
  const brickMesh = new THREE.InstancedMesh(
    new RoundedBoxGeometry(1, 1, 1, 3, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x939ca6, roughness: 0.92, bumpMap: bTex, bumpScale: 3 }),
    bricks.length
  );
  const white = new THREE.Color(1, 1, 1);
  bricks.forEach((_, i) => brickMesh.setColorAt(i, white));
  igloo.add(brickMesh);
  // inner light that leaks through the seams (shaped like the wall + dome)
  const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(R - 0.3, 48, 24, 0, TAU, 0, Math.PI / 2), glow(2.2));
  innerGlow.scale.y = (WALL * WALL_H + RV - 0.25) / (R - 0.3);
  innerGlow.material.side = THREE.DoubleSide;
  igloo.add(innerGlow);
  const tunnelGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.6, 24, 1, true), glow(2.2));
  tunnelGlow.material.side = THREE.DoubleSide;
  tunnelGlow.position.set(Math.sin(DOOR) * (R * 0.95), 0, Math.cos(DOOR) * (R * 0.95));
  tunnelGlow.lookAt(new THREE.Vector3(Math.sin(DOOR) * 10, 0, Math.cos(DOOR) * 10));
  tunnelGlow.rotateX(Math.PI / 2);
  igloo.add(tunnelGlow);
  const iglooLight = new THREE.PointLight(0xdcecff, 3, 14, 2);
  iglooLight.position.set(Math.sin(DOOR) * 3.6, 0.6, Math.cos(DOOR) * 3.6);
  igloo.add(iglooLight);

  // numbered brick labels joined by a polyline
  const labelBricks = bricks
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => b.row >= 2 && b.row <= 5 && angDiff(b.a, DOOR + 0.45) < 0.75)
    .filter((_, k, arr) => k % Math.max(1, Math.floor(arr.length / 4)) === 0)
    .slice(0, 4);
  const brickLabels = labelBricks.map(() => mkLabel('<i></i><span>00</span>', 'brick'));
  let labelTick = 0;

  // =========================================================
  // STAGES 1 + 2 — quartz crystals (generator, then archive)
  // =========================================================
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.42, roughnessMap: blotchTex, bumpMap: grainTex, bumpScale: 4,
    metalness: 0, transmission: 1, thickness: 1.4, ior: 1.4, dispersion: 4,
    attenuationColor: 0x9fc4ea, attenuationDistance: 3.2, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.04,
    iridescence: 0.55, iridescenceIOR: 1.35, flatShading: true, emissive: 0xcfe6ff, emissiveIntensity: 0.06, envMapIntensity: 2.4,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color().setScalar(1.4), transparent: true, opacity: 0.5 });

  function makeCrystal({ pos, size, seed, stage, shards = 0, sign = null }) {
    const g = new THREE.Group(); // position + tilt
    const body = new THREE.Group(); // spins
    g.add(body);
    const mat = sign ? crystalMat.clone() : crystalMat;
    const addQuartz = (h, r, p, q, sd) => {
      const geo = quartzGeo(h, r, sd);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(p);
      m.quaternion.copy(q);
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), edgeMat));
      body.add(m);
    };
    addQuartz(size * 2.1, size * 0.62, new THREE.Vector3(), new THREE.Quaternion(), seed);
    const rr = mulberry32(seed * 7 + 1);
    for (let k = 0; k < shards; k++) {
      // smaller points growing out of the base, leaning outward
      const a = (k / shards) * TAU + rr() * 0.7;
      const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const axis = new THREE.Vector3(d.z, 0, -d.x).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(axis, 0.55 + rr() * 0.45);
      const hh = size * (0.7 + rr() * 0.55);
      const p = d.clone().multiplyScalar(size * 0.42).add(new THREE.Vector3(0, -size * 0.55 + hh * 0.3, 0));
      addQuartz(hh, size * (0.17 + rr() * 0.08), p, q, seed * 13 + k);
    }
    if (sign) {
      const s = makeSign(sign, size * 1.05);
      g.add(s);
      g.userData.sign = s;
    }
    g.position.set(...pos);
    Object.assign(g.userData, { base: g.position.clone(), stage, mat, body, size });
    stages[stage].add(g);
    return g;
  }
  const crystals = [
    makeCrystal({ pos: [0, 0, 0], size: 1.7, seed: 1, stage: 1, shards: 5, sign: 'ai' }),
    makeCrystal({ pos: [-4.8, 1.8, -3], size: 0.7, seed: 7, stage: 1, shards: 2 }),
    makeCrystal({ pos: [4.6, -1.6, -2], size: 0.55, seed: 13, stage: 1 }),
    makeCrystal({ pos: [0, 0, 0], size: 1.6, seed: 21, stage: 2, shards: 5, sign: 'archive' }),
    makeCrystal({ pos: [4.6, 2.0, -3.5], size: 0.65, seed: 31, stage: 2, shards: 2 }),
    makeCrystal({ pos: [-4.4, -1.8, -2.5], size: 0.55, seed: 37, stage: 2 }),
  ];
  const CLICKABLE = { 0: 'create', 3: 'archive' };
  [1, 2].forEach((k) => {
    const l = new THREE.PointLight(0xffffff, 40, 30, 2);
    l.position.set(3, 4, 5);
    const l2 = new THREE.PointLight(0xbfdcff, 25, 30, 2);
    l2.position.set(-4, -2, 3);
    stages[k].add(l, l2);
  });
  // a cool light that follows the cursor, so the crystal facets catch it as you move
  const cursorLights = [1, 2].map((k) => {
    const l = new THREE.PointLight(0xdcecff, 0, 14, 2);
    stages[k].add(l);
    return l;
  });
  const cursorPt = new THREE.Vector3();
  const crystalLabels = [
    mkLabel('GENERATOR_01<br>PROMPT → IMAGE', 'tag tl', 'lblGen'),
    mkLabel('TEMP&nbsp;&nbsp;&nbsp;-12.4<br>SEED&nbsp;&nbsp;&nbsp;RANDOM', 'tag tr'),
    mkLabel('▸ CLICK TO CREATE', 'tag br', 'lblCreate'),
    mkLabel('ARCHIVE_02<br>YOUR IMAGES', 'tag tl', 'lblArchive'),
    mkLabel('SAVED&nbsp;&nbsp;LOCAL<br>FORMAT&nbsp;JPEG', 'tag tr'),
    mkLabel('▸ CLICK TO OPEN', 'tag br', 'lblOpen'),
  ];
  // [crystal index, offset from the crystal in world units]
  const crystalAnchors = [
    [0, new THREE.Vector3(-1.6, 2.3, 0)], [0, new THREE.Vector3(1.7, 1.6, 0)], [0, new THREE.Vector3(1.5, -2.0, 0)],
    [3, new THREE.Vector3(-1.6, 2.2, 0)], [3, new THREE.Vector3(1.7, 1.5, 0)], [3, new THREE.Vector3(1.5, -1.9, 0)],
  ];

  // =========================================================
  // STAGE 3 — ice-ring tunnel (the passage to the socials)
  // =========================================================
  const S3 = stages[3];
  const rTex = grainTex.clone();
  rTex.repeat.set(3, 0.6);
  rTex.needsUpdate = true;
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xb4bfcb, roughness: 0.55, metalness: 0.05, bumpMap: rTex, bumpScale: 3, emissive: 0xa9d0ff, emissiveIntensity: 0.05 });
  const RING_N = 18, RING_GAP = 4.6, SEGS = 8;
  const segGeo = new THREE.TorusGeometry(3.6, 0.3, 14, 24, TAU / SEGS - 0.07);
  const lineGeo = new THREE.TorusGeometry(3.2, 0.02, 6, 180);
  const lineMat = glow(1.7);
  const rings = [];
  for (let i = 0; i < RING_N; i++) {
    const g = new THREE.Group();
    g.position.z = -i * RING_GAP;
    g.rotation.z = i * 0.2; // a gentle twist down the tunnel
    g.userData.spin = (i % 2 ? 1 : -1) * 0.12;
    for (let k = 0; k < SEGS; k++) {
      const m = new THREE.Mesh(segGeo, ringMat);
      m.rotation.z = (k / SEGS) * TAU;
      g.add(m);
    }
    g.add(new THREE.Mesh(lineGeo, lineMat));
    rings.push(g);
    S3.add(g);
  }
  const coreZ = -(RING_N - 1) * RING_GAP - 10;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 16), glow(2.6));
  core.position.z = coreZ;
  S3.add(core);
  const halos = [];
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(1.3 + i * 0.6, 0.025, 8, 128), glow(1.8));
    h.position.z = coreZ;
    h.rotation.x = 0.35 * i;
    h.userData.spin = 0.2 + i * 0.12;
    halos.push(h);
    S3.add(h);
  }
  S3.add(cloud(1200, 2.2, 0xffffff, 0.05, new THREE.Vector3(0, 0, coreZ)));
  const coreLight = new THREE.PointLight(0xdcecff, 20, 40, 2);
  coreLight.position.z = coreZ + 4;
  S3.add(coreLight);

  // =========================================================
  // STAGE 4 — pedestal + 3D social icons
  // =========================================================
  const S4 = stages[4];
  const sTex = grainTex.clone();
  sTex.repeat.set(6, 6);
  sTex.needsUpdate = true;
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x7b8591, roughness: 0.6, metalness: 0.2, bumpMap: sTex, bumpScale: 2.5 });
  [[8, 0], [5.8, 0.4], [3.6, 0.8]].forEach(([r, y]) => {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.4, 96), stepMat);
    step.position.y = y + 0.2;
    S4.add(step);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.05, 0.035, 8, 160), glow(2.6));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y + 0.41;
    S4.add(rim);
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.14, 12, 128), glow(3));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 10;
  S4.add(halo);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.7, 3.5, 9, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 5.6;
  S4.add(beam);
  const iconMat = new THREE.MeshPhysicalMaterial({
    color: 0x56616d, roughness: 0.22, metalness: 0.65, clearcoat: 1, clearcoatRoughness: 0.06,
    iridescence: 0.4, emissive: 0x9fc8ff, emissiveIntensity: 0.0,
  });
  const iconEdge = new THREE.LineBasicMaterial({ color: new THREE.Color().setScalar(2.2), transparent: true, opacity: 0.8 });
  const ICON_Y = 3.1;
  const icons = ['instagram', 'facebook', 'x', 'youtube'].map((k) => {
    const geo = new THREE.ExtrudeGeometry(iconShapes(k), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.045, bevelSegments: 4, curveSegments: 40 });
    geo.center();
    const m = new THREE.Mesh(geo, iconMat);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), iconEdge));
    const g = new THREE.Group();
    g.add(m);
    g.position.y = ICON_Y;
    g.scale.setScalar(0.0001);
    g.userData = { s: 0, sv: 0, spin: 0 };
    S4.add(g);
    return g;
  });
  let activeIcon = 0;
  icons[0].userData.spin = TAU;
  const swirl = ringCloud(1400, 2.7, 0.45);
  swirl.position.y = ICON_Y;
  S4.add(swirl);

  // =========================================================
  // shared: falling snow that follows the camera
  // =========================================================
  // GPU-animated flakes in a box around the camera: three size tiers (fine dust,
  // flakes, a few big soft ones close to the lens), blown by wind and by scrolling.
  const SN = LOW ? 1100 : 2600;
  const snowPos = new Float32Array(SN * 3), snowSize = new Float32Array(SN), snowSeed = new Float32Array(SN);
  for (let i = 0; i < SN; i++) {
    snowPos.set([(Math.random() - 0.5) * 40, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 40], i * 3);
    const r = Math.random();
    snowSize[i] = r < 0.7 ? 0.03 + Math.random() * 0.025 : r < 0.96 ? 0.065 + Math.random() * 0.04 : 0.16 + Math.random() * 0.1;
    snowSeed[i] = Math.random();
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 1));
  const snowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uFall: { value: 0 }, uWind: { value: 0 }, uPx: { value: 1000 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aSeed;
      uniform float uTime, uFall, uWind, uPx, uOpacity;
      varying float vA;
      void main() {
        vec3 p = position;
        float s = aSeed * 6.2831;
        p.y = mod(p.y - uFall * (0.55 + aSeed * 0.8) + 12.0, 24.0) - 12.0;
        p.x = mod(p.x + uWind * (0.6 + aSeed * 0.8) + sin(uTime * (0.5 + aSeed) + s) * 0.45 + 20.0, 40.0) - 20.0;
        p.z = mod(p.z + cos(uTime * 0.4 + s * 3.0) * 0.4 + uWind * 0.15 + 20.0, 40.0) - 20.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        gl_PointSize = clamp(aSize * uPx / max(d, 0.4), 1.0, 90.0);
        // fade very close (out of focus) and far (into the fog) flakes; big ones stay faint
        vA = uOpacity * smoothstep(0.35, 1.6, d) * (1.0 - smoothstep(12.0, 20.0, d)) * (aSize > 0.14 ? 0.3 : 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.12, r);
        gl_FragColor = vec4(vec3(1.0), a * vA);
      }`,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);
  const SNOW_OPACITY = [1, 0.55, 0.55, 0.35, 0.7];
  let fall = 0, wind = 0;

  // =========================================================
  // rendering: one camera per stage; between stages both are drawn and
  // dissolved into each other through an icy noise front + forward zoom
  // =========================================================
  const cams = SECTION_IDS.map(() => new THREE.PerspectiveCamera(38, 1, 0.1, 500));
  function drawStage(k, target) {
    stages.forEach((s, i) => (s.visible = i === k));
    scene.background = k === 0 ? FOG : backdrop;
    scene.fog.density = k === 0 ? 0.0125 : 0.03;
    scene.environmentIntensity = k === 0 ? 0.25 : 1;
    snow.position.copy(cams[k].position);
    snowMat.uniforms.uOpacity.value = SNOW_OPACITY[k];
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cams[k]);
  }
  class StagePass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
      this.a = 0; this.b = 0; this.p = 0;
      this.rtA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      this.rtB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      this.mat = new THREE.ShaderMaterial({
        uniforms: { tA: { value: null }, tB: { value: null }, p: { value: 0 }, time: { value: 0 }, aspect: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform sampler2D tA, tB; uniform float p, time, aspect; varying vec2 vUv;
          float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 q){ vec2 i = floor(q), f = fract(q); vec2 u = f*f*(3.0-2.0*f);
            return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
          float fbm(vec2 q){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*n(q); q *= 2.03; a *= 0.5; } return s; }
          void main(){
            vec2 c = vUv - 0.5;
            vec2 ca = c * vec2(aspect, 1.0);
            float field = fbm(ca * 3.2 + vec2(time * 0.04, 0.0)) * 0.55 + length(ca) * 0.75;
            float th = mix(-0.1, 1.35, p);
            float w = 0.05;
            float mA = smoothstep(th - w, th + w, field);
            float edge = 1.0 - smoothstep(0.0, w * 1.6, abs(field - th));
            float zone = (1.0 - smoothstep(0.0, 0.3, abs(field - th))) * sin(p * 3.14159);
            // horizontal block smear + RGB split, strongest at the front
            float row = floor(vUv.y * 70.0);
            float jump = step(0.82, h(vec2(row, floor(time * 14.0))));
            vec2 sm = vec2((h(vec2(row * 1.7, floor(time * 9.0))) - 0.5) * 0.035 * zone * jump, 0.0);
            vec2 ab = vec2(0.002 + 0.006 * zone, 0.0);
            vec2 uvA = 0.5 + c * (1.0 - 0.22 * p) + c * edge * 0.04 + sm;
            vec2 uvB = 0.5 + c * (1.0 + 0.14 * (1.0 - p)) - c * edge * 0.04 + sm;
            float k = sin(p * 3.14159);
            vec3 A = vec3(texture2D(tA, uvA + ab * k).r, texture2D(tA, uvA).g, texture2D(tA, uvA - ab * k).b);
            vec3 B = vec3(texture2D(tB, uvB + ab * k).r, texture2D(tB, uvB).g, texture2D(tB, uvB - ab * k).b);
            vec3 col = mix(B, A, mA);
            col += edge * vec3(0.85, 0.92, 1.0) * 0.45 * k;
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      this.quad = new FullScreenQuad(this.mat);
    }
    setSize(w, h) {
      this.rtA.setSize(w, h);
      this.rtB.setSize(w, h);
      this.mat.uniforms.aspect.value = w / h;
    }
    render(r, writeBuffer, readBuffer) {
      const out = this.renderToScreen ? null : readBuffer;
      if (this.p <= 0.001 || this.p >= 0.999) return drawStage(this.p >= 0.999 ? this.b : this.a, out);
      drawStage(this.a, this.rtA);
      drawStage(this.b, this.rtB);
      this.mat.uniforms.tA.value = this.rtA.texture;
      this.mat.uniforms.tB.value = this.rtB.texture;
      this.mat.uniforms.p.value = this.p;
      r.setRenderTarget(out);
      this.quad.render(r);
    }
  }
  const stagePass = new StagePass();
  const composer = new EffectComposer(renderer);
  composer.addPass(stagePass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(LOW ? 256 : 512, LOW ? 256 : 512), 0.7, 0.5, 1.6);
  composer.addPass(bloom);
  const rgb = new ShaderPass(RGBShiftShader);
  rgb.uniforms.amount.value = 0;
  composer.addPass(rgb);
  composer.addPass(new OutputPass());

  // ---------- scroll bookkeeping ----------
  let metrics = [];
  function measure() {
    metrics = SECTION_IDS.map((id) => {
      const el = document.getElementById(id);
      return { top: el.offsetTop, h: el.offsetHeight };
    });
  }
  new ResizeObserver(measure).observe(document.querySelector('main'));

  const mouse = new THREE.Vector2();
  const mouseS = new THREE.Vector2();
  addEventListener('pointermove', (e) => mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1));

  // ---------- clicking: crystals (stages 1, 2) and the social icon (stage 4) ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hoverCrystal = null; // 'create' | 'archive' | 'social' | null
  let onCrystal = () => {};
  let onSocial = () => {};
  const overUI = (el) => el && el.closest && el.closest('button, a, input, textarea, .gen-panel, .card, #lightbox');
  function pick(e) {
    if (current < 1 || current === 3) return null;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, cams[current]);
    if (current === 4) return ray.intersectObject(icons[activeIcon], true).length ? 'social' : null;
    const own = crystals.filter((c, i) => c.userData.stage === current && CLICKABLE[i]);
    const hit = ray.intersectObjects(own, true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !crystals.includes(o)) o = o.parent;
    return o ? CLICKABLE[crystals.indexOf(o)] : null;
  }
  addEventListener('pointermove', (e) => {
    const h = overUI(e.target) ? null : pick(e);
    if (h !== hoverCrystal) {
      hoverCrystal = h;
      document.body.classList.toggle('crystal-hover', !!h);
    }
  });
  addEventListener('click', (e) => {
    const h = overUI(e.target) ? null : pick(e);
    if (!h) return;
    if (h === 'social') { icons[activeIcon].userData.sv += 6; onSocial(); return; }
    crystals.find((c, i) => CLICKABLE[i] === h).userData.kick = 1;
    onCrystal(h);
  });

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    cams.forEach((c) => {
      c.aspect = innerWidth / innerHeight;
      c.fov = c.aspect < 0.8 ? 55 : 38;
      c.updateProjectionMatrix();
    });
    snowMat.uniforms.uPx.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan(THREE.MathUtils.degToRad(cams[0].fov / 2)));
    measure();
  }
  addEventListener('resize', resize);
  resize();

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  let sy = scrollY, sv = 0; // spring-smoothed scroll position and its velocity
  const perf = { sum: 0, n: 0 };
  let onFrame = () => {};
  let vel = 0, speed = 0; // smoothed scroll speed in screens/second
  let t = 0, dt = 0, frame = 0, intro = 0;
  let busy = 0, busyT = 0;
  let introStart = null, introP = 0;
  let current = -1;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const camState = cams.map(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), last: -9 }));
  const m4 = new THREE.Matrix4();
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler();
  const cTmp = new THREE.Color();
  const ease = (x) => x * x * (3 - 2 * x);

  // ----- per-stage motion: each writes the stage camera's target into pos/look -----
  function updateIntro(local) {
    const open = smoothstep(0.08, 0.5, local) * (1 - smoothstep(0.7, 0.86, local)) + busy * 0.25;
    const dive = smoothstep(0.76, 1.05, local);
    bricks.forEach((b, i) => {
      // top rows react first, each brick on its own soft spring, so the
      // dome peels open in a wave instead of all at once
      const rowLag = clamp((ROWS - b.row) / ROWS, 0, 1);
      const target = clamp(open * (1.15 - rowLag * 0.3) * b.w + speed * 0.05 * b.r1, 0, 1.3);
      if (!reduce) {
        const k = 14 + b.r2 * 22;
        b.ov += ((target - b.o) * k - b.ov * 2 * Math.sqrt(k) * 0.72) * dt; // slightly under-damped: a tiny settle
        b.o += b.ov * dt;
      } else b.o = target;
      const o = b.o;
      const idle = reduce ? 0 : Math.sin(t * b.freq + b.phase) * b.amp * (1 + speed * 1.5);
      const lift = o * (0.12 + b.r1 * 0.55) + idle;
      b.cur.copy(b.p).addScaledVector(b.dir, lift);
      b.cur.y += o * (b.r2 * 0.25) + idle * 0.6;
      const wob = reduce ? 0 : Math.sin(t * b.freq * 0.7 + b.phase * 1.7) * 0.035;
      eTmp.set(o * (b.r1 - 0.5) * 0.45 + wob, o * (b.r2 - 0.5) * 0.45, o * (b.r3 - 0.5) * 0.45 - wob);
      qTmp.copy(b.q).multiply(new THREE.Quaternion().setFromEuler(eTmp));
      brickMesh.setMatrixAt(i, m4.compose(b.cur, qTmp, b.s));
      // some of the lifted bricks light up like clear ice catching the glow
      const lit = b.r3 > 0.72 ? smoothstep(0.3, 0.9, o) * (0.5 + b.r1 * 0.5) : 0;
      cTmp.setScalar(1 + lit * 0.9);
      cTmp.b += lit * 0.35;
      brickMesh.setColorAt(i, cTmp);
    });
    brickMesh.instanceMatrix.needsUpdate = true;
    brickMesh.instanceColor.needsUpdate = true;
    mists.forEach((m) => {
      m.position.x += dt * m.userData.v;
      if (m.position.x > 36) m.position.x = -36;
      m.material.rotation = Math.sin(t * 0.05 + m.userData.v * 9) * 0.1;
    });
    const k = (1.6 - open * 0.5 + busy * 1.5) * (1 - dive * 0.45);
    innerGlow.material.color.setScalar(k);
    tunnelGlow.material.color.setScalar(k);
    iglooLight.intensity = 2 + open * 3 + busy * 6;

    // the camera glides toward the glowing door; the transition carries it inside
    const ang = DOOR + 0.42 - local * 0.5 * (1 - dive);
    let dist = lerp(15, 10.5, smoothstep(0, 0.7, local));
    let h = lerp(3.4, 2.6, smoothstep(0, 0.7, local));
    dist = lerp(dist, 6.2, dive);
    h = lerp(h, 1.3, dive);
    dist *= 1 + (1 - intro) * 2.2;
    h += (1 - intro) * 22;
    const a2 = lerp(ang, DOOR, dive) + (1 - intro) * 0.9;
    pos.set(Math.sin(a2) * dist, GY + h, Math.cos(a2) * dist);
    look.set(0, GY + 1.3 - dive * 0.5, 0);
    return open;
  }

  function updateCrystals(stage, local) {
    crystals.forEach((c, i) => {
      const u = c.userData;
      if (u.stage !== stage) return;
      u.kick = (u.kick || 0) * Math.exp(-dt * 3);
      u.hover = (u.hover || 0) + ((hoverCrystal && hoverCrystal === CLICKABLE[i] ? 1 : 0) - (u.hover || 0)) * (1 - Math.exp(-dt * 8));
      u.spin = (u.spin || 0) + dt * (0.12 + (i % 3) * 0.05) * (1 + busy * 5 + speed * 3 + u.kick * 10);
      u.body.rotation.y = u.spin;
      // scrolling tips the crystals like objects floating in water
      u.tilt = (u.tilt || 0) + (vel * (0.35 - (i % 3) * 0.08) - (u.tilt || 0)) * (1 - Math.exp(-dt * 2.5));
      // each crystal turns a little toward the cursor; the clickable one more, more when hovered
      const turn = CLICKABLE[i] ? 0.32 + u.hover * 0.2 : 0.14;
      c.rotation.x = Math.sin(t * 0.3 + i) * 0.12 + u.tilt + mouseS.y * turn * 0.6;
      c.rotation.y = mouseS.x * turn;
      c.rotation.z = Math.sin(t * 0.23 + i * 3) * 0.06 - u.tilt * 0.4;
      // crystals stay in frame (the transition is what reveals them); scrolling only drifts them
      const rise = (0.5 - clamp(local, -0.25, 1.25)) * 1.8;
      c.position.y = u.base.y + rise * (1 + (i % 3) * 0.25) + Math.sin(t * 0.7 + i * 2) * 0.25 - u.tilt * (1.2 + (i % 3) * 0.6);
      c.position.x = u.base.x + Math.sin(t * 0.4 + i * 5) * 0.12;
      if (CLICKABLE[i]) {
        c.scale.setScalar(1 + u.hover * 0.06 + Math.sin(t * 9) * u.kick * 0.05);
        u.mat.emissiveIntensity = 0.06 + u.hover * 0.14 + u.kick * 0.5 + (i === 0 ? busy * (0.25 + Math.sin(t * 5) * 0.1) : 0);
        u.sign.material.opacity = 0.85 + u.hover * 0.15;
      }
    });
    // cursor light: on a plane between the camera and the crystal
    const cl = cursorLights[stage - 1];
    const cam = cams[stage];
    cursorPt.set(mouseS.x, -mouseS.y, 0.5).unproject(cam).sub(cam.position).normalize();
    cursorPt.multiplyScalar(cam.position.length() * 0.7).add(cam.position);
    cl.position.lerp(cursorPt, 1 - Math.exp(-dt * 6));
    cl.intensity += ((hoverCrystal ? 34 : 18) - cl.intensity) * (1 - Math.exp(-dt * 4));
    const ang = stage === 1 ? -0.25 + local * 0.6 : 0.3 - local * 0.6;
    const dist = lerp(10, 8.2, local);
    pos.set(Math.sin(ang) * dist, 0.4 + local * 0.8, Math.cos(ang) * dist);
    look.set(0, 0, 0);
  }

  function updateTunnel(local) {
    rings.forEach((r, i) => {
      r.rotation.z = i * 0.2 + t * r.userData.spin * (1 + busy * 3) + local * (i % 2 ? 0.6 : -0.6);
    });
    halos.forEach((h) => (h.rotation.z += dt * h.userData.spin));
    core.material.color.setScalar(2.6 + busy * 2 + Math.sin(t * 2) * 0.3);
    const e = ease(clamp(local, 0, 1)) * 0.85 + clamp(local, 0, 1) * 0.15;
    const z = lerp(12, coreZ + 9, e) + Math.min(0, local) * 10;
    pos.set(Math.sin(local * TAU) * 0.35, Math.cos(local * 4.0) * 0.2, z);
    look.set(0, 0, z - 14);
  }

  let iconYaw = 0;
  function updateSocial(local) {
    const ang = 0.4 + local * 0.9 + t * 0.03;
    iconYaw = ang;
    icons.forEach((g, i) => {
      const u = g.userData;
      const target = i === activeIcon ? 1 : 0;
      const K = 70;
      u.sv += ((target - u.s) * K - u.sv * 2 * Math.sqrt(K) * 0.5) * dt; // under-damped: a little bounce
      u.s += u.sv * dt;
      u.spin *= Math.exp(-dt * 3.2);
      const s = Math.max(u.s, 0.0001) * 1.15;
      g.scale.setScalar(s);
      g.visible = u.s > 0.002 || target === 1;
      g.rotation.y = iconYaw + Math.sin(t * 0.6) * 0.28 + u.spin + vel * 0.3;
      g.rotation.x = Math.sin(t * 0.45) * 0.08;
      g.position.y = ICON_Y + Math.sin(t * 1.1) * 0.12 + (1 - Math.min(1, u.s)) * -0.8;
    });
    iconMat.emissiveIntensity = hoverCrystal === 'social' ? 0.25 : 0;
    swirl.rotation.y += dt * (0.25 + speed * 1.5);
    pos.set(Math.sin(ang) * 11.5, 3.9 - local * 0.6, Math.cos(ang) * 11.5);
    look.set(0, 2.8, 0);
  }

  // ----- labels for the stage on screen -----
  function updateLabels(stage, open, alpha) {
    const cam = cams[stage];
    if (stage === 0) {
      if (t - labelTick > 0.12) {
        labelTick = t;
        brickLabels.forEach((el) => (el.querySelector('span').textContent = String(10 + Math.floor(Math.random() * 80))));
      }
      const la = smoothstep(0.15, 0.4, open) * alpha;
      const pts = labelBricks.map(({ b }, i) => place(brickLabels[i], igloo.localToWorld(pv.copy(b.cur)).clone(), la, cam));
      poly.setAttribute('points', la > 0.01 ? pts.map((p) => p.join(',')).join(' ') : '');
      poly.style.opacity = la;
    } else {
      poly.setAttribute('points', '');
      brickLabels.forEach((el) => (el.style.opacity = 0));
    }
    crystalLabels.forEach((el, i) => {
      const [ci, off] = crystalAnchors[i];
      if (crystals[ci].userData.stage !== stage) { el.style.opacity = 0; return; }
      place(el, pv.copy(crystals[ci].position).add(off).clone(), alpha, cam);
    });
  }

  function tick() {
    dt = Math.min(clock.getDelta(), 0.05);
    t = clock.elapsedTime;
    frame++;
    if (reduce) sy = scrollY;
    else {
      // critically damped spring: no overshoot, but it carries momentum
      const K = 110, D = 2 * Math.sqrt(K);
      sv += ((scrollY - sy) * K - sv * D) * dt;
      sy += sv * dt;
      if (Math.abs(scrollY - sy) > innerHeight * 3) { sy = scrollY; sv = 0; } // jumps via nav links
    }
    vel += (clamp(sv / innerHeight, -4, 4) - vel) * (1 - Math.exp(-dt * 6));
    speed = Math.abs(vel);
    mouseS.lerp(mouse, 1 - Math.exp(-dt * 3));
    busy += (busyT - busy) * 0.06;
    if (introStart !== null) introP = Math.min(1, (t - introStart) / 3.4);
    intro = 1 - Math.pow(1 - introP, 3);

    // the stage on screen, plus the transition between two stages near a boundary
    const ih = innerHeight;
    const mid = sy + ih / 2;
    let stage = 0;
    metrics.forEach((m, i) => { if (m.top <= mid) stage = i; });
    let a = stage, b = stage, p = 0;
    const Zh = ih * 0.5;
    for (let i = 1; i < metrics.length; i++) {
      const x = (mid - (metrics[i].top - Zh)) / (2 * Zh);
      if (x > 0 && x < 1) { a = i - 1; b = i; p = ease(x); }
    }
    const localOf = (k) => {
      const m = metrics[k] || { top: 0, h: ih };
      return clamp((sy - m.top) / Math.max(ih * 0.5, m.h - ih), -0.25, 1.25);
    };

    if (stage !== current) {
      current = stage;
      document.body.dataset.stage = stage;
    }

    let open = 0;
    const active = a === b ? [a] : [a, b];
    active.forEach((k) => {
      const local = localOf(k);
      if (k === 0) open = updateIntro(local);
      else if (k === 1 || k === 2) updateCrystals(k, local);
      else if (k === 3) updateTunnel(local);
      else updateSocial(local);
      pos.x += mouseS.x * 0.5;
      pos.y += -mouseS.y * 0.35;
      // each stage camera follows its target with a little weight
      const st = camState[k];
      if (frame - st.last > 2 || reduce) { st.pos.copy(pos); st.look.copy(look); }
      else {
        const f = 1 - Math.exp(-dt * 5);
        st.pos.lerp(pos, f);
        st.look.lerp(look, f);
      }
      st.last = frame;
      const cam = cams[k];
      cam.position.copy(st.pos);
      cam.lookAt(st.look);
      cam.rotateZ(clamp(-vel * 0.025, -0.05, 0.05)); // a hint of bank while moving
      cam.updateMatrixWorld();
      // signs inside the crystals always face the viewer
      crystals.forEach((c) => {
        const s = c.userData.sign;
        if (s && c.userData.stage === k) s.quaternion.copy(c.quaternion).invert().multiply(cam.quaternion);
      });
    });

    stagePass.a = a;
    stagePass.b = b;
    stagePass.p = p;
    stagePass.mat.uniforms.time.value = t;
    rgb.uniforms.amount.value = Math.sin(p * Math.PI) * 0.0035;
    rgb.uniforms.angle.value = t * 3;
    updateLabels(stage, open, 1 - Math.sin(p * Math.PI));

    // snow: steady fall plus gusts; scrolling down sends it rushing up past the lens
    if (!reduce) {
      fall += dt * (0.55 + Math.sin(t * 0.21) * 0.12) - vel * dt * 2.2;
      wind += dt * (0.35 + Math.max(0, Math.sin(t * 0.13)) * 0.6 + speed * 1.8);
    }
    snowMat.uniforms.uTime.value = t;
    snowMat.uniforms.uFall.value = fall;
    snowMat.uniforms.uWind.value = wind;

    // frame-time watchdog: if frames are slow for a few seconds, render fewer pixels
    if (frame > 120 && pixelRatio > 1 && !document.hidden && dt < 0.05) {
      perf.sum += dt; perf.n++;
      if (perf.n >= 150) {
        if (perf.sum / perf.n > 1 / 40) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); }
        perf.sum = 0; perf.n = 0;
      }
    }
    onFrame(speed, current, p, hoverCrystal);

    glowMats.forEach((mat) => {
      if (mat === innerGlow.material || mat === tunnelGlow.material || mat === core.material) return;
      mat.color.setScalar(mat.userData.base * (1 + busy * 0.8));
    });

    composer.render();
    requestAnimationFrame(tick);
  }
  tick();

  return {
    setBusy(v) { busyT = v ? 1 : 0; },
    onCrystal(fn) { onCrystal = fn; },
    onSocial(fn) { onSocial = fn; },
    onFrame(fn) { onFrame = fn; },
    setSocial(i) {
      if (i === activeIcon) return;
      activeIcon = i;
      icons[i].userData.spin = TAU * (Math.random() < 0.5 ? 1 : -1);
    },
    intro() {
      if (reduce) introP = 1;
      else introStart = clock.elapsedTime;
    },
  };

  // ---------- builders ----------
  // a double-terminated hexagonal quartz point, slightly irregular
  function quartzGeo(h, r, seed) {
    const pts = [
      new THREE.Vector2(0, -h / 2),
      new THREE.Vector2(r, -h / 2 + r * 0.9),
      new THREE.Vector2(r * 1.03, h / 2 - r * 1.15),
      new THREE.Vector2(0, h / 2),
    ];
    const geo = new THREE.LatheGeometry(pts, 6).toNonIndexed();
    const p = geo.attributes.position;
    const rr = mulberry32(seed);
    const offs = new Map();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      if (!offs.has(key)) offs.set(key, new THREE.Vector3((rr() - 0.5) * r * 0.4, (rr() - 0.5) * r * 0.35, (rr() - 0.5) * r * 0.4));
      v.add(offs.get(key));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // a glowing glyph floating inside a crystal (drawn on top so it reads clearly)
  function makeSign(kind, size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const c = cv.getContext('2d');
    c.strokeStyle = c.fillStyle = '#ffffff';
    c.shadowColor = 'rgba(220,238,255,0.9)';
    c.shadowBlur = 26;
    c.lineWidth = 14;
    roundRect(c, 96, 96, 320, 320, 44);
    c.stroke();
    if (kind === 'ai') {
      c.font = '800 150px "JetBrains Mono", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('AI', 256, 268);
    } else {
      c.lineWidth = 11;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { roundRect(c, 156 + x * 108, 156 + y * 108, 92, 92, 14); c.stroke(); }
      c.beginPath();
      c.arc(203, 193, 12, 0, TAU);
      c.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0.85, fog: false });
    mat.color.setScalar(1.7);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    m.renderOrder = 20;
    return m;
  }

  // social icons as flat shapes, extruded into ice
  function iconShapes(kind) {
    const S = THREE.Shape, P = THREE.Path;
    const rrect = (o, x, y, w, h, r) => {
      o.moveTo(x + r, y);
      o.lineTo(x + w - r, y); o.quadraticCurveTo(x + w, y, x + w, y + r);
      o.lineTo(x + w, y + h - r); o.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      o.lineTo(x + r, y + h); o.quadraticCurveTo(x, y + h, x, y + h - r);
      o.lineTo(x, y + r); o.quadraticCurveTo(x, y, x + r, y);
      return o;
    };
    const ring = (cx, cy, ro, ri) => {
      const s = new S().absarc(cx, cy, ro, 0, TAU, false);
      s.holes.push(new P().absarc(cx, cy, ri, 0, TAU, true));
      return s;
    };
    const poly = (o, pts) => { o.moveTo(...pts[0]); pts.slice(1).forEach((q) => o.lineTo(...q)); o.closePath(); return o; };
    if (kind === 'instagram') {
      const frame = rrect(new S(), -1, -1, 2, 2, 0.55);
      frame.holes.push(rrect(new P(), -0.8, -0.8, 1.6, 1.6, 0.38));
      return [frame, ring(0, 0, 0.47, 0.3), new S().absarc(0.5, 0.5, 0.11, 0, TAU, false)];
    }
    if (kind === 'facebook') {
      const disk = new S().absarc(0, 0, 1, 0, TAU, false);
      const f = new P();
      f.moveTo(-0.13, -0.82); f.lineTo(0.17, -0.82); f.lineTo(0.17, 0.02); f.lineTo(0.4, 0.02); f.lineTo(0.43, 0.26);
      f.lineTo(0.17, 0.26); f.lineTo(0.17, 0.38); f.quadraticCurveTo(0.17, 0.5, 0.31, 0.5); f.lineTo(0.44, 0.5);
      f.lineTo(0.44, 0.74); f.lineTo(0.28, 0.74); f.quadraticCurveTo(-0.13, 0.74, -0.13, 0.36); f.lineTo(-0.13, 0.26);
      f.lineTo(-0.34, 0.26); f.lineTo(-0.34, 0.02); f.lineTo(-0.13, 0.02); f.closePath();
      disk.holes.push(f);
      return [disk];
    }
    if (kind === 'x') {
      const thick = poly(new S(), [[-0.95, 0.9], [-0.45, 0.9], [0.95, -0.9], [0.45, -0.9]]);
      thick.holes.push(poly(new P(), [[-0.66, 0.76], [-0.53, 0.76], [0.66, -0.76], [0.53, -0.76]]));
      return [
        thick,
        poly(new S(), [[0.78, 0.9], [0.92, 0.9], [0.26, 0.2], [0.12, 0.2]]),
        poly(new S(), [[-0.12, -0.2], [-0.26, -0.2], [-0.92, -0.9], [-0.78, -0.9]]),
      ];
    }
    // youtube
    const body = rrect(new S(), -1.2, -0.85, 2.4, 1.7, 0.45);
    body.holes.push(poly(new P(), [[-0.3, 0.42], [0.46, 0], [-0.3, -0.42]]));
    return [body];
  }

  function cloud(n, r, color, size, at) {
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(r * Math.cbrt(Math.random()));
      arr.set([d.x + at.x, d.y + at.y, d.z + at.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  }

  // a flat ring of drifting dust around the icon
  function ringCloud(n, r, spread) {
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const d = r + (Math.random() - 0.5) * spread * 2;
      arr.set([Math.cos(a) * d, (Math.random() - 0.5) * spread * 0.5, Math.sin(a) * d], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.04, transparent: true, opacity: 0.8, depthWrite: false }));
  }
}

// ---------- procedural textures ----------
// tileable value-noise fbm, as a greyscale canvas texture
function noiseTexture(size, cells, oct, seed, contrast) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const h = (x, y, p) => {
    x = ((x % p) + p) % p; y = ((y % p) + p) % p;
    const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const vn = (x, y, p) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi, p), b = h(xi + 1, yi, p), cc = h(xi, yi + 1, p), d = h(xi + 1, yi + 1, p);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0, amp = 0.5, per = cells;
      for (let o = 0; o < oct; o++) { sum += amp * vn((x / size) * per, (y / size) * per, per); per *= 2; amp *= 0.5; }
      const v = clamp((sum - 0.47) * contrast + 0.5, 0, 1) * 255;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// a soft, ragged puff for mist sprites
function puffTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x / size - 0.5, dy = y / size - 0.5;
      const r = Math.hypot(dx, dy * 1.2) * 2;
      const n = fbm(x * 0.06 + 3, y * 0.06, 4);
      const a = clamp((1 - r) * 1.4 - (1 - n) * 0.6, 0, 1);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a * a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- math helpers ----------
function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
function ridge(x, y, o = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * Math.pow(1 - Math.abs(noise(x * f, y * f) * 2 - 1), 2); f *= 2; a *= 0.5; } return s; }
function noise3(x, y, z) { return (noise(x + z * 0.7, y - z * 1.3) + noise(y * 1.1 - x, z + x * 0.5)) / 2; }
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
