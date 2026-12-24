/* ============================================================================
   BOOTH — the 3D paint booth in the hero. Loads the car, lights it with booth
   light strips, and sprays each picked color across the body nose to tail in
   the paint shader. The car arrives in primer with its glass masked; the
   masking dissolves after the first coat. Drag to spin.

   Talks to the page only through Hero.attach({ paint }).
   ========================================================================== */

import * as THREE from "three";
import { GLTFLoader } from "../vendor/three/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/three/jsm/libs/meshopt_decoder.module.js";

const MODEL = "assets/models/evo-vi.glb";
const MODEL_BYTES = 1691460;          // used when the server sends no length
const INK = 0x0b0d0c;                 // page background, so the canvas has no seams
const PRIMER = { hex: "#868984", rough: 0.9, metal: 0, coat: 0 };
const PAPER = 0xc8b58a;               // masking paper
const TAPE = 0xecd35c;                // masking tape
const CAR_LENGTH = 4.4;               // world units
const NOSE_FLIP = false;              // set true if the model's nose points to -x

const stage = document.getElementById("booth");
const view = document.getElementById("booth-view");
const canvas = document.getElementById("booth-canvas");
const loadEl = document.getElementById("booth-load");
const barEl = document.getElementById("booth-bar");
const hintEl = document.getElementById("booth-hint");
const labelEl = document.getElementById("booth-label");

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;

function off() { stage.classList.add("booth-off"); }

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) { off(); }

if (renderer) start();

function start() {
  renderer.setClearColor(INK, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 2, 0.1, 120);
  scene.environment = boothLight(renderer);

  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(4, 7, 6);
  scene.add(key);

  const pivot = new THREE.Group();     // spins the car
  scene.add(pivot);

  /* ---- paint: one material, colour and finish blended along the car ------ */
  const U = {
    uFrom: { value: new THREE.Color(PRIMER.hex) },
    uTo: { value: new THREE.Color(PRIMER.hex) },
    uFinFrom: { value: new THREE.Vector3(PRIMER.rough, PRIMER.metal, PRIMER.coat) },
    uFinTo: { value: new THREE.Vector3(PRIMER.rough, PRIMER.metal, PRIMER.coat) },
    uFront: { value: 99 },
    uEdge: { value: 0.3 },
    uBoothInv: { value: new THREE.Matrix4() }
  };
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.045, envMapIntensity: 1.15
  });
  paintMat.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uBoothInv;\nvarying vec3 vBoothPos;")
      .replace("#include <project_vertex>",
        "#include <project_vertex>\nvec4 boothP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nboothP = instanceMatrix * boothP;\n#endif\nvBoothPos = (uBoothInv * modelMatrix * boothP).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", [
        "#include <common>",
        "uniform vec3 uFrom; uniform vec3 uTo; uniform vec3 uFinFrom; uniform vec3 uFinTo;",
        "uniform float uFront; uniform float uEdge;",
        "varying vec3 vBoothPos;",
        "float bHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }",
        "float bNoise(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(mix(bHash(i), bHash(i + vec3(1,0,0)), f.x), mix(bHash(i + vec3(0,1,0)), bHash(i + vec3(1,1,0)), f.x), f.y),",
        "             mix(mix(bHash(i + vec3(0,0,1)), bHash(i + vec3(1,0,1)), f.x), mix(bHash(i + vec3(0,1,1)), bHash(i + vec3(1,1,1)), f.x), f.y), f.z); }"
      ].join("\n"))
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "float boothN = (bNoise(vBoothPos * 5.0) - 0.5) * 0.55 + (bNoise(vBoothPos * 46.0) - 0.5) * 0.2;",
        "float boothK = smoothstep(uFront - uEdge, uFront + uEdge, vBoothPos.x + boothN);",
        "diffuseColor.rgb = mix(uFrom, uTo, boothK);"
      ].join("\n"))
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(uFinFrom.x, uFinTo.x, boothK);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(uFinFrom.y, uFinTo.y, boothK);")
      .replace("#include <lights_physical_fragment>",
        "#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat = mix(uFinFrom.z, uFinTo.z, boothK);\n#endif");
  };

  /* ---- glass and lenses: masked with paper and tape until the first coat -- */
  const GLASS = {
    Window:       { color: 0x0b1012, opacity: 0.6,  rough: 0.04, metal: 0,   mask: PAPER },
    Light_Glass:  { color: 0xffffff, opacity: 0.16, rough: 0.03, metal: 0,   mask: PAPER },
    RED_GLASS:    { color: 0xc40812, opacity: 0.82, rough: 0.08, metal: 0,   mask: PAPER },
    ORANGE_GLASS: { color: 0xe07a08, opacity: 0.82, rough: 0.08, metal: 0,   mask: PAPER },
    Glass_surr:   { color: 0x050606, opacity: 1,    rough: 0.12, metal: 0.4, mask: TAPE }
  };
  const glass = [];                    // { mat, real, mask }
  let masked = true;

  function setMask(k) {                // 1 = fully masked, 0 = bare glass
    glass.forEach(function (g) {
      g.mat.color.copy(g.realColor).lerp(g.maskColor, k);
      g.mat.opacity = g.real.opacity + (1 - g.real.opacity) * k;
      g.mat.roughness = g.real.rough + (0.95 - g.real.rough) * k;
      g.mat.metalness = g.real.metal * (1 - k);
      g.mat.depthWrite = k > 0.5 || g.real.opacity === 1;
    });
  }

  /* ---- floor: a dim pool of light, a soft shadow and a faint mirror ------- */
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ map: floorTexture(), transparent: true, toneMapped: false, depthWrite: false })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = 5;
  scene.add(floor);

  const mist = [];
  const mistTex = puffTexture();
  [[0.5, 1.1], [1.0, 0.85], [0.6, -1.1], [1.15, 0]].forEach(function (p) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0, depthWrite: false }));
    s.userData.y = p[0]; s.userData.z = p[1];
    s.scale.setScalar(1.25);
    s.renderOrder = 8;
    pivot.add(s);
    mist.push(s);
  });

  /* ---- view state ------------------------------------------------------- */
  let dist = 12, yaw = -0.66, pitch = 0.12, vel = 0;
  let autoSpin = !reduced, dragging = false, lastX = 0, lastY = 0, lastT = 0;
  let intro = null, anim = null, unmask = null;
  let visible = true, queued = false, ready = false, lastFrame = 0;
  const target = new THREE.Vector3(0, 0.6, 0);

  function fit() {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    dist = Math.max(5.3 / (2 * t * camera.aspect), 2.42 / (2 * t));
    invalidate();
  }

  function invalidate() {
    if (queued || !visible || document.hidden) return;
    queued = true;
    requestAnimationFrame(frame);
  }

  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function frame(now) {
    queued = false;
    const dt = Math.min(0.05, lastFrame ? (now - lastFrame) / 1000 : 0.016);
    lastFrame = now;
    let more = false;

    let d = dist;
    if (intro) {
      const t = Math.min(1, (now - intro.start) / intro.dur), e = 1 - Math.pow(1 - t, 3);
      d = dist * (1.5 - 0.5 * e);
      yaw = intro.from + (intro.to - intro.from) * e;
      if (t < 1) more = true; else intro = null;
    } else if (!dragging) {
      if (autoSpin) { yaw += dt * 0.11; more = true; }
      else if (Math.abs(vel) > 0.02) { yaw += vel * dt; vel *= Math.pow(0.04, dt); more = true; }
    }
    if (dragging) more = true;

    if (anim) {
      const t = Math.min(1, (now - anim.start) / anim.dur), e = ease(t);
      const front = 2.6 - 5.2 * e;
      U.uFront.value = front;
      mist.forEach(function (s, i) {
        s.position.set(front + 0.15 + Math.sin(now / 130 + i * 2) * 0.12, s.userData.y + Math.sin(now / 170 + i) * 0.08, s.userData.z);
        s.material.opacity = Math.sin(Math.PI * t) * 0.3;
      });
      if (t < 1) more = true; else finishPaint();
    }

    if (unmask) {
      const t = Math.min(1, (now - unmask.start) / 700);
      setMask(1 - ease(t));
      if (t < 1) more = true; else { unmask = null; masked = false; }
    }

    pivot.rotation.y = yaw;
    pivot.updateMatrixWorld(true);
    U.uBoothInv.value.copy(pivot.matrixWorld).invert();
    camera.position.set(0, target.y + Math.sin(pitch) * d, Math.cos(pitch) * d);
    camera.lookAt(target);
    renderer.render(scene, camera);
    if (more) invalidate(); else lastFrame = 0;
  }

  /* ---- painting --------------------------------------------------------- */
  function commit() {
    U.uFrom.value.copy(U.uTo.value);
    U.uFinFrom.value.copy(U.uFinTo.value);
    U.uFront.value = 99;
    mist.forEach(function (s) { s.material.opacity = 0; });
  }

  function finishPaint() {
    const done = anim && anim.done;
    anim = null;
    commit();
    if (masked && !unmask) unmask = { start: performance.now() };
    if (done) done();
  }

  function paint(hex, fin, instant, done) {
    if (anim) { anim = null; commit(); }
    U.uTo.value.set(hex).multiplyScalar(fin.depth || 1);
    U.uFinTo.value.set(fin.rough, fin.metal, fin.coat);
    mist.forEach(function (s) { s.material.color.set(hex); });
    if (instant || reduced) {
      anim = { done: done };
      finishPaint();
      if (masked) { setMask(0); masked = false; unmask = null; }
    } else {
      anim = { start: performance.now(), dur: 2100, done: done };
    }
    invalidate();
  }

  /* ---- load ------------------------------------------------------------- */
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(MODEL, function (gltf) {
    const model = gltf.scene;
    const holder = new THREE.Group();
    holder.add(model);

    let box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const alongZ = size.z > size.x;
    model.scale.multiplyScalar(CAR_LENGTH / Math.max(size.x, size.z));
    box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.x -= c.x; model.position.z -= c.z; model.position.y -= box.min.y;
    holder.rotation.y = (alongZ ? Math.PI / 2 : 0) + (NOSE_FLIP ? Math.PI : 0);
    const width = (alongZ ? size.x : size.z) * (CAR_LENGTH / Math.max(size.x, size.z));

    const seen = {};
    model.traverse(function (o) {
      if (!o.isMesh) return;
      const m = o.material, name = m.name;
      if (name === "CarPaint") { o.material = paintMat; return; }
      if (GLASS[name]) {
        if (!seen[name]) {
          const g = GLASS[name];
          const mat = new THREE.MeshPhysicalMaterial({ transparent: g.opacity < 1, envMapIntensity: 1.3 });
          mat.name = name;
          seen[name] = mat;
          glass.push({ mat: mat, real: g, realColor: new THREE.Color(g.color), maskColor: new THREE.Color(g.mask) });
        }
        o.material = seen[name];
        return;
      }
      if (m.transmission) m.transmission = 0;
    });
    setMask(1);
    pivot.add(holder);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(CAR_LENGTH * 1.3, width * 1.75),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, toneMapped: false, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.renderOrder = 6;
    pivot.add(shadow);

    if (!small) {                      // mirror image under the floor
      const mirror = holder.clone(true);
      mirror.scale.y = -1;
      pivot.add(mirror);
    }

    loadEl.hidden = true;
    stage.classList.add("booth-on");
    labelEl.hidden = false;
    hintEl.hidden = false;
    ready = true;
    fit();
    if (reduced) yaw = -0.66; else intro = { start: performance.now(), dur: 1700, from: yaw - 0.7, to: yaw };
    invalidate();
    if (window.Hero && Hero.attach) Hero.attach({ paint: paint });
  }, function (e) {
    const total = e.total || MODEL_BYTES;
    barEl.style.width = Math.min(100, Math.round(e.loaded / total * 100)) + "%";
  }, function () { off(); });

  /* ---- input ------------------------------------------------------------ */
  canvas.addEventListener("pointerdown", function (e) {
    if (!ready) return;
    dragging = true; autoSpin = false; vel = 0;
    lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
    hintEl.classList.add("gone");
    stage.classList.add("grabbing");
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    invalidate();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX, dy = e.clientY - lastY;
    yaw += dx * 0.0085;
    vel = dx * 0.0085 / Math.max(0.008, (now - lastT) / 1000);
    if (e.pointerType === "mouse") pitch = Math.min(0.5, Math.max(0.04, pitch + dy * 0.004));
    lastX = e.clientX; lastY = e.clientY; lastT = now;
  });
  function release() { dragging = false; stage.classList.remove("grabbing"); invalidate(); }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  new ResizeObserver(fit).observe(view);
  new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) invalidate(); }).observe(view);
  document.addEventListener("visibilitychange", invalidate);
  fit();
}

/* ---- booth lighting: long tubes overhead and along the walls, baked into
   an environment map so they streak across the paint as the car turns ------ */
function boothLight(renderer) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(34, 16, 34), new THREE.MeshBasicMaterial({ color: 0x090b0a, side: THREE.BackSide }));
  room.position.y = 7;
  s.add(room);
  function strip(w, h, x, y, z, rx, ry, k, tint) {
    const col = new THREE.Color(tint || 0xffffff).multiplyScalar(k);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    s.add(m);
  }
  [-4.2, -1.4, 1.4, 4.2].forEach(function (z) { strip(15, 0.55, 0, 7, z, Math.PI / 2, 0, 16); });   // ceiling tubes
  strip(16, 1.1, 0, 2.6, 11, 0, 0, 8, 0xf4fff8);                                                    // wall behind the camera
  strip(16, 0.9, 0, 3.4, -11, 0, 0, 5, 0xeaf6ff);                                                   // far wall
  strip(6, 3.2, 14, 3.2, 0, 0, Math.PI / 2, 5);                                                     // end panels
  strip(6, 3.2, -14, 3.2, 0, 0, Math.PI / 2, 5);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ color: 0x1b201d }));
  ground.rotation.x = -Math.PI / 2;
  s.add(ground);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.015).texture;
  pm.dispose();
  return tex;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Lit pool in the middle fading to the exact page colour at the edges. */
function floorTexture() {
  return canvasTexture(1024, 1024, function (g, w) {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "rgba(30, 36, 33, 0.66)");
    r.addColorStop(0.07, "rgba(22, 27, 24, 0.78)");
    r.addColorStop(0.16, "rgba(13, 16, 14, 0.95)");
    r.addColorStop(0.24, "rgba(11, 13, 12, 1)");
    r.addColorStop(1, "rgba(11, 13, 12, 1)");
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
}

function shadowTexture() {
  return canvasTexture(512, 256, function (g, w, h) {
    g.shadowColor = "rgba(0, 0, 0, 0.92)";
    g.shadowBlur = 46;
    g.shadowOffsetX = 2000;
    g.fillStyle = "#000";
    g.fillRect(-2000 + 96, 70, w - 192, h - 140);
  });
}

function puffTexture() {
  return canvasTexture(128, 128, function (g) {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    r.addColorStop(0.45, "rgba(255, 255, 255, 0.35)");
    r.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}
