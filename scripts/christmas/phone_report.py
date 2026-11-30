"""Assemble the 64 Playwright phone scans, matched crops and saved signatures."""
import argparse
import json
import shutil
from pathlib import Path
from PIL import Image,ImageDraw
from transfer_report import font, ROOT

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('results',type=Path,help='Full passing Playwright output directory')
where=parser.parse_args().results
p=ROOT/'output/verification/christmas/round-six'
kinds=list(json.loads((ROOT/'src/christmas-definitions.json').read_text()))
conditions=['pale','glare','curl','shadow','warm','blur','jpeg','combined']
cases={}
if json.loads((where/'.last-run.json').read_text())['status']!='passed':
 parser.error('The browser run must finish successfully before assembling its evidence.')
for file in where.glob('*/exposure.json'):
 d=json.loads(file.read_text())
 cases[d['type'],d['exposure']]=d
 if d['exposure']=='combined':
  shutil.copyfile(file.parent/'orbit.png',p/(d['type']+'-saved-orbit.png'))
if set(cases)!={(n,c) for n in kinds for c in conditions}:
 parser.error('The results must include every sheet and every exposure.')
(p/'phone-measurements.json').write_text(json.dumps(list(cases.values()),indent=2)+'\n')
pairs={d['type']:d for d in json.loads((p/'paired-colour.json').read_text()) if d['exposure']=='combined'}
label_font=font(17)
out=Image.new('RGB',(835,8*112+54),'#e9efed');draw=ImageDraw.Draw(out)
for i,n in enumerate(['Clean digital sheet','Scan before correction','Scan after correction']):
 draw.text((113+i*240,15),n,fill='#1e3941',font=label_font)
for i,n in enumerate(kinds):
 draw.text((5,55+i*112),n,fill='#1e3941',font=label_font)
 pic=Image.open(p/(n+'-strip.png'))
 for j in range(3):
  sample=pic.crop((j*240,0,j*240+240,200)).resize((132,110),Image.Resampling.LANCZOS)
  out.paste(sample,(162+j*240,45+i*112))
out.save(p/'phone-crops.png',optimize=True)
rows=['# Harsh phone-photo checks','',
'Each cell is a fresh upload through the Christmas creator. The browser required all four markers, saved the friend, reloaded, read its artwork from IndexedDB and dragged the collection orbit. Each case checked three independent feature marks on the exported model from both sides. The owl also uses a profile view.','',
'| Sheet | Pale wax | Glare | Curl + perspective | Shadow | Warm light | Blur | JPEG | All combined |',
'|---|---|---|---|---|---|---|---|---|']
for n in kinds:
 rows.append('| '+n+' | '+' | '.join('Pass' for c in conditions[:-1])+' | [Pass]('+n+'-saved-orbit.png) |')
rows+=['','[All eight restored friends after the collection orbit gesture](indoor-orbits.jpg)']
maxdrift=max(v for d in cases.values() for v in d['colour']['markDrift'])
foreign=sum(m['foreign'] for d in cases.values() for m in d['panels'])
rows+=['','## Exposure and acceptance','',
'The inputs are 1360 × 1040 photographs of a separately rendered paper surface. All use an oblique camera. The pale version applies 37% of the ordinary pigment contrast to uneven crayon strokes. The wax highlight reflects up to 48% white across a narrow diagonal band. The bow displaces the printed surface by up to 4.6 paper pixels. The shadow varies the light across the sheet from about 52% to 99%. The indoor white balance scales red, green and blue by 1.00, 0.84 and 0.65. The lens blur has a 0.82-pixel radius. The compressed sample uses JPEG quality 0.56. The combined exposure applies all seven effects.','',
'The oracle compares 5 × 5 pigment swatches with the clean paper. It requires a median error of at most 14 RGB levels, a 90th percentile of at most 40, and median white-paper error of at most 10. Spatial checks use the projected asymmetric letter, star and dot. The glare-aware check recognises the red pencil after reflected white light turns it pink. It still distinguishes orange crayon and purple handwriting. The earlier saturated-ink tests also ran in the release suite.','',
f'Across all 64 photos, the largest measured displacement of a mark centre was {maxdrift:.2f} paper pixels. The atlas checks counted {foreign} matching feature-colour pixels on unrelated panels across all 192 marks. [Measurements for every exposure and view](phone-measurements.json) · [Test source](../../../../tests/christmasPhone.e2e.spec.js)','',
'## Same-photo comparison','',
'The old planar scan and the corrected scan were made from identical JPEG bytes. The corrected scanner reads the unprinted gutters to estimate each colour channel’s local white level. It checks a gentle bow against known printed contours on separate fit and validation samples. A sheet with weak contour evidence keeps its planar alignment. Bright reflected highlights still reduce the contrast the camera actually recorded.','',
'| Combined photo | Median pigment error, original → corrected | Largest mark-centre error after correction | Compare reference / original / corrected |','|---|---:|---:|---|']
for n in kinds:
 d=pairs[n]
 rows.append(f"| [{n}]({n}-photo.jpg) | {d['before']['pigmentMedian']:.1f} → {d['after']['pigmentMedian']:.1f} | {max(d['after']['markDrift']):.2f} px | [Crop]({n}-strip.png) |")
rows+=['','![Matched crops](phone-crops.png)','','[Isolated curl](santa-curl-strip.png) · [Isolated shadow](santa-shadow-strip.png) · [Isolated warm light](santa-warm-strip.png) · [Raw paired values](paired-colour.json)',
       '', '## Handwritten name on the restored model', '',
       'Each combined-distortion JPEG was uploaded and saved, the page was reloaded, and the restored model was rendered in the Zoo printed-pose comparison. The middle column in the image below comes directly from the camera JPEG using the known fixture geometry. All eight names are readable. Glare and camera blur visibly softened the narrow pen strokes, particularly on the penguin and gingerbread friend.', '',
       '![Clean paper, JPEG and restored 3D handwriting](handwriting-under-glare.png)', '',
       'The original strict ink detector counts saturated purple pixels within two pixels of the reference in the 800 × 520 render. Some photographed strokes are too pale to meet that colour threshold. The correlation column measures the shape of the complete name in the JPEG and model, including faint strokes, at their predicted positions. Across a two-pixel search in both directions, every best match was within one pixel of that position.', '',
       '| Character | Saturated paper ink recovered | Saturated model ink on paper | JPEG-to-model correlation at predicted position | Reference / WebGL crop |',
       '|---|---:|---:|---:|---|']
signatures=json.loads((p/'phone-signatures.json').read_text())
camera={s['type']:s for s in json.loads((p/'camera-to-coat.json').read_text())}
if {m['type'] for m in signatures}!=set(kinds):
 parser.error('Run phone_signatures.mjs for all eight combined exposures.')
for s in signatures:
 paper,model=s['paper'],s['model']
 rows.append(f"| {s['type']} | {paper['hits']}/{paper['pixels']} ({100*paper['hits']/paper['pixels']:.1f}%) | {model['hits']}/{model['pixels']} ({100*model['hits']/model['pixels']:.1f}%) | {camera[s['type']]['alignedCorrelation']:.3f} | [Crop]({s['type']}-signature.png) |")
rows+=['','[Raw signature measurements](phone-signatures.json) · [Camera-to-coat shape measurements](camera-to-coat.json) · [Signature capture script](../../../../scripts/christmas/phone_signatures.mjs)',
       '', '## Distinguishing marks from crossing strokes', '',
       'Eight compressed pixels on the elf’s collar initially matched the test’s pink-ink detector. Their coordinates lay on the purple crossing stroke, more than 100 paper pixels above the red R. They were present on the photographed collar before the atlas was built. The glare detector now checks the pencil’s remaining colour contrast and hue. The regression requires zero feature-coloured pixels on any unrelated panel.', '',
       '[Collar and coat close-ups](ink-discriminator.png) · [Pixel coordinates and RGB values](ink-diagnostics.jsonl) · [Ruben’s physical print and camera check](../MORNING-CHECK.md)']
(p/'PHOTOS.md').write_text('\n'.join(rows)+'\n')
