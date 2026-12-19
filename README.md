# Travel assistant

A train-trip planner that feels like an AI chat but understands German and English free text with rules, not a language model.

> Status: exploration, open source under the MIT license. Live at https://tobias-oberpaul.github.io/travel-assistant/en/ (English) and https://tobias-oberpaul.github.io/travel-assistant/de/ (German) (GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main`).

## What it does

- Free-text input in German or English ("morgen um 9 von München nach Berlin, zu zweit", "tomorrow at 9 from Munich to Berlin, two of us") with inline completion and recognised values as editable tags; a DE/EN toggle switches the whole tool.
- A chat that asks for anything missing (destination, start, day, time, travellers, discount, class) with one-click answers.
- Real connections from open timetable data; booking is handed over by link to bahn.de, SBB or ÖBB, with the discount cards of each (BahnCard, Halbtax/GA, Vorteilscard). No prices are shown, because open data has no fares.
- Several trips side by side, like chats, with a panel to open, rename and delete them. They are saved in the browser's local storage only.
- Optional dictation: speech is transcribed locally in the browser with Whisper and then handled like typed text.

Intended behaviour is specified in [requirements.md](requirements.md); implementation notes live beside the code, starting at [the project navigation](Reiseplanung%20-%20Exploration-documentation.md).

## Run locally

Requires Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

`npm run tool:icon3d` opens the icon tool (SVG to turning 3D icon) in [tools/icon3d](tools/icon3d/icon3d-documentation.md). `npm run build` type-checks and bundles; `npm run test:lang` checks recognition in both languages against stored expectations; `npm run --silent docs:finish` checks the documentation structure.

## Data sources and privacy

- Timetable: [Transitous](https://transitous.org) (MOTIS 2 on open GTFS data). Usage requires an open-source, non-commercial project, light traffic (below about 720 routing requests per day) and visible attribution, see the [usage policy](https://transitous.org/api/) and [sources](https://transitous.org/sources/). The app credits its sources in the "Open Source" popup in the bottom-right corner. Requests send start, destination, day, time and options; not the device position.
- Photos on the example cards: [Unsplash](https://unsplash.com/license) (Unsplash License, no attribution required; credited anyway in the "Open Source" popup): Munich by Anastasiya Dalenka, Vienna by Leyre, Cologne by Roman Bürki. Stored as 128 px squares in `src/assets/examples/`.
- Stations: [Trainline station database](https://github.com/trainline-eu/stations), ODbL 1.0.
- Logo: drawn with [three.js](https://threejs.org) (MIT), loaded on demand, in your browser with WebGL.
- Assistant avatar: the mesh gradient of [Paper Shaders](https://shaders.paper.design) (Apache-2.0), drawn locally with WebGL.
- Trips: stay in the browser (local storage) and are never sent anywhere; clearing the site data deletes them.
- Dictation: [Whisper](https://huggingface.co/onnx-community/whisper-base) via transformers.js; the model (about 30 MB, more with WebGPU) is downloaded from Hugging Face only when someone dictates for the first time, then kept by the browser and prepared from there on later visits; audio stays on the device.
- Network: a page visit loads only the site's own files. Planning a trip asks Transitous; the first dictation loads the model from Hugging Face, later visits use the copy in the browser. The speech runtime is served by the site itself. The built site allows no other hosts (Content Security Policy in `vite.config.ts`; as a meta tag it does not cover the dictation worker, a header from the host would).
- Licenses of the bundled software: `third-party-licenses.txt` in the built site, linked in the "Open Source" popup.

## License

MIT, see [LICENSE](LICENSE). The station data in `src/data/stations-de.json` is under ODbL 1.0, the logo (the "map-pin-check" icon of [Lucide](https://lucide.dev)) under the ISC license; both notices are in `LICENSE`.
