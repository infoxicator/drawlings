"""Bake photo-aligned depth, normals and cutouts from surveyed preset polygons.

Coordinates are pixels in a 720×480 copy of the source photo. Each polygon
is either a horizontal plane at the given height or a front face at the
given camera depth. Parts are listed in photo paint order, from back to front.
Run from the repository with Python and Pillow.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'rooms'
WIDTH, HEIGHT = 720, 480
NEAR, FAR, CAMERA, FOCAL = .25, 16, 1.18, 492


def face(depth, points):
    return depth, False, points


def top(height, points):
    return height, True, points


ROOMS = {
    'living': (168, 5.85, [
        ('Bookcase', [(198, 167), (221, 183)], [
            face(5.67, [(150, 131), (255, 130), (259, 251), (254, 273), (249, 273), (244, 251), (158, 252), (157, 271), (151, 271)])]),
        ('Floor lamp', [(644, 72)], [
            face(5.65, [(618, 55), (630, 46), (646, 42), (663, 47), (672, 59), (675, 74), (669, 90), (658, 97), (647, 99), (647, 263), (665, 264), (667, 272), (626, 272), (626, 265), (642, 263), (642, 99), (628, 95), (619, 86), (614, 71)])]),
        ('Sofa', [(361, 219), (509, 224)], [
            face(5.18, [(269, 202), (270, 185), (283, 176), (301, 176), (306, 156), (327, 153), (450, 154), (455, 153), (590, 152), (598, 157), (601, 177), (622, 178), (633, 186), (635, 266), (621, 267), (621, 276), (614, 276), (612, 266), (291, 266), (289, 276), (282, 276), (281, 266), (269, 265)]),
            face(4.92, [(292, 222), (612, 220), (612, 266), (284, 266), (284, 248)]),
            top(.57, [(292, 224), (306, 215), (331, 211), (441, 210), (451, 215), (462, 210), (572, 210), (601, 216), (612, 225), (601, 229), (300, 229)])]),
        ('Pillow', [(561, 184)], [
            face(4.95, [(520, 207), (531, 181), (539, 154), (563, 159), (592, 158), (605, 157), (598, 181), (591, 211), (536, 211)])]),
        ('Armchair', [(115, 247)], [
            face(3.48, [(4, 167), (37, 161), (64, 163), (79, 170), (96, 209), (141, 205), (163, 210), (177, 224), (180, 275), (171, 288), (176, 312), (171, 315), (160, 291), (119, 304), (125, 333), (118, 335), (109, 307), (39, 307), (29, 330), (21, 330), (28, 305), (18, 302), (15, 260), (1, 206)]),
            top(.63, [(85, 243), (102, 236), (135, 234), (163, 236), (177, 243), (172, 249), (126, 260), (117, 253)])]),
        ('Coffee table', [(350, 255), (438, 258)], [
            face(3.99, [(325, 260), (348, 263), (340, 313), (324, 314)]),
            face(4.03, [(470, 260), (488, 258), (488, 314), (470, 314)]),
            face(4.44, [(401, 260), (420, 258), (418, 296), (402, 296)]),
            face(3.98, [(311, 254), (500, 254), (500, 260), (481, 268), (460, 271), (342, 271), (318, 265), (311, 261)]),
            top(.48, [(312, 252), (328, 247), (361, 242), (449, 242), (483, 247), (499, 252), (498, 257), (473, 262), (413, 265), (349, 264), (322, 259), (311, 256)])]),
        ('Flowers', [(373, 205)], [
            face(4.45, [(352, 252), (354, 231), (358, 219), (346, 212), (332, 205), (337, 192), (349, 181), (360, 177), (363, 168), (385, 169), (394, 175), (405, 180), (409, 194), (396, 198), (392, 211), (379, 220), (379, 251)])]),
        ('Books', [(413, 243)], [
            face(4.27, [(388, 238), (418, 234), (445, 237), (444, 249), (427, 256), (388, 251)])]),
    ]),
    'bedroom': (167, 5.06, [
        ('Bookshelf', [(247, 46), (243, 100)], [
            face(4.92, [(175, 45), (309, 45), (309, 52), (175, 52)]),
            top(1.83, [(191, 98), (309, 98), (309, 105), (191, 105)]),
            face(4.91, [(240, 45), (240, 30), (268, 30), (273, 12), (290, 12), (294, 45)]),
            face(4.88, [(213, 99), (216, 85), (220, 70), (229, 70), (236, 99), (262, 99), (262, 78), (276, 68), (288, 80), (288, 99)])]),
        ('Bed', [(297, 213), (363, 222)], [
            face(4.45, [(91, 159), (102, 156), (115, 166), (120, 204), (397, 204), (402, 209), (412, 204), (415, 215), (415, 305), (403, 305), (401, 285), (114, 287), (108, 303), (94, 303), (94, 201)]),
            face(4.32, [(101, 228), (408, 226), (409, 285), (102, 285)]),
            top(.76, [(103, 219), (143, 204), (331, 203), (370, 200), (399, 205), (409, 225), (368, 230), (150, 231), (104, 228)])]),
        ('Pillows and bunny', [(151, 190), (246, 190)], [
            face(4.57, [(104, 181), (126, 177), (128, 154), (154, 158), (178, 162), (215, 159), (230, 172), (234, 167), (252, 167), (258, 179), (264, 204), (253, 212), (231, 212), (220, 204), (201, 210), (155, 214), (125, 222), (112, 218)])]),
        ('Toy chest', [(582, 203), (650, 205)], [
            face(4.64, [(535, 199), (704, 199), (701, 290), (687, 292), (686, 287), (565, 290), (563, 295), (546, 294), (538, 288)]),
            top(.87, [(535, 198), (545, 194), (690, 193), (704, 199), (710, 204), (545, 208)]),
            face(4.72, [(578, 198), (579, 181), (595, 177), (602, 184), (608, 180), (632, 182), (635, 196)]),
            face(4.75, [(641, 195), (645, 183), (651, 161), (657, 158), (662, 169), (668, 194)])]),
        ('Floor pillow', [(469, 265)], [
            face(4.75, [(425, 244), (448, 240), (501, 243), (506, 268), (517, 290), (509, 294), (433, 293), (430, 286)])]),
        ('Basket', [(68, 279)], [
            face(3.67, [(37, 273), (41, 259), (48, 251), (57, 250), (64, 258), (80, 257), (88, 263), (101, 259), (106, 273), (105, 304), (100, 316), (85, 324), (62, 327), (43, 321), (38, 314)])]),
        ('Wooden duck', [(141, 311)], [
            face(3.74, [(119, 312), (126, 306), (136, 304), (141, 294), (148, 289), (156, 290), (161, 297), (156, 301), (150, 302), (151, 315), (147, 324), (140, 324), (137, 319), (129, 325), (121, 324)])]),
        ('Stool', [(669, 288)], [
            face(3.18, [(634, 291), (647, 293), (630, 335), (621, 335)]),
            face(3.21, [(645, 292), (660, 293), (650, 349), (640, 352), (636, 345)]),
            face(3.23, [(685, 294), (704, 290), (718, 347), (706, 351)]),
            top(.39, [(627, 285), (640, 281), (673, 278), (702, 282), (713, 286), (712, 295), (697, 299), (666, 303), (639, 299), (626, 295)])]),
    ]),
}


def depth_at(y, height, horizon):
    return (CAMERA - height) * FOCAL / max(1, y + .5 - horizon)


def paint(depth, normals, mask, value, horizontal, horizon):
    bounds = mask.getbbox()
    for y in range(bounds[1], bounds[3]):
        distance = depth_at(y, value, horizon) if horizontal and value < CAMERA else value
        if horizontal and value >= CAMERA:
            distance = 4.9
        for x in range(bounds[0], bounds[2]):
            if mask.getpixel((x, y)):
                depth[y * WIDTH + x] = distance
    normals.paste((128, 255, 128) if horizontal else (128, 128, 255), mask=mask)


def bake(room, horizon, wall, objects):
    folder = ROOT / room
    folder.mkdir(exist_ok=True)
    photo = Image.open(ROOT / f'{room}.webp').resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    depth, normals = [], Image.new('RGB', (WIDTH, HEIGHT))
    for y in range(HEIGHT):
        ground = depth_at(y, 0, horizon)
        depth.extend([min(ground, wall)] * WIDTH)
        ImageDraw.Draw(normals).line((0, y, WIDTH, y), fill=(128, 255, 128) if ground < wall else (128, 128, 255))
    layers = []
    for index, (label, stops, parts) in enumerate(objects):
        alpha = Image.new('L', (WIDTH, HEIGHT))
        for value, horizontal, points in parts:
            mask = Image.new('L', (WIDTH, HEIGHT))
            ImageDraw.Draw(mask).polygon(points, fill=255)
            ImageDraw.Draw(alpha).polygon(points, fill=255)
            paint(depth, normals, mask, value, horizontal, horizon)
        x, y, right, bottom = alpha.getbbox()
        bounds = (x, y, right, bottom)
        cutout = photo.crop(bounds)
        cutout.putalpha(alpha.crop(bounds))
        cutout.save(folder / f'{index}.webp', lossless=True)
        layers.append(dict(label=label, rect=[x/WIDTH, y/HEIGHT, (right-x)/WIDTH, (bottom-y)/HEIGHT],
                           image=f'/rooms/{room}/{index}.webp',
                           stops=[[x/WIDTH, y/HEIGHT] for x, y in stops]))
    packed = Image.new('RGB', (WIDTH, HEIGHT))
    encoded = [round(65535 * (max(NEAR, min(FAR, z)) - NEAR) / (FAR - NEAR)) for z in depth]
    packed.putdata([(v >> 8, v & 255, 0) for v in encoded])
    packed.save(folder / 'depth.png', optimize=True)
    normals.save(folder / 'normals.png', optimize=True)
    (folder / 'room.json').write_text(json.dumps(dict(
        ratio=WIDTH/HEIGHT, horizon=horizon/HEIGHT, focal=FOCAL/HEIGHT,
        cameraHeight=CAMERA, near=NEAR, far=FAR, backDepth=wall, objects=layers
    ), indent=2)+'\n')


for room_id, (vanishing_y, back_depth, room_objects) in ROOMS.items():
    bake(room_id, vanishing_y, back_depth, room_objects)
