import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RGBShiftShader } from 'three/examples/jsm/shaders/RGBShiftShader.js';

// Four scroll-driven stages, one per page section:
//   0 intro   – snowy mountains, an ice-brick igloo that opens up as you scroll
//   1 create  – floating ice crystals (the generator)
//   2 history – a tunnel of rotating ice rings toward a glowing core
//   3 gallery – a stepped pedestal with a particle-cloud igloo
// Section boundaries are crossed with an RGB-split glitch + white flash.
const SECTION_IDS = ['intro', 'create', 'archive', 'history', 'gallery'];
const TAU = Math.PI * 2;

export function initScene(canvas) {
  const FOG = new THREE.Color(0xb3b9c2);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;

  const scene = new THREE.Scene();
  scene.background = FOG.clone();
  scene.fog = new THREE.FogExp2(FOG, 0.02);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x5f6874, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 1.25);
  sun.position.set(-30, 14, 18);
  scene.add(sun);

  // ---------- post-processing ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.7, 0.5, 1.6);
  composer.addPass(bloom);
  const rgb = new ShaderPass(RGBShiftShader);
  rgb.uniforms.amount.value = 0;
  composer.addPass(rgb);
  composer.addPass(new OutputPass());

  const glowMats = []; // bright materials that feed the bloom
  const glow = (k) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(k), fog: false });
    m.userData.base = k;
    glowMats.push(m);
    return m;
  };

  const stages = SECTION_IDS.map(() => new THREE.Group());
  stages.forEach((g) => scene.add(g));

  // ---------- labels (DOM overlay) ----------
  const labelsRoot = document.getElementById('labels');
  const poly = labelsRoot.querySelector('polyline');
  const mkLabel = (html, cls = '') => {
    const el = document.createElement('div');
    el.className = 'lbl ' + cls;
    el.innerHTML = html;
    labelsRoot.appendChild(el);
    return el;
  };
  const pv = new THREE.Vector3();
  function place(el, world, alpha) {
    pv.copy(world).project(camera);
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
  const tGeo = new THREE.PlaneGeometry(340, 340, 220, 220);
  tGeo.rotateX(-Math.PI / 2);
  const tp = tGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setY(i, heightAt(tp.getX(i), tp.getZ(i)));
  tGeo.computeVertexNormals();
  S0.add(new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ color: 0xb4bac2, roughness: 1 })));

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
  const R = 2.7;
  const ROWS = 8;
  const rnd = mulberry32(3);
  for (let r = 0; r < ROWS; r++) {
    const phi = ((r + 0.5) / ROWS) * (Math.PI / 2) * 0.93;
    const ringR = R * Math.cos(phi);
    const y = R * Math.sin(phi);
    const rowH = ((Math.PI / 2) * R) / ROWS;
    const count = Math.max(5, Math.round((TAU * ringR) / 1.0));
    const len = (TAU * ringR) / count;
    for (let k = 0; k < count; k++) {
      const a = ((k + (r % 2) * 0.5) / count) * TAU;
      if (y < 1.3 && angDiff(a, DOOR) < 0.38) continue;
      const q = new THREE.Quaternion().setFromAxisAngle(Y, a).multiply(new THREE.Quaternion().setFromAxisAngle(X, -phi));
      const p = new THREE.Vector3(Math.sin(a) * ringR, y, Math.cos(a) * ringR);
      bricks.push({ p, q, s: new THREE.Vector3(len - 0.07, rowH - 0.07, 0.46), a, row: r });
    }
  }
  bricks.push({ p: new THREE.Vector3(0, R - 0.05, 0), q: new THREE.Quaternion(), s: new THREE.Vector3(0.75, 0.22, 0.75), a: 0, row: ROWS });
  for (let s = 0; s < 3; s++) {
    const dist = R * 0.8 + s * 0.5;
    const segs = 5;
    for (let k = 0; k < segs; k++) {
      const t = ((k + 0.5) / segs) * Math.PI;
      const lx = Math.cos(t) * 0.95;
      const p = new THREE.Vector3(Math.sin(DOOR) * dist + Math.cos(DOOR) * lx, Math.sin(t) * 0.95, Math.cos(DOOR) * dist - Math.sin(DOOR) * lx);
      const q = new THREE.Quaternion().setFromAxisAngle(Y, DOOR).multiply(new THREE.Quaternion().setFromAxisAngle(Z, t - Math.PI / 2));
      bricks.push({ p, q, s: new THREE.Vector3(0.46, 0.5, 0.46), a: DOOR, row: -1 });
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
  });
  const brickMesh = new THREE.InstancedMesh(
    new RoundedBoxGeometry(1, 1, 1, 2, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x6f7984, roughness: 0.95 }),
    bricks.length
  );
  igloo.add(brickMesh);
  // inner light that leaks through the seams
  const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(R - 0.3, 48, 24, 0, TAU, 0, Math.PI / 2), glow(2.2));
  innerGlow.material.side = THREE.DoubleSide; // diving through the door ends in a white-out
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
  // STAGE 1 — floating crystals
  // =========================================================
  const S1 = stages[1];
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f7fb, roughness: 0.22, transmission: 1, thickness: 1.6, ior: 1.31, attenuationColor: 0x9fbad3, attenuationDistance: 2.2, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.15,
    iridescence: 0.35, iridescenceIOR: 1.3, emissive: 0xcfe6ff, emissiveIntensity: 0,
  });
  const crystals = [
    { pos: [0, 0, 0], scale: [1.5, 2.1, 1.3], seed: 1 },
    { pos: [-4.8, 1.8, -3], scale: [0.7, 0.95, 0.6], seed: 7 },
    { pos: [4.6, -1.6, -2], scale: [0.55, 0.8, 0.5], seed: 13 },
    // stage 2: the archive stone, the next stop below the generator
    { pos: [0, 0, 0], scale: [1.45, 1.9, 1.25], seed: 21, stage: 2 },
    { pos: [4.6, 2.0, -3.5], scale: [0.6, 0.85, 0.55], seed: 31, stage: 2 },
    { pos: [-4.4, -1.8, -2.5], scale: [0.5, 0.7, 0.45], seed: 37, stage: 2 },
  ].map(({ pos, scale, seed, stage = 1 }, i) => {
    const m = new THREE.Mesh(crystalGeo(seed), i === 3 ? crystalMat.clone() : crystalMat);
    m.userData.size = new THREE.Vector3(...scale);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.userData.base = m.position.clone();
    m.userData.stage = stage;
    stages[stage].add(m);
    return m;
  });
  // signs frozen inside the two clickable crystals
  function frozenSign(draw, size, host) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#2b323b';
    roundRect(c, 30, 30, 196, 196, 34);
    c.fill();
    c.strokeStyle = c.fillStyle = '#e9f2fa';
    c.lineWidth = 10;
    roundRect(c, 52, 52, 152, 152, 22);
    c.stroke();
    draw(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), alphaTest: 0.5 }));
    m.material.map.colorSpace = THREE.SRGBColorSpace;
    host.add(m);
    m.scale.set(1 / host.scale.x, 1 / host.scale.y, 1);
  }
  frozenSign((c) => {
    c.font = 'bold 92px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('AI', 128, 134);
  }, 1.25, crystals[0]);
  frozenSign((c) => {
    // a 2x2 grid of little frames: "your pictures"
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) roundRect(c, 78 + x * 54, 78 + y * 54, 46, 46, 8), c.fill();
  }, 1.1, crystals[3]);
  const CLICKABLE = { 0: 'create', 3: 'archive' };
  const crystalLabels = [
    mkLabel('GENERATOR_01<br>PROMPT → IMAGE', 'tag tl'),
    mkLabel('TEMP&nbsp;&nbsp;&nbsp;-12.4<br>SEED&nbsp;&nbsp;&nbsp;RANDOM', 'tag tr'),
    mkLabel('▸ CLICK TO CREATE', 'tag br'),
    mkLabel('ARCHIVE_02<br>YOUR IMAGES', 'tag tl'),
    mkLabel('SAVED&nbsp;&nbsp;LOCAL<br>FORMAT&nbsp;JPEG', 'tag tr'),
    mkLabel('▸ CLICK TO OPEN', 'tag br'),
  ];
  // [crystal index, local anchor in world units]
  const crystalAnchors = [
    [0, new THREE.Vector3(-1.4, 1.9, 0)], [0, new THREE.Vector3(1.5, 1.4, 0)], [0, new THREE.Vector3(1.3, -1.7, 0)],
    [3, new THREE.Vector3(-1.4, 1.8, 0)], [3, new THREE.Vector3(1.5, 1.3, 0)], [3, new THREE.Vector3(1.3, -1.6, 0)],
  ];

  // =========================================================
  // STAGE 2 — ice-ring tunnel
  // =========================================================
  const S2 = stages[3];
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xa7b3bf, roughness: 0.5, metalness: 0.08, emissive: 0x9cc7ff, emissiveIntensity: 0.04 });
  const rings = [];
  const r2 = mulberry32(11);
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    g.position.z = -i * 5;
    g.rotation.z = r2() * TAU;
    g.userData.spin = (r2() - 0.5) * 0.5;
    const r = 3.4 + (i % 3) * 0.3;
    const pieces = 4 + (i % 4);
    for (let k = 0; k < pieces; k++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.42, 10, 28, TAU / pieces - 0.14), ringMat);
      m.rotation.z = (k / pieces) * TAU;
      g.add(m);
    }
    rings.push(g);
    S2.add(g);
  }
  const coreZ = -62;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 16), glow(4));
  core.position.z = coreZ;
  S2.add(core);
  for (let i = 0; i < 3; i++) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.7, 0.05, 8, 96), glow(2));
    halo.position.z = coreZ;
    halo.userData.spin = 0.2 + i * 0.15;
    halo.rotation.x = 0.3 * i;
    rings.push(halo);
    S2.add(halo);
  }
  S2.add(cloud(1800, 1.6, 0xffffff, 0.06, new THREE.Vector3(0, 0, coreZ)));
  const coreLight = new THREE.PointLight(0xdcecff, 30, 40, 2);
  coreLight.position.z = coreZ + 4;
  S2.add(coreLight);

  // =========================================================
  // STAGE 3 — pedestal + particle igloo
  // =========================================================
  const S3 = stages[4];
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x76808b, roughness: 0.5, metalness: 0.25 });
  [[8, 0], [5.8, 0.4], [3.6, 0.8]].forEach(([r, y]) => {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.4, 96), stepMat);
    step.position.y = y + 0.2;
    S3.add(step);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.05, 0.035, 8, 160), glow(2.6));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y + 0.41;
    S3.add(rim);
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.14, 12, 128), glow(3));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 10;
  S3.add(halo);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.7, 3.5, 9, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 5.6;
  S3.add(beam);
  const figure = iglooCloud(9000);
  figure.position.y = 1.5;
  S3.add(figure);

  // =========================================================
  // shared: falling snow that follows the camera
  // =========================================================
  const SN = 1600;
  const snowPos = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) snowPos.set([(Math.random() - 0.5) * 40, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 40], i * 3);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(snow);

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

  // crystals are clickable in stage 1
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hoverCrystal = null; // 'create' | 'archive' | null
  let onCrystal = () => {};
  const overUI = (el) => el && el.closest && el.closest('button, a, input, textarea, .gen-panel, .card, #lightbox');
  function hitCrystal(e) {
    if (current !== 1 && current !== 2) return false;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(crystals.filter((c) => c.userData.stage === current), false).find((h) => CLICKABLE[crystals.indexOf(h.object)]);
    return hit ? hit.object : null;
  }
  addEventListener('pointermove', (e) => {
    const o = !overUI(e.target) && hitCrystal(e);
    const h = o ? CLICKABLE[crystals.indexOf(o)] : null;
    if (h !== hoverCrystal) {
      hoverCrystal = h;
      document.body.classList.toggle('crystal-hover', !!h);
    }
  });
  addEventListener('click', (e) => {
    const o = !overUI(e.target) && hitCrystal(e);
    if (o) { o.userData.kick = 1; onCrystal(CLICKABLE[crystals.indexOf(o)]); }
  });

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 55 : 38;
    camera.updateProjectionMatrix();
    measure();
  }
  addEventListener('resize', resize);
  resize();

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  let sy = scrollY, sv = 0; // spring-smoothed scroll position and its velocity
  let vel = 0; // smoothed scroll speed in screens/second (signed)
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camReady = false;
  let busy = 0, busyT = 0;
  let introStart = null, introP = 0;
  let current = -1;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler();

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    if (reduce) sy = scrollY;
    else {
      // critically damped spring: no overshoot, but it carries momentum
      const K = 38, D = 2 * Math.sqrt(K);
      sv += ((scrollY - sy) * K - sv * D) * dt;
      sy += sv * dt;
      if (Math.abs(scrollY - sy) > innerHeight * 3) { sy = scrollY; sv = 0; } // jumps via nav links
    }
    vel += (clamp(sv / innerHeight, -4, 4) - vel) * (1 - Math.exp(-dt * 6));
    const speed = Math.abs(vel);
    mouseS.lerp(mouse, 1 - Math.exp(-dt * 3));
    busy += (busyT - busy) * 0.06;
    if (introStart !== null) introP = Math.min(1, (t - introStart) / 3.4);
    const intro = 1 - Math.pow(1 - introP, 3);

    // which stage, how far into it, and how close to a boundary
    const ih = innerHeight;
    const mid = sy + ih / 2;
    let stage = 0;
    metrics.forEach((m, i) => { if (m.top <= mid) stage = i; });
    const m = metrics[stage] || { top: 0, h: ih };
    const local = clamp((sy - m.top) / Math.max(ih * 0.5, m.h - ih), 0, 1);
    let g = 0;
    for (let i = 1; i < metrics.length; i++) g = Math.max(g, 1 - Math.abs(mid - metrics[i].top) / (ih * 0.32));
    g = Math.pow(clamp(g, 0, 1), 2);

    if (stage !== current) {
      current = stage;
      stages.forEach((s, i) => (s.visible = i === stage));
      scene.fog.density = stage === 0 ? 0.0125 : 0.03;
      scene.environmentIntensity = stage === 0 ? 0.25 : 1;
      document.body.dataset.stage = stage;
      camReady = false; // a new stage is a new place: cut, don't drift there
    }

    // ----- per stage -----
    let labelA = 1 - g;
    if (stage === 0) {
      const open = smoothstep(0.08, 0.5, local) * (1 - smoothstep(0.7, 0.86, local)) + busy * 0.25;
      const dive = smoothstep(0.78, 1, local);
      const stiff = reduce ? 0 : 1;
      bricks.forEach((b, i) => {
        // top rows react first, each brick on its own soft spring, so the
        // dome peels open in a wave instead of all at once
        const rowLag = clamp((ROWS - b.row) / ROWS, 0, 1);
        const target = clamp(open * (1.15 - rowLag * 0.3) + speed * 0.05 * b.r1, 0, 1.3);
        if (stiff) {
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
      });
      brickMesh.instanceMatrix.needsUpdate = true;
      const k = 2.0 + open * 1.6 + busy * 2;
      innerGlow.material.color.setScalar(k);
      tunnelGlow.material.color.setScalar(k);
      iglooLight.intensity = 2 + open * 6 + busy * 8;

      const ang = DOOR + 0.42 - local * 0.5 * (1 - dive);
      let dist = lerp(15, 10.5, smoothstep(0, 0.7, local));
      let h = lerp(3.4, 2.6, smoothstep(0, 0.7, local));
      dist = lerp(dist, 0.8, dive);
      h = lerp(h, 0.5, dive);
      dist *= 1 + (1 - intro) * 2.2;
      h += (1 - intro) * 22;
      const a2 = lerp(ang, DOOR, dive) + (1 - intro) * 0.9;
      pos.set(Math.sin(a2) * dist, GY + h, Math.cos(a2) * dist);
      look.set(0, GY + 1.3 - dive * 0.3, 0);

      // brick labels
      if (t - labelTick > 0.12) {
        labelTick = t;
        brickLabels.forEach((el) => (el.querySelector('span').textContent = String(10 + Math.floor(Math.random() * 80))));
      }
      const la = smoothstep(0.15, 0.4, open) * labelA;
      const pts = labelBricks.map(({ b }, i) => place(brickLabels[i], igloo.localToWorld(pv.copy(b.cur)).clone(), la));
      poly.setAttribute('points', la > 0.01 ? pts.map((p) => p.join(',')).join(' ') : '');
      poly.style.opacity = la;
    } else {
      poly.setAttribute('points', '');
      brickLabels.forEach((el) => (el.style.opacity = 0));
    }

    if (stage === 1 || stage === 2) {
      crystals.forEach((c, i) => {
        if (c.userData.stage !== stage) return;
        const u = c.userData;
        u.kick = (u.kick || 0) * Math.exp(-dt * 3);
        u.hover = (u.hover || 0) + ((hoverCrystal && hoverCrystal === CLICKABLE[i] ? 1 : 0) - (u.hover || 0)) * (1 - Math.exp(-dt * 8));
        u.spin = (u.spin || 0) + dt * (0.12 + (i % 3) * 0.05) * (1 + busy * 5 + speed * 3 + u.kick * 10);
        c.rotation.y = u.spin;
        // scrolling tips the crystals like objects floating in water
        u.tilt = (u.tilt || 0) + (vel * (0.35 - i * 0.08) - (u.tilt || 0)) * (1 - Math.exp(-dt * 2.5));
        c.rotation.x = Math.sin(t * 0.3 + i) * 0.15 + u.tilt;
        c.rotation.z = Math.sin(t * 0.23 + i * 3) * 0.06 - u.tilt * 0.4;
        c.position.y = u.base.y + Math.sin(t * 0.7 + i * 2) * 0.25 - u.tilt * (1.2 + i * 0.6);
        c.position.x = u.base.x + Math.sin(t * 0.4 + i * 5) * 0.12;
        if (CLICKABLE[i]) {
          c.scale.copy(u.size).multiplyScalar(1 + u.hover * 0.06 + Math.sin(t * 9) * u.kick * 0.05);
          if (c.material !== crystalMat) c.material.emissiveIntensity = u.hover * 0.12 + u.kick * 0.5;
        }
      });
      const c0 = crystals[0].userData;
      crystalMat.emissiveIntensity = busy * (0.25 + Math.sin(t * 5) * 0.1) + c0.hover * 0.12 + c0.kick * 0.5;
      const ang = stage === 1 ? -0.25 + local * 0.6 : 0.3 - local * 0.6;
      const dist = lerp(10, 8.2, local);
      pos.set(Math.sin(ang) * dist, 0.4 + local * 0.8, Math.cos(ang) * dist);
      look.set(0, 0, 0);
      crystalLabels.forEach((el, i) => {
        const [ci, anchor] = crystalAnchors[i];
        if (crystals[ci].userData.stage !== stage) { el.style.opacity = 0; return; }
        place(el, crystals[ci].localToWorld(pv.copy(anchor).divide(crystals[ci].scale)).clone(), labelA);
      });
    } else crystalLabels.forEach((el) => (el.style.opacity = 0));

    if (stage === 3) {
      rings.forEach((r, i) => {
        r.rotation.z += dt * r.userData.spin * (1 + busy * 4 + speed * 6);
        // rings sway slightly off-axis, more when you scroll fast
        r.position.x = Math.sin(t * 0.35 + i * 1.3) * (0.15 + speed * 0.35);
        r.position.y = Math.cos(t * 0.3 + i * 0.9) * (0.12 + speed * 0.3);
      });
      core.material.color.setScalar(4 + busy * 4 + Math.sin(t * 2) * 0.6);
      pos.set(0, 0, lerp(10, coreZ + 9, smoothstep(0, 1, local)));
      look.set(0, 0, pos.z - 12);
    }

    if (stage === 4) {
      figure.userData.spin = (figure.userData.spin || 0) + dt * (0.25 + vel * 1.5);
      figure.rotation.y = figure.userData.spin;
      figure.position.y = 1.6 + Math.sin(t) * 0.12;
      figure.material.size = 0.05 + busy * 0.03;
      const ang = 0.4 + local * 1.1 + t * 0.03;
      pos.set(Math.sin(ang) * 12.5, 3.6 - local * 0.8, Math.cos(ang) * 12.5);
      look.set(0, 2.6, 0);
    }

    // glitch at section boundaries
    rgb.uniforms.amount.value = g * 0.018;
    rgb.uniforms.angle.value = t * 3;
    pos.x += mouseS.x * 0.5;
    pos.y += -mouseS.y * 0.35;
    // the camera follows its target with a little weight instead of being glued to it
    if (!camReady || reduce) { camPos.copy(pos); camLook.copy(look); camReady = true; }
    else {
      const f = 1 - Math.exp(-dt * 5);
      camPos.lerp(pos, f);
      camLook.lerp(look, f);
    }
    camera.position.copy(camPos);
    if (g) camera.position.x += (Math.random() - 0.5) * g * 0.3;
    camera.lookAt(camLook);
    camera.rotateZ(clamp(-vel * 0.025, -0.05, 0.05)); // a hint of bank while moving
    document.documentElement.style.setProperty('--flash', (g * 0.55).toFixed(3));

    // snow
    snow.position.copy(camera.position);
    if (!reduce) {
      const p = snowGeo.attributes.position;
      for (let s = 0; s < SN; s++) {
        let y = p.getY(s) - dt * (0.5 + (s % 5) * 0.12);
        if (y < -12) y = 12;
        p.setY(s, y);
        p.setX(s, p.getX(s) + dt * (0.35 + Math.sin(t * 0.5 + s) * 0.2));
        if (p.getX(s) > 20) p.setX(s, -20);
      }
      p.needsUpdate = true;
    }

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
    intro() {
      if (reduce) introP = 1;
      else introStart = clock.elapsedTime;
    },
  };

  // ---------- builders ----------
  function crystalGeo(seed) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = noise3(v.x * 1.6 + seed, v.y * 1.6, v.z * 1.6 - seed);
      v.multiplyScalar(0.8 + n * 0.45);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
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

  function iglooCloud(n) {
    const arr = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.82) {
        // dome shell
        v.randomDirection();
        v.y = Math.abs(v.y);
        v.multiplyScalar(1.7 * (0.9 + Math.random() * 0.12));
        if (v.y < 0.75 && angDiff(Math.atan2(v.x, v.z), DOOR) < 0.38) { i--; continue; }
      } else {
        // entrance tunnel
        const t = Math.random() * Math.PI;
        const d = 1.4 + Math.random() * 0.9;
        const lx = Math.cos(t) * 0.62;
        v.set(Math.sin(DOOR) * d + Math.cos(DOOR) * lx, Math.sin(t) * 0.62, Math.cos(DOOR) * d - Math.sin(DOOR) * lx);
      }
      arr.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x4d5763, size: 0.05 }));
  }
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
