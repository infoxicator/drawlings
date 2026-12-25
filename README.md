# Drawlings

A drawing game where children's artwork comes to life in the Aquarium, Zoo, Christmas village and My Room. The fish, dolphin, jellyfish and reef were modelled and exported using the **MCP for Blender** server and its `execute_blender_code` tool.

## Run

```sh
npm install
npm run dev
```

Open http://localhost:5173. Build a static production version with `npm run build`.

## My Room

Choose **My Room** to visit the Cozy Living Room or Kids’ Bedroom. Both starter photos come with baked depth, surface normals and cutouts, so they work without an API key. Invite up to eight saved drawings or demo friends from the three collections. Tap a friend to say hello, tap furniture to gather visitors, or choose **Toss a snack** and tap a spot in the photo. **Save my room picture** downloads the scene as a PNG.

Use **Take photo** or **Upload photo** to add a room. **Play with a simple floor** stays on the device. For furniture interaction and depth occlusion, choose **Map my room** (or **Gemini key** in the header) — if no key is saved yet, it prompts once and saves the key in this device’s `localStorage` so no environment variable is needed and it won’t keep asking. The app sends the room photo directly to Google Gemini for estimated depth, normals and object layers, and saves the finished room in IndexedDB so reopening it reuses those saved maps. Optionally, during local development you can put `GEMINI_API_KEY` in `.env.local`. Both clients authenticate to Google with `x-goog-api-key`.

For uploaded photos, the depth pass asks for bright-near grayscale over an estimated 0.5–12 metre range. The original photo, depth, normals and clickable masks share the same crop. When Gemini leaves an object unlabeled, tapping it still calls visitors to that point on the estimated surface. Previously saved rooms keep their original depth encoding.

See `scripts/room/bake_presets.py` for the starter rooms’ camera calibration and traced surfaces. The original room images and baked assets are in `public/rooms/`.

## Submarine dive

Choose **Submarine dive** to board Pelagic 07. Hold the helm to swim and slide your thumb to steer or change depth. Tap a fish beacon for assisted navigation. Send a **Snack** when in range. Follow six trails of five shell coins. Fly through bubble rings along the trails and delivery routes for a boost and a rising shell bonus. The floating numbers show how many shells each pickup adds to your wallet. Feed the requested fish, gather treasure shells, and return to the supply buoy for a docking bonus. At the dock you can hatch a little reef helper that retrieves shells, fit faster impellers, or extend the feeder’s range. Shells and upgrades are saved in this browser. On a keyboard, focus the water and use W/S for thrust, A/D to turn, the up/down arrows for depth, Space for snacks, and Shift for boost.

## Playing with a controller

Xbox and other standard controllers work in every ride and menu, including in Microsoft Edge on an Xbox. In Edge, hold **Menu** and choose **Use game controls** to hand the controller to the page. Go back to Edge's own controls when you want its cursor, for example to draw on screen.

| Control | On a ride | In menus |
| --- | --- | --- |
| Left stick or D-pad | Steer and move | Move the highlight |
| RT / LT | Forward / reverse | |
| Right stick | Submarine depth | Scroll |
| A | Snack (hold to keep feeding), or dock | Choose |
| X | Boost | |
| Y | Follow the beacon | |
| B | Hold to leave the ride | Close |

Two connected controllers both work, so children can swap without setting anything up. `src/gamepad.js` reads the controllers and `src/gamepadMenu.js` moves the highlight.

## From paper to swimming fish

1. Open **Colouring sheets** and print a sheet or download its PNG, SVG or the four-page PDF pack.
2. Colour the predefined outline. Add patterns and handwriting. Keep all four patterned corner markers clear and the paper flat.
3. Choose **Bring a fish to life**, upload a JPG, PNG or WebP photograph. The four corner markers identify the species, turn sideways photos upright and correct perspective automatically. A confident scan opens the 3D preview directly. Use **Adjust alignment** to fine-tune it; incomplete or uncertain scans ask for a check before previewing.
4. Preview the drawing on the actual Blender model, give it a name and select **Let my fish swim**.

Colours and handwriting are preserved as image pixels, rather than regenerated or converted into text. An inverse projective transform removes the photograph's perspective. Each model's body and fins use the matching planar UV coordinates. The same drawing appears on both sides of the fish. The back view mirrors the side drawing, as the model turns naturally.

There is also an on-screen drawing canvas with colours, pencil sizes, eraser and undo. The aquarium includes swimming and turning, animated tails, floating jellyfish, bubbles, feeding, pause, full-screen display, optional ocean sound and picture capture. Select a fish to inspect it, download its texture or remove it.

## Saving and privacy

Custom fish are saved in IndexedDB in this browser on this device and survive reloads. Device-only saving is the default: no drawing is sent to Supabase until you choose **Share aquarium → Share my fish**. With sharing enabled, existing and new creations are copied to Supabase, and a viewing link opens the same saved fish on a TV or another browser. The source device remains the editor; viewing devices cannot change the shared fish. Original photographs are never uploaded to Supabase. Photographs over 20 MB or below 100 pixels are rejected; HEIC must be exported as JPG. Image processing is limited to 2400 pixels on the longest side to keep memory bounded.

The application requires a browser with WebGL. Automatic alignment requires all four markers to be readable and geometrically consistent. If markers cannot be read, the app asks for a clearer photo or an explicit model selection. Conflicting and unsupported template codes cannot be previewed. Shadows, folded paper and strong glare can remain visible in the texture. The alignment preview lets you correct the crop before release.

## Optional Supabase sharing

Create a **Free** Supabase project, enable **Authentication → Sign In / Providers → Allow anonymous sign-ins**, and run `supabase/migrations/202610070001_shared_aquariums.sql` once in its SQL Editor. The migration creates the aquarium and fish tables, a hashed viewing key, device viewing memberships, and a **private** `ocean-artwork` bucket. It uses explicit row-level access policies: only the source browser's authenticated session can write; other authenticated device sessions can read after presenting the secret viewing link. No service-role key, Edge Function, or separate backend server is needed.

Copy `.env.example` to `.env.local` and set:

```dotenv
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLIC-PUBLISHABLE-KEY
```

A legacy public `VITE_SUPABASE_ANON_KEY` is also supported. Never use a secret or service-role key in frontend configuration. Restart Vite after changing these values. For Vercel or another static host, set the same build environment variables and rebuild/redeploy the frontend. Without these variables, local IndexedDB features continue to work and sharing is unavailable.

Choose **Share aquarium → Share my fish** on the iPad, then copy the viewing link or scan its QR code on another device. The link's secret stays in the URL fragment, away from normal server request logs. Anyone given that link can connect a viewing device, so treat it as an invitation. Drawings themselves cannot be downloaded without an authorized device session. These are anonymous app sessions; people do not need email accounts or a login screen.

Local saving always comes first. IndexedDB version 2 preserves the existing `fish` store and adds a durable upload/delete queue and separate shared-aquarium caches. Changes survive reloads during a Supabase outage and retry when connectivity returns, every 30 seconds while visible, or with **Sync now**. Unchanged artwork is loaded from the device cache instead of downloaded again. A viewer's own local creations are kept separate and return when choosing **Use my local aquarium**. The frontend still needs to load from its host; the cache does not make the entire website an installable offline app.

Only the processed drawing is copied online, compressed to WebP at 1000 × 640 with a 512 KB limit per artwork. The original local PNG is retained. Fish details go in Postgres; artwork goes in Storage. This keeps downloads and database use small. Supabase Free projects can pause after inactivity; cached fish remain available while the cloud connection is unavailable.

**Use my local aquarium** stops syncing on this browser; it does not delete cloud copies or revoke devices already connected. Choosing **Share my fish** again publishes this device's current collection. Keep the editor browser's data: clearing its session removes editing access, although local fish and the cloud copy can still be viewed if their respective data/link are retained. Removing a fish while sharing is active queues deletion of both its database record and artwork.

`npm test` runs the migration against an embedded PostgreSQL engine and checks owner/viewer/stranger access, private storage, write restrictions, and viewing-link validation. Browser tests cover upgrading the old IndexedDB schema and retaining newer queue work when an older upload completes. To test real sharing against a configured project with two separate browser sessions:

```sh
OCEAN_LIVE_TESTS=1 npx playwright test tests/sharing.e2e.spec.js
```

The live test creates disposable drawings, checks viewer access, local-cache isolation, and offline addition/deletion recovery, then removes its drawings. It leaves small anonymous device sessions and aquarium metadata in the test project.

## Assets

- `public/models/`: four current GLB models (plus compatibility models for saved drawings), reef GLB and editable `little-ocean.blend` source.
- `public/templates/`: four vector SVG sheets, four 200-DPI PNG sheets and the printable PDF pack.
- `output/pdf/`: original vector PDF pack.
- `src/fish.js`: shared species definitions, paper coordinate conversion and template outlines.
- `src/scan.js`: marker detection, crop validation and perspective correction.

The aquarium takes its visual direction from the supplied photograph: dark blue water, bright personalised sea creatures and a colourful sandy reef. It is an original implementation of the draw-and-swim experience.

## Blender MCP

A local Blender installation with the MCP for Blender add-on running on port 9876 is required only to regenerate assets, not to run the application. Configure the MCP server with `uvx mcp-for-blender`. Model scripts are executed through the actual MCP protocol:

```sh
node scripts/sync_templates.mjs
uv run --with mcp-for-blender python scripts/blender_mcp.py scene
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/create_fish.py
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/create_reef.py
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/enrich_reef.py
node scripts/prepare_blender_textures.mjs
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/colour_blender_scene.py
```

The source scripts currently point to this workspace path; update `ROOT` when moving the project. They add their own named objects and export only those objects. The `.blend` source includes eight coloured residents with packed drawing textures, a camera, lighting and swimming keyframes. Blender's initial scene objects and the uncoloured model library are retained but hidden. Preparing the demo textures requires the development server to be running.

Run `node scripts/sync_templates.mjs` to regenerate SVGs and the fish definition JSON from `src/fish.js` before rebuilding models after changing an outline. The current sheets are version 4 and match the revised sculpted models. Generate PNGs and the PDF with:

```sh
uv run --with reportlab --with svglib --with pypdf python scripts/create_printables.py
```

## Verification

```sh
npm test
npm run test:e2e
npm run build
```

`npm test` verifies projective correction, invalid corner handling, all four printable bounds, GLB selection and actual exported model UVs.

The Playwright suite uses the running development server, installed Chrome, touch-enabled WebKit and Firefox. Install the Playwright engines with `npx playwright install webkit firefox`. Set `PLAYWRIGHT_BASE_URL` for a server outside the default localhost port 5173. The full run includes private Aquarium sharing when the server uses the test Supabase configuration above and `OCEAN_LIVE_TESTS=1` is set.

The browser tests photograph coloured sheets with handwriting, upload them through the creator, save and reload the friend, and check the ink on the rendered 3D body. They also exercise keyboard and touch play, reduced motion, focus, first-tap audio, WebGL restoration and saved picture pixels. The Christmas proof pack includes the browser measurements, model views and timing traces. [Verification index](output/verification/christmas/INDEX.md)

## Reference style and motion update

The dolphin uses a continuous forehead and beak, tapered body, swept fins and laterally spread flukes. The tropical fish and angelfish are combined into one Tropical fish, with the shared silhouette flipped vertically. New drawings and print sheets use its updated UVs; existing saved drawings retain their original geometry to avoid distorting their artwork. Eyes and drawn facial details live in the artwork texture. The reef fish also have sculpted upper and lower lips around a shallow mouth recess, with a soft cheek-to-mouth transition. Their fins use smooth, closed membrane meshes with hinges at their actual attachment points. Demo artwork uses pencil grain and paper gaps; the white dolphin carries a rainbow contour, a heart and handwritten Lea.

Fish cruise along continuous 3D paths with arc-length integration and limited turn rates. A travelling body bend drives lateral fish strokes and vertical dolphin strokes; pectoral fins move subtly. Jellyfish pulse and trail their tentacles. Existing fish retain their swimming phase and position when another drawing joins.

`node scripts/review_models.mjs` captures actual WebGL close-ups. `node scripts/verify_motion.mjs` records a 36-second swimming review, checks motion and turn rates, verifies the dolphin's vertical tail action and confirms pause freezes the complete pose. The resulting recording, frames and measurements are in `output/verification/`.

## Template recognition

Version-5 sheets use four ArUco MIP 36h12 markers, read locally by `js-aruco2`. IDs 40–55 permanently encode species, page corner and layout version. The 1208×848 sheet keeps each marker and its white margin outside the drawing rectangle at (104,104), which is still exactly 1000×640 pixels. Existing model UVs therefore remain unchanged. Trimming the outer page whitespace enlarges the printed drawing by approximately 18% in each dimension on A4 without changing marker-to-drawing geometry; earlier version-5 printouts still align.

The scanner fits a projective transform using all 16 detected marker corners, then derives the exact drawing rectangle from the known print layout. All four markers must agree: fitting error, held-out-marker prediction error and marker size gate automatic alignment. Partial, blurry or inconsistent scans require manual review; separate copies of the same marker or mixed-species markers block preview. Overlapping inner/outer contour readings of one printed marker are merged before validating the sheet. Three markers can suggest a crop but never auto-approve it. The original pixel colours and handwriting are preserved. Perspective correction assumes flat paper; it cannot remove folds, glare or arbitrary page curvature.

Previously printed version-4 QR sheets still identify their model and offer the existing manual alignment flow. QR data is never opened as a URL. Saved fish remain compatible. Reprint the version-5 pack to use automatic alignment.

`tests/markers.test.js` checks geometric fitting, rejection cases and real printed-photo marker observations across rotation, resizing and JPEG compression. `tests/fixtures/markerPhotos.js` supplies browser fixtures with handwriting, perspective, four rotations, a blue cast and missing markers; `tests/markers.e2e.spec.js` exercises these plus upload, 3D texture transfer, movement and reload persistence. Legacy QR regressions remain in `tests/e2e.spec.js`.

### Zoo

Open **Zoo** in the navigation for a separate meadow with zebra, lion, pangolin,
elephant, buffalo, rhino, butterfly and eagle. Its colouring sheets and drawing/photo
creator use the same 1000 × 640 paper projection and local storage as the aquarium.
Zoo drawings are kept separate from aquarium collections and aquarium cloud sharing.
The habitat supports pause, gathering/feeding, tapping animals, screenshots and full screen.

The zoo builds its characters from the same traced paths used by the printable
sheets. The side profile, facial landmarks, markings and foot outlines come from
the reference. The sculpt adds depth along the third axis. Each vertex keeps its
paper coordinates as the skeleton walks or flies. The eagle unfolds its printed
wings into flight space, and the butterfly uses the sheet as its overhead view.
Children's drawings replace the sample coat, including the printed eyes and mouth.

Open an animal in **Collection** to inspect it. Drag to orbit and scroll or
pinch to zoom. The six land animals use planted feet and a shared skin across
their joints. The eagle alternates wingbeats and glides while banking in turns.

Rebuild from the repository root.

```sh
uv run --with numpy --with pillow python scripts/zoo/build_habitat.py
uv run --with scipy --with shapely --with pillow python scripts/zoo/build_geometry.py
/Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --python-exit-code 1 --python scripts/create_zoo.py -- --render
node scripts/sync_zoo_templates.mjs
```

`reference_shapes.py` is the source for the sheets. `sculpt_animals.py` adds
cross-sections, relief and the editable armatures. The original paper projection
is the first UV set. The drawing UV set extends nearby ink onto hidden surfaces
that become exposed in motion. The gallery is in `public/models/little-zoo.blend`
and the studio portraits are in `output/zoo-review/`.

The six walking animals each use one continuous skin for the torso and four
legs. Each foreleg has a separate elbow and wrist, and each hind leg has a
knee and hock. The current buffalo (IDs 152–155)
and lion (156–159) use model version 3. Their previous marker sheets load
the matching version 2 skin, as does the original square lion drawing. Zoo boards
120–151 select version 2, boards 200–231 select version 1, and aquarium boards
use 40–55. The scanner rejects mixed model generations.

For a drawing made on one of the supplied square reference images, choose the
matching species during photo alignment and enable **This is one of the original
square animal templates**. Align the whole square page; the app fits it to the new
model without stretching the drawing. Current marker sheets align automatically.

`npm test` verifies the exported paint coordinates, template bounds, both marker
generations, and the skinned wings carrying the butterfly's spots.

### Christmas

Open **Christmas** to visit the snowy workshop village. Download the eight-sheet A4 PDF or all eight PNGs in a ZIP, draw in the creator, or photograph a coloured sheet with its four corner markers visible. **Collection** keeps the drawings on this device and opens each model for orbit inspection.

**Sleigh patrol** uses WASD, arrow keys or the touch helm. Shift boosts, and Space or the Feed button tosses a candy cane to the friend marked by the beacon. Each patrol has four rounds, starting with 12 feeding stops and growing to 16 and then 20 as you complete trips. The route visits each friend before repeating. Collect stars and fly through rings on the way back to the workshop, where feeding friends earns stars for faster runners, a star sprite and a longer-range candy cane sack.

To rebuild the sheets, panel atlases and Blender gallery from the approved curves, run these commands from the project root. The print step uses headless Chrome.

```sh
python3 scripts/christmas/export_definitions.py
node scripts/christmas/generate_sheets.mjs
node scripts/christmas/print_pack.mjs
uv run --with numpy --with scipy --with shapely --with pillow python scripts/christmas/prepare_models.py
/Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 --python scripts/christmas/build_models.py
```

The first UV channel records the original paper projection. The second samples the part’s isolated coat. The character GLBs, sleigh and editable gallery are in `public/models`. Printable boards use IDs 160–191. The photo-transfer browser test writes a comparison of all eight sample coats and scanned drawings to its Playwright results directory.

To repeat the Christmas drawing checks, start the local app on port 5173 and run:

```sh
npx playwright test tests/christmasTransfer.e2e.spec.js --output=tmp/christmas-transfer
python3 scripts/christmas/transfer_report.py tmp/christmas-transfer
```

The report uses Pillow and writes the eight paper, front, orbit and reverse comparisons to `output/verification/christmas/`. Each synthetic photo (PNG or camera-style JPEG) goes through the four-marker scanner, local save, reload and collection inspector. The checks compare the photographed crayon with the original paper using the Zoo thresholds. They also measure the handwritten name, three feature marks, their isolation from neighbouring parts, and the view from the opposite side. The physical print and phone steps cover printer scaling, wax glare, shadows and camera processing. [Real-paper checklist](scripts/christmas/real-paper-check.md)

To audit closed meshes, positive volumes, UV channels and approved sheet digests, run Blender against the exported files. With the local app running, the profile script measures the village, sleigh launch and flight at desktop and phone viewport sizes.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 --python scripts/christmas/audit_models.py
node scripts/christmas/profile.mjs output/verification/christmas/performance.json
```

Aquarium starts with its own catalogue. Opening Zoo or Christmas fetches that edition’s paper definitions and scene, and starting sleigh patrol fetches the vehicle and game code. The full synchronous catalogue in `src/fish.js` is available to sheet generators.

To capture both flanks of the walking cycle and both surfaces of the owl’s wings, run `node scripts/christmas/motion_proof.mjs` against the development server. To check production requests and frame times, run `npm run build`, start `npx vite preview`, and run the commands below. The 4K sample includes the fullscreen village with Chrome’s CPU slowed fourfold.

```sh
PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/bundle_proof.mjs
PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/profile.mjs output/verification/christmas/performance.json
```

The software-renderer profile opens the village, flies the sleigh and rotates a collection portrait at 1080p with fourfold CPU throttling. The lifetime test follows all three editions in the same browser page and records heap, GPU allocations, listeners and audio connections. Run the profile against a production preview and the lifetime test against the development server.

```sh
PROFILE_SECONDS=10 PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/weak_profile.mjs output/verification/christmas/software-profile.json
CHRISTMAS_SOAK_CYCLES=72 npm run test:e2e -- tests/christmasLifetime.e2e.spec.js
```

The harsh-phone suite covers pale wax, reflected light, bowed paper, a shadow gradient, warm light, blur and JPEG compression individually and in combination. It reads the friend back from IndexedDB before comparing the three marked parts and opening its orbit view. The release evidence is indexed in [the local proof pack](output/verification/christmas/INDEX.md).

```sh
npm run test:e2e -- tests/christmasPhone.e2e.spec.js
PROFILE_CPU=6 PROFILE_SECONDS=10 PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/weak_profile.mjs output/verification/christmas/tv-profile.json
PROFILE_CPU=6 PROFILE_SECONDS=10 PROFILE_MOBILE=1 PLAYWRIGHT_BASE_URL=http://localhost:4173 node scripts/christmas/weak_profile.mjs output/verification/christmas/phone-profile.json
```
