# Partners Wayfinder

Indoor wayfinding for commercial real estate tours. Prospects scan a QR code on the wall, the floor plan opens on their phone, and the plan auto-rotates as they turn so it stays oriented to the direction they are facing.

- Vite + vanilla TypeScript, no framework
- Tailwind CSS
- Static SPA, no backend
- Property config is committed JSON in `/properties/`
- Deploys to Vercel

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:5173` for the landing page.

### Test on your iPhone over local wifi

1. Make sure your Mac and iPhone are on the same network.
2. Find your Mac's LAN IP. The `vite --host` server prints both URLs at startup, e.g. `http://192.168.1.42:5173`.
3. On the iPhone, open Safari and visit:
   `http://YOUR-MAC-IP:5173/tour?p=demo-suite&a=entrance`
4. Tap **Calibrate compass** when the overlay appears. iOS will prompt for motion access; tap Allow.
5. Turn around the room. The plan should rotate so your forward direction stays at the top of the screen.

If iOS does not show the motion permission prompt, you may need to enable it in **Settings &rarr; Safari &rarr; Motion & Orientation Access**.

## URLs

The router is hash-based so the app deploys cleanly to any static host (including GitHub Pages, which has no SPA fallback).

- `#/` landing page (lists demo properties)
- `#/tour?p={slug}&a={anchor-id}` prospect view (this is what QR codes encode)
- `#/admin` broker setup (unlinked from public nav)

When deployed to `https://YOU.github.io/partners-wayfinder/`, a tour URL looks like
`https://YOU.github.io/partners-wayfinder/#/tour?p=demo-suite&a=entrance`.

## Adding a property

1. Open `/admin`.
2. Fill in name, address, and any north rotation.
3. Upload a floor plan (SVG, PNG, or JPG).
4. Tap on the plan to drop anchors. Drag dots to reposition; tap a dot to rename or delete.
5. Click **Download property JSON** and **Print QR sheet**.
6. Move the downloaded `{slug}.json` into `/properties/`.
7. Move the floor plan image into `/public/floorplans/{slug}.{ext}` (must match the path inside the JSON).
8. Commit and push. Vercel rebuilds automatically.

The admin page is unauthenticated. Bookmark it; do not link it from public pages. **TODO: add password auth before going to production.**

## Property JSON schema

```json
{
  "slug": "demo-suite",
  "name": "Demo Suite, Floor 22",
  "address": "1234 Main St, Houston TX",
  "floorPlanImage": "/floorplans/demo-suite.svg",
  "imageWidth": 1200,
  "imageHeight": 800,
  "northRotationDeg": 0,
  "pixelsPerMeter": 50,
  "anchors": [
    { "id": "entrance", "label": "Suite Entrance", "x": 200, "y": 150 }
  ]
}
```

- `northRotationDeg` is the real-world bearing (clockwise from true north) that the top of the floor plan image points to. If your plan's top points east, set 90.
- `pixelsPerMeter` is used by the step counter to translate stride length into pixel movement on the plan.
- Anchor coordinates `(x, y)` are in image pixels.

## Compass and orientation notes

- iOS Safari uses `event.webkitCompassHeading` (CW from true north). Android uses `event.alpha` from `deviceorientationabsolute`, converted via `(360 - alpha) % 360`. If only relative orientation is available, the heading may drift; we surface this in the calibration status text.
- Headings are smoothed with a low-pass filter (factor 0.18). Differences are wrapped across the 0/360 boundary.
- Magnetometers near steel framing, electrical equipment, and elevators are noisy. If the heading on iPhone seems wildly off, do the figure-8 calibration motion: hold the phone in front of you and gently sweep it in a figure-8 pattern for a few seconds.
- The step counter uses peak detection on accelerometer magnitude with a 320 ms minimum step interval. Drift is expected; the **Re-anchor** button on the tour view resets position to the current QR anchor.

## Build & deploy

```bash
npm run build
```

The output is a static SPA in `dist/`.

### Deploy to GitHub Pages (recommended, free HTTPS, no extra accounts)

A workflow at `.github/workflows/deploy.yml` builds and deploys on every push to `main`.

1. Create a new GitHub repo (web UI or `gh repo create partners-wayfinder --public --source=. --remote=origin`).
2. From the project root: `git init && git add . && git commit -m "initial"` then `git push -u origin main`.
3. On the GitHub repo page, go to **Settings &rarr; Pages** and set **Source = GitHub Actions**.
4. The Actions tab will show the build running. When it finishes, your site is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`.
5. Use that base URL in the admin tool when generating QR codes.

The workflow sets `VITE_BASE=/REPO-NAME/` from the GitHub repo name automatically, so asset paths resolve correctly under the subpath.

### Deploy to Vercel (alternative)

`vercel.json` is also included for the alternative path. Vercel auto-detects Vite. With Vercel you get a root-domain URL (no subpath), and `VITE_BASE` stays at `/`.

## Project layout

```
partners-wayfinder/
  src/
    main.ts                  Entry, route dispatch
    pages/
      landing.ts
      tour.ts                Prospect view
      admin.ts               Broker setup
    lib/
      compass.ts             Heading + low-pass smoothing
      stepCounter.ts         Accelerometer step detection
      transform.ts           Map rotation + marker projection
      properties.ts          Glob-imports /properties/*.json at build time
      brand.ts               Color tokens
    styles.css               Tailwind base + custom rules for the map stage
  properties/                One JSON file per property/floor
  public/floorplans/         Floor plan images (one per property)
  index.html
  vite.config.ts
  tailwind.config.ts
  postcss.config.js
  vercel.json
  package.json
```

## Out of scope for v1

- Authentication
- Backend, database, server code
- Multi-floor buildings (one floor per slug for now)
- Visual SLAM / ARKit positioning
- Routed pathfinding (the "walk to" arrow is a straight line)
- Analytics
- Offline-first PWA install
- Custom font files (uses Georgia / Arial system fallbacks)
