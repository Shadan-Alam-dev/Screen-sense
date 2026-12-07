// phone3d.js: one 3D phone (Three.js) that travels down the page
//
//   createStagePhone(stage, screens)
//
// The phone is drawn on a full-screen layer (stage). The page has empty
// .phone-slot boxes; as you scroll, the phone slides from one slot to
// the next and shows that slot's screen (data-screen="clock", ...).
// data-side="right" turns the phone towards text on its left, and
// data-side="left" the other way.
//
// Each section gets a CSS value --arrive (0 → 1): how close the phone
// is to it. The landing CSS uses it to bring the text in line by line.
// The phone also tilts towards the mouse, lifts a little on hover and
// leans when you scroll. Returns false if WebGL isn't available.

import * as THREE from "../vendor/three.module.min.js";

// "reduce motion" (device setting or the header switch), read live
const reduceMotion = () => document.documentElement.getAttribute("data-motion") === "reduced";

const PHONE_W = 0.76, PHONE_H = 1.56, DEPTH = 0.08;
const SCREEN_W = 0.70, SCREEN_H = 1.50;
const CAMERA_Z = 4;
const VIEW_H = 2 * CAMERA_Z * Math.tan((30 / 2) * Math.PI / 180); // world height the camera sees

const TURN = { right: -0.32, left: 0.32, center: -0.18 };

// TRIAL: soft light rays shining out from behind the phone.
// Set to false to turn them off.
const HOLY_LIGHT = true;

export function webglWorks() {
  try {
    const test = document.createElement("canvas");
    return Boolean(test.getContext("webgl2") || test.getContext("webgl"));
  } catch {
    return false;
  }
}

// Where the phone should be for the current scroll.
// Each slot has a scroll position where the phone sits exactly on it
// (the slot's middle at the middle of the window, or as close as the
// page allows). Between two of those positions the phone slides from
// one slot to the next, so it moves together with your scrolling.
export function placeAlongSlots() {
  const winH = window.innerHeight;
  const maxScroll = document.documentElement.scrollHeight - winH;
  const y = window.scrollY;

  const stops = [...document.querySelectorAll(".phone-slot")]
    .filter((slot) => slot.offsetParent && slot.getBoundingClientRect().height)
    .map((slot) => {
      const rect = slot.getBoundingClientRect();
      const middle = rect.top + y + rect.height / 2;
      return { slot, rect, at: clamp(middle - winH / 2, 0, maxScroll) };
    });
  if (!stops.length) return null;

  let i = 0;
  while (i < stops.length - 1 && y > stops[i + 1].at) i++;
  const from = stops[i];
  const to = stops[Math.min(i + 1, stops.length - 1)];
  const raw = to.at > from.at ? clamp((y - from.at) / (to.at - from.at), 0, 1) : 0;
  const t = raw * raw * (3 - 2 * raw); // smooth start and stop
  // past the last slot (the footer): the phone scrolls away with it
  const pastEnd = y > stops[stops.length - 1].at + 1;
  return { from, to, t, pastEnd };
}

// phones and small tablets: sections are stacked, so the phone must not
// slide between them (it would cross the text). It sits on the slot
// that shows most, and scrolls with it like a picture.
export function placeOnVisibleSlot() {
  const winH = window.innerHeight;
  let best = null, bestShown = -1;
  document.querySelectorAll(".phone-slot").forEach((slot) => {
    const rect = slot.getBoundingClientRect();
    if (!rect.height || !slot.offsetParent) return;
    const shown = Math.max(0, Math.min(rect.bottom, winH) - Math.max(rect.top, 0)) / rect.height
      - Math.abs(rect.top + rect.height / 2 - winH / 2) / 100000; // tie-break: nearer the middle
    if (shown > bestShown) { best = { slot, rect, at: 0 }; bestShown = shown; }
  });
  return best ? { from: best, to: best, t: 0 } : null;
}

export function createStagePhone(stage, screens) {
  if (!stage || !webglWorks()) return false;
  document.documentElement.classList.add("phone-story");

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

  // ---------- glow behind the phone, shadow under it ----------

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
  );
  glow.renderOrder = -2;
  scene.add(glow);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.renderOrder = -1;
  scene.add(shadow);

  // light mode only: a morning sun right behind the phone
  // (white core, peach and orange rings, fading out)
  const sun = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: sunTexture(), transparent: true, depthWrite: false })
  );
  sun.renderOrder = -4;
  scene.add(sun);

  // light rays behind everything, turning very slowly
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
  );
  rays.renderOrder = -3;
  rays.visible = HOLY_LIGHT;
  scene.add(rays);

  // dark mode: warm sunlight; light mode: a stronger orange sunrise
  // (pale light doesn't show on a cream page). Switches with the toggle.
  const RAYS = {
    dark: raysTexture("255, 236, 190", "240, 205, 140", 1),
    light: raysTexture("255, 150, 70", "255, 176, 96", 1.5),
  };
  const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";
  const GLOW = { dark: radialTexture("95, 179, 168"), light: radialTexture("255, 170, 100") };
  const SHADOW = { dark: radialTexture("0, 0, 0"), light: radialTexture("150, 80, 40") };
  function matchTheme() {
    const mode = isDark() ? "dark" : "light";
    rays.material.map = RAYS[mode];
    glow.material.map = GLOW[mode];
    shadow.material.map = SHADOW[mode];
    sun.visible = mode === "light";   // day: sun behind the phone; night: no sun
    [rays, glow, shadow].forEach((m) => { m.material.needsUpdate = true; });
  }
  matchTheme();
  new MutationObserver(matchTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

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
    if (reduceMotion()) current.still();
    fade = previous ? 0 : 1;
  }

  // ---------- text: each section gets --arrive (0 → 1) ----------
  // CSS uses it to bring the text in line by line. Sections the phone
  // is not near go back to 0.

  // the box that holds a slot's text: its <section>, else its parent
  const holderOf = (slot) => slot.closest("section") || slot.parentElement;
  const arrivals = new Map();
  document.querySelectorAll(".phone-slot").forEach((slot) => arrivals.set(holderOf(slot), { goal: 0, now: 0 }));
  const arrive = (slot, value) => {
    const a = arrivals.get(holderOf(slot));
    if (a) a.goal = Math.max(a.goal, value);
  };

  function updateArrivals(dt) {
    arrivals.forEach((a, section) => {
      a.now += (a.goal - a.now) * (reduceMotion() ? 1 : 1 - Math.exp(-dt * 6));
      section.style.setProperty("--arrive", a.now.toFixed(3));
      a.goal = 0; // set again next frame
    });
  }

  // ---------- every frame ----------

  const now = { x: 0, y: 0, scale: 0.0001, turn: TURN.right };
  let first = true;
  let lastSlot = null;
  let wasReduced = reduceMotion();
  const clock = new THREE.Clock();

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const narrow = W <= 900;
    const place = narrow ? placeOnVisibleSlot() : placeAlongSlots();
    scene.visible = Boolean(place); // no slot on this screen size: no phone

    if (place) {
      const { from, to, t } = place;
      const near = t < 0.5 ? from : to;
      showScreen(near.slot.dataset.screen);

      // position and size: part way between the two slots
      const mix = (p, q) => p + (q - p) * t;
      const fit = (r) => Math.min((r.height * 0.92 / H) * VIEW_H / PHONE_H, (r.width * 0.9 / H) * VIEW_H / PHONE_W);
      const midX = (r) => r.left + r.width / 2;
      const midY = (r) => r.top + r.height / 2;
      let scale = mix(fit(from.rect), fit(to.rect));
      // keep the whole phone on screen, below the header
      const header = document.querySelector(".site-header");
      const top = (header ? header.offsetHeight : 0) + 16;
      const halfPx = (scale * PHONE_H / VIEW_H) * H / 2;
      let y = mix(midY(from.rect), midY(to.rect));
      // (only on wide screens; on phones the slots sit between the text)
      if (W > 900 && !place.pastEnd) y = clamp(y, top + halfPx, Math.max(top + halfPx, H - 16 - halfPx));
      // footer coming in: the phone shrinks a little instead of going
      // up under the header
      if (W > 900 && place.pastEnd && y - halfPx < top) {
        scale *= Math.max(0.6, (y - top) / halfPx);
      }
      const target = {
        x: toWorldX(mix(midX(from.rect), midX(to.rect))),
        y: toWorldY(y),
        scale,
        turn: mix(TURN[from.slot.dataset.side] ?? TURN.right, TURN[to.slot.dataset.side] ?? TURN.right),
      };
      const r = near.rect;

      if (first) {
        // entrance: start a bit lower and smaller
        Object.assign(now, target, { y: target.y - 0.35, scale: target.scale * 0.8 });
        first = false;
      }

      // narrow screens: a new slot makes the phone pop in there
      if (narrow && near.slot !== lastSlot) now.scale = target.scale * 0.85;
      lastSlot = near.slot;

      // follow the scroll smoothly (exactly, on narrow screens)
      const k = reduceMotion() || narrow ? 1 : 1 - Math.exp(-dt * 16);
      now.x += (target.x - now.x) * k;
      now.y += (target.y - now.y) * k;
      now.turn += (target.turn - now.turn) * k;

      const hovering = mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
      now.scale += (target.scale * (hovering ? 1.03 : 1) - now.scale) * (reduceMotion() ? 1 : 1 - Math.exp(-dt * 8));

      // mouse tilt, relative to the slot
      const mx = mouse.x < 0 ? 0 : clamp(((mouse.x - midX(r)) / r.width) * 2, -1.2, 1.2);
      const my = mouse.y < 0 ? 0 : clamp(((mouse.y - midY(r)) / r.height) * 2, -1.2, 1.2);

      // lean while scrolling
      const scrolled = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
      if (!reduceMotion()) lean += (clamp(scrolled * 0.005, -0.3, 0.3) - lean) * 0.12;

      const float = reduceMotion() ? 0 : Math.sin(clock.elapsedTime * 1.2) * 0.02 * now.scale;
      phone.position.set(now.x, now.y + float, 0);
      phone.scale.setScalar(now.scale);
      phone.rotation.y += (now.turn + mx * 0.28 - phone.rotation.y) * 0.08;
      phone.rotation.x += (0.06 + my * 0.16 + lean - phone.rotation.x) * 0.08;
      phone.rotation.z = 0.03;

      rim.position.set(now.x - 2.2 * now.scale, now.y + 1.2 * now.scale, -1);
      rim.intensity += ((hovering ? 26 : 14) - rim.intensity) * 0.08;

      // the glow breathes slowly and gets brighter on hover
      const breathe = reduceMotion() ? 1 : 1 + Math.sin(clock.elapsedTime * 0.9) * 0.05;
      // a plane at depth z must sit (CAMERA_Z - z) / CAMERA_Z further out
      // to line up with the phone's middle on screen
      const behind = (z) => (CAMERA_Z - z) / CAMERA_Z;
      glow.position.set(now.x * behind(-0.6), (now.y + float) * behind(-0.6), -0.6);
      glow.scale.setScalar(now.scale * 2.9 * breathe);
      glow.material.opacity += ((hovering ? 0.95 : 0.7) - glow.material.opacity) * 0.08;
      sun.position.set(now.x * behind(-1), (now.y + float) * behind(-1), -1);
      sun.scale.setScalar(now.scale * 2.6 * breathe);
      rays.position.set(now.x * behind(-0.9), (now.y + float) * behind(-0.9), -0.9);
      rays.scale.setScalar(now.scale * 3.1 * breathe);
      if (!reduceMotion()) rays.rotation.z += dt * 0.05;
      rays.material.opacity += ((hovering ? 0.9 : 0.65) - rays.material.opacity) * 0.08;
      shadow.position.set(now.x * behind(-0.3), (now.y - now.scale * PHONE_H * 0.56) * behind(-0.3), -0.3);
      shadow.scale.set(now.scale * 1.1, now.scale * 0.16, 1);

      // how close the phone is to each section, for the text (0 → 1)
      arrive(from.slot, 1 - t);
      arrive(to.slot, t);
    }

    updateArrivals(dt);

    if (reduceMotion() !== wasReduced) {
      wasReduced = reduceMotion();
      if (wasReduced && current) { current.still(); previous = null; }
    }

    // draw the screen; cross-fade when it changes
    if (current) {
      const step = reduceMotion() ? 0 : dt;
      if (previous && fade < 1) {
        previous.draw(ctx, canvas.width, canvas.height, step);
        fade = Math.min(1, fade + dt * 3.5);
        ctx.globalAlpha = reduceMotion() ? 1 : fade;
        current.draw(ctx, canvas.width, canvas.height, step);
        ctx.globalAlpha = 1;
        if (fade >= 1 || reduceMotion()) previous = null;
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

  // phones: 30 frames a second is plenty for these screens and halves the work
  window.SS_LITE = true;

  // the sunshine rays behind each phone, like the 3D phone on wide
  // screens: drawn once as pictures, turned slowly by CSS (cheap)
  const root = document.documentElement.style;
  root.setProperty("--rays-light", `url(${raysCanvas("255, 150, 70", "255, 176, 96", 1.5).toDataURL()})`);
  root.setProperty("--rays-dark", `url(${raysCanvas("255, 236, 190", "240, 205, 140", 1).toDataURL()})`);
  // while the page is scrolling, the screens hold still: the phone's power
  // goes to smooth scrolling (they carry on right after)
  let scrolledAt = 0;
  window.addEventListener("scroll", () => { scrolledAt = performance.now(); }, { passive: true });

  let last = performance.now();
  function frame(t) {
    if (t - last < 30 || t - scrolledAt < 140) { requestAnimationFrame(frame); return; }
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    phones.forEach((p) => {
      if (!p.slot.offsetParent) return;
      const r = p.slot.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return; // off screen
      const name = p.slot.dataset.screen;
      const still = reduceMotion();
      if (name !== p.name || still !== p.still) {
        p.name = name;
        p.still = still;
        p.drawn = false;
        p.screens[name].reset();
        if (still) p.screens[name].still();
      }
      if (still && p.drawn) return;        // reduce motion: one picture is enough
      p.screens[name].draw(p.ctx, 600, 1286, still ? 0 : dt);
      p.drawn = true;
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------- helpers ----------

// light rays from the middle, fading out at the edge.
// core / ray: "r, g, b" colours; power scales how strong they are
function raysTexture(coreRgb, rayRgb, power) {
  const tex = new THREE.CanvasTexture(raysCanvas(coreRgb, rayRgb, power));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// the same rays as a plain 2D picture (also used behind the flat phones)
function raysCanvas(coreRgb, rayRgb, power) {
  const size = 512, c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const mid = size / 2;
  const RAYS = 28;
  for (let k = 0; k < RAYS; k++) {
    const a = (k / RAYS) * Math.PI * 2;
    const spread = (k % 2 ? 0.035 : 0.06) * (0.7 + ((k * 37) % 10) / 15);
    const g = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
    const strength = (k % 3 === 0 ? 0.55 : 0.32) * power;
    g.addColorStop(0, `rgba(${coreRgb}, ${strength})`);
    g.addColorStop(0.35, `rgba(${rayRgb}, ${strength * 0.45})`);
    g.addColorStop(1, `rgba(${rayRgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(mid, mid);
    ctx.arc(mid, mid, mid, a - spread, a + spread);
    ctx.closePath();
    ctx.fill();
  }
  // bright soft core
  const core = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.5);
  core.addColorStop(0, `rgba(${coreRgb}, ${0.8 * power})`);
  core.addColorStop(1, `rgba(${coreRgb}, 0)`);
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);
  return c;
}

// the morning sun: bright white middle, warm rings, see-through edge
function sunTexture() {
  const size = 512, c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255, 255, 255, 1)");
  g.addColorStop(0.2, "rgba(255, 247, 230, 0.95)");
  g.addColorStop(0.42, "rgba(255, 206, 150, 0.6)");
  g.addColorStop(0.7, "rgba(255, 166, 96, 0.2)");
  g.addColorStop(1, "rgba(255, 166, 96, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// a soft round blob of one colour, see-through at the edge
function radialTexture(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d").createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${rgb}, 0.55)`);
  g.addColorStop(0.45, `rgba(${rgb}, 0.22)`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  const ctx = c.getContext("2d");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
