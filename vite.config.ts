import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Adds `robots.txt` to the build (all crawlers may index everything). Emitted here instead of a
 * `public/` folder, which Vite would copy with its documentation file onto the website. Without it,
 * the static host answered `/robots.txt` with the app's HTML (Lighthouse: 13 errors, 2026-12-19).
 */
const robots = (): Plugin => ({
  name: 'robots-txt',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nAllow: /\n' });
  },
});

/**
 * Content Security Policy of the built site: only our own files, the timetable (Transitous) and,
 * for dictation, the Whisper model (Hugging Face: huggingface.co and its CDN *.hf.co). Observation
 * (2026-12-19, all requests recorded, page and worker): a page visit contacts only its own host,
 * planning adds api.transitous.org, and a first dictation adds huggingface.co and us.aws.cdn.hf.co.
 * A dedicated worker does not inherit this meta tag: the Whisper worker once fetched its runtime from
 * cdn.jsdelivr.net unnoticed (now served locally, see whisper.worker.ts). A CSP header from the host
 * would cover workers too.
 * 'wasm-unsafe-eval' runs the speech model; 'unsafe-inline' styles are React style attributes.
 * Build only: the dev server injects inline scripts that this policy would block. As a meta tag it
 * works on any static host; `frame-ancestors` needs a real header from the host.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "connect-src 'self' https://api.transitous.org https://huggingface.co https://*.hf.co",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const csp = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
});

/**
 * Applies a chosen light or dark design before the first paint (key as in src/store/theme.ts);
 * without a choice the CSS follows the system by itself. A classic script file in the build, because
 * the Content Security Policy allows no inline scripts; inline in the dev server, which has no CSP.
 */
const THEME_BOOT = "(function(){try{var t=localStorage.getItem('reiseplanung.theme.v1');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}})();\n";

/** "./" for a page at the root of the site, "../" for one in a folder such as `en/index.html`. */
const toRoot = (pagePath: string) => '../'.repeat(Math.max(0, pagePath.split('/').length - 2)) || './';

const themeBoot = (): Plugin => ({
  name: 'theme-boot',
  transformIndexHtml(_html, ctx) {
    if (ctx.path === '/index.html') return []; // the root only redirects
    if (ctx.server) return [{ tag: 'script', children: THEME_BOOT, injectTo: 'head-prepend' }];
    return [{ tag: 'script', attrs: { src: `${toRoot(ctx.path)}theme-boot.js` }, injectTo: 'head' }];
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'theme-boot.js', source: THEME_BOOT });
  },
});

/**
 * The root of the site has no app: it sends visitors to the English page (the main language), or to
 * the German one for an old `?lang=de` link, and keeps the hash. A script file like theme-boot.js
 * because of the Content Security Policy; the page's meta refresh covers browsers without JavaScript.
 */
const ROOT_REDIRECT = "(function(){var l=new URLSearchParams(location.search).get('lang');location.replace((l&&l.toLowerCase()==='de'?'de/':'en/')+location.hash)})();\n";
const rootRedirect = (): Plugin => ({
  name: 'root-redirect',
  transformIndexHtml(_html, ctx) {
    if (ctx.path !== '/index.html') return [];
    if (ctx.server) return [{ tag: 'script', children: ROOT_REDIRECT, injectTo: 'head-prepend' }];
    return [{ tag: 'script', attrs: { src: './root-redirect.js' }, injectTo: 'head' }];
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'root-redirect.js', source: ROOT_REDIRECT });
  },
});

/** The package folder (with package.json) of a bundled module inside node_modules. */
function packageDir(id: string): string | null {
  const at = id.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const rest = id.slice(at + '/node_modules/'.length).split('/');
  return id.slice(0, at + '/node_modules/'.length) + (rest[0].startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0]);
}

/**
 * Writes `third-party-licenses.txt` into the build: name, version, license and license text of every
 * package whose code is bundled (taken from the modules of the build, so it follows the imports). The
 * minified bundles drop license comments, and the MIT and Apache licenses of these packages ask for
 * their notice to ship with copies. The "Open Source" popup links the file.
 */
// Packages of the main bundle and of the Whisper worker, which Vite builds separately.
const bundledDirs = new Set<string>();
const collect = (): Plugin => ({
  name: 'third-party-licenses-collect',
  apply: 'build',
  moduleParsed(info) {
    const dir = packageDir(info.id.split('?')[0]);
    if (dir) bundledDirs.add(dir);
  },
});

const licenses = (): Plugin => {
  const dirs = bundledDirs;
  return {
    name: 'third-party-licenses',
    apply: 'build',
    moduleParsed(info) {
      const dir = packageDir(info.id.split('?')[0]);
      if (dir) dirs.add(dir);
    },
    generateBundle() {
      const parts = [...dirs]
        .map((dir) => {
          const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
          const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying|notice)(\.|$)/i.test(f));
          const text = file ? readFileSync(join(dir, file), 'utf8').trim() : `License: ${pkg.license ?? 'unknown'} (no license file in the package)`;
          return { name: `${pkg.name}@${pkg.version}`, license: pkg.license ?? 'unknown', text };
        })
        .filter((p, i, all) => all.findIndex((q) => q.name === p.name) === i)
        .sort((a, b) => a.name.localeCompare(b.name));
      // Our own license first: it also carries the notices for the logo icon (Lucide, ISC) and the
      // station data (ODbL), which are not npm packages.
      const own = readFileSync('LICENSE', 'utf8').trim();
      const head = `This website and the software in it, with their licenses.\nGenerated at build time from the bundled packages.\n\n${'='.repeat(72)}\nThis website\n${'='.repeat(72)}\n${own}\n`;
      this.emitFile({
        type: 'asset',
        fileName: 'third-party-licenses.txt',
        source: [head, ...parts.map((p) => `${'='.repeat(72)}\n${p.name} (${p.license})\n${'='.repeat(72)}\n${p.text}\n`)].join('\n'),
      });
    },
  };
};

export default defineConfig({
  plugins: [react(), robots(), csp(), themeBoot(), rootRedirect(), collect(), licenses()],
  worker: { plugins: () => [collect()] },
  // The app once per language (en/, de/), the redirecting root and the two legal pages (static HTML,
  // no app code). Both app pages share the same JavaScript and CSS files.
  build: {
    rollupOptions: {
      input: {
        root: 'index.html',
        en: 'en/index.html',
        de: 'de/index.html',
        impressum: 'impressum.html',
        datenschutz: 'datenschutz.html',
      },
    },
  },
  base: './',
});
