"""Compare fine lettering on the paper, the actual fixture JPEG, and its WebGL coat."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from transfer_report import font

ROOT = Path(__file__).resolve().parents[2] / 'output/verification/christmas/round-six'
# These printable-paper landmarks and the known fixture camera are independent
# of the application's marker detector, illumination estimate and bow fit.
NAMES = {'santa': (500, 335), 'reindeer': (266, 325), 'snowman': (451, 548),
         'elf': (470, 355), 'penguin': (437, 494), 'polarbear': (325, 344),
         'gingerbread': (470, 465), 'snowyowl': (243, 199)}
paper_corners = [(0, 0), (1208, 0), (1208, 848), (0, 848)]
photo_corners = [(60, 127), (1281, 32), (1190, 978), (151, 923)]
matrix, target = [], []
for (x, y), (px, py) in zip(paper_corners, photo_corners):
    matrix.extend([[x, y, 1, 0, 0, 0, -px*x, -px*y], [0, 0, 0, x, y, 1, -py*x, -py*y]])
    target.extend([px, py])
camera = np.append(np.linalg.solve(matrix, target), 1).reshape(3, 3)

def photographed_name(jpeg, x, y, w, h):
    row, column = np.mgrid[:h, :w]
    u = 104 + (int((x-4)*.8) + column + .5)/.8
    v = 104 + (int((y-14)*.8125) + row + .5)/.8125
    bow = 4.6 * np.sin(np.pi*u/1208)**2
    v = (v + .3*bow) / (1 - .7*bow/848)
    projected = camera @ np.array([u, v, np.ones_like(u)]).reshape(3, -1)
    xx, yy = (projected[:2] / projected[2]).reshape(2, h, w) - .5
    ix, iy = np.floor(xx).astype(int), np.floor(yy).astype(int)
    fx, fy = (xx-ix)[...,None], (yy-iy)[...,None]
    image = np.asarray(jpeg.convert('RGB')).astype(float)
    rgb = (1-fy)*((1-fx)*image[iy, ix]+fx*image[iy, ix+1]) + fy*((1-fx)*image[iy+1, ix]+fx*image[iy+1, ix+1])
    return Image.fromarray(np.rint(rgb).astype('uint8'))

sheet = Image.new('RGB', (682, 740), '#edf2ef')
draw = ImageDraw.Draw(sheet)
for i, label in enumerate(['Digital paper', 'Phone JPEG', 'Restored WebGL']):
    draw.text((106 + 194*i, 10), label, font=font(17), fill='#253e43')
observations = []
for n, (name, (x, y)) in enumerate(NAMES.items()):
    strip = Image.open(ROOT / (name+'-signature.png')).convert('RGB')
    w, h = strip.width//2, strip.height
    paper, model = strip.crop((0, 0, w, h)), strip.crop((w, 0, 2*w, h))
    photo = photographed_name(Image.open(ROOT / (name+'-photo.jpg')), x, y, w, h)
    draw.text((7, 68 + 86*n), name, font=font(16), fill='#253e43')
    for i, im in enumerate([paper, photo, model]):
        sheet.paste(im.resize((w*3, h*3), Image.Resampling.NEAREST), (110+194*i, 39+86*n))
    # Green gives strong contrast for the purple pencil. Correlation removes
    # exposure and contrast differences but penalises missing or shifted strokes.
    photographed = np.asarray(photo)[:, :, 1].astype(float)
    restored = np.asarray(model)[:, :, 1].astype(float)
    centre = photographed[2:-2, 2:-2].ravel()
    correlations = {}
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            patch = restored[2+dy:h-2+dy, 2+dx:w-2+dx].ravel()
            correlations[(dx, dy)] = float(np.corrcoef(centre, patch)[0, 1])
    best = max(correlations, key=correlations.get)
    observations.append({'type': name, 'alignedCorrelation': correlations[(0, 0)],
                         'bestIntegerShift': list(best), 'bestCorrelation': correlations[best]})
sheet.save(ROOT / 'handwriting-under-glare.png')
(ROOT / 'camera-to-coat.json').write_text(json.dumps(observations, indent=2)+'\n')
