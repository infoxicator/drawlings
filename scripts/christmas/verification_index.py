"""Create the local deliverable index after generating the verification assets."""
from collections import defaultdict
from pathlib import Path
from urllib.parse import quote

root = Path(__file__).resolve().parents[2]/'output/verification/christmas'
groups = defaultdict(list)
for path in sorted(root.rglob('*')):
    if not path.is_file() or path.name in ('INDEX.md', '.DS_Store'):
        continue
    relative = path.relative_to(root)
    if relative.parts[0]=='round-eight':
        group='Round 8 · '+('Browser checks and release' if path.suffix in ('.md','.log','.png','.jpg') or 'browsers' in relative.parts else 'Graphics timings and traces')
    elif relative.parts[0]=='round-seven':
        group='Round 7 · '+('Release and playthrough' if path.suffix in ('.md','.png','.jpg','.log') or 'release' in relative.parts or 'trip' in relative.parts else 'Departure investigations')
    elif relative.parts[0]=='round-six':
        group = 'Round 6 · ' + ('Camera fixtures and colour' if any(t in path.name for t in ('phone','colour','exposure','-strip','-photo','crop')) else
            'Frame times and GPU traces' if any(t in path.name for t in ('flight','trace','isolation','warm','steady','hud','gpu','trial','before','stacks')) else
            'Device profiles, playthroughs and release checks')
    elif relative.parts[0]=='round-three':
        group='Hardware, lifetime and sculpt review · '+('Paper, handwriting and orbit' if 'software-paper' in relative.parts else 'Models, profiles and test records')
    elif relative.parts[0]=='orbits':
        group='Saved collection · full rotations'
    else:
        group='Original edition and production rounds · '+('Recordings and game' if path.suffix in ('.mp4','.m4a') or any(k in path.stem for k in ('patrol','workshop','delivery','pickup','helm','ring','game','upgrades')) else 'Sheets, scans, renders and validation')
    groups[group].append(relative)
intro='''# Little North Pole proof index

| Contract item | Verdict |
|---|---|
| 1. Sheets, geometry and ink transfer | **Passed.** Eight byte-matched printables retain marker IDs 160–191. All 105 closed mesh components carry paper and coat UVs. [Current sheet digests](round-eight/sheet-digests.json) · [Model audit](model-audit.json) · [All eight default and marked models](round-six/all-eight-front-back.png) · [Saved drawings in all three engines, front and back](round-eight/browsers/all-eight-saved.jpg) |
| 2. Character-specific motion | **Passed.** The walking skins, mirrored flanks, both owl wing surfaces and five front-view rotations were inspected with scanned ink. [Motion plates](round-three/motion-overview.jpg) · [Art review](round-three/ART-REVIEW.md) · [120 saved orbit frames](round-eight/browsers/orbit-gallery.md) · [Wing and hoof framing before and after](round-eight/browsers/orbit-framing.jpg) |
| 3. Habitat, creator, collection and sheets | **Passed in Chromium, touch WebKit and Firefox.** Each engine ran all 64 harsh photographs through automatic identification, save, reload and collection orbit. [Cross-browser handwriting and pigment results](round-eight/browsers/measurements.json). [Exposure matrix and crops](round-six/PHOTOS.md) · [Handwriting on paper, JPEG and restored model](round-six/handwriting-under-glare.png) · [Physical print still to check](MORNING-CHECK.md) |
| 4. Sleigh patrol | **Passed in Chromium, touch WebKit and Firefox.** Pilots collected stars, delivered gifts, docked, bought equipment and restored progress after reload. [Three-engine playthrough](round-eight/browsers/cross-browser.jpg) · [First ring and docking](round-eight/browsers/score-and-workshop.jpg). [TV and mobile measurements](round-six/DEVICES.md) · [Cold boarding and first input](round-seven/DEPARTURE.md) |
| 5. Verification | **Passed.** The complete unit, browser and production build logs are linked below. The browser suite includes live private sharing against local Supabase. [Release summary](VERIFICATION.md) · [Round 8 results](round-eight/final-checks.json) · [Long-session resource checks across three engines](round-eight/BROWSERS.md) |

## Round 8

[Native controls, software readback and timing traces](round-eight/GRAPHICS.md) · [Saved pictures, WebKit touch, restored handwriting and keyboard access](round-eight/BROWSERS.md) · [Full unit log](round-eight/npm-test.log) · [Full three-browser Playwright log](round-eight/full-release.log) · [Production build](round-eight/npm-build.log) · [Ruben’s physical print and iPad check](MORNING-CHECK.md)

## Patrol parity

In Round 7, on SwiftShader at 1080p and fourfold CPU throttling, the release boarded in 207–208 ms across three cold launches. The maximum interval when the controls appeared fell from 50.0 to 16.8 ms. All three ten-second flights had a 16.8 ms maximum and p99. The preparation costs about a second of initial village loading. [Frame trace, cold-load timings and independent samples](round-seven/DEPARTURE.md) · [Regression gate](round-seven/release/budget.json) · [Compact village, flight and inspector views](round-seven/compact-views.jpg)

| What the pilot experiences | Pelagic 07 | Safari drive | Sleigh patrol |
|---|---|---|---|
| Learn and steer | Helm, keys, tap fish beacon to follow | Steering pad, keys, mission shortcut | Keyboard hint gives flight, boost and gift keys. Touch shows the helm and beacon. Manual input resumes steering. |
| Find the next recipient | Fish name, range beacon and meal pips. An empty reef offers silversides. | Animal, named stop and distance. Meadow birds receive snacks in an empty zoo. | Friend, named village stop, metre beacon, gift pips. A child's saved drawing gets the first delivery. An empty village hosts a visiting elf. |
| Move and see the world | Diving, banked hull, twin impellers and bubble wake | Road speed, tyre grip, ground clearance, dirt trail and chase camera | Banked glide, automatic lift over the workshop roof, runner starlight and a chase camera that eases back with speed. The portrait camera pulls back for the helm. |
| Collect and chain | Shell trails and bubble gates | Trail tokens and arches | Stars, baubles and candy canes on the loop. Golden rings point to the current stop. Passing successive rings increases the award and adds thrust. |
| Deliver and score | Hold to send snacks. Quick meals earn a combo. | Held snacks, short range grace, delivery combo | Hold Space or Deliver to send arcing gifts. A miss gives a range hint. Deliver again within 14 seconds for four stars. |
| Read and hear feedback | Wallet, floating pickup, boost cooldown, muted or audible cues | Same HUD with tokens and the ranger mission | Star wallet, score chips, range and boost state. Beacon, parcel release, pickup, ring, delivery, boost, docking and purchase have event cues. |
| Finish and replay | Supply buoy bonus, earnings and Next patrol | Ranger station bonus, earnings and Next patrol | Workshop bonus, star earnings, gift and ring totals, Next patrol. The quota grows from three to five as completed trips accumulate. |
| Leave or change display | Surface button, Escape, full-screen toggle and mute | Leave safari, Escape, full-screen toggle and mute | Leave sleigh, Escape, full-screen toggle and chimes. The helm returns focus to keyboard steering after a touch or click. |
| Keep upgrades | Turbo impellers, reef helper and longer feeder | Tyres, trail dog and longer feeder | Polished runners, a star sprite that fetches ornaments, and the magic gift sack. The browser restores the workshop purchases. |

[Shared controls](../../../src/PatrolControls.jsx) · [Dive and Safari mechanics](../../../src/patrol.js) · [Sleigh mechanics](../../../src/sleighPatrol.js) · [Equipment and save slots](../../../src/diveProgress.js) · [Four stages of the keyboard trip](round-seven/trip/patrol-sequence.jpg) · [Software Chrome playthrough](round-seven/trip/weak-playthrough.json) · [Pickup, delivery and docking screenshots](round-seven/trip/software-trip.jpg) · [All three workshop upgrades](round-seven/trip/keyboard-all-upgrades.png) · [Browser replay and quota checks](../../../tests/christmas.e2e.spec.js)

The final compact-renderer transfer run compares each photographed drawing with the friend restored from the collection. [All eight sheets and models](round-seven/compact-coats/crayon-transfer.jpg) · [Five angles per friend](round-seven/compact-coats/orbit-360.jpg) · [Handwriting crops](round-seven/compact-coats/handwriting.png) · [Per-panel and orbit measurements](round-seven/compact-coats/crayon-measurements.json)

The following inventory includes earlier measurements, investigative runs and final evidence. The linked reports identify the runs used for the verdicts.
'''
lines=[intro,'<details>','<summary>Approved sheet references, downloads and editable models</summary>','',
       '[A4 PDF pack](../../../public/templates/little-north-pole-colouring-pack.pdf) · [PNG pack](../../../public/templates/little-north-pole-png-pack.zip) · [Editable Blender scene](../../../public/models/little-christmas.blend) · [Sleigh](../../../public/models/santa-sleigh.glb) · [Compact sleigh](../../../public/models/santa-sleigh-compact.glb)','']
for image in sorted((root.parents[1]/'christmas-sheets/coloured').glob('*.svg')):
    lines.append('- '+image.stem+' · [Approved palette](../../christmas-sheets/coloured/'+image.name+') · [Printable SVG](../../../public/templates/'+image.name+') · [Model](../../../public/models/'+image.stem+'.glb)')
lines+=['','</details>','']
for name,paths in sorted(groups.items()):
    lines+=['<details>','<summary>'+name+' ('+str(len(paths))+')</summary>','']
    for path in paths:
        lines.append('- ['+str(path)+']('+quote(path.as_posix())+')')
    lines+=['','</details>','']
(root/'INDEX.md').write_text('\n'.join(lines)+'\n')
