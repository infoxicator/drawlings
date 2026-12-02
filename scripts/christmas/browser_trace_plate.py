"""Plot measured display intervals and the overlapping Chrome trace scopes."""
import gzip
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[2] / 'output/verification/christmas'
out = root / 'round-eight'
image = Image.new('RGB', (1260, 994), '#f6f8f6')
draw = ImageDraw.Draw(image)
def font(size, bold=False):
    path = '/System/Library/Fonts/Supplemental/Arial' + (' Bold' if bold else '') + '.ttf'
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default(size=size)

def label(x, y, value, size=16, bold=False):
    draw.text((x, y), value, font=font(size, bold), fill='#173c43')

label(27, 16, 'Sleigh controls and the moving framebuffer', 31, True)
label(28, 57, 'Chrome at 1920 × 1080 with fourfold CPU throttling. The ticks below each frame are milliseconds.', 17)
cases = [
    ('round-eight/native-before', 'Native before  ·  controls unlock at 0 ms', 'boarded', 0),
    ('round-eight/native-after', 'Native after  ·  controls unlock at 0 ms', 'boarded', 0),
    ('round-seven/steady-flight/direct-key', 'SwiftShader  ·  about 2.45 seconds after steering starts', 'keydown', 2450),
    ('round-eight/concurrent-native', 'Native first pickup before  ·  score appears at 0 ms', 'firstReward', 0),
    ('round-eight/prepared-score', 'Native first pickup after  ·  score appears at 0 ms', 'firstReward', 0),
]
summaries = []
for row, (file, title, event, offset) in enumerate(cases):
    base = root / file
    data = json.loads(base.with_suffix('.json').read_text())
    with gzip.open(base.with_suffix('.trace.json.gz')) as handle:
        events = json.load(handle)['traceEvents']
    origin = next(e['ts'] for e in events if e['name']=='sleigh-boarded') / 1000 - data['boarded']
    pivot = (data['rewards'][0]['t'] if event=='firstReward' else data[event]) + offset
    left, right, x0, span = -35, 90, 170, 1020
    x = lambda ms: x0 + (ms-left) / (right-left) * span
    y = 99 + 176*row
    label(28, y, title, 20, True)
    for tick in [0, 16.7, 33.3, 50, 66.7, 83.3]:
        at = x(tick)
        draw.line((at,y+37,at,y+118),fill='#bbc7c5',width=1)
        label(at-12,y+121,str(round(tick+offset,1)),13)
    label(28,y+45,'Display frame')
    label(28,y+83,'Trace scope')
    for f in data['frames']:
        a=f['start']-pivot;b=a+f['ms']
        if b<=left or a>=right:continue
        draw.rounded_rectangle((x(max(a,left)),y+40,x(min(b,right))-2,y+66),radius=3,
                               fill='#f0b47c' if f['ms']>25 else '#aad6c9')
        if x(min(b,right))-x(max(left,a))>63:label(x(max(left,a))+8,y+43,format(f['ms'],'.1f'),14)
    names = {'ImageHelper::readPixelsImpl - CPU Readback'} if row==2 else {'UpdateLayoutTree','Layout','FireAnimationFrame'}
    scopes = []
    for e in events:
        if e['name'] not in names or not e.get('dur'):continue
        a=e['ts']/1000-origin-pivot;duration=e['dur']/1000;b=a+duration
        if b<=left or a>=right or duration<1:continue
        scope={'name':e['name'],'startMs':round(a+offset,2),'durationMs':round(duration,2)}
        if e['name']=='Layout':
            scope['dirtyObjects']=e.get('args',{}).get('beginData',{}).get('dirtyObjects')
        scopes.append(scope)
        top=y+79 if e['name']=='UpdateLayoutTree' else y+91 if e['name']=='Layout' else y+103 if row!=2 else y+85
        draw.rectangle((x(max(a,left)),top,x(min(right,b)),top+10),fill='#77539c' if e['name']=='Layout' else '#687fb2' if row!=2 else '#b95f49')
    summaries.append({'capture':file,'origin':event,'windowCenterMs':offset,'traceScopes':scopes})
label(28, 959, 'Blue marks style and animation. Purple shows document layout. Red shows the Vulkan CPU readback.', 16)
image.save(out/'graphics-trace.png')
(out/'graphics-trace-scopes.json').write_text(json.dumps(summaries,indent=2)+'\n')
