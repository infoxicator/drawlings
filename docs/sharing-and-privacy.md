# Sharing, privacy and My Room mapping

By default, Drawlings stores all creations locally in your browser's IndexedDB database. No drawing or photo leaves the device unless you explicitly turn on sharing or map a room photo with Google Gemini.

## Local storage and photo limits

- **Browser storage**: Custom drawings for Aquarium, Zoo and Christmas are saved in IndexedDB (`little-ocean`, schema version 2) and survive page reloads.
- **WebGL requirement**: The 3D scenes require a browser with WebGL.
- **Drawing uploads**: Photographs must be JPG, PNG or WebP, at least 100 pixels on each side and under 20 MB. Export HEIC photos as JPG first. Image processing caps the longest side at 2400 pixels to keep memory bounded.
- **Room uploads**: Room photos must be JPEG, PNG or WebP, at least 120 pixels on each side and under 30 MB, and are scaled to at most 1200 pixels on the longest side before mapping.
- **Scope of sharing**: One viewing link covers Aquarium, Zoo and Christmas drawings. My Room photos are never shared, and My Room always uses the drawings saved on the device you are using.

## Optional Supabase sharing

Sharing lets you view the same saved drawings on a TV or another browser while keeping the source device as the only editor.

### Project setup

1. Create a **Free** Supabase project.
2. Enable **Authentication → Sign In / Providers → Allow anonymous sign-ins**.
3. Run each file in [`supabase/migrations`](../supabase/migrations) once, in filename order, in the Supabase SQL Editor. Existing projects only need the migrations added since they were set up (for example `202612300001_short_share_codes.sql` for 5-letter viewing codes); apply them before deploying the matching frontend.

The migrations create the aquarium and fish tables, a hashed viewing key, device viewing memberships and a **private** `ocean-artwork` storage bucket. Explicit row-level access policies allow only the source browser's authenticated session to write, while other authenticated device sessions can read after presenting the secret viewing link. No service-role key, Edge Function or separate backend server is needed.

### Environment variables

Copy [`.env.example`](../.env.example) to `.env.local` and set:

```dotenv
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLIC-PUBLISHABLE-KEY
```

- A legacy public `VITE_SUPABASE_ANON_KEY` is also supported.
- Never put a secret or service-role key in frontend `VITE_` environment variables.
- Restart Vite after changing `.env.local`.
- For Vercel or another static host, configure the same build environment variables and rebuild or redeploy the frontend.
- Without these variables, all local IndexedDB features continue to work and online sharing is unavailable.

### How sharing works

1. On the editor device (for example an iPad), open **Share drawings → Share my drawings**.
2. On the other device, type the 5-letter viewing code (for example `KQZRM`) into **Share drawings**, or open the short link (`https://your-site/#KQZRM`) or scan its QR code.
3. The code stays in the URL fragment (`#`), away from normal server request logs. Anyone given the code can connect a viewing device, so treat it as an invitation.
4. Five letters can be guessed, so each device session may try at most 20 codes that do not match per hour. Together with Supabase's limit on anonymous sign-ins per IP address, this keeps guessing very slow. Links made before short codes (`#aquarium=…&key=…`) carry a long secret and keep working, and owners who already shared get a code on their next sync.
5. Both editors and viewers use anonymous app sessions — no email account or login screen is needed. Drawings cannot be downloaded without an authorised device session.

### Sync, caching and cloud payloads

- **Local first**: IndexedDB version 2 preserves the `fish` store and adds a durable upload/delete queue (`share-queue`) plus separate shared-aquarium caches (`shared-aquariums`).
- **Existing drawings**: Choosing **Share my drawings** uploads every Aquarium, Zoo and Christmas drawing already saved on the device. Devices that started sharing when only Aquarium drawings were included keep Zoo and Christmas private until **Share Zoo and Christmas too** is chosen. Reopening your own viewing link, or pointing the app at a different Supabase project, uploads them again without needing to redraw anything. A drawing that cannot be read stays queued and does not hold back the others.
- **Importing**: Paste a viewing link into **Share drawings** and choose **Import to this device** to keep copies as your own drawings, for example when moving to a new device or web address. This works whether or not the device is already sharing; if it is, the copies are shared too. Drawings already on the device are not overwritten. Copies use the compressed cloud artwork, and the shared originals are unchanged.
- **Outage recovery**: Changes survive reloads during a Supabase outage and retry automatically when connectivity returns, every 30 seconds while visible, or via **Sync now**.
- **Caching**: Unchanged artwork loads from the device cache instead of downloading again. A viewer's own local creations remain separate and return when choosing **Use my own drawings**. The frontend still needs to load from its host; the cache does not turn the site into an installable offline app.
- **What is uploaded**: Original photographs are never uploaded to Supabase. Only the processed drawing is copied online, compressed to WebP (JPEG in Safari, which cannot write WebP) at 1000 × 640 with a 512 KB limit per artwork. The original local PNG stays in IndexedDB. Fish metadata is stored in Postgres and artwork in Storage.
- **Pausing and disconnection**: Supabase Free projects can pause after inactivity; cached fish remain available while the cloud connection is unavailable. If the project's address stops resolving, restore it from the Supabase dashboard, or create a new project, run the migrations, update both environment variables and redeploy. Choosing **Use my own drawings** stops syncing on this browser without deleting cloud copies or revoking devices already connected. Choosing **Share my drawings** again publishes the device's current collection.
- **Editor access and deletions**: Keep the editor browser's site data — clearing its session removes editing access, though local fish and the cloud copy remain viewable if their data or link are kept. Removing a fish while sharing is active queues deletion of both its database record and stored artwork.

### Live sharing test

`npm test` runs the SQL migration against an embedded PostgreSQL engine (`@electric-sql/pglite`) to check owner, viewer and stranger access, private storage, write restrictions and viewing-link validation. Browser tests also cover upgrading the earlier IndexedDB schema and retaining newer queue work when an older upload completes.

To test real sharing against a configured Supabase project with two separate browser sessions:

```sh
OCEAN_LIVE_TESTS=1 npx playwright test tests/sharing.e2e.spec.js
```

The live test creates disposable drawings, verifies viewer access, local-cache isolation and offline add/delete recovery, and then deletes its drawings. It leaves small anonymous device sessions and aquarium metadata in the test project.

## My Room and Google Gemini mapping

**My Room** includes two starter rooms (**Cozy Living Room** and **Kids' Bedroom**) with baked depth maps, surface normals and furniture cutouts in `public/rooms/`. Both work without an API key. See `scripts/room/bake_presets.py` for the starter rooms' camera calibration and traced surfaces.

When you add your own room using **Take photo** or **Upload photo**:

- **Play with a simple floor** stays entirely on the device.
- **Map my room** (or **Gemini key** in the header) prompts once if no key is saved yet and stores the key in this device's `localStorage`, so no environment variable is needed and the app will not keep asking.
- The app sends the room photo directly to Google Gemini for estimated depth, surface normals and clickable object layers, and saves the finished room in IndexedDB so reopening it reuses those saved maps.
- During local development, you can optionally set `GEMINI_API_KEY` in `.env.local` (handled server-side by the Vite dev middleware in `scripts/room/local-mapping.mjs` at `/api/room-map`). Both the browser client and local dev client authenticate to Google with the `x-goog-api-key` header.
- The depth pass asks for bright-near grayscale over an estimated 0.5–12 metre range. The original photo, depth map, surface normals and clickable masks share the same crop.
- When Gemini leaves an object unlabelled, tapping it still calls visitors to that point on the estimated surface. Previously saved rooms keep their original depth encoding.
