// <icon-3d>: turns an SVG into a small 3D icon that can turn. No dependencies, no WebGL.
//
// The icon is a stack of identical slices of the SVG, spread out in depth with CSS 3D transforms.
// Seen from the front the slices overlap and look flat; turned, the stack reads as a solid body.
// Slices at the back are darkened for depth, a highlight on the front slice sweeps over the shape
// while it turns. The shape stays vector, so it is sharp at every size.
//
//   <icon-3d src="logo.svg" size="40" color="#1455c0" mode="follow"></icon-3d>
//   <icon-3d svg="<svg viewBox=…>…</svg>" loading></icon-3d>
//
// Attributes (all optional except one of `src` / `svg`):
//   src      URL of an SVG file.            svg      SVG markup (wins over `src`).
//   size     Edge length in px (default 48).
//   depth    Thickness as a share of the size (default 0.16).
//   layers   Number of slices, or "auto" (default): about 2.5 per px of depth, 12 to 64. Fewer slices
//            show as stripes when the icon is seen edge-on; more are heavier.
//   color    Recolors every fill and stroke (CSS color); without it the original colors are kept.
//   mode     swing (default) | spin | follow | static.
//   speed    Seconds per swing or turn (default 6).   tilt   Swing/follow range in degrees (default 30).
//   angle    Resting angle in degrees for `static` (default -24).
//   loading  Boolean: spins fast whatever the mode, for use as a loading placeholder.
//   loading-speed  Seconds per turn while loading (default 1.4).
//   shine    "off" removes the highlight.
//
// With `prefers-reduced-motion` nothing moves: the icon rests at `angle`.

const STYLE = `
:host { display: inline-block; position: relative; width: var(--s); height: var(--s); perspective: calc(var(--s) * 5); vertical-align: middle; line-height: 0; }
.scene { position: absolute; inset: 0; transform-style: preserve-3d; will-change: transform; }
.layer, .shine { position: absolute; left: 50%; top: 50%; width: var(--w); height: var(--h); margin: calc(var(--h) / -2) 0 0 calc(var(--w) / -2); overflow: visible; }
.shine { -webkit-mask: var(--mask) center / 100% 100% no-repeat; mask: var(--mask) center / 100% 100% no-repeat;
  background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 0.75) 50%, transparent 62%) 50% 0 / 300% 100% no-repeat; pointer-events: none; }
`;

const num = (v, fallback) => (v === null || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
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

export class Icon3D extends HTMLElement {
  static observedAttributes = ['src', 'svg', 'size', 'depth', 'layers', 'color', 'shine', 'mode', 'speed', 'tilt', 'angle', 'loading', 'loading-speed'];

  #root = this.attachShadow({ mode: 'open' });
  #scene = null;
  #shine = null;
  #rx = -8;
  #ry = -24;
  #last = 0;
  #raf = 0;
  #visible = true;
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
  get mode() {
    return this.getAttribute('mode') || 'swing';
  }
  set mode(v) {
    this.setAttribute('mode', v);
  }

  connectedCallback() {
    this.#io = new IntersectionObserver((entries) => {
      this.#visible = entries.some((e) => e.isIntersecting);
      this.#wake();
    });
    this.#io.observe(this);
    addEventListener('pointermove', this.#onPointer, { passive: true });
    document.addEventListener('visibilitychange', this.#wake);
    this.#reduced.addEventListener('change', this.#wake);
    this.#build();
  }

  disconnectedCallback() {
    this.#io?.disconnect();
    removeEventListener('pointermove', this.#onPointer);
    document.removeEventListener('visibilitychange', this.#wake);
    this.#reduced.removeEventListener('change', this.#wake);
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  attributeChangedCallback(name) {
    if (!this.isConnected) return;
    if (['src', 'svg', 'size', 'depth', 'layers', 'color', 'shine'].includes(name)) this.#build();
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
      const { box, svg } = parseSvg(markup, color);

      const size = num(this.getAttribute('size'), 48);
      const depth = size * Math.max(0, num(this.getAttribute('depth'), 0.16));
      const wanted = this.getAttribute('layers');
      const layers = !wanted || wanted === 'auto' ? Math.max(12, Math.min(64, Math.ceil(depth * 2.5))) : Math.max(1, Math.min(96, Math.round(num(wanted, 24))));
      const scale = size / Math.max(box[2], box[3]);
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

  #clear() {
    this.#root.replaceChildren();
    this.#scene = null;
    this.#built = false;
  }

  #onPointer = (e) => {
    this.#pointer = { x: e.clientX, y: e.clientY };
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
    const rest = { rx: -8, ry: num(this.getAttribute('angle'), -24) };
    const tilt = num(this.getAttribute('tilt'), 30);
    const speed = Math.max(0.2, num(this.getAttribute('speed'), 6));
    let moving = false;
    let target = rest;
    let spin = false;

    if (!this.#reduced.matches) {
      if (this.loading) spin = true;
      else if (this.mode === 'spin') spin = true;
      else if (this.mode === 'swing') {
        target = { rx: -8 + 3 * Math.sin((now / 1000 / speed) * 2 * Math.PI * 1.4), ry: tilt * Math.sin((now / 1000 / speed) * 2 * Math.PI) };
        moving = true;
      } else if (this.mode === 'follow' && this.#pointer) {
        const r = this.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, (this.#pointer.x - (r.left + r.width / 2)) / (innerWidth / 2)));
        const ny = Math.max(-1, Math.min(1, (this.#pointer.y - (r.top + r.height / 2)) / (innerHeight / 2)));
        target = { rx: -8 - ny * tilt * 0.7, ry: nx * tilt };
      }
    }

    if (spin) {
      const period = this.loading ? num(this.getAttribute('loading-speed'), 1.4) : speed;
      this.#ry += (360 * dt) / Math.max(0.2, period);
      this.#rx += (rest.rx - this.#rx) * (1 - Math.exp(-dt * 6));
      moving = true;
    } else {
      const k = 1 - Math.exp(-dt * 7); // ease to the target along the shortest way
      const dy = shortest(target.ry - this.#ry);
      const dx = target.rx - this.#rx;
      this.#ry += dy * k;
      this.#rx += dx * k;
      if (Math.abs(dy) > 0.05 || Math.abs(dx) > 0.05) moving = true;
    }
    this.#ry = ((this.#ry % 360) + 360) % 360;
    this.#apply();
    if (moving) this.#raf = requestAnimationFrame(this.#tick);
  };

  #apply() {
    if (!this.#scene) return;
    this.#scene.style.transform = `rotateX(${this.#rx.toFixed(2)}deg) rotateY(${this.#ry.toFixed(2)}deg)`;
    if (this.#shine) {
      const facing = Math.max(-1, Math.min(1, shortest(this.#ry) / 60));
      this.#shine.style.backgroundPosition = `${(50 + facing * 50).toFixed(1)}% 0`;
    }
  }
}

if (!customElements.get('icon-3d')) customElements.define('icon-3d', Icon3D);
