"""Build the winter walkers with the zoo's continuous hide and articulated legs."""
import bpy
import numpy as np
from mathutils import Vector
from walking_skin import walking_skin, ease


def build_walker(root, kind, definition, atlas):
    deer = kind == 'reindeer'
    hip, stance = (.86, .188) if deer else (1.04, .29)
    stations = [-.816, .115, -.52, .38] if deer else [-1.04, .15, -.66, .49]
    girth = ([.77,.58,.53,.58,.76], [.26,.255,.29], .092) if deer else (
             [.88,.62,.53,.61,.85], [.41,.415,.445], .152)
    parts = {p['name']: p for p in definition['parts']}
    meshes = {o.get('paperPart'): o for o in root.children}
    body = meshes['Body']
    source = [tuple(v.co + body.location) for v in body.data.vertices]
    faces = [list(p.vertices) for p in body.data.polygons]
    limbs = [(x, hip, 0, .123) for x in stations]
    head = ([(.19,.21),(.37,.25),(.49,.26),(.56,.237),(.65,.16),
             (.74,.123),(.88,.107),(.96,.08),(1.022,.014)] if deer else
            [(.43,.37),(.66,.39),(.80,.388),(.88,.344),(1.01,.214),
             (1.10,.185),(1.23,.168),(1.33,.14),(1.415,.084),(1.465,.014)])
    paper, faces, regions, stance_pose = walking_skin(kind, parts, limbs, stance, source, faces, girth, head)
    if not deer:
        # Soften the chin below the nose while keeping the muzzle broad
        # enough to carry the two painted ends of the smile around its sides.
        x, y, z = stance_pose.T
        chin = ease(.94,1.24,x)*(1-ease(1.23,1.42,z))
        stance_pose[:,1] *= 1+.16*chin
        stance_pose[:,2] += .063*chin
    coat = body.data.materials[0]
    for name in ('Body', 'FarHindLeg', 'FarFrontLeg'):
        bpy.data.objects.remove(meshes[name], do_unlink=True)
    mesh = bpy.data.meshes.new(kind + ' walking skin')
    mesh.from_pydata(paper, [], faces)
    mesh.update()
    body = bpy.data.objects.new('Paint_' + kind + '_Body', mesh)
    bpy.context.collection.objects.link(body)
    mesh.materials.append(coat)
    body['paperParts'] = ['Body', 'FarHindLeg', 'FarFrontLeg']
    panels = {p['names'][0]: p for p in atlas['panels']}
    sheet = mesh.uv_layers.new(name='Paper')
    ink = mesh.uv_layers.new(name='Coat')
    for face, region in zip(mesh.polygons, regions):
        # Only the lower far legs have separate ink on the printed sheet.
        if region != 'Body' and face.center.z > (.68 if deer else .72):
            region = 'Body'
        face.use_smooth = True
        sx, sy, w, h = panels[region]['source']
        ax, ay = panels[region]['at']
        for loop in face.loop_indices:
            x, _, z = paper[mesh.loops[loop].vertex_index]
            u = min(w-.5, max(.5, 500+x*1000/3.3-sx))
            v = min(h-.5, max(.5, 320-(z-1)*1000/3.3-sy))
            sheet.data[loop].uv = ((sx+u)/1000, 1-(sy+v)/640)
            ink.data[loop].uv = ((ax+u)/atlas['width'], 1-(ay+v)/atlas['height'])
    body.shape_key_add(name='Paper')
    unfolded = body.shape_key_add(name='WalkingStance')
    unfolded.data.foreach_set('co', np.asarray(stance_pose, dtype='f').ravel())
    unfolded.value = 1

    skeleton = bpy.data.armatures.new(kind + ' skeleton')
    rig = bpy.data.objects.new('Rig_' + kind, skeleton)
    bpy.context.collection.objects.link(rig)
    rig.parent = root
    body.parent = rig
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, point, parent=None):
        b = skeleton.edit_bones.new(name)
        b.head = point
        b.tail = Vector(point) + Vector((0, 0, .1))
        if parent:
            b.parent = skeleton.edit_bones[parent]
        return name

    bone('Rest', (0,0,0))
    legs = []
    for i in range(4):
        fore = i % 2
        x = stations[fore]
        y = stance if i >= 2 else -stance
        ankle = .123
        span = hip-ankle
        knee = hip-span*(.39 if fore else .42)
        heel = ankle+span*(.33 if deer else .24)
        bend = -1 if fore else 1
        points = [(x,y,hip), (x+bend*.09,y,knee), (x-bend*.055,y,heel), (x,y,ankle)]
        names = []
        for joint, p in zip(['Hip','Knee','Carpus' if fore else 'Hock','Ankle'], points):
            names.append(bone(f'Walk{joint}_{kind}_{i}', p, names[-1] if names else 'Rest'))
        legs.append((names, points))
    bpy.ops.object.mode_set(mode='OBJECT')
    rest = body.vertex_groups.new(name='Rest')
    weights = []
    groups = []
    for names, points in legs:
        socket, knee, heel, ankle = map(np.asarray, points)
        data = skeleton.bones[names[0]]
        for key, val in dict(upperLength=hip-knee[2], lowerLength=knee[2]-ankle[2],
                             footHeight=.073, proximalLength=np.linalg.norm(socket-knee),
                             middleLength=np.linalg.norm(knee-heel),
                             distalLength=np.linalg.norm(heel-ankle)).items():
            data[key] = float(val)
        groups.append([body.vertex_groups.new(name=n) for n in names])
    x, y, z = np.asarray(stance_pose).T
    # Keep the belly and spine stable while smoothly loading each shoulder.
    for i, (names, points) in enumerate(legs):
        station, _, _ = points[0]
        knee, heel, ankle = (p[2] for p in points[1:])
        side = ease(-.055,.055,y) if i >= 2 else ease(.055,-.055,y)
        reach = 1-ease(.20 if deer else .25, .40 if deer else .49, abs(x-station))
        medial = ease(.36,hip,z)*(1-ease(.025,stance*.9,abs(y)))
        load = side*reach*(1-medial)*(1-ease(hip-.12,hip+.20,z))
        shin, cannon, foot = (1-ease(h-.055,h+.055,z) for h in (knee,heel,ankle))
        weights.extend([load*(1-shin),load*shin*(1-cannon),
                        load*shin*cannon*(1-foot),load*shin*cannon*foot])
    weights.append(np.maximum(0,1-np.sum(weights,axis=0)))
    table = np.array(weights).T
    bones = [g for leg in groups for g in leg]+[rest]
    for j, row in enumerate(table):
        indices = np.argsort(row)[-4:]
        total = row[indices].sum()
        for index in indices:
            if row[index] > .00001:
                bones[index].add([j],float(row[index]/total),'REPLACE')
    mesh.validate(verbose=True)
    body.modifiers.new('Walking joints', 'ARMATURE').object = rig
