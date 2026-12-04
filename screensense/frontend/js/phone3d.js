// phone3d.js: one 3D phone (Three.js) that travels down the page
//
//   createStagePhone(stage, screens)
//
// The phone is drawn on a full-screen layer (stage). The page has empty
// .phone-slot boxes; the phone glides to the slot nearest the middle of
// the window and shows that slot's screen (data-screen="clock", ...).
// data-side="right" turns the phone towards text on its left, and
// data-side="left" the other way.
//
// It also tilts towards the mouse, lifts a little on hover and leans
// when you scroll. Returns false if WebGL isn't available.

import * as THREE from "../vendor/three.module.min.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const PHONE_W = 0.76, PHONE_H = 1.56, DEPTH = 0.08;
const SCREEN_W = 0.70, SCREEN_H = 1.50;
const CAMERA_Z = 4;
const VIEW_H = 2 * CAMERA_Z * Math.tan((30 / 2) * Math.PI / 180); // world height the camera sees

const TURN = { right: -0.32, left: 0.32, center: -0.18 };

export function webglWorks() {
  try {
    const test = document.createElement("canvas");
    return Boolean(test.getContext("webgl2") || test.getContext("webgl"));
  } catch {
    return false;
  }
}

// the slot that shows the most on screen right now
// (if none is on screen, the one closest to the middle)
export function pickSlot() {
  const winH = window.innerHeight;
  let best = null, bestShown = 0, closest = null, closestGap = Infinity;
  document.querySelectorAll(".phone-slot").forEach((slot) => {
    const r = slot.getBoundingClientRect();
    if (!r.height || !slot.offsetParent) return; // hidden on this screen size
    const shown = Math.max(0, Math.min(r.bottom, winH) - Math.max(r.top, 0)) / r.height;
    if (shown > bestShown) { best = slot; bestShown = shown; }
    const gap = Math.abs(r.top + r.height / 2 - winH / 2);
    if (gap < closestGap) { closest = slot; closestGap = gap; }
  });
  return best || closest;
}

export function createStagePhone(stage, screens) {
  if (!stage || !webglWorks()) return false;

  // ---------- scene ----------

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, CAMERA_Z);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(2, 3, 4);
  scene.add(keyLight);
  const rim = new THREE.PointLight(0x5fb3a8, 14, 10); // teal edge light
  scene.add(rim);

  // ---------- the phone: body + screen ----------

  const phone = new THREE.Group();
  scene.add(phone);

  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRect(PHONE_W, PHONE_H, 0.12), {
      depth: DEPTH, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 16,
    }),
    new THREE.MeshStandardMaterial({ color: 0x1b1f25, metalness: 0.7, roughness: 0.32 })
  );
  body.position.z = -DEPTH / 2;
  phone.add(body);

  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 1286;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const screenGeo = new THREE.ShapeGeometry(roundedRect(SCREEN_W, SCREEN_H, 0.09), 16);
  setUVs(screenGeo, SCREEN_W, SCREEN_H);
  const screenMesh = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: texture }));
  screenMesh.position.z = DEPTH / 2 + 0.014;
  phone.add(screenMesh);

  // ---------- size ----------

  let W = 1, H = 1;
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // pixels on screen → position in the 3D world (at depth 0)
  const toWorldX = (px) => ((px - W / 2) / H) * VIEW_H;
  const toWorldY = (py) => (-(py - H / 2) / H) * VIEW_H;

  // ---------- mouse and scroll ----------

  const mouse = { x: -1, y: -1 };
  window.addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  document.addEventListener("pointerleave", () => { mouse.x = -1; mouse.y = -1; });

  let lastScroll = window.scrollY;
  let lean = 0; // tilt from scrolling, fades out

  // ---------- which screen is showing ----------

  let current = null, previous = null, fade = 1;
  function showScreen(name) {
    if (!screens[name] || current === screens[name]) return;
    previous = current;
    current = screens[name];
    current.reset();
    if (reduceMotion) current.still();
    fade = previous ? 0 : 1;
  }

  // ---------- every frame ----------

  const now = { x: 0, y: 0, scale: 0.0001, turn: TURN.right };
  let first = true;
  const clock = new THREE.Clock();

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const slot = pickSlot();

    if (slot) {
      showScreen(slot.dataset.screen);
      const r = slot.getBoundingClientRect();

      // where the phone should be, and how big, to fill its slot
      const target = {
        x: toWorldX(r.left + r.width / 2),
        y: toWorldY(r.top + r.height / 2),
        scale: Math.min((r.height * 0.92 / H) * VIEW_H / PHONE_H, (r.width * 0.9 / H) * VIEW_H / PHONE_W),
        turn: TURN[slot.dataset.side] ?? TURN.right,
      };

      if (first) {
        // entrance: start a bit lower and smaller
        Object.assign(now, target, { y: target.y - 0.35, scale: target.scale * 0.8 });
        first = false;
      }

      const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 7); // glide speed
      const kPos = reduceMotion ? 1 : 1 - Math.exp(-dt * 14); // follow scrolling closely
      now.x += (target.x - now.x) * k;
      now.y += (target.y - now.y) * kPos;
      now.turn += (target.turn - now.turn) * k;

      const hovering = mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
      now.scale += (target.scale * (hovering ? 1.03 : 1) - now.scale) * k;

      // mouse tilt, relative to the slot
      const mx = mouse.x < 0 ? 0 : clamp(((mouse.x - (r.left + r.width / 2)) / r.width) * 2, -1.2, 1.2);
      const my = mouse.y < 0 ? 0 : clamp(((mouse.y - (r.top + r.height / 2)) / r.height) * 2, -1.2, 1.2);

      // lean while scrolling
      const scrolled = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
      if (!reduceMotion) lean += (clamp(scrolled * 0.006, -0.35, 0.35) - lean) * 0.12;

      const float = reduceMotion ? 0 : Math.sin(clock.elapsedTime * 1.2) * 0.02 * now.scale;
      phone.position.set(now.x, now.y + float, 0);
      phone.scale.setScalar(now.scale);
      phone.rotation.y += (now.turn + mx * 0.28 - phone.rotation.y) * 0.08;
      phone.rotation.x += (0.06 + my * 0.16 + lean - phone.rotation.x) * 0.08;
      phone.rotation.z = 0.03;

      rim.position.set(now.x - 2.2 * now.scale, now.y + 1.2 * now.scale, -1);
      rim.intensity += ((hovering ? 26 : 14) - rim.intensity) * 0.08;
    }

    // draw the screen; cross-fade when it changes
    if (current) {
      const step = reduceMotion ? 0 : dt;
      if (previous && fade < 1) {
        previous.draw(ctx, canvas.width, canvas.height, step);
        fade = Math.min(1, fade + dt * 3.5);
        ctx.globalAlpha = reduceMotion ? 1 : fade;
        current.draw(ctx, canvas.width, canvas.height, step);
        ctx.globalAlpha = 1;
        if (fade >= 1 || reduceMotion) previous = null;
      } else {
        current.draw(ctx, canvas.width, canvas.height, step);
      }
      texture.needsUpdate = true;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(frame));
  return true;
}

// ---------- no WebGL: flat phones with the same screens ----------

export function createFlatPhones(makeScreens) {
  const phones = [...document.querySelectorAll(".phone-slot")].map((slot) => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 1286;
    slot.appendChild(c);
    slot.classList.add("is-flat");
    return { slot, ctx: c.getContext("2d"), screens: makeScreens(), name: null };
  });

  let last = performance.now();
  function frame(t) {
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    phones.forEach((p) => {
      if (!p.slot.offsetParent) return;
      const r = p.slot.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return; // off screen
      const name = p.slot.dataset.screen;
      if (name !== p.name) {
        p.name = name;
        p.screens[name].reset();
        if (reduceMotion) p.screens[name].still();
      }
      p.screens[name].draw(p.ctx, 600, 1286, reduceMotion ? 0 : dt);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------- helpers ----------

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// stretch the screen texture from corner to corner
function setUVs(geometry, w, h) {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / w + 0.5;
    uv[i * 2 + 1] = pos.getY(i) / h + 0.5;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
