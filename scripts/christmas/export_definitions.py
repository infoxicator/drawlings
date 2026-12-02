"""Convert scripts/christmas/reference_shapes.py into normalized paper-space
definitions matching src/zoo-definitions.json so both the 2D printable SVG
sheets and future 3D Blender sculpts share one exact coordinate system.

Includes exact pure-Python polyline-to-polygon clipping so interior stripes,
hoof bands, boot soles, and beanie ribs terminate cleanly on their enclosing
contours with zero overshoot and zero gaps.
"""

import json
import math
import re
from pathlib import Path
from reference_shapes import CHARACTERS

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / 'output' / 'christmas-sheets'
OUT_DIR.mkdir(parents=True, exist_ok=True)


def path_points(path):
    tokens = re.findall(r'[MCQLZ]|-?\d+(?:\.\d+)?', path)
    i = 0
    points = []
    command = 'M'
    p = [0.0, 0.0]
    while i < len(tokens):
        if tokens[i].isalpha():
            command = tokens[i]
            i += 1
        if command == 'Z':
            break
        n = {'M': 2, 'L': 2, 'Q': 4, 'C': 6}[command]
        vals = [float(v) for v in tokens[i : i + n]]
        i += n
        if command in ('M', 'L'):
            q = vals
            dist = math.hypot(q[0] - p[0], q[1] - p[1])
            steps = 1 if command == 'M' else max(1, int(dist / 4))
            for k in range(1, steps + 1):
                t = k / steps
                points.append([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
            p = q
            command = 'L'
        elif command == 'Q':
            c0 = vals[:2]
            q = vals[2:]
            length = math.hypot(c0[0] - p[0], c0[1] - p[1]) + math.hypot(q[0] - c0[0], q[1] - c0[1])
            steps = max(10, int(length / 4))
            for k in range(1, steps + 1):
                t = k / steps
                u = 1.0 - t
                x = u * u * p[0] + 2 * u * t * c0[0] + t * t * q[0]
                y = u * u * p[1] + 2 * u * t * c0[1] + t * t * q[1]
                points.append([x, y])
            p = q
        elif command == 'C':
            c0 = vals[:2]
            c1 = vals[2:4]
            q = vals[4:]
            length = (
                math.hypot(c0[0] - p[0], c0[1] - p[1])
                + math.hypot(c1[0] - c0[0], c1[1] - c0[1])
                + math.hypot(q[0] - c1[0], q[1] - c1[1])
            )
            steps = max(12, int(length / 4))
            for k in range(1, steps + 1):
                t = k / steps
                u = 1.0 - t
                x = u**3 * p[0] + 3 * u * u * t * c0[0] + 3 * u * t * t * c1[0] + t**3 * q[0]
                y = u**3 * p[1] + 3 * u * u * t * c0[1] + 3 * u * t * t * c1[1] + t**3 * q[1]
                points.append([x, y])
            p = q
    return points


def point_in_poly(pt, poly):
    x, y = pt
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            x_int = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
            if x < x_int:
                inside = not inside
    return inside


def seg_intersect_t(a, b, c, d):
    """Return parameter t along segment a->b if it intersects segment c->d, else None."""
    rx, ry = b[0] - a[0], b[1] - a[1]
    sx, sy = d[0] - c[0], d[1] - c[1]
    denom = rx * sy - ry * sx
    if abs(denom) < 1e-10:
        return None
    qpx, qpy = c[0] - a[0], c[1] - a[1]
    t = (qpx * sy - qpy * sx) / denom
    u = (qpx * ry - qpy * rx) / denom
    if -1e-9 <= t <= 1.0 + 1e-9 and -1e-9 <= u <= 1.0 + 1e-9:
        return max(0.0, min(1.0, t))
    return None


def clip_polyline_to_poly(pts, poly):
    """Clip an open polyline to the interior of a polygon, returning one or more
    clean sub-polylines whose endpoints lie strictly on the polygon boundary.
    """
    n = len(poly)
    pieces = []
    current = []

    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        ts = [0.0, 1.0]
        for j in range(n):
            t = seg_intersect_t(a, b, poly[j], poly[(j + 1) % n])
            if t is not None:
                ts.append(t)
        ts.sort()
        # Deduplicate near-identical parameters
        uniq = [ts[0]]
        for t in ts[1:]:
            if t - uniq[-1] > 1e-6:
                uniq.append(t)

        for k in range(len(uniq) - 1):
            t0, t1 = uniq[k], uniq[k + 1]
            p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]
            p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]
            mid = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5]
            if point_in_poly(mid, poly):
                if not current:
                    current = [p0, p1]
                else:
                    if math.hypot(current[-1][0] - p0[0], current[-1][1] - p0[1]) < 1e-4:
                        current.append(p1)
                    else:
                        pieces.append(current)
                        current = [p0, p1]
            else:
                if current:
                    pieces.append(current)
                    current = []
    if current:
        pieces.append(current)
    return pieces


def compact(v):
    if isinstance(v, float):
        return round(v, 5)
    if isinstance(v, list):
        return [compact(x) for x in v]
    if isinstance(v, dict):
        return {k: compact(val) for k, val in v.items()}
    return v


defs = {}
for kind, data in CHARACTERS.items():
    sampled_parts = [(p, path_points(p['path'])) for p in data['parts']]
    part_poly_map = {p['name']: pts for p, pts in sampled_parts}

    # Resolve clipped detail lines in raw 1254px coordinates first so intersections are exact
    resolved_lines = []
    for l in data['lines']:
        pts = path_points(l['path'])
        clip_target = l.get('clipTo')
        if clip_target and clip_target in part_poly_map:
            for piece in clip_polyline_to_poly(pts, part_poly_map[clip_target]):
                resolved_lines.append((l, piece))
        else:
            resolved_lines.append((l, pts))

    # Compute bounding box using ONLY non-clipped parts (clipped overlays are confined inside their parent)
    bbox_pts = [pt for p, pts in sampled_parts if not p.get('clipTo') for pt in pts]
    bbox_pts.extend(pt for l, pts in resolved_lines if not l.get('clipTo') for pt in pts)
    xs = [pt[0] for pt in bbox_pts]
    ys = [pt[1] for pt in bbox_pts]
    minx, maxx = min(xs), max(xs)
    miny, maxy = min(ys), max(ys)

    # Same 3.10 x 1.94 framing box as scripts/zoo/build_geometry.py
    scale = min(3.10 / (maxx - minx), 1.94 / (maxy - miny))
    cx = (minx + maxx) / 2.0
    cy = (miny + maxy) / 2.0
    floor = maxy

    scaled_h = (maxy - miny) * scale
    if data.get('locomotion') == 'flyer':
        def to_world(pts):
            return [[(x - cx) * scale, (cy - y) * scale] for x, y in pts]
    else:
        base_y = -0.955 + max(0.0, (1.94 - scaled_h) * 0.35)
        def to_world(pts):
            return [[(x - cx) * scale, (floor - y) * scale + base_y] for x, y in pts]

    parts_out = []
    for p, pts in sampled_parts:
        parts_out.append(
            dict(
                name=p['name'],
                points=to_world(pts),
                color=p['color'],
                depth=p['depth'],
                offset=p['offset'],
                radius=p['radius'],
                mirror=p['mirror'],
                pivot=to_world([p['pivot']])[0] if p.get('pivot') else None,
                follow=p.get('follow', False),
                bilateral=p.get('bilateral', False),
                clipTo=p.get('clipTo'),
            )
        )

    details_out = []
    for l, pts in resolved_lines:
        details_out.append(
            dict(
                points=to_world(pts),
                width=l['width'] * scale * 0.92,
                color=l['color'],
                closed=l['path'].strip().upper().endswith('Z'),
                afterPart=l.get('afterPart'),
            )
        )

    eyes_out = []
    for e in data['eyes']:
        ex, ey = to_world([[e['x'], e['y']]])[0]
        eyes_out.append(dict(x=ex, y=ey, rx=e['rx'] * scale, ry=e['ry'] * scale))

    palette = {**data['palette'], 'ink': '#30494b'}
    defs[kind] = dict(
        label=data['label'],
        subtitle=data['subtitle'],
        habitat='christmas',
        view=data['view'],
        locomotion=data['locomotion'],
        markerStart=data['markerStart'],
        modelVersion=1,
        parts=parts_out,
        details=details_out,
        eyes=eyes_out,
        palette=palette,
        referenceFrame=dict(cx=cx, cy=cy, floor=floor, scale=scale, size=1254),
    )

out_path = OUT_DIR / 'christmas-definitions.json'
encoded = json.dumps(compact(defs), separators=(',', ':'))
out_path.write_text(encoded)
(ROOT / 'src/christmas-definitions.json').write_text(encoded)
print(f'Exported {len(defs)} Christmas character definitions to {out_path}')
