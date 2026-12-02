"""Assemble the matched WebGL front/back views of the final eight sculpts."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2] / 'output/verification/christmas'
FRIENDS = [('santa', 'Santa Claus'), ('reindeer', 'Reindeer'), ('snowman', 'Snowman'),
           ('elf', 'Christmas Elf'), ('penguin', 'Holiday Penguin'), ('polarbear', 'Polar Bear'),
           ('gingerbread', 'Gingerbread Friend'), ('snowyowl', 'Snowy Owl')]

def font(size):
    try:
        return ImageFont.truetype('DejaVuSans.ttf', size)
    except OSError:
        return ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', size)

out = Image.new('RGB', (1216, 8 * 220 + 88), '#f2f5f6')
draw = ImageDraw.Draw(out)
draw.text((16, 8), 'Little North Pole', font=font(27), fill='#18383e')
for column, label in enumerate(['Original palette · front', 'Original palette · back',
                                'Scanned crayon · front', 'Scanned crayon · back']):
    draw.text((16 + column*300, 53), label, font=font(18), fill='#2c5256')
for index, (key, label) in enumerate(FRIENDS):
    plate = Image.open(ROOT/'round-three'/('after-'+key+'.png'))
    top = 88 + index*220
    draw.text((16, top), label, font=font(18), fill='#18383e')
    for column, (x, y) in enumerate([(352, 0), (1056, 0), (352, 282), (1056, 282)]):
        view = plate.crop((x, y, x+352, y+282)).resize((234, 188), Image.Resampling.LANCZOS)
        out.paste(view, (40+column*300, top+26))
out.save(ROOT/'round-six'/'all-eight-front-back.png', optimize=True)
