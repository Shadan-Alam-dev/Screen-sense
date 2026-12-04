// phone3d.js: makes a floating 3D phone (Three.js) inside a holder div
//
//   createPhone(holder, options)
//     screen   → what to draw on the phone's screen (see phone-screens.js)
//     turn     → base rotation of the phone, e.g. { x: 0.08, y: -0.38 }
//     onScroll → (progress 0..1 while the holder passes the screen)
//                returns extra rotation/lift, so the phone moves as you scroll
//
// The phone tilts towards the mouse and lifts a little on hover.
// It only draws while it is on screen, to save battery.
// Returns null if WebGL isn't available (the page keeps its flat version).

import * as THREE from "../vendor/three.module.min.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function webglWorks() {
  try {
    const test = document.createElement("canvas");
    return Boolean(test.getContext("webgl2") || test.getContext("webgl"));
  } catch {
    return false;
  }
}

export function createPhone(holder, { screen, turn = { x: 0.08, y: -0.38 }, distance = 3.6, onScroll }) {
  if (!holder || !webglWorks()) return null;

  // ---------- scene, camera, renderer ----------

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, distance);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  holder.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(2, 3, 4);
  scene.add(keyLight);
  const rim = new THREE.PointLight(0x5fb3a8, 14, 10); // teal edge light
  rim.position.set(-2.2, 1.2, -1);
  scene.add(rim);

  // ---------- the phone: body + screen ----------

  const PHONE_W = 0.76, PHONE_H = 1.56, DEPTH = 0.08;
  const SCREEN_W = 0.70, SCREEN_H = 1.50;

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

  // the screen is a 2D canvas used as a texture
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

  phone.rotation.set(turn.x, turn.y, 0.04);

  // ---------- size ----------

  function resize() {
    const { width, height } = holder.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // step back on narrow screens so the whole phone fits
    camera.position.z = camera.aspect < 0.75 ? distance * 1.2 : distance;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(holder);
  resize();

  // ---------- mouse: tilt towards it, lift on hover ----------

  const mouse = { x: 0, y: 0 };
  let hovering = false;
  const area = holder.closest("section") || holder;
  area.addEventListener("pointermove", (e) => {
    const r = holder.getBoundingClientRect();
    mouse.x = Math.max(-1.5, Math.min(1.5, ((e.clientX - r.left) / r.width - 0.5) * 2));
    mouse.y = Math.max(-1.5, Math.min(1.5, ((e.clientY - r.top) / r.height - 0.5) * 2));
  });
  area.addEventListener("pointerleave", () => { mouse.x = 0; mouse.y = 0; });
  holder.addEventListener("pointerenter", () => { hovering = true; });
  holder.addEventListener("pointerleave", () => { hovering = false; });

  // how far the holder has travelled through the window: 0 → 1
  function scrollProgress() {
    const r = holder.getBoundingClientRect();
    const h = window.innerHeight;
    return Math.max(0, Math.min(1, (h - r.top) / (h + r.height)));
  }

  // ---------- drawing ----------

  const clock = new THREE.Clock();
  let time = 0;
  let running = false;

  function render(dt) {
    screen.draw(ctx, canvas.width, canvas.height, time, dt);
    texture.needsUpdate = true;

    const extra = onScroll ? onScroll(scrollProgress()) : { x: 0, y: 0, lift: 0 };
    const lift = hovering ? 1.05 : 1;

    phone.position.y = Math.sin(time * 1.2) * 0.035 + (extra.lift || 0);
    phone.rotation.y += (turn.y + (extra.y || 0) + mouse.x * 0.3 - phone.rotation.y) * 0.06;
    phone.rotation.x += (turn.x + (extra.x || 0) + mouse.y * 0.18 - phone.rotation.x) * 0.06;
    phone.scale.setScalar(phone.scale.x + (lift - phone.scale.x) * 0.1);
    rim.intensity += ((hovering ? 26 : 14) - rim.intensity) * 0.08;

    renderer.render(scene, camera);
  }

  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    render(dt);
    requestAnimationFrame(frame);
  }

  function play() {
    if (running) return;
    running = true;
    clock.getDelta();
    requestAnimationFrame(frame);
  }

  const ready = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    resize();
    if (reduceMotion) {
      // still picture; redrawn only when asked (e.g. the slider moves)
      time = screen.stillTime || 0;
      phone.rotation.set(turn.x, turn.y, 0.04);
      render(10);
      return;
    }
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) play();
      else running = false;
    }).observe(holder);
  });

  return {
    ready,
    // for reduced motion: draw one new frame after the content changes
    refresh() { if (!running) render(10); },
  };
}

// ---------- shape helpers ----------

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
