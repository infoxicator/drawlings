# Templates, marker recognition and asset builds

This document covers how colouring sheets are recognised and mapped onto 3D models, and how to regenerate the printable sheets and Blender assets.

## Template recognition

Version-5 colouring sheets use four ArUco MIP 36h12 corner markers decoded locally by `js-aruco2`.

- **Layout**: Each 1208 × 848 sheet places the 1000 × 640 drawing rectangle at `(104, 104)` with each marker and its white margin outside the drawing area. Existing model UVs remain unchanged. Trimming outer page whitespace enlarges the printed drawing by roughly 18% in each dimension on A4 without changing marker-to-drawing geometry; earlier version-5 printouts still align.
- **Automatic alignment**: The scanner fits a projective transform using all 16 detected marker corners, then derives the exact drawing rectangle from the known print layout. All four markers must agree: fitting error, held-out-marker prediction error and marker size gate automatic alignment.
- **Review and rejection rules**: Overlapping inner/outer contour readings of one printed marker are merged before validation. Partial, blurry or inconsistent scans open manual review; three detected markers can suggest a crop but never auto-approve it. Separate copies of the same marker, mixed-species markers, mixed model generations or unsupported template codes block preview.
- **Pixel preservation**: Original colours and handwriting are kept as pixels rather than regenerated or converted to text. Perspective correction assumes flat paper and cannot remove folds, strong glare or arbitrary curvature.
- **Legacy sheets**:
  - Previously printed version-4 QR sheets still identify their species and open the manual alignment flow. QR payloads are parsed locally and never opened as URLs. Saved drawings remain compatible; reprint version-5 sheets for automatic alignment.
  - For Zoo drawings made on the original square reference images, select the matching species during photo alignment and enable **This is one of the original square animal templates**, then align the whole square page so the app fits it without stretching.

### Marker ID ranges

Marker IDs permanently encode species, corner index and model generation (`src/templateMarkers.js`):

| Collection / generation | Marker IDs | Notes |
| --- | --- | --- |
| Aquarium (4 species) | `40–55` | Tropical fish, pufferfish, dolphin, jellyfish |
| Zoo — version 1 | `200–231` | Selects compatibility v1 skins |
| Zoo — version 2 | `120–151` | Selects v2 skins |
| Zoo — version 3 buffalo & lion | `152–155` (buffalo), `156–159` (lion) | Previous marker sheets still load their matching v2 skin |
| Christmas (8 characters) | `160–191` | Santa, reindeer, snowman, elf, penguin, polar bear, gingerbread, snowy owl |

## Asset layout

- `public/models/`: current GLB models (plus compatibility models for saved drawings), reef GLB, safari car, sleigh, and editable `.blend` sources (`little-ocean.blend`, `little-zoo.blend`, `little-christmas.blend`, `safari-car.blend`).
- `public/templates/`: vector SVG sheets, 200-DPI PNG sheets (Aquarium and Christmas), printable PDF packs (`little-ocean-colouring-pack.pdf`, `little-north-pole-colouring-pack.pdf`) and the Christmas PNG ZIP (`little-north-pole-png-pack.zip`).
- `public/rooms/`: starter My Room photos and baked depth, normal and object mask assets.
- `output/pdf/`: original Aquarium vector PDF pack.
- `output/zoo-review/`: Zoo studio portraits and motion review captures.
- `src/fish.js` & `src/artCatalogue.js`: shared species definitions, paper coordinate conversion and template outlines.
- `src/scan.js`, `src/markerScan.js`, `src/identifyTemplate.js`: marker detection, crop validation and perspective correction.

## Aquarium models and Blender MCP

The Aquarium takes its visual direction from a dark-blue reef scene with bright personalised sea creatures and a colourful sandy floor. The fish, dolphin, jellyfish and reef were modelled and exported using the **MCP for Blender** server and its `execute_blender_code` tool.

### Model and motion notes

- The dolphin uses a continuous forehead and beak, tapered body, swept fins and laterally spread flukes.
- The tropical fish and angelfish are combined into one **Tropical fish** with the shared silhouette flipped vertically. New drawings and print sheets use the updated UVs, while existing saved drawings keep their original geometry so older artwork is not distorted.
- Eyes and drawn facial details live in the artwork texture. Reef fish have sculpted upper and lower lips around a shallow mouth recess, with closed membrane fins hinged at their attachment points.
- Both sides of each fish show the same drawing; the back view mirrors the side drawing naturally as the model turns.
- Demo artwork uses pencil grain and paper gaps; the white dolphin carries a rainbow contour, a heart and handwritten *Lea*.
- Fish cruise along continuous 3D paths with arc-length integration and limited turn rates. A travelling body bend drives lateral fish strokes and vertical dolphin strokes while pectoral fins move subtly; jellyfish pulse and trail their tentacles. Existing fish keep their swimming phase and position when a new drawing joins.

### Regenerating Aquarium assets

A local Blender installation with the MCP for Blender add-on running on port `9876` is required only to regenerate assets, not to run the app. Configure the MCP server with `uvx mcp-for-blender`. Note that the Blender scripts currently point to the original workspace path — update `ROOT` before running them in another location. Preparing the demo textures requires the development server to be running.

```sh
node scripts/sync_templates.mjs
uv run --with mcp-for-blender python scripts/blender_mcp.py scene
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/create_fish.py
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/create_reef.py
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/enrich_reef.py
node scripts/prepare_blender_textures.mjs
uv run --with mcp-for-blender python scripts/blender_mcp.py execute scripts/colour_blender_scene.py
```

The scripts add their own named objects and export only those objects. The `.blend` source includes eight coloured residents with packed drawing textures, a camera, lighting and swimming keyframes; Blender's default scene objects and uncoloured model library remain hidden.

Run `node scripts/sync_templates.mjs` to regenerate SVGs and the fish definition JSON from `src/fish.js` before rebuilding models after an outline change. Regenerate printable PNGs and the PDF pack with:

```sh
uv run --with reportlab --with svglib --with pypdf python scripts/create_printables.py
```

## Zoo assets

Zoo characters are built from the same traced paths used by their printable sheets: `scripts/zoo/reference_shapes.py` defines the sheets and `scripts/zoo/sculpt_animals.py` adds cross-sections, relief and editable armatures.

- The six walking animals (zebra, lion, pangolin, elephant, buffalo, rhino) each use one continuous skin across torso and legs, with separate elbows/wrists on forelegs, knees/hocks on hind legs, and planted feet.
- The eagle unfolds its printed wings into flight space and alternates wingbeats with banked glides; the butterfly maps the sheet as its overhead view.
- The first UV set preserves the original paper projection; the second extends nearby ink onto hidden surfaces exposed during motion. Children's drawings replace the sample coat, including printed eyes and mouth.
- The editable gallery lives in `public/models/little-zoo.blend`, and studio portraits are in `output/zoo-review/`.

Rebuild from the repository root:

```sh
uv run --with numpy --with pillow python scripts/zoo/build_habitat.py
uv run --with scipy --with shapely --with pillow python scripts/zoo/build_geometry.py
/Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --python-exit-code 1 --python scripts/create_zoo.py -- --render
node scripts/sync_zoo_templates.mjs
```

## Christmas assets

Christmas character GLBs, the sleigh and the editable gallery live in `public/models/`. The first UV channel records the original paper projection; the second samples each part's isolated coat.

To rebuild the sheets, panel atlases and Blender gallery from the approved curves (the print pack step uses headless Chrome):

```sh
python3 scripts/christmas/export_definitions.py
node scripts/christmas/generate_sheets.mjs
node scripts/christmas/print_pack.mjs
uv run --with numpy --with scipy --with shapely --with pillow python scripts/christmas/prepare_models.py
/Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 --python scripts/christmas/build_models.py
```
