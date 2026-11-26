"""Lay out the visible paper parts and their hidden extensions in one skin texture."""
import json
import math
import numpy as np


class DrawingAtlas:
    def __init__(self, parts):
        self.parts = parts
        # Panel zero holds the fitted paper coordinates for eyes, noses and mouths.
        self.panels = [dict(source=[0, 0, 1000, 640], names=[])]
        self.keys = {}

    @staticmethod
    def bounds(xs, ys):
        x = max(0, math.floor(min(xs)) - 3)
        y = max(0, math.floor(min(ys)) - 3)
        w = min(1000, math.ceil(max(xs)) + 4) - x
        h = min(640, math.ceil(max(ys)) + 4) - y
        return [x, y, w, h]

    def panel(self, names):
        key = tuple(sorted(n for n in names if n in self.parts))
        if not key:
            return 0
        if key not in self.keys:
            points = np.concatenate([self.parts[n]['points'] for n in key])
            source = self.bounds(500 + points[:, 0] * 1000 / 3.3, 320 - points[:, 1] * 1000 / 3.3)
            self.keys[key] = len(self.panels)
            self.panels.append(dict(source=source, names=list(key)))
        return self.keys[key]

    def layout(self):
        order = sorted(self.panels, key=lambda p: -p['source'][3])
        layouts = []
        for width in (768, 1024, 1280, 1536):
            rows, locations = [], []
            for panel in order:
                _, _, w, h = panel['source']
                if w + 8 > width:
                    break
                row = next((r for r in rows if r[0] + w + 8 <= width), None)
                if row is None:
                    row = [0, sum(r[2] for r in rows), h + 8]
                    rows.append(row)
                locations.append([row[0] + 4, row[1] + 4])
                row[0] += w + 8
            if len(locations) == len(order):
                w = max(r[0] for r in rows)
                h = sum(r[2] for r in rows)
                layouts.append((w*h, max(w,h), w, h, locations))
        _, _, width, height, locations = min(layouts)
        for panel, at in zip(order, locations):
            panel['at'] = at
        return width, height

    def pack(self, meshes, root):
        if len(self.panels) == 1:
            return
        surfaces, fitted = [], []
        for obj in meshes:
            mesh = obj.data
            atlas = mesh.uv_layers['Crayon']
            ids = mesh.attributes['paper_panel']
            face_ids = np.empty(len(mesh.polygons), dtype=np.int32)
            loop_counts = np.empty_like(face_ids)
            ids.data.foreach_get('value', face_ids)
            mesh.polygons.foreach_get('loop_total', loop_counts)
            loop_ids = np.repeat(face_ids, loop_counts)
            uv = np.empty((len(mesh.loops), 2), dtype=np.float32)
            atlas.data.foreach_get('uv', uv.ravel())
            uv[:, 0] *= 1000
            uv[:, 1] = (1 - uv[:, 1]) * 640
            fitted.append(uv[loop_ids == 0])
            surfaces.append((atlas, loop_ids, uv))
            mesh.attributes.remove(ids)
        fitted = np.concatenate(fitted)
        if len(fitted):
            self.panels[0]['source'] = self.bounds(fitted[:, 0], fitted[:, 1])
        width, height = self.layout()
        for atlas, loop_ids, uv in surfaces:
            for index in np.unique(loop_ids):
                mask = loop_ids == index
                panel = self.panels[index]
                sx, sy, w, h = panel['source']
                ax, ay = panel['at']
                uv[mask, 0] = (ax + np.clip(uv[mask, 0]-sx, .5, w-.5)) / width
                uv[mask, 1] = 1 - (ay + np.clip(uv[mask, 1]-sy, .5, h-.5)) / height
            atlas.data.foreach_set('uv', uv.ravel())
        root['drawingPanels'] = json.dumps(dict(width=width, height=height, panels=self.panels), separators=(',', ':'))
