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
import { buildAvatar, buildCompanion, addLights, frame, stageClass } from "/avatar3d-core.js";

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
// The class lives in avatar3d-core.js so it can be tested in Node.
export const Stage = stageClass(T);
