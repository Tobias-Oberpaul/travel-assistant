// <icon-3d>: turns an SVG into a small 3D icon that can turn. No dependencies, no WebGL.
//
// The icon is a stack of slices of the SVG, spread out in depth with CSS 3D transforms. Seen from the
// front the slices overlap and look flat; turned, the stack reads as a solid body. The shape stays
// vector, so it is sharp at every size.
//
// Two profiles:
//   extrude (default)  Identical slices: a flat shape with thickness. Slices at the back are darkened,
//                      a highlight on the front slice sweeps over the shape while it turns.
//   tube               For outline icons. Every stroke becomes a round tube: the slices get the
//                      stroke width of a circle's cross-section (widest in the middle, narrower
//                      towards front and back), and the brightness follows the surface, so the
//                      line is shaded like a tube and round caps become round ends.
//
//   <icon-3d src="logo.svg" size="40" color="#1455c0" profile="tube" interact="hover drag"></icon-3d>
//   <icon-3d svg="<svg viewBox=…>…</svg>" loading></icon-3d>
//
// Attributes (all optional except one of `src` / `svg`):
//   src      URL of an SVG file.            svg      SVG markup (wins over `src`).
//   size     Edge length in px (default 48).
//   profile  extrude | tube.                thickness  Tube: multiplies every stroke width (default 1).
//   depth    Extrude: thickness as a share of the size (default 0.16). Tubes are as deep as they are wide.
//   layers   Number of slices, or "auto" (default): about 2.5 per px of depth, 12 to 64. Fewer slices
//            show as stripes when the icon is seen edge-on; more are heavier.
//   color    Recolors every fill and stroke (CSS color); without it the original colors are kept.
//   shine    Extrude only: "off" removes the highlight.
//   mode     swing (default) | spin | follow | static: what it does on its own.
//   speed    Seconds per swing or turn (default 6).   tilt   Swing/follow range in degrees (default 30).
//   angle    Resting angle around the vertical axis in degrees (default -24).
//   elevation  Resting tilt around the horizontal axis in degrees (default -8); a stronger tilt shows the depth.
//   contrast Tube only: how strongly the tube is shaded, light in the middle and dark at the edges
//            (default 1). 0 is flat: one color, only the round silhouette stays (a line that keeps its
//            thickness when it turns).
//   gloss    Tube only: how far the lit core is shifted towards the upper left, as a share of the tube's
//            width (default 0.2); 0 centers it.
//   fan      Tube only: each slice is also turned around the vertical axis by up to this many degrees
//            (default 0), front slices one way, back slices the other. Seen from the front this is
//            invisible; seen edge-on the slices no longer collapse to zero width, so a thin flat line
//            keeps a visible band instead of vanishing at 90 degrees. 6 to 10 works well.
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

/**
 * Prepares outline icons for the tube profile: every stroke width becomes `calc(var(--k) * width)`,
 * and a slice sets `--k` to its share of the tube's width. Returns the widest stroke in user units
 * (the tube's diameter); an SVG without any stroke width has the default width 1.
 */
function tubeify(svg, thickness) {
  let widest = 0;
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    let w = null;
    if (el.hasAttribute('stroke-width')) {
      w = parseFloat(el.getAttribute('stroke-width'));
      el.removeAttribute('stroke-width');
    }
    const style = el.getAttribute('style');
    const m = style && style.match(/stroke-width\s*:\s*([\d.]+)/i);
    if (m) {
      w = parseFloat(m[1]);
      el.setAttribute('style', style.replace(/stroke-width\s*:[^;]+;?/i, ''));
    }
    if (w !== null && !Number.isNaN(w)) {
      el.style.setProperty('stroke-width', `calc(var(--k) * ${(w * thickness).toFixed(3)}px)`);
      widest = Math.max(widest, w * thickness);
    }
  }
  if (!widest) {
    svg.style.setProperty('stroke-width', `calc(var(--k) * ${thickness}px)`);
    widest = thickness;
  }
  return widest;
}

export class Icon3D extends HTMLElement {
  static observedAttributes = ['src', 'svg', 'size', 'depth', 'layers', 'color', 'shine', 'profile', 'thickness', 'gloss', 'contrast', 'fan', 'mode', 'speed', 'tilt', 'angle', 'elevation', 'interact', 'hover-speed', 'hovering', 'loading', 'loading-speed'];

  #root = this.attachShadow({ mode: 'open' });
  #scene = null;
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
  }

  attributeChangedCallback(name) {
    if (!this.isConnected) return;
    if (['src', 'svg', 'size', 'depth', 'layers', 'color', 'shine', 'profile', 'thickness', 'gloss', 'contrast', 'fan'].includes(name)) this.#build();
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

      const size = num(this.getAttribute('size'), 48);
      const scale = size / Math.max(box[2], box[3]);
      // Extrude: a share of the size. Tube: as deep as the widest stroke is wide (a round cross-section).
      const depth = tube ? tubeify(svg, Math.max(0.1, num(this.getAttribute('thickness'), 1))) * scale : size * Math.max(0, num(this.getAttribute('depth'), 0.16));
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
        if (tube) {
          // u runs from -1 (back) to 1 (front); the slice width is the circle's chord at that depth.
          // The surface seen at a distance s from the line's center is the slice with u = ±sqrt(1 - s²),
          // so brightness by |u| gives a tube shading: bright along the middle, dark towards the edges.
          // It is the same from behind, so a spinning tube does not flicker between a lit and a dark side.
          const u = clamp(t * 2 - 1, -0.985, 0.985);
          layer.style.setProperty('--k', Math.sqrt(1 - u * u).toFixed(4));
          // The lit core is shifted towards the upper left (a light from there), more for slices nearer the surface.
          const shift = -u * num(this.getAttribute('gloss'), 0.2) * depth;
          layer.style.transform = `translate3d(${shift.toFixed(3)}px, ${shift.toFixed(3)}px, ${((u * depth) / 2).toFixed(3)}px) rotateY(${(u * num(this.getAttribute('fan'), 0)).toFixed(3)}deg)`;
          const contrast = num(this.getAttribute('contrast'), 1);
          if (contrast > 0) layer.style.filter = `brightness(${(1 - 0.5 * contrast + 0.95 * contrast * Math.abs(u) ** 1.2).toFixed(3)})`;
        } else {
          layer.style.transform = `translateZ(${((t - 0.5) * depth).toFixed(3)}px)`;
          if (t < 1) layer.style.filter = `brightness(${(0.5 + 0.5 * t).toFixed(3)})`;
        }
        scene.append(layer);
      }

      let shine = null;
      if (!tube && this.getAttribute('shine') !== 'off') {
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

  #clear() {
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
    const dt = Math.min(0.05, (now - this.#last) / 1000);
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
    if (!this.#scene) return;
    this.#scene.style.transform = `rotateX(${this.#rx.toFixed(2)}deg) rotateY(${this.#ry.toFixed(2)}deg)`;
    if (this.#shine) {
      const facing = clamp(shortest(this.#ry) / 60, -1, 1);
      this.#shine.style.backgroundPosition = `${(50 + facing * 50).toFixed(1)}% 0`;
    }
  }
}

if (!customElements.get('icon-3d')) customElements.define('icon-3d', Icon3D);
