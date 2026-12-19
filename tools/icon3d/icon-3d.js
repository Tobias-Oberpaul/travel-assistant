// <icon-3d>: turns an SVG into a small 3D icon that can turn.
//
// Two profiles:
//   extrude (default)  For solid shapes. A stack of identical slices of the SVG, spread out in depth
//                      with CSS 3D transforms: a flat shape with thickness. Slices at the back are
//                      darkened, a highlight on the front slice sweeps over the shape while it turns.
//                      No dependencies, no WebGL.
//   tube               For outline icons. Real 3D geometry (three.js, loaded on demand, see
//                      tube-3d.js): every stroke becomes a tube with a round cross section, open ends
//                      get a sphere. Without WebGL the flat icon is shown.
//
//   <icon-3d src="logo.svg" size="40" color="#1455c0" profile="tube" interact="hover drag"></icon-3d>
//   <icon-3d svg="<svg viewBox=…>…</svg>" loading></icon-3d>
//
// Attributes (all optional except one of `src` / `svg`):
//   src      URL of an SVG file.            svg      SVG markup (wins over `src`).
//   size     Edge length in px (default 48).
//   profile  extrude | tube.                thickness  Tube: multiplies every stroke width (default 1).
//   depth    Extrude: thickness as a share of the size (default 0.16). Tubes are as deep as they are wide.
//   layers   Extrude: number of slices, or "auto" (default): about 2.5 per px of depth, 12 to 64. Fewer
//            slices show as stripes when the icon is seen edge-on; more are heavier.
//   color    Recolors every fill and stroke (CSS color); without it the original colors are kept.
//   shine    Extrude only: "off" removes the highlight.
//   mode     swing (default) | spin | follow | static: what it does on its own.
//   speed    Seconds per swing or turn (default 6).   tilt   Swing/follow range in degrees (default 30).
//   angle    Resting angle around the vertical axis in degrees (default -24).
//   elevation  Resting tilt around the horizontal axis in degrees (default -8); a stronger tilt shows the depth.
//   contrast Tube only: how strongly the tube is lit, light in the middle and dark at the edges
//            (default 1). 0 is flat: one color, only the round silhouette stays (a line that keeps its
//            thickness when it turns).
//   interact Space-separated: `hover` spins while the pointer is over the icon, `drag` lets the user
//            grab and turn it freely (with a little inertia); afterwards it eases back to its pose.
//   hover-speed  Seconds per turn while hovered (default 3).
//   hovering Boolean: counts as hovered although the pointer is elsewhere (for a label next to the icon
//            that should make it spin too). Needs `interact` to contain `hover`.
//   loading  Boolean: spins fast whatever the mode, for use as a loading placeholder.
//   loading-speed  Seconds per turn while loading (default 1.4).
//
// With `prefers-reduced-motion` nothing moves by itself: no spinning, no easing back; the icon rests at
// `angle` and can still be turned by hand.

const STYLE = `
:host { display: inline-block; position: relative; width: var(--s); height: var(--s); perspective: calc(var(--s) * 5); vertical-align: middle; line-height: 0; user-select: none; -webkit-user-select: none; }
:host([interact~="drag"]) { cursor: grab; touch-action: none; }
:host(.dragging) { cursor: grabbing; }
.scene { position: absolute; inset: 0; transform-style: preserve-3d; will-change: transform; }
.flat, .gl { position: absolute; pointer-events: none; }
.flat { inset: 0; width: 100%; height: 100%; }
.gl { left: -15%; top: -15%; width: 130%; height: 130%; }
.layer, .shine { position: absolute; left: 50%; top: 50%; width: var(--w); height: var(--h); margin: calc(var(--h) / -2) 0 0 calc(var(--w) / -2); overflow: visible; }
.shine { -webkit-mask: var(--mask) center / 100% 100% no-repeat; mask: var(--mask) center / 100% 100% no-repeat;
  background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 0.75) 50%, transparent 62%) 50% 0 / 300% 100% no-repeat; pointer-events: none; }
`;

const num = (v, fallback) => (v === null || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const shortest = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Parses and cleans SVG markup; returns what the slices need. Throws for anything that is not an SVG. */
export function parseSvg(markup, color) {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('Not a valid SVG');
  for (const el of svg.querySelectorAll('script, foreignObject, iframe, object, embed')) el.remove();
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      const name = a.name.toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'xlink:href') && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
    }
  }
  let box = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box.some(Number.isNaN)) box = [0, 0, num(parseFloat(svg.getAttribute('width')), 24), num(parseFloat(svg.getAttribute('height')), 24)];
  svg.setAttribute('viewBox', box.join(' '));
  svg.setAttribute('width', String(box[2]));
  svg.setAttribute('height', String(box[3]));
  if (color) recolor(svg);
  return { box, svg };
}

/** Every fill and stroke (also in style attributes) becomes `currentColor`, so one `color` drives them. */
function recolor(svg) {
  const paint = (v) => (v && v.trim() !== 'none' && v.trim() !== 'transparent' ? 'currentColor' : v);
  if (!svg.hasAttribute('fill')) svg.setAttribute('fill', 'currentColor');
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const prop of ['fill', 'stroke']) if (el.hasAttribute(prop)) el.setAttribute(prop, paint(el.getAttribute(prop)));
    const style = el.getAttribute('style');
    if (style) el.setAttribute('style', style.replace(/(^|;)\s*(fill|stroke)\s*:\s*([^;]+)/gi, (_, s, p, v) => `${s}${p}:${paint(v)}`));
  }
}

/** Value of a presentation property of `el` or the nearest ancestor that sets it (attribute or style). */
function inherited(el, svg, prop) {
  for (let n = el; n; n = n.parentElement) {
    const m = (n.getAttribute('style') || '').match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i'));
    const v = m ? m[1].trim() : n.getAttribute(prop);
    if (v !== null && v !== '') return v;
    if (n === svg) break;
  }
  return null;
}

/**
 * Turns the strokes of an outline icon into center lines for the tube profile: every shape with a
 * stroke is sampled along its outline (the browser measures it), a path with several subpaths becomes
 * several lines, and a line that ends where it starts is closed. Returns `{ points, closed, width }`
 * with points in user units and the stroke width in user units (`dot: true` for a zero-length line, which is only a sphere). Filled shapes without a stroke are
 * not supported (a tube has no area).
 */
function sampleStrokes(svg) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  const clone = svg.cloneNode(true);
  holder.append(clone);
  document.body.append(holder);
  const lines = [];
  try {
    for (const el of clone.querySelectorAll('path, circle, ellipse, line, polyline, polygon, rect')) {
      const stroke = inherited(el, clone, 'stroke');
      if (!stroke || stroke === 'none') continue;
      const width = parseFloat(inherited(el, clone, 'stroke-width') ?? '1');
      const length = el.getTotalLength();
      if (!(length > 0)) continue;
      if (length < 0.05) {
        // Dots ("M16.5 29h.01M31.5 29h.01"): no line to follow, just a sphere each. Several dots in one
        // path are found by their absolute "M x y"; the browser cannot measure them separately.
        const starts = [...(el.getAttribute('d') || '').matchAll(/M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        const spots = starts.length ? starts : [[el.getPointAtLength(0).x, el.getPointAtLength(0).y]];
        for (const spot of spots) lines.push({ points: [spot], closed: false, width, dot: true });
        continue;
      }
      const count = clamp(Math.ceil(length / 0.25), 8, 800);
      const step = length / count;
      // The browser skips the jump of a new subpath ("M"): a gap far larger than a step marks it.
      let run = [];
      const runs = [run];
      let last = null;
      for (let i = 0; i <= count; i++) {
        const p = el.getPointAtLength(i * step);
        if (last && Math.hypot(p.x - last.x, p.y - last.y) > 3 * step + 0.01) runs.push((run = []));
        run.push([p.x, p.y]);
        last = p;
      }
      for (const points of runs) {
        if (points.length < 2) continue;
        const a = points[0];
        const b = points[points.length - 1];
        const closed = points.length > 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) < step * 0.75;
        lines.push({ points: closed ? points.slice(0, -1) : points, closed, width });
      }
    }
  } finally {
    holder.remove();
  }
  return lines;
}

export class Icon3D extends HTMLElement {
  static observedAttributes = ['src', 'svg', 'size', 'depth', 'layers', 'color', 'shine', 'profile', 'thickness', 'contrast', 'mode', 'speed', 'tilt', 'angle', 'elevation', 'interact', 'hover-speed', 'hovering', 'loading', 'loading-speed'];

  #root = this.attachShadow({ mode: 'open' });
  #scene = null;
  #gl = null; // tube profile: the three.js view of tube-3d.js
  #shine = null;
  #rx = -8;
  #ry = -24;
  #vx = 0; // angular velocity after a release, degrees per second
  #vy = 0;
  #last = 0;
  #raf = 0;
  #visible = true;
  #hover = false;
  #dragging = false;
  #touched = false; // turned by hand: with reduced motion it then stays where it was left
  #drag = { x: 0, y: 0, t: 0 };
  #pointer = null;
  #io = null;
  #built = false;
  #token = 0;
  #reduced = matchMedia('(prefers-reduced-motion: reduce)');

  get loading() {
    return this.hasAttribute('loading');
  }
  set loading(v) {
    this.toggleAttribute('loading', !!v);
  }
  get hovering() {
    return this.hasAttribute('hovering');
  }
  set hovering(v) {
    this.toggleAttribute('hovering', !!v);
  }
  get mode() {
    return this.getAttribute('mode') || 'swing';
  }
  set mode(v) {
    this.setAttribute('mode', v);
  }

  #can(what) {
    return (this.getAttribute('interact') || '').split(/\s+/).includes(what);
  }

  connectedCallback() {
    this.#io = new IntersectionObserver((entries) => {
      this.#visible = entries.some((e) => e.isIntersecting);
      this.#wake();
    });
    this.#io.observe(this);
    addEventListener('pointermove', this.#onPointer, { passive: true });
    addEventListener('pointerup', this.#onUp);
    addEventListener('pointercancel', this.#onUp);
    this.addEventListener('pointerenter', this.#onEnter);
    this.addEventListener('pointerleave', this.#onLeave);
    this.addEventListener('pointerdown', this.#onDown);
    this.addEventListener('dragstart', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', this.#wake);
    this.#reduced.addEventListener('change', this.#wake);
    this.#build();
  }

  disconnectedCallback() {
    this.#io?.disconnect();
    removeEventListener('pointermove', this.#onPointer);
    removeEventListener('pointerup', this.#onUp);
    removeEventListener('pointercancel', this.#onUp);
    this.removeEventListener('pointerenter', this.#onEnter);
    this.removeEventListener('pointerleave', this.#onLeave);
    this.removeEventListener('pointerdown', this.#onDown);
    document.removeEventListener('visibilitychange', this.#wake);
    this.#reduced.removeEventListener('change', this.#wake);
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
    this.#disposeGl();
    this.#built = false;
  }

  attributeChangedCallback(name) {
    if (!this.isConnected) return;
    if (['src', 'svg', 'size', 'depth', 'layers', 'color', 'shine', 'profile', 'thickness', 'contrast'].includes(name)) this.#build();
    else this.#wake();
  }

  async #build() {
    const token = ++this.#token;
    let markup = this.getAttribute('svg');
    try {
      if (!markup && this.getAttribute('src')) markup = await (await fetch(this.getAttribute('src'))).text();
      if (token !== this.#token) return; // a newer build started meanwhile
      if (!markup) return this.#clear();
      const color = this.getAttribute('color');
      const tube = this.getAttribute('profile') === 'tube';
      const { box, svg } = parseSvg(markup, color);
      if (tube) return await this.#buildTube(box, svg, token);

      const size = num(this.getAttribute('size'), 48);
      const scale = size / Math.max(box[2], box[3]);
      // Extrude: a share of the size. Tube: as deep as the widest stroke is wide (a round cross-section).
      const depth = size * Math.max(0, num(this.getAttribute('depth'), 0.16));
      const wanted = this.getAttribute('layers');
      const layers = !wanted || wanted === 'auto' ? Math.max(12, Math.min(64, Math.ceil(depth * 2.5))) : Math.max(1, Math.min(96, Math.round(num(wanted, 24))));
      this.style.setProperty('--s', `${size}px`);
      this.style.setProperty('--w', `${box[2] * scale}px`);
      this.style.setProperty('--h', `${box[3] * scale}px`);
      this.style.color = color || '';

      // One <symbol> holds the shape; the slices only reference it.
      const NS = 'http://www.w3.org/2000/svg';
      const holder = document.createElementNS(NS, 'svg');
      holder.setAttribute('width', '0');
      holder.setAttribute('height', '0');
      holder.style.position = 'absolute';
      const symbol = document.createElementNS(NS, 'symbol');
      symbol.id = 's';
      symbol.setAttribute('viewBox', box.join(' '));
      for (const a of [...svg.attributes]) {
        if (!/^(xmlns|width|height|viewBox|preserveAspectRatio|id|x|y|version)/i.test(a.name)) symbol.setAttribute(a.name, a.value);
      }
      for (const child of [...svg.childNodes]) symbol.append(document.importNode(child, true));
      holder.append(symbol);

      const scene = document.createElement('div');
      scene.className = 'scene';
      for (let i = 0; i < layers; i++) {
        const t = layers === 1 ? 1 : i / (layers - 1); // 0 = back, 1 = front
        const layer = document.createElementNS(NS, 'svg');
        layer.setAttribute('class', 'layer');
        layer.setAttribute('viewBox', box.join(' '));
        layer.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(NS, 'use');
        use.setAttribute('href', '#s');
        layer.append(use);
        layer.style.transform = `translateZ(${((t - 0.5) * depth).toFixed(3)}px)`;
        if (t < 1) layer.style.filter = `brightness(${(0.5 + 0.5 * t).toFixed(3)})`;
        scene.append(layer);
      }

      let shine = null;
      if (this.getAttribute('shine') !== 'off') {
        shine = document.createElement('div');
        shine.className = 'shine';
        shine.style.setProperty('--mask', `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}")`);
        shine.style.transform = `translateZ(${(depth / 2 + 0.3).toFixed(3)}px)`;
        scene.append(shine);
      }

      const style = document.createElement('style');
      style.textContent = STYLE;
      this.#root.replaceChildren(style, holder, scene);
      this.#scene = scene;
      this.#shine = shine;
      this.#built = true;
      this.#apply();
      this.#wake();
    } catch (err) {
      if (token === this.#token) {
        this.#clear();
        console.warn('<icon-3d>', err);
      }
    }
  }

  /**
   * Tube profile: real geometry, see tube-3d.js. Every stroke becomes a tube along its center line,
   * open ends get a sphere (round caps), and the whole icon turns as one object. three.js loads on
   * demand; until then (and without WebGL) the flat icon is shown.
   */
  async #buildTube(box, svg, token) {
    const size = num(this.getAttribute('size'), 48);
    const thickness = Math.max(0.1, num(this.getAttribute('thickness'), 1));
    this.style.setProperty('--s', `${size}px`);
    this.style.color = this.getAttribute('color') || '';

    // The flat icon with the same line thickness, shown until the 3D view is ready.
    const flat = svg.cloneNode(true);
    flat.setAttribute('class', 'flat');
    flat.removeAttribute('width');
    flat.removeAttribute('height');
    flat.style.strokeWidth = String((parseFloat(inherited(flat, flat, 'stroke-width') ?? '1') || 1) * thickness);
    flat.style.overflow = 'visible';
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.#disposeGl();
    this.#root.replaceChildren(style, flat);
    this.#scene = null;
    this.#built = false;

    const lines = sampleStrokes(svg);
    const { createTubeView } = await import('./tube-3d.js'); // loads three.js on demand
    if (token !== this.#token) return;
    let tubeView;
    try {
      tubeView = createTubeView({
        lines,
        box,
        size,
        thickness,
        contrast: Math.max(0, num(this.getAttribute('contrast'), 1)),
        color: this.getAttribute('color') || getComputedStyle(this).color || '#000',
      });
    } catch {
      return; // no WebGL: the flat icon stays
    }
    tubeView.canvas.setAttribute('class', 'gl');
    this.#gl = tubeView;
    this.#root.append(tubeView.canvas);
    this.#built = true;
    this.#apply(); // the first frame; then the flat placeholder can go
    flat.remove();
    this.#wake();
  }

  #disposeGl() {
    this.#gl?.dispose();
    this.#gl = null;
  }

  #clear() {
    this.#disposeGl();
    this.#root.replaceChildren();
    this.#scene = null;
    this.#built = false;
  }

  #onEnter = () => {
    this.#hover = true;
    this.#wake();
  };
  #onLeave = () => {
    this.#hover = false;
    this.#wake();
  };

  #onDown = (e) => {
    if (!this.#can('drag') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.#dragging = true;
    this.#touched = true;
    this.#drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    this.#vx = this.#vy = 0;
    this.classList.add('dragging');
    this.setPointerCapture?.(e.pointerId);
    e.preventDefault();
    this.#wake();
  };

  #onUp = () => {
    if (!this.#dragging) return;
    this.#dragging = false;
    this.classList.remove('dragging');
    if (this.#reduced.matches) this.#vx = this.#vy = 0; // no inertia, it stays where it is
    this.#wake();
  };

  #onPointer = (e) => {
    this.#pointer = { x: e.clientX, y: e.clientY };
    if (this.#dragging) {
      // Grabbing the front and pulling to the right turns it to the right.
      const now = performance.now();
      const dt = Math.max(0.001, (now - this.#drag.t) / 1000);
      const k = 0.7; // degrees per px
      const dx = e.clientX - this.#drag.x;
      const dy = e.clientY - this.#drag.y;
      this.#ry += dx * k;
      this.#rx -= dy * k;
      this.#vy = clamp(0.5 * this.#vy + 0.5 * ((dx * k) / dt), -720, 720);
      this.#vx = clamp(0.5 * this.#vx + 0.5 * ((-dy * k) / dt), -720, 720);
      this.#drag = { x: e.clientX, y: e.clientY, t: now };
      this.#apply();
    }
    this.#wake();
  };

  #wake = () => {
    if (this.#raf || !this.#built || !this.#visible || document.hidden) return;
    this.#last = performance.now();
    this.#raf = requestAnimationFrame(this.#tick);
  };

  #tick = (now) => {
    this.#raf = 0;
    // The frame time can lie before `#last` (taken with performance.now() when the loop was woken, in a
    // frame that began earlier): a negative step would push the icon away from its pose and stop the loop.
    const dt = clamp((now - this.#last) / 1000, 0.001, 0.05);
    this.#last = now;
    const reduced = this.#reduced.matches;
    const rest = { rx: num(this.getAttribute('elevation'), -8), ry: num(this.getAttribute('angle'), -24) };
    const tilt = num(this.getAttribute('tilt'), 30);
    const speed = Math.max(0.2, num(this.getAttribute('speed'), 6));
    let moving = false;

    if (this.#dragging) {
      moving = true; // the pose follows the pointer, see #onPointer
    } else if (Math.abs(this.#vx) + Math.abs(this.#vy) > 8) {
      // Let go: keep turning and slow down.
      this.#ry += this.#vy * dt;
      this.#rx += this.#vx * dt;
      const f = Math.exp(-dt * 2.5);
      this.#vx *= f;
      this.#vy *= f;
      moving = true;
    } else {
      this.#vx = this.#vy = 0;
      let target = rest;
      let period = 0; // > 0: turning continuously
      if (!reduced) {
        if (this.loading) period = num(this.getAttribute('loading-speed'), 1.4);
        else if ((this.#hover || this.hasAttribute('hovering')) && this.#can('hover')) period = num(this.getAttribute('hover-speed'), 3);
        else if (this.mode === 'spin') period = speed;
        else if (this.mode === 'swing') {
          target = { rx: rest.rx + 3 * Math.sin((now / 1000 / speed) * 2 * Math.PI * 1.4), ry: tilt * Math.sin((now / 1000 / speed) * 2 * Math.PI) };
          moving = true;
        } else if (this.mode === 'follow' && this.#pointer) {
          const r = this.getBoundingClientRect();
          const nx = clamp((this.#pointer.x - (r.left + r.width / 2)) / (innerWidth / 2), -1, 1);
          const ny = clamp((this.#pointer.y - (r.top + r.height / 2)) / (innerHeight / 2), -1, 1);
          target = { rx: rest.rx - ny * tilt * 0.7, ry: nx * tilt };
        }
      }
      if (period > 0) {
        this.#ry += (360 * dt) / Math.max(0.2, period);
        this.#rx += shortest(rest.rx - this.#rx) * (1 - Math.exp(-dt * 6));
        moving = true;
      } else {
        // Ease to the target along the shortest way (also back from a free rotation). With reduced
        // motion: jump to the resting pose once, and leave it alone after the user has turned it.
        const k = reduced ? (this.#touched ? 0 : 1) : 1 - Math.exp(-dt * 7);
        const dy = shortest(target.ry - this.#ry);
        const dx = shortest(target.rx - this.#rx);
        this.#ry += dy * k;
        this.#rx += dx * k;
        if (k > 0 && (Math.abs(dy) > 0.05 || Math.abs(dx) > 0.05)) moving = true;
      }
    }
    this.#ry = ((this.#ry % 360) + 360) % 360;
    this.#rx = ((this.#rx % 360) + 360) % 360;
    this.#apply();
    if (moving) this.#raf = requestAnimationFrame(this.#tick);
  };

  #apply() {
    if (this.#gl) return this.#gl.render(this.#rx, this.#ry);
    if (!this.#scene) return;
    this.#scene.style.transform = `rotateX(${this.#rx.toFixed(2)}deg) rotateY(${this.#ry.toFixed(2)}deg)`;
    if (this.#shine) {
      const facing = clamp(shortest(this.#ry) / 60, -1, 1);
      this.#shine.style.backgroundPosition = `${(50 + facing * 50).toFixed(1)}% 0`;
    }
  }
}

if (!customElements.get('icon-3d')) customElements.define('icon-3d', Icon3D);
