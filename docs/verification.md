# Testing, verification and profiling

## Standard test and build commands

```sh
npm test
npm run test:e2e
npm run build
npm run test:sleigh-perf
```

- **`npm test`** (`node --test tests/*.test.js`): verifies projective correction, invalid corner handling, printable bounds, GLB selection, exported model UVs, Zoo paint coordinates and marker generations, Christmas quality checks, controller helpers (`tests/gamepad.test.js`), and Supabase sharing migrations/RLS policies against an embedded PostgreSQL engine (`@electric-sql/pglite`).
- **`npm run test:e2e`** (`playwright test`): runs against a running dev server (`http://localhost:5173` by default; override with `PLAYWRIGHT_BASE_URL`) across installed Chrome, touch-enabled WebKit and Firefox. Install the Playwright browser engines once with:

  ```sh
  npx playwright install webkit firefox
  ```

  The browser suite uploads photographed coloured sheets with handwriting, saves and reloads drawings, checks transferred ink on rendered 3D models, exercises keyboard, touch and simulated controller play (`tests/gamepad.e2e.spec.js`), and verifies reduced motion, focus, first-tap audio, WebGL restoration and saved picture pixels. Legacy QR regressions live in `tests/e2e.spec.js`; marker fitting and photo fixtures live in `tests/markers.test.js`, `tests/fixtures/markerPhotos.js` and `tests/markers.e2e.spec.js`.
- **Live Supabase sharing tests**: when the server uses a configured test Supabase project and `OCEAN_LIVE_TESTS=1` is set, the suite includes live Aquarium sharing tests (`OCEAN_LIVE_TESTS=1 npx playwright test tests/sharing.e2e.spec.js`).
- **`npm run test:sleigh-perf`**: builds the production bundle and runs `scripts/christmas/departure_budget.mjs`.

## Aquarium model and motion review

With the development server running:

```sh
node scripts/review_models.mjs
node scripts/verify_motion.mjs
```

`review_models.mjs` captures WebGL close-ups of the models. `verify_motion.mjs` records a 36-second swimming review, checks speeds and turn rates, verifies the dolphin's vertical tail motion and confirms pause freezes the complete pose. Outputs are written locally to `output/verification/` (gitignored).

## Christmas transfer, audit and performance checks

### Drawing transfer report

Start the local app on port `5173` and run (requires Pillow for `transfer_report.py`):

```sh
npx playwright test tests/christmasTransfer.e2e.spec.js --output=tmp/christmas-transfer
python3 scripts/christmas/transfer_report.py tmp/christmas-transfer
```

Each synthetic photo (PNG or camera-style JPEG) runs through the four-marker scanner, local save, reload and collection inspector, checking crayon transfer, handwritten name, feature-mark isolation and the reverse side. Comparisons are written locally to `output/verification/christmas/`. For physical printing and phone photography checks, see the [real-paper checklist](../scripts/christmas/real-paper-check.md).

### Mesh audit and motion proof

Audit closed meshes, positive volumes, UV channels and approved sheet digests in Blender, and capture both flanks of the walk cycle and both wing surfaces of the owl against the dev server:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 --python scripts/christmas/audit_models.py
node scripts/christmas/motion_proof.mjs
```

### Production bundle, profiling, soak and harsh-phone suites

Build and serve a production preview (`npm run build && npx vite preview`, default port `4173`), then run:

```sh
PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/bundle_proof.mjs
PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/profile.mjs output/verification/christmas/performance.json
PROFILE_SECONDS=10 PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/weak_profile.mjs output/verification/christmas/software-profile.json
PROFILE_CPU=6 PROFILE_SECONDS=10 PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/weak_profile.mjs output/verification/christmas/tv-profile.json
PROFILE_CPU=6 PROFILE_SECONDS=10 PROFILE_MOBILE=1 PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/weak_profile.mjs output/verification/christmas/phone-profile.json
```

Against the development server, run the lifetime soak test (cycles all three editions and tracks heap, GPU allocations, listeners and audio connections) and the harsh-phone photo suite (pale wax, glare, bowed paper, shadow gradient, warm light, blur and JPEG compression):

```sh
CHRISTMAS_SOAK_CYCLES=72 npm run test:e2e -- tests/christmasLifetime.e2e.spec.js
npm run test:e2e -- tests/christmasPhone.e2e.spec.js
```

Local generated verification summaries are written to `output/verification/christmas/INDEX.md`.
