"""Run in Blender to audit the editable gallery and each exported character."""
import bpy
import bmesh
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / 'public/models'
OUT = ROOT / 'output/verification/christmas'
definitions = json.loads((ROOT / 'src/christmas-definitions.json').read_text())
bpy.ops.wm.open_mainfile(filepath=str(MODELS / 'little-christmas.blend'))
source_counts = {kind: len([c for c in bpy.data.objects['Animal_'+kind].children_recursive
                            if c.type == 'MESH']) for kind in definitions}
assert bpy.data.objects['Santa Sleigh'].children_recursive
report = {}
for kind, definition in definitions.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(MODELS / (kind+'.glb')))
    root = bpy.data.objects['Animal_'+kind]
    parts = [o for o in root.children_recursive if o.type == 'MESH']
    assert len(parts) == source_counts[kind]
    issues = []
    for obj in parts:
        mesh = obj.data
        assert len(mesh.uv_layers) == 2
        bm = bmesh.new()
        bm.from_mesh(mesh)
        # glTF duplicates vertices at shading and UV seams. Rejoin coincident
        # positions only for this topological inspection of the exported shell.
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-7)
        bad = sum(not edge.is_manifold for edge in bm.edges)
        volume = bm.calc_volume(signed=True)
        if bad or volume <= 0:
            issues.append(dict(part=obj.name, nonmanifold_edges=bad, volume=volume))
        bm.free()
    if kind == 'elf':
        for side in ('Left','Right'):
            boot=bpy.data.objects['Paint_elf_'+side+'Boot']
            assert boot.parent.name.endswith(side+'Leg')
            assert bpy.data.objects['Paint_elf_'+side+'BootBell'].parent==boot
    sheet = (ROOT / 'public/templates' / (kind+'.svg')).read_bytes()
    assert sheet == (ROOT / 'output/christmas-sheets/svg' / (kind+'.svg')).read_bytes()
    report[kind] = dict(meshes=len(parts), triangles=sum(len(o.data.polygons) for o in parts),
                        issues=issues, sheet_sha256=hashlib.sha256(sheet).hexdigest(),
                        markers=list(range(definition['markerStart'], definition['markerStart']+4)))
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'model-audit.json').write_text(json.dumps(report,indent=2)+'\n')
assert not any(r['issues'] for r in report.values()), 'See model-audit.json'
