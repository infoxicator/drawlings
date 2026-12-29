# Drawlings

Turn children's drawings into living 3D characters that swim, roam, fly and visit photos of your home — right in the browser.

Play live at **[drawlings.vercel.app](https://drawlings.vercel.app)**.

![Drawlings Aquarium with colourful demo fish swimming above a sandy coral reef](docs/screenshots/aquarium-hero.webp)

## See it in action

### From colouring sheet to snowy sleigh ride

Built with the kids over a weekend: colour a sheet, snap one photo, and the drawing comes alive in 3D in the Christmas village and sleigh ride ([watch the original post, 28 s](https://x.com/Infoxicador/status/2129226651439694271)).

<a href="https://x.com/Infoxicador/status/2129226651439694271"><img src="docs/screenshots/launch-video.webp" width="300" alt="Animated preview: a coloured snowman sheet is photographed, a drawn penguin comes alive in 3D in the Christmas village, and the sleigh flies through star rings"></a>

### Visiting your own room

Upload a photo of a room and watch saved drawings roam around it ([watch the original post, 27 s](https://x.com/Infoxicador/status/2131792206092529984)).

<a href="https://x.com/Infoxicador/status/2131792206092529984"><img src="docs/screenshots/my-room-video.webp" width="600" alt="Animated preview: 3D characters made from drawings roam around a photo of a living room and find a snack"></a>

## Four worlds

### Aquarium & Submarine dive

Watch custom or built-in tropical fish, pufferfish, dolphins and jellyfish swim over a sandy coral reef, with feeding, pause, full-screen display, optional ocean sound and picture capture. Tap a fish in **Collection** to inspect it, download its texture or remove it.

Choose **Submarine dive** to board **Pelagic 07**. Feed the requested fish, follow trails of shell coins and bubble rings for streaks and speed boosts, and return to the supply buoy for a docking bonus. Spend shells at the dock on turbo impellers, a reef helper that fetches shells, a long-range feeder, a shell magnet or a bubble jet. Shells and upgrades stay saved in this browser.

![Pelagic 07 submarine diving through a bubble ring toward Bubbles and Lea the dolphin](docs/screenshots/submarine-dive.webp)

### Zoo & Safari drive

Open **Zoo** for a sunny meadow shared by zebra, lion, pangolin, elephant, buffalo, rhino, butterfly and eagle. Tap animals to say hello, gather them for snacks, or open **Collection** to orbit and zoom around any model.

Take the jeep out on **Safari drive** to visit viewing stops across the meadow, follow dirt roads for extra speed, pass under wooden arches and collect trail tokens. Return to the ranger station to fit all-terrain tyres, adopt a trail dog, extend snack range or add a token magnet and rally turbo.

![Safari jeep driving under a wooden arch past the West Meadow sign toward Willow the elephant and Flutter the butterfly](docs/screenshots/safari-drive.webp)

### Christmas village & Sleigh patrol

Open **Christmas** to visit the snowy workshop village with Santa, reindeer, snowman, elf, penguin, polar bear, gingerbread and snowy owl. Download the eight-sheet A4 PDF or PNG ZIP pack, draw on screen, or photograph a coloured sheet.

Launch **Sleigh patrol** to deliver candy canes across four rounds — starting with 12 feeding stops and growing to 16 and 20 as you complete trips, visiting each friend before repeating. Collect stars and ornaments and fly through star rings on the way back to the Toy Workshop to unlock polished runners, a star sprite, a longer-range candy cane sack, a starlight magnet and aurora bells.

![Red sleigh gliding beside Santa under glowing star rings in the snowy Christmas village](docs/screenshots/sleigh-patrol.webp)

### My Room

Open **My Room** to invite up to eight saved drawings or demo friends from Aquarium, Zoo and Christmas into a room photo. Both starter rooms (**Cozy Living Room** and **Kids' Bedroom**) include baked depth maps, surface normals and furniture cutouts, so they work without an API key.

Tap a friend to say hello, tap furniture to call visitors over, choose **Toss a snack**, or download the scene as a PNG. Use **Take photo** or **Upload photo** to add your own room: **Play with a simple floor** stays entirely on the device, while **Map my room** uses Google Gemini for depth occlusion and clickable furniture layers.

![Cozy Living Room in My Room with Lea the dolphin, Bubbles, Pudding the penguin and Sunny the lion visiting alongside the visitor picker](docs/screenshots/my-room.webp)

## From paper to 3D character

1. **Print a sheet**: open **Colouring sheets** to print directly or download SVG, PNG, PDF packs (Aquarium and Christmas) or the Christmas PNG ZIP.
2. **Colour on paper**: add patterns, crayon strokes and handwriting. Keep all four patterned corner markers clear and the paper flat.
3. **Photograph and upload**: choose **Bring a fish / animal / friend to life** and upload a JPG, PNG or WebP photo. Four ArUco corner markers identify the species, turn sideways photos upright and remove perspective automatically. Confident scans open the 3D preview straight away; partial or tricky photos open **Adjust alignment** first.
4. **Release into the world**: preview the drawing wrapped onto the real 3D model, give it a name and send it in.

Colours and handwriting are kept as real image pixels — never regenerated or converted into text. An inverse projective transform flattens the photograph onto the model's 1000 × 640 paper UV coordinates so the drawing stays intact as the character swims, walks or flies.

No printer nearby? Use the built-in **Draw on screen** canvas with colour swatches, a custom colour picker, pencil size slider, eraser and undo (plus arrow-key drawing in Zoo and Christmas).

![On-screen drawing studio colouring a Zoo butterfly with colour swatches, pencil size slider, eraser and undo](docs/screenshots/draw-on-screen.webp)

For marker ID ranges, legacy QR and square-template support, and Blender rebuild steps, see [docs/templates-and-assets.md](docs/templates-and-assets.md).

## How to play

### Touch and mouse

- Tap characters to say hello, use the stage controls to feed, pause, toggle sound, enter fullscreen or save a PNG picture, and open **Collection** to inspect models (drag to orbit, scroll or pinch to zoom).
- During a ride, hold and slide the on-screen helm to steer (and the right-hand depth stick in Submarine dive), tap the target beacon for assisted navigation, and press **Snack** / **Feed** or **Boost**.

### Keyboard

Focus the 3D scene during a ride:

- `W` `A` `S` `D` or arrow keys — steer and move
- `Q` / `E` — dive or rise in Submarine dive (or focus the depth slider and use `Up` / `Down` arrows)
- `Space` — toss a snack or candy cane
- `Shift` — boost
- `Esc` — exit fullscreen or leave the ride

### Controller (including Edge on Xbox)

Xbox and other standard controllers work in every ride and menu (`src/gamepad.js`, `src/gamepadMenu.js`), including in Microsoft Edge on an Xbox. Edge starts out using both sticks for its own cursor and sends the page only the D-pad. Hold **Menu** and choose **Use game controls** to hand it the whole controller; switch back to Edge's own controls when you want its cursor, for example to draw on screen. **Controller** in the header shows these steps with a live test of both sticks, and a ride shows a reminder on an Xbox until the page receives the controller. Two connected controllers work at once so children can swap without setting anything up.

> Note: controller support was verified with a simulated controller in Playwright (`tests/gamepad.e2e.spec.js`), not tested on a physical Xbox.

| Control | On a ride | In menus |
| --- | --- | --- |
| Left stick or D-pad | Steer and move | Move the highlight |
| RT / LT | Forward / reverse | |
| Right stick | Submarine depth | Scroll |
| A | Snack (hold to keep feeding), or dock | Choose |
| X | Boost | |
| Y | Follow the beacon | |
| B | Hold to leave the ride | Close |

![Snowy Christmas village showing the yellow controller highlight around the active Christmas tab](docs/screenshots/controller-menu.webp)

![Submarine dive with a controller showing the A, B, X and Y button badges on Snack, Surface, Boost and the Bubbles beacon](docs/screenshots/controller-ride.webp)

## Saving, sharing and privacy

- **Device-only by default**: drawings are saved locally in IndexedDB in this browser and survive reloads. No drawing or photo is sent to a server unless you opt into sharing or Gemini room mapping.
- **Browser and photo limits**: requires WebGL. Drawing photos must be JPG, PNG or WebP, at least 100 pixels on each side and under 20 MB (export HEIC as JPG); processing is capped at 2400 pixels on the longest side. Room photos must be under 30 MB and at least 120 pixels on each side.
- **Lighter 3D after a crash**: a browser that loses its 3D graphics uses less graphics memory for the next week (up to 720p, without the zoo's real-time tree shadow pass; animal contact shadows stay on). Add `?quality=light` or `?quality=full` to the address to choose. If an Xbox, or a browser that has shown 3D before, switches it off, the 2D version appears with the browser's own message, where 3D last stopped, and **Try 3D again**. An Xbox keeps smooth full-resolution 3D without panel blur or the zoo's real-time shadow pass, and is recognised by its graphics driver because Edge there can introduce itself as a PC.
- **Zoo loading**: the meadow and animals load in small batches, bake their static walking stance into the mesh, downscale near-uniform sample coat parts, build their shaders one model at a time, and reach the graphics chip a few megabytes per frame (`createReveal` in `src/sceneResources.js`), instead of all at once.
- **Optional sharing (Supabase)**: no drawing is sent to Supabase until you choose **Share drawings → Share my drawings**, which shares your Aquarium, Zoo and Christmas drawings together. Original photographs are never uploaded — only the processed 1000 × 640 texture (up to 512 KB) and the drawing's name, artist and type are stored. The viewing link's secret stays in the URL fragment, away from normal server request logs. Anyone given that link can connect a viewing device, so treat it as an invitation. Viewers connect with anonymous sessions and cannot edit shared drawings. If you started sharing when only Aquarium drawings were included, Zoo and Christmas stay on your device until you choose **Share Zoo and Christmas too**. Choosing **Use my own drawings** stops syncing on this browser without deleting cloud copies or revoking connected viewers.
- **Optional My Room mapping (Google Gemini)**: both starter rooms and **Play with a simple floor** stay completely on the device. Choosing **Map my room** (or **Gemini key** in the header) prompts once and saves your key in this device's `localStorage` (or uses `GEMINI_API_KEY` from `.env.local` in local development). Photos are sent directly to Google Gemini with `x-goog-api-key` for depth, surface normals and object layers, and the resulting maps are saved in IndexedDB so reopening the room reuses them.

See [docs/sharing-and-privacy.md](docs/sharing-and-privacy.md) for the full Supabase setup steps, row-level security design and room-mapping details.

## Quick start

```sh
npm install
npm run dev
```

Open `http://localhost:5173`.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start Vite dev server (`vite --host 0.0.0.0`, default port `5173`) |
| `npm run build` | Build static production output to `dist/` |
| `npm test` | Run unit, geometry, UV, marker, gamepad and PGlite migration tests |
| `npm run test:e2e` | Run Playwright end-to-end tests across Chrome, WebKit and Firefox |
| `npm run test:sleigh-perf` | Build and verify Sleigh patrol departure performance budget |

Install WebKit and Firefox for Playwright once with `npx playwright install webkit firefox`. Set `PLAYWRIGHT_BASE_URL` if your server is not on `http://localhost:5173`.

### Optional environment variables

Copy [`.env.example`](.env.example) to `.env.local` if you want cloud sharing or a local dev Gemini key:

```dotenv
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLIC-PUBLISHABLE-KEY
# Optional local development key for My Room photo mapping (server-side only):
GEMINI_API_KEY=
```

`VITE_SUPABASE_ANON_KEY` is also accepted for legacy Supabase projects. Never place a secret or service-role key in `VITE_` variables. Restart Vite after editing `.env.local`.

## Developer reference

Aquarium loads with its own catalogue first; opening Zoo or Christmas lazily fetches that edition's definitions and 3D scene, and starting Sleigh patrol fetches the vehicle and game code. The Aquarium fish, dolphin, jellyfish and reef were modelled and exported using the **MCP for Blender** server and its `execute_blender_code` tool.

### Project layout

| Path | Contents |
| --- | --- |
| `src/` | React UI, Three.js worlds, rides (`patrol.js`, `sleighPatrol.js`), scanner (`scan.js`, `markerScan.js`, `identifyTemplate.js`), controller support (`gamepad.js`, `gamepadMenu.js`), sharing (`cloud.js`, `storage.js`, `useSharing.js`) and `src/room/` |
| `public/models/` | Exported GLB models (including compatibility skins), vehicles and editable `.blend` sources |
| `public/templates/` | Printable SVG/PNG sheets, PDF packs and the Christmas PNG ZIP |
| `public/rooms/` | Starter My Room photos with baked depth, normal and object assets |
| `supabase/migrations/` | SQL schema, RLS policies and private `ocean-artwork` bucket setup |
| `scripts/` | Blender MCP exporters, Zoo/Christmas/Room asset builders and verification/profiling scripts |
| `tests/` | Node unit tests (`*.test.js`) and Playwright browser suites (`*.e2e.spec.js`) |
| `docs/` | Screenshots and deeper reference guides |

### Further documentation

- [Sharing, privacy and My Room mapping](docs/sharing-and-privacy.md) — Supabase Free setup, RLS policies, IndexedDB v2 sync queue, live sharing tests and Gemini depth/normal/object mapping.
- [Templates, marker recognition and asset builds](docs/templates-and-assets.md) — Version-5 ArUco marker layout, ID ranges, legacy sheet compatibility and Blender/printable regeneration commands.
- [Testing, verification and profiling](docs/verification.md) — Test suites, transfer reports, mesh audits, software/TV/phone profiling and the [real-paper checklist](scripts/christmas/real-paper-check.md).

## Licence

[MIT](LICENSE)
