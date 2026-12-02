# Postly studio UI (new)

React + Vite + TypeScript. Style: Editorial Warm. English and Arabic (right to left).
The old `autopilot-ui` folder is not touched by this app.

## Run it

1. `node -v` (needs 20.19+ or 22.12+)
2. `npm install`
3. `Copy-Item .env.example .env.local` (only needed to change the backend address; default is http://127.0.0.1:8000)
4. Start the backend as usual, then `npm run dev`
5. Open http://localhost:5174 (the old app, if running, stays on 5173)
6. Check the build: `npm run build`

The dev server forwards `/api` and `/auth` to the backend, so no CORS change is needed.

## Where things are

- `src/styles/tokens.css`: all colours, fonts and spacing.
- `src/i18n/strings.ts`: all English and Arabic texts.
- `src/pages/`: one file per page.
- `src/brand.ts`: the app name.
