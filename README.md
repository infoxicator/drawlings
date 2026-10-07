# Little Ocean

An aquarium where children's drawings become swimming 3D ocean friends. The fish, dolphin, jellyfish and reef were modelled and exported using the **MCP for Blender** server and its `execute_blender_code` tool.

## Run

```sh
npm install
npm run dev
```

Open http://localhost:5173. Build a static production version with `npm run build`.

## From paper to swimming fish

1. Open **Colouring sheets** and print a sheet or download its PNG, SVG or the four-page PDF pack.
2. Colour the predefined outline. Add patterns and handwriting. Keep the QR codes and four black corner marks clear.
3. Choose **Bring a fish to life**, upload a JPG, PNG or WebP photograph. The QR codes on the page edges select the matching species and turn sideways photos upright. The app detects the four alignment marks when possible; drag the corner handles to correct their positions. Rotate the photo if needed.
4. Preview the drawing on the actual Blender model, give it a name and select **Let my fish swim**.

Colours and handwriting are preserved as image pixels, rather than regenerated or converted into text. An inverse projective transform removes the photograph's perspective. Each model's body and fins use the matching planar UV coordinates. The same drawing appears on both sides of the fish. The back view mirrors the side drawing, as the model turns naturally.

There is also an on-screen drawing canvas with colours, pencil sizes, eraser and undo. The aquarium includes swimming and turning, animated tails, floating jellyfish, bubbles, feeding, pause, full-screen display, optional ocean sound and picture capture. Select a fish to inspect it, download its texture or remove it.

## Saving and privacy

Custom fish are saved in IndexedDB in this browser on this device and survive reloads. No image is sent to a remote service. This version does not synchronise fish between devices. A phone photo can be uploaded on the device running the aquarium; cross-device transfer requires copying the photo there. Photographs over 20 MB or below 100 pixels are rejected; HEIC must be exported as JPG. Image processing is limited to 2400 pixels on the longest side to keep memory bounded.

The application requires a browser with WebGL. Drawing position depends on correctly aligning the four corners. If neither QR code is readable, the app asks for a clearer photo or an explicit model selection. Conflicting and unsupported template codes cannot be previewed. Shadows, folded paper and strong glare can remain visible in the texture. The alignment preview lets you correct the crop before release.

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

The Playwright suite uses the running development server and Chrome. It creates coloured sheets with vector handwriting, photographs one through a simulated perspective transform, uploads them through the real UI and checks the texture attached to the rendered 3D body. It also checks movement, immediate pause, feeding, reload persistence, deletion, digital drawing, downloads, sound, full-screen controls and phone layout. Screenshots and modified test images are written to `output/verification/`.

## Reference style and motion update

The dolphin uses a continuous forehead and beak, tapered body, swept fins and laterally spread flukes. The tropical fish and angelfish are combined into one Tropical fish, with the shared silhouette flipped vertically. New drawings and print sheets use its updated UVs; existing saved drawings retain their original geometry to avoid distorting their artwork. Eyes and drawn facial details live in the artwork texture. The reef fish also have sculpted upper and lower lips around a shallow mouth recess, with a soft cheek-to-mouth transition. Their fins use smooth, closed membrane meshes with hinges at their actual attachment points. Demo artwork uses pencil grain and paper gaps; the white dolphin carries a rainbow contour, a heart and handwritten Lea.

Fish cruise along continuous 3D paths with arc-length integration and limited turn rates. A travelling body bend drives lateral fish strokes and vertical dolphin strokes; pectoral fins move subtly. Jellyfish pulse and trail their tentacles. Existing fish retain their swimming phase and position when another drawing joins.

`node scripts/review_models.mjs` captures actual WebGL close-ups. `node scripts/verify_motion.mjs` records a 36-second swimming review, checks motion and turn rates, verifies the dolphin's vertical tail action and confirms pause freezes the complete pose. The resulting recording, frames and measurements are in `output/verification/`.

## Template recognition

Two redundant QR codes sit outside the drawing area on each sheet. They contain only `LITTLEOCEAN:4:SPECIES`; `qrcode-generator` writes them and `jsQR` reads them locally. Either code identifies the bundled model. Unsupported versions and conflicting species are rejected, and arbitrary QR URLs are never followed. Photograph the whole sheet, including a code and all four black corner marks. The PDF, PNG and SVG versions share the same codes.

Version-4 verification covers all four printable PNGs, either QR code on its own, 90/180/270-degree photo orientation with handwriting preserved upright, conflicting/unsupported/missing codes, legacy saved angelfish, and the full upload-to-swimming flow. Nine core tests and nine browser tests cover the current release.
