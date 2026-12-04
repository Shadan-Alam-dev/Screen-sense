// phone3d.js: the 3D phone in the "Android app" band (Three.js)
//
// The phone's screen shows a feed that scrolls by itself. Every few
// seconds the scrolling stops and a ScreenSense alert slides down,
// which is what the Android app will do. The phone floats and turns
// a little towards the mouse.
//
// If WebGL or Three.js isn't available, the flat notification cards
// in the HTML stay on screen instead.

import * as THREE from "../vendor/three.module.min.js";

const holder = document.getElementById("phone3d");
const visual = holder && holder.closest(".band-visual");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (holder && visual && webglWorks()) start();

function webglWorks() {
  try {
    const test = document.createElement("canvas");
    return Boolean(test.getContext("webgl2") || test.getContext("webgl"));
  } catch {
    return false;
  }
}

function start() {
  // ---------- scene, camera, renderer ----------

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 3.6);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  holder.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 3, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0x5fb3a8, 14, 10); // teal edge light
  rim.position.set(-2.2, 1.2, -1);
  scene.add(rim);

  // ---------- the phone ----------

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

  // the screen is a canvas we draw on, used as a texture
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 600;
  screenCanvas.height = 1286;
  const ctx = screenCanvas.getContext("2d");
  const texture = new THREE.CanvasTexture(screenCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const screenGeo = new THREE.ShapeGeometry(roundedRect(SCREEN_W, SCREEN_H, 0.09), 16);
  setUVs(screenGeo, SCREEN_W, SCREEN_H);
  const screen = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: texture }));
  screen.position.z = DEPTH / 2 + 0.014;
  phone.add(screen);

  phone.rotation.set(0.08, -0.38, 0.04);

  // ---------- drawing the screen ----------

  const W = screenCanvas.width, H = screenCanvas.height;
  const POST_H = 560;
  const POST_COLORS = [["#2c6e66", "#5fb3a8"], ["#8a4b3c", "#f29b7f"], ["#7a6331", "#e8b04b"], ["#3b4a6b", "#8ea3cf"]];
  const CYCLE = 8;           // seconds: scroll, stop, alert, scroll again
  let scrollPos = 0;

  function drawScreen(time, dt) {
    const phase = time % CYCLE;

    // feed speed: full, then slows down, stops for the alert, starts again
    let speed = 1;
    if (phase > 3.2 && phase < 4) speed = 1 - (phase - 3.2) / 0.8;
    else if (phase >= 4 && phase < 7.3) speed = 0;
    else if (phase >= 7.3) speed = (phase - 7.3) / 0.7;
    scrollPos += 260 * speed * dt;

    ctx.fillStyle = "#0f1215";
    ctx.fillRect(0, 0, W, H);

    // feed
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 150, W, H - 150);
    ctx.clip();
    const first = Math.floor(scrollPos / POST_H);
    for (let i = first; i < first + 4; i++) {
      drawPost(150 + i * POST_H - scrollPos, POST_COLORS[((i % 4) + 4) % 4]);
    }
    ctx.restore();

    // top bar
    ctx.fillStyle = "#0f1215";
    ctx.fillRect(0, 0, W, 150);
    ctx.fillStyle = "#f6f5f1";
    ctx.font = "600 28px Inter, sans-serif";
    ctx.fillText("9:41", 52, 62);
    ctx.fillRect(W - 96, 44, 42, 20);
    ctx.font = "600 36px 'Space Grotesk', Inter, sans-serif";
    ctx.fillText("For you", 40, 128);

    // alert: slides down while the feed is stopped
    let show = 0;
    if (phase >= 4 && phase < 4.45) show = easeOut((phase - 4) / 0.45);
    else if (phase >= 4.45 && phase < 6.9) show = 1;
    else if (phase >= 6.9 && phase < 7.3) show = 1 - easeOut((phase - 6.9) / 0.4);
    if (show > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${0.45 * show})`;
      ctx.fillRect(0, 0, W, H);
      drawAlert(-240 + 330 * show);
    }

    // home bar
    ctx.fillStyle = "rgba(246, 245, 241, 0.55)";
    roundRectPath(W / 2 - 90, H - 34, 180, 8, 4);
    ctx.fill();

    texture.needsUpdate = true;
  }

  function drawPost(y, [dark, light]) {
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(70, y + 44, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2f36";
    roundRectPath(108, y + 28, 170, 14, 7); ctx.fill();
    roundRectPath(108, y + 52, 110, 12, 6); ctx.fill();

    const grad = ctx.createLinearGradient(0, y + 90, W, y + 440);
    grad.addColorStop(0, dark);
    grad.addColorStop(1, light);
    ctx.fillStyle = grad;
    roundRectPath(30, y + 90, W - 60, 350, 28);
    ctx.fill();

    ctx.fillStyle = "#2a2f36";
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(56 + k * 56, y + 478, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    roundRectPath(40, y + 512, 300, 12, 6); ctx.fill();
  }

  function drawAlert(y) {
    ctx.fillStyle = "rgba(246, 245, 241, 0.97)";
    roundRectPath(26, y, W - 52, 210, 34);
    ctx.fill();

    // ScreenSense ring icon
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#cfe6e2";
    ctx.beginPath(); ctx.arc(92, y + 72, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#0f766e";
    ctx.beginPath(); ctx.arc(92, y + 72, 26, -Math.PI / 2, Math.PI * 0.35); ctx.stroke();

    ctx.fillStyle = "#6b7280";
    ctx.font = "500 22px Inter, sans-serif";
    ctx.fillText("ScreenSense · now", 140, y + 60);
    ctx.fillStyle = "#15181d";
    ctx.font = "600 31px Inter, sans-serif";
    ctx.fillText("30 min on Instagram", 140, y + 100);
    ctx.fillStyle = "#3f4650";
    ctx.font = "400 24px Inter, sans-serif";
    ctx.fillText("That's 1h 12m today. Close it", 140, y + 146);
    ctx.fillText("and take a 5-minute break?", 140, y + 178);
  }

  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- size ----------

  function resize() {
    const { width, height } = holder.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // keep the whole phone visible on narrow screens
    camera.position.z = camera.aspect < 0.75 ? 4.4 : 3.6;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(holder);
  resize();

  // ---------- mouse: the phone turns a little towards it ----------

  const target = { x: 0, y: 0 };
  visual.closest("section").addEventListener("pointermove", (e) => {
    const r = holder.getBoundingClientRect();
    target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    target.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  visual.closest("section").addEventListener("pointerleave", () => { target.x = 0; target.y = 0; });

  // ---------- loop (only while the band is on screen) ----------

  const clock = new THREE.Clock();
  let running = false;
  let time = 0;

  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;

    drawScreen(time, dt);
    phone.position.y = Math.sin(time * 1.2) * 0.035;
    phone.rotation.y += (-0.38 + target.x * 0.3 - phone.rotation.y) * 0.05;
    phone.rotation.x += (0.08 + target.y * 0.18 - phone.rotation.x) * 0.05;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function play() {
    if (running) return;
    running = true;
    clock.getDelta();
    requestAnimationFrame(frame);
  }

  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    visual.classList.add("has-3d");
    resize();

    if (reduceMotion) {
      // one still picture with the alert showing
      drawScreen(5, 0);
      renderer.render(scene, camera);
      return;
    }
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) play();
      else running = false;
    }).observe(holder);
  });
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

// map the screen texture from corner to corner
function setUVs(geometry, w, h) {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / w + 0.5;
    uv[i * 2 + 1] = pos.getY(i) / h + 0.5;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}
