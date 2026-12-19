# main
React entry point.

`main.tsx` renders `App` in `StrictMode` into `#root` and imports the global stylesheet. It sets the favicon ([favicon](favicon-documentation.md)). In development it unregisters service workers left on the same localhost port by other projects (they served an old app before this one) and reloads once; caches are kept because they hold the Whisper model. The app itself registers no service worker.
