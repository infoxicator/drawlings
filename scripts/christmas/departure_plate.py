"""Plot actual RAF intervals and Chrome GPU scopes around the controls handoff."""
import gzip
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[2] / 'output/verification/christmas'
image = Image.new('RGB', (1340, 672), '#f8faf9')
draw = ImageDraw.Draw(image)


def font(size, bold=False):
    for path in (('Arial Bold.ttf' if bold else 'Arial.ttf'),
                 ('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def label(x, y, words, size=17, bold=False, colour='#203e42'):
    draw.text((x, y), words, font=font(size, bold), fill=colour)


label(32, 20, 'Sleigh controls in Chrome', 32, True)
label(32, 65, '1920 × 1080  ·  SwiftShader  ·  4× CPU throttle  ·  time relative to the controls unlocking')
for panel, (name, title) in enumerate([
    ('round-six/flight-after', 'Round 6  ·  First HUD paint'),
    ('round-seven/driver-recording/software', 'Round 7  ·  Full-screen village'),
    ('round-seven/driver-recording/direct-key', 'Round 7  ·  Direct launch, immediately holding W'),
]):
    path = root / name
    capture = json.loads(path.with_suffix('.json').read_text())
    with gzip.open(path.with_suffix('.trace.json.gz')) as stream:
        events = json.load(stream)['traceEvents']
    origin = next(e['ts'] for e in events if e['name'] == 'sleigh-boarded')
    y = 106 + panel * 169
    label(32, y, title, 21, True)
    left, right = 210, 1290

    def x(t):
        return left + (right-left)*(t+100)/600

    def span(t, duration, row, colour):
        end = min(500, t+duration)
        start = max(-100, t)
        if end <= start:
            return
        a = y+61+row*29
        draw.rectangle((x(start), a, max(x(start)+1, x(end)), a+13), fill=colour)

    for t in range(-100, 501, 100):
        draw.line((x(t), y+52, x(t), y+141), fill='#bfcfce', width=2 if t == 0 else 1)
        label(x(t)-17, y+31, f'{t}', 14)
    for row, lab in enumerate(['Frame interval', 'WebGL queue', 'Compositor raster']):
        label(32, y+55+29*row, lab, 16)
    for f in capture['frames']:
        span(f['start']-capture['boarded'], f['ms']-.8, 0, '#b9473f' if f['ms']>42 else '#2c8776')
    for event in events:
        if event.get('ph') != 'X':
            continue
        if event['name'] == 'WebGL':
            span((event['ts']-origin)/1000, event['dur']/1000, 1, '#4680a6')
        elif event['name'] == 'RasterDecoderImpl::DoEndRasterCHROMIUM':
            span((event['ts']-origin)/1000, event['dur']/1000, 2, '#bc804c')
label(32, 621, 'Milliseconds. Red marks a refresh interval longer than 42 ms. Driver scopes include time waiting for completion.', 16)
image.save(root/'round-seven/controls-trace.png')
