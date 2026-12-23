// Zivora 3D avatars in the browser (owner's choice of 3D, 23 Dec 2026).
// Loaded on demand by avatar-view.js with import("/avatar3d.js"), so pages that
// show no avatar never download three.js. If the device can't draw 3D
// (no WebGL 2), avatar-view.js falls back to the 2D drawing.
//
// - Stage: the live, turnable avatar in My avatar (drag to turn, it blinks and
//   can wave), with the child's companion beside them. It draws only while it
//   is on screen.
// - snapshot(): a still picture of an avatar for buttons, tabs and "Hello",
//   drawn with one shared renderer and kept for re-use.
import * as T from "/vendor/three.module.min.js";
import { buildAvatar, buildCompanion, addLights, frame } from "/avatar3d-core.js";

const core = () => window.ZivoraAvatarCore;
const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

let support = null;
export function supported() {
  if (support !== null) return support;
  try { support = Boolean(document.createElement("canvas").getContext("webgl2")); } catch { support = false; }
  return support;
}

function bgColour(look) {
  const L = core().normalize(look);
  const o = core().GROUPS.find(g => g.key === "bg").options.find(x => x[0] === L.bg);
  return o ? o[2] : "#CFEFDC";
}

// ---------- stills ----------
let shot = null;
const cache = new Map();
function shooter() {
  if (shot) return shot;
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  const scene = new T.Scene();
  addLights(T, scene);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  shot = { canvas, renderer, scene, camera };
  return shot;
}
export function snapshot(look, size = 96, kind = "bust") {
  const L = core().normalize(look);
  const px = Math.min(256, Math.round(size * Math.min(window.devicePixelRatio || 1, 2)));
  const key = JSON.stringify(L) + "|" + px + "|" + kind;
  if (cache.has(key)) return cache.get(key);
  const s = shooter();
  s.renderer.setSize(px, px, false);
  s.scene.background = new T.Color(bgColour(L));
  frame(T, s.camera, kind);
  // kind "buddy": the look's companion alone (an empty circle for none).
  const a = kind === "buddy" ? buildCompanion(T, L.companion) || { root: new T.Group(), dispose() {} } : buildAvatar(T, core(), L);
  a.root.rotation.y = kind === "buddy" ? 0.35 : 0.25;
  if (kind === "buddy") s.scene.background = new T.Color("#CFE6F7");
  s.scene.add(a.root);
  s.renderer.render(s.scene, s.camera);
  const url = s.canvas.toDataURL("image/png");
  s.scene.remove(a.root);
  a.dispose();
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  cache.set(key, url);
  return url;
}

// ---------- the live stage ----------
export class Stage {
  constructor(host, look) {
    this.host = host;
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.ratio);
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute("aria-hidden", "true");
    host.replaceChildren(this.canvas);
    this.scene = new T.Scene();
    addLights(T, this.scene);
    const ground = new T.Mesh(new T.CircleGeometry(1.25, 40), new T.MeshBasicMaterial({ color: 0x1b3a6b, transparent: true, opacity: 0.18 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0.01; this.scene.add(ground); this.ground = ground;
    this.buddyShadow = new T.Mesh(new T.CircleGeometry(0.8, 32), ground.material); this.buddyShadow.rotation.x = -Math.PI / 2; this.buddyShadow.position.set(1.5, 0.01, 0.2);
    this.camera = new T.PerspectiveCamera(32, 1, 0.1, 100);
    frame(T, this.camera, "full");
    this.turn = 0.35; this.spin = false; this.waveUntil = 0; this.nextBlink = 0;
    this.slow = 0; this.frames = 0; this.last = performance.now();
    this.set(look);
    // Drag (or swipe) to turn.
    let x = null;
    this.canvas.style.touchAction = "pan-y";
    this.canvas.addEventListener("pointerdown", e => { x = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener("pointermove", e => { if (x === null) return; this.turn += (e.clientX - x) * 0.012; x = e.clientX; this.kick(); });
    const end = () => { x = null; };
    this.canvas.addEventListener("pointerup", end); this.canvas.addEventListener("pointercancel", end);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    // Draw only while the stage is on screen and the page is visible.
    this.visible = false;
    this.io = new IntersectionObserver(es => { this.visible = es.some(e => e.isIntersecting); this.kick(); });
    this.io.observe(host);
    this.onShow = () => { if (!document.hidden) this.kick(); };
    document.addEventListener("visibilitychange", this.onShow);
    this.loop = this.loop.bind(this);
    this.kick();
  }
  set(look) {
    const L = core().normalize(look);
    if (this.avatar) { this.scene.remove(this.avatar.root); this.avatar.dispose(); }
    this.avatar = buildAvatar(T, core(), L);
    this.scene.add(this.avatar.root);
    // The child's companion stands beside them (phase 2).
    if (this.buddyId !== L.companion) {
      if (this.buddy) { this.scene.remove(this.buddy.root); this.buddy.dispose(); }
      this.buddy = buildCompanion(T, L.companion);
      this.buddyId = L.companion;
      if (this.buddy) { this.buddy.root.position.set(1.5, 0, 0.2); this.buddy.root.scale.setScalar(1.15); this.buddy.root.rotation.y = -0.35; this.scene.add(this.buddy.root); }
      frame(T, this.camera, this.buddy ? "pair" : "full");
      if (this.buddy) this.scene.add(this.buddyShadow); else this.scene.remove(this.buddyShadow);
      this.ground.position.x = this.buddy ? -0.9 : 0;
    }
    this.avatar.root.position.x = this.buddy ? -0.9 : 0;
    this.kick();
  }
  wave() { this.waveUntil = performance.now() + 2200; this.kick(); }
  toggleSpin() { this.spin = !this.spin; this.kick(); return this.spin; }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.kick();
  }
  kick() { if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.loop); }
  loop(now) {
    this.raf = 0;
    if (this.gone || !this.visible || document.hidden) return;
    const a = this.avatar, t = now / 1000, still = reduced();
    if (!still) {
      if (this.spin) this.turn += 0.012;
      a.root.position.y = Math.sin(t * 2) * 0.04;
      const b = this.buddy;
      if (b) {
        b.root.position.y = Math.abs(Math.sin(t * 2.4 + 1)) * 0.08;
        if (b.tail) b.tail.rotation.z = 0.7 + Math.sin(t * 5) * 0.25;
        if (b.star) { b.star.rotation.y = t * 2; b.star.position.y = 1.75 + Math.sin(t * 3) * 0.06; }
      }
      a.head.rotation.z = Math.sin(t * 1.3) * 0.04;
      if (now > this.nextBlink) {
        const all = a.eyes.concat(this.buddy ? this.buddy.eyes : []);
        for (const e of all) e.scale.y = 0.12;
        if (now > this.nextBlink + 130) { for (const e of all) e.scale.y = 1; this.nextBlink = now + 2200 + Math.random() * 2500; }
      }
    }
    a.root.rotation.y = this.turn;
    if (a.rightArm) {
      if (now < this.waveUntil) a.rightArm.rotation.z = 2.6 + Math.sin(t * 14) * 0.35;
      else a.rightArm.rotation.z += (0.18 - a.rightArm.rotation.z) * 0.15;
    }
    this.renderer.render(this.scene, this.camera);
    // On a slow device, draw a little less sharp.
    this.frames++;
    if (now - this.last >= 1000) {
      const fps = this.frames * 1000 / (now - this.last); this.frames = 0; this.last = now;
      if (fps < 40 && this.ratio > 1 && ++this.slow >= 3) { this.ratio = 1; this.renderer.setPixelRatio(1); this.resize(); }
      else if (fps >= 40) this.slow = 0;
    }
    // Keep moving unless the child asked for less motion and nothing is happening.
    if (!still || this.spin || now < this.waveUntil + 600) this.kick();
  }
  dispose() {
    this.gone = true;
    this.ro.disconnect(); this.io.disconnect();
    document.removeEventListener("visibilitychange", this.onShow);
    if (this.avatar) this.avatar.dispose();
    if (this.buddy) this.buddy.dispose();
    this.renderer.dispose();
  }
}
