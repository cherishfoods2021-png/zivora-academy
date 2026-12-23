// Zivora Island in 3D (character world, phase 3). Loaded only when a child
// opens Zivora Island, and only on devices that can draw 3D (WebGL 2);
// island-view.js shows a plain list of the zones everywhere else.
import * as T from "/vendor/three.module.min.js";
import * as A from "/avatar3d-core.js";
import { worldClass } from "/island-core.js";
export { supported } from "/avatar3d.js";
export const IslandWorld = worldClass(T, A);
