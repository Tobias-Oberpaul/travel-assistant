// The three.js part of <icon-3d profile="tube">, in its own module so that three.js is only loaded
// (and only the parts used here are bundled) when a tube icon is shown.
import {
  AmbientLight,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const RAD = Math.PI / 180;

/**
 * Builds the 3D icon: one tube per line (a `TubeGeometry` along the line's center, so the cross
 * section is a real circle), a sphere on each open end (round caps), all in one group that turns.
 *
 * lines     `{ points: [x, y][], closed, width, dot }` in SVG user units (see `sampleStrokes`).
 * box       The SVG's viewBox `[x, y, w, h]`.
 * size      Edge length of the icon in px; scale = size / max(w, h) maps user units to px.
 * thickness Multiplier of every stroke width.
 * contrast  0 = flat (one color, a line of constant thickness); more adds light and shade.
 * color     CSS color.
 * Returns `{ canvas, render(rx, ry), dispose() }`; rx and ry are CSS-style angles in degrees.
 * Throws when WebGL is not available.
 */
export function createTubeView({ lines, box, size, thickness, contrast, color }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const scale = size / Math.max(box[2], box[3]);
  // The canvas is larger than the icon so that a turning icon is not cropped. Its size and offset are
  // whole CSS px: a fractional size or position makes the browser resample the canvas, which blurs it.
  const pad = Math.max(2, Math.round(size * 0.15));
  const view = size + 2 * pad;
  const canvas = renderer.domElement;
  canvas.style.cssText = `position:absolute;left:${-pad}px;top:${-pad}px;width:${view}px;height:${view}px;pointer-events:none`;
  // Rendered at twice the device resolution and scaled down by exactly 2: on top of the multisampling
  // this smooths the edges of thin lines close to the plain SVG.
  let watch = null;
  const fit = () => {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    renderer.setPixelRatio(Math.min(dpr * 2, 6));
    renderer.setSize(view, view, false);
    // Moving the window to a screen with another resolution (or zooming) changes the ratio.
    watch?.removeEventListener('change', onChange);
    watch = matchMedia(`(resolution: ${dpr}dppx)`);
    watch.addEventListener('change', onChange);
  };
  const onChange = () => {
    fit();
    renderer.render(scene, camera);
  };
  renderer.setClearColor(0x000000, 0);

  const paint = new Color(color);
  const material = contrast > 0 ? new MeshLambertMaterial({ color: paint }) : new MeshBasicMaterial({ color: paint });
  const scene = new Scene();
  if (contrast > 0) {
    const c = Math.min(contrast, 1);
    scene.add(new AmbientLight(0xffffff, 2.2 - 1.2 * c));
    const sun = new DirectionalLight(0xffffff, 2.4 * Math.min(contrast, 1.5));
    sun.position.set(-1, 1, 2); // from the upper left, in front
    scene.add(sun);
  }

  const group = new Group();
  scene.add(group);
  const geometries = [];
  const cx = box[0] + box[2] / 2;
  const cy = box[1] + box[3] / 2;
  for (const { points, closed, width, dot } of lines) {
    const radius = (width * thickness * scale) / 2;
    const vectors = points.map(([x, y]) => new Vector3((x - cx) * scale, -(y - cy) * scale, 0));
    if (dot) {
      const ball = new SphereGeometry(radius, 16, 12);
      geometries.push(ball);
      const mesh = new Mesh(ball, material);
      mesh.position.copy(vectors[0]);
      group.add(mesh);
      continue;
    }
    const curve = new CatmullRomCurve3(vectors, closed, 'centripetal');
    const tube = new TubeGeometry(curve, clamp(vectors.length * 2, 16, 1600), radius, 14, closed);
    geometries.push(tube);
    group.add(new Mesh(tube, material));
    if (!closed) {
      const ball = new SphereGeometry(radius, 16, 12);
      geometries.push(ball);
      for (const end of [vectors[0], vectors[vectors.length - 1]]) {
        const cap = new Mesh(ball, material);
        cap.position.copy(end);
        group.add(cap);
      }
    }
  }

  // A slight perspective: the camera is five icon sizes away.
  const distance = size * 5;
  const camera = new PerspectiveCamera(2 * Math.atan(view / 2 / distance) / RAD, 1, distance / 10, distance * 2);
  camera.position.set(0, 0, distance);

  fit();

  return {
    canvas,
    render(rx, ry) {
      // CSS turns around x downwards; three.js has y upwards, hence the sign of x.
      group.rotation.set(-rx * RAD, ry * RAD, 0, 'XYZ');
      renderer.render(scene, camera);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      material.dispose();
      renderer.dispose();
      watch?.removeEventListener('change', onChange);
      renderer.forceContextLoss(); // browsers allow only about 16 WebGL contexts
      renderer.domElement.remove();
    },
  };
}
