"""Collect cross-engine paper, resource, and gameplay evidence from a Playwright run."""
import json
import sys
from shutil import copyfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

source = Path(sys.argv[1])
out = Path('output/verification/christmas/round-eight/browsers')
out.mkdir(exist_ok=True, parents=True)
cells = [('Village', 'village.png'), ('First ring', 'star-ring.png'), ('Gift delivered', 'delivery.png'),
         ('Workshop', 'workshop.png'), ('Paper and saved friend', 'paper.png')]
plate = Image.new('RGB', (1540, 710), '#f9f8f2')
draw = ImageDraw.Draw(plate)

def font(size, bold=False):
    try:
        return ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial'+(' Bold' if bold else '')+'.ttf', size)
    except OSError:
        return ImageFont.load_default(size=size)

def put(image, x, y, width, height):
    if 'A' in image.getbands():
        background = Image.new('RGB', image.size, '#edf3f5')
        background.paste(image, mask=image.getchannel('A'))
        image = background
    img = ImageOps.contain(image.convert('RGB'), (width, height), Image.Resampling.LANCZOS)
    plate.paste(img, (x+(width-img.width)//2, y+(height-img.height)//2))

draw.text((20, 14), 'Little North Pole across three browser engines', fill='#1a3d45', font=font(29, True))
draw.text((20, 53), 'Each row follows a real browser run. The final pair shows the elf’s synthetic crayon sheet and the saved 3D friend.', fill='#1a3d45', font=font(17))
for col, (title, _) in enumerate(cells):
    draw.text((126+col*282, 98), title, fill='#1a3d45', font=font(16, True))
summary = {}
exposure_runs = []
orbit_gallery = ['# Saved friends in the orbit inspector', '',
                 'Each row follows the same photographed drawing through a full turn after saving and reloading. The images preserve the complete inspector viewport.', '']
friends = [('santa','Santa'),('reindeer','Reindeer'),('snowman','Snowman'),('elf','Elf'),
           ('penguin','Penguin'),('polarbear','Polar bear'),('gingerbread','Gingerbread'),('snowyowl','Snowy owl')]
sheet = Image.new('RGB', (1390, 1200), '#f9f8f2')
sheet_draw = ImageDraw.Draw(sheet)
sheet_draw.text((22,15),'Saved drawings after reload, seen from both sides',font=font(29,True),fill='#1a3d45')
for col,title in enumerate(['Paper','Chromium front','Chromium back','WebKit front','WebKit back','Firefox front','Firefox back']):
    sheet_draw.text((140+col*178,65),title,font=font(16,True),fill='#1a3d45')
def ink_view(path, x, y):
    im=Image.open(path).convert('RGBA')
    bounds=im.getchannel('A').getbbox()
    if bounds:
        im=im.crop(bounds)
    im=ImageOps.contain(im,(172,124),Image.Resampling.LANCZOS)
    sheet.paste(im,(x+(172-im.width)//2,y+(124-im.height)//2),im)

def saved_feature_counts(directory):
    """Count the asymmetric letter, star and dot in the decoded orbit PNGs."""
    counts = []
    for view in ('front', 'orbit', 'back'):
        with Image.open(directory/(view+'.png')) as source_image:
            r, g, b, alpha = np.asarray(source_image.convert('RGBA')).transpose(2, 0, 1)
            marks = ((r>145)&(g<85)&(r>b*1.7), (b>125)&(b>r*1.7)&(b>g*1.7), (g>95)&(g>r*1.7)&(g>b*1.7))
            counts.append([int(np.count_nonzero(mark & (alpha>180))) for mark in marks])
    return [max(views) for views in zip(*counts)]

for row, (engine, name) in enumerate([('chromium','Chromium'),('webkit','WebKit'),('firefox','Firefox')]):
    photos = [json.loads(path.read_text()) for path in sorted(source.glob('christmasPhone*-'+engine+'/exposure.json'))]
    exposure_runs.extend((engine,photo) for photo in photos)
    transfer_paths = sorted(source.glob('christmasTransfer*-'+engine+'/metrics.json'))
    transfers = [json.loads(path.read_text()) for path in transfer_paths]
    saved_friends = {metrics['type']:path.parent for path,metrics in zip(transfer_paths,transfers)}
    lifetime = json.loads(next(source.glob('christmasLifetime*-'+engine+'/lifetime.json')).read_text())
    assert len({(p['type'],p['exposure']) for p in photos})==64 and len({t['type'] for t in transfers})==8
    assert not any(p['foreign'] for each in photos+transfers for p in each['panels'])
    orbit_edges = [occupied for t in transfers for occupied in t['frameEdges'].values()]
    assert len(orbit_edges) == 40 and not any(orbit_edges)
    saved_counts = {kind:saved_feature_counts(directory) for kind,directory in saved_friends.items()}
    assert all(min(counts)>=8 for counts in saved_counts.values()), saved_counts
    (out/(engine+'-paper.json')).write_text(json.dumps({'photographs':photos,'handwriting':transfers}, separators=(',',':'))+'\n')
    (out/(engine+'-resources.json')).write_text(json.dumps(lifetime,indent=2)+'\n')
    summary[engine]={'exposures':len(photos),'marks':sum(len(p['panels']) for p in photos),
        'foreignInkPixels':sum(p['foreign'] for each in photos for p in each['panels']),
        'worstMarkDriftPaperPixels':max(v for p in photos for v in p['colour']['markDrift']),
        'minimumHandwritingMatch':min(d['hits']/d['pixels'] for t in transfers for d in t['pose']['handwriting'].values()),
        'defaultOrbitFrames':len(orbit_edges),'clippedDefaultOrbitFrames':sum(n>0 for n in orbit_edges),
        'visibleFeaturePixelsInSavedPngs':saved_counts,
        'navigationCycles':lifetime['warmups']+lifetime['measuredCycles'],'survivors':lifetime['snapshots'][-1]['survivors']}
    y=126+row*188
    draw.text((20,y+74),name,fill='#1a3d45',font=font(18,True))
    if engine=='webkit':
        draw.text((20,y+100),'Touch',fill='#586864',font=font(14))
    flight=next(source.glob('christmas.e2e-village*-'+engine))
    elf=next(source.glob('christmasTransfer.e2e-elf*-'+engine))
    for studio in ['christmas-coats.png','christmas-reverse.png']:
        copyfile(next(source.glob('christmas.e2e-*-'+engine+'/'+studio)),out/(engine+'-'+studio))
    orbit_gallery.extend(['## '+name+(' touch' if engine=='webkit' else ''), '',
                         '| Friend | Paper | Front | Three-quarter | Back | Other side | Full turn |',
                         '|---|---|---|---|---|---|---|'])
    for index,(key,label) in enumerate(friends):
        saved=saved_friends[key]
        folder=out/'orbits'/engine/key
        folder.mkdir(parents=True, exist_ok=True)
        paper=out/'orbits'/(key+'-paper.png')
        if row==0:
            copyfile(saved/'paper.png',paper)
        links=['[Paper]('+paper.relative_to(out).as_posix()+')']
        for title,filename in [('Front','front'),('Three-quarter','orbit'),('Back','back'),
                               ('Other side','other-side'),('Full turn','full-turn')]:
            portrait=folder/(filename+'.png')
            copyfile(saved/portrait.name,portrait)
            links.append('['+title+']('+portrait.relative_to(out).as_posix()+')')
        orbit_gallery.append('| '+label+' | '+' | '.join(links)+' |')
        top=92+index*137
        if row==0:
            sheet_draw.text((16,top+49),label,font=font(15,True),fill='#1a3d45')
            ink_view(saved/'paper.png',137,top)
        for side,filename in enumerate(['front.png','back.png']):
            ink_view(saved/filename,137+(1+row*2+side)*178,top)
    for col,(_,file) in enumerate(cells):
        x=125+col*282
        if col<4:
            put(Image.open(flight/file),x,y,272,173)
        else:
            put(Image.open(elf/file),x,y,130,173)
            put(Image.open(elf/'front.png'),x+132,y,140,173)
    orbit_gallery.append('')
plate.save(out/'cross-browser.jpg',quality=94)
sheet.save(out/'all-eight-saved.jpg',quality=94)
(out/'measurements.json').write_text(json.dumps(summary,indent=2)+'\n')
(out/'orbit-gallery.md').write_text('\n'.join(orbit_gallery))
exposures = ('pale', 'glare', 'curl', 'shadow', 'warm', 'blur', 'jpeg', 'combined')
matrix = ['# Photographed sheet to saved orbit', '',
          'Each cell counts browser engines that aligned all four markers, saved the friend, reloaded it and verified its ink in the orbit inspector. Each photograph carries three marks on distinct parts.', '',
          '| Sheet | Pale crayon | Wax glare | Page curl | Shadow | Warm light | Blur | JPEG | Combined | Largest mark drift on paper |',
          '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
for kind,label in friends:
    runs = [(engine,photo) for engine,photo in exposure_runs if photo['type']==kind]
    passed = [len({engine for engine,photo in runs if photo['exposure']==exposure}) for exposure in exposures]
    assert passed == [3]*len(exposures)
    drift = max(max(photo['colour']['markDrift']) for _,photo in runs)
    matrix.append('| '+label+' | '+' | '.join(f'{n}/3' for n in passed)+f' | {drift:.2f} px |')
matrix.extend(['', 'All eight combined fixtures include the seven individual distortions. The reference page measures 1000 × 640 pixels. [Chromium](chromium-paper.json) · [Touch WebKit](webkit-paper.json) · [Firefox](firefox-paper.json)'])
(out/'photo-matrix.md').write_text('\n'.join(matrix)+'\n')
