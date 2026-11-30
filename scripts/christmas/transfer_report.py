"""Assemble the paper and real inspector frames saved by christmasTransfer.e2e.spec.js."""
import argparse
import json
from shutil import copyfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'output/verification/christmas'
DEFINITIONS = json.loads((ROOT / 'src/christmas-definitions.json').read_text())
COLUMNS = [('paper', 'Coloured paper'), ('front', 'Initial view'), ('orbit', 'Orbit view'), ('back', 'Opposite view')]


def font(size):
    for family in ('DejaVuSans.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf'):
        try:
            return ImageFont.truetype(family, size)
        except OSError:
            continue
    return ImageFont.load_default()


def portrait_row(folder, title, width, columns=COLUMNS):
    cell = width // len(columns)
    frame = round(cell * .68)
    row = Image.new('RGB', (width, frame + 76), '#eef3f6')
    draw = ImageDraw.Draw(row)
    draw.text((12, 5), title, fill='#1e3847', font=font(24))
    for i, (file, label) in enumerate(columns):
        with Image.open(folder / (file + '.png')) as image:
            image = image.convert('RGBA')
            image.thumbnail((cell - 12, frame), Image.Resampling.LANCZOS)
            x = cell * i + (cell - image.width) // 2
            y = 38 + (frame - image.height) // 2
            row.paste(image, (x, y), image)
        draw.text((cell * i + 12, frame + 43), label, fill='#415567', font=font(19))
    return row


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('results', type=Path, help='Playwright output directory for a passing eight-character run')
    parser.add_argument('--output', type=Path, default=OUTPUT, help='directory for the assembled proof')
    args = parser.parse_args()
    output = args.output
    if json.loads((args.results / '.last-run.json').read_text())['status'] != 'passed':
        parser.error('Finish the transfer suite successfully before publishing the captures.')
    records = {}
    for path in args.results.glob('*/metrics.json'):
        metrics = json.loads(path.read_text())
        records[metrics['type']] = path.parent, metrics
    if set(records) != set(DEFINITIONS):
        parser.error('The results must include each of the eight Christmas friends.')
    output.mkdir(exist_ok=True, parents=True)
    overview = Image.new('RGB', (1200, 242 * len(records)), '#eef3f6')
    turns = Image.new('RGB', (1400, 230 * len(records)), '#eef3f6')
    names = Image.new('RGB', (630, 160 * 4), '#eef3f6')
    names_draw = ImageDraw.Draw(names)
    for i, (kind, definition) in enumerate(DEFINITIONS.items()):
        row = portrait_row(records[kind][0], definition['label'], 2400)
        row.save(output / (kind + '-transfer.png'), optimize=True)
        row.thumbnail((1200, 242), Image.Resampling.LANCZOS)
        overview.paste(row, (0, i * 242))
        angles = [('front','Start'), ('orbit','Oblique view'), ('back','Reverse'),
                  ('other-side','Opposite flank'), ('full-turn','Full turn')]
        if definition['view'] == 'front':
            orbit_dir = output / 'orbits' / kind
            orbit_dir.mkdir(parents=True, exist_ok=True)
            for frame, _ in angles:
                copyfile(records[kind][0] / (frame + '.png'), orbit_dir / (frame + '.png'))
        turn = portrait_row(records[kind][0], definition['label'], 2800, angles)
        turn.thumbnail((1400, 230), Image.Resampling.LANCZOS)
        turns.paste(turn, (0, i * 230))
        x, y = (i % 2) * 315 + 8, (i // 2) * 160 + 5
        names_draw.text((x, y), definition['label'], fill='#1e3847', font=font(19))
        with Image.open(records[kind][0] / 'handwriting.png') as detail:
            zoom = detail.resize((detail.width * 4, detail.height * 4), Image.Resampling.NEAREST)
            names.paste(zoom, (x, y + 28))
        names_draw.text((x, y + 123), 'Paper', fill='#415567', font=font(16))
        names_draw.text((x + zoom.width // 2, y + 123), '3D skin', fill='#415567', font=font(16))
    turns.save(output / 'orbit-360.jpg', quality=94)
    names.save(output / 'handwriting.png')
    morning_check = output / 'MORNING-CHECK.md'
    if not morning_check.exists():
        copyfile(Path(__file__).with_name('real-paper-check.md'), morning_check)
    overview.save(output / 'crayon-transfer.jpg', quality=93)
    (output / 'crayon-measurements.json').write_text(json.dumps(
        {kind: records[kind][1] for kind in DEFINITIONS}, indent=2) + '\n')


if __name__ == '__main__':
    main()
