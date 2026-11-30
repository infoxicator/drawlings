import {silversides} from './silversides.js';
import {reefColonies} from './reefColonies.js';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {seededRandom} from './artCatalogue.js';

const tau = Math.PI * 2;
const vec = (x,y,z) => new THREE.Vector3(x,y,z);

// Bake the many tapered branch segments into one coloured mesh for the whole reef.
function coralGarden(random) {
  const positions=[],colors=[],indices=[];
  const up = vec(0,1,0);
  function shoot(base, direction, length, radius, depth, tint) {
    const end = base.clone().addScaledVector(direction,length);
    const rotation=new THREE.Quaternion().setFromUnitVectors(up,direction);
    const color=new THREE.Color(tint).lerp(new THREE.Color('#f6d5a2'),.08+(3-depth)*.13+random()*.12);
    const first=positions.length/3, sides=5;
    const bend=vec((random()-.5)*radius*.75,0,(random()-.5)*radius*.75);
    const profile=depth?[1,.85,.66]:[1,.94,.84,.54,.17];
    for(let j=0;j<profile.length;j++)for(let i=0;i<sides;i++){
      const t=j/(profile.length-1),angle=i*tau/sides,width=radius*profile[j];
      const p=vec(width*Math.cos(angle),0,width*Math.sin(angle)).applyQuaternion(rotation).addScaledVector(direction,t*length).add(base).addScaledVector(bend,Math.sin(t*Math.PI));
      const tint=color.clone().lerp(new THREE.Color('#f2cdb5'),depth===0?t*t*.65:0);
      positions.push(p.x,p.y,p.z);colors.push(tint.r,tint.g,tint.b);
      if(j){const a=first+j*sides+i,b=first+j*sides+(i+1)%sides;indices.push(a-sides,a,b,b,b-sides,a-sides);}
    }
    if(!depth){
      // Small lateral corallites give each finger a knobbly outline.
      for(let bud=0;bud<2;bud++){
        const a=random()*tau,side=vec(Math.cos(a)*.86,.45,Math.sin(a)*.86).applyQuaternion(rotation);
        const origin=base.clone().addScaledVector(direction,length*(.22+bud*.37));
        const tip=origin.clone().addScaledVector(side,radius*(1.45+random()*.8));
        const start=positions.length/3,sides=4;
        const turn=new THREE.Quaternion().setFromUnitVectors(up,side.clone().normalize());
        for(let k=0;k<sides;k++){const phi=k*tau/sides;const p=vec(.47*radius*Math.cos(phi),0,.47*radius*Math.sin(phi)).applyQuaternion(turn).add(tip);
          positions.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b);}
        positions.push(origin.x,origin.y,origin.z,tip.x+side.x*radius*.24,tip.y+side.y*radius*.24,tip.z+side.z*radius*.24);
        colors.push(color.r,color.g,color.b,color.r*1.18,color.g*1.12,color.b);
        for(let k=0;k<sides;k++){const n=(k+1)%sides;indices.push(start+sides,start+n,start+k,start+k,start+n,start+sides+1);}
      }
    }
    if (!depth) return;
    const startAngle = random()*tau;
    for(let k=0;k<3;k++) {
      const a = startAngle + k*tau/3 + random()*.55;
      const child = direction.clone().multiplyScalar(.58).add(vec(Math.cos(a)*.72,.32+random()*.5,Math.sin(a)*.72)).normalize();
      shoot(end,child,length*(.50+random()*.20),radius*.76,depth-1,tint);
    }
  }
  for(const [x,z,size,tint] of [[-8,1,1,'#c57755'],[8,.4,.85,'#ab6a88'],[-5,-7,.6,'#cc9162'],[5,-8,1,'#bf8161'],[-12,-8,.9,'#ad7976'],[12,-9,.8,'#c4a473']]) {
    for(let j=0;j<11;j++) {
      const a=j*2.4, rad=Math.sqrt(j/11)*size;
      shoot(vec(x+Math.cos(a)*rad,-4.60,z+Math.sin(a)*rad),vec(Math.cos(a)*rad,.9,Math.sin(a)*rad).normalize(),size*(.4+random()*.36),.14*size,3,tint);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91}));
}

function reefShelves(random){
  const positions=[],colors=[],indices=[];
  for(const [x,z,size] of [[-8.6,-1.8,1.2],[8.8,-3,1.5],[-6,-7,.9],[4,-10,.8],[-10,-10,1.2],[11,-8,.9]]){
    for(let petal=0;petal<13;petal++){
      const angle=petal*2.4,r=Math.sqrt(petal/13)*size,px=x+r*Math.cos(angle),pz=z+r*Math.sin(angle);
      const radius=size*(.45+random()*.46),height=-4.25+(1-r/size)*.9;
      const phase=random()*tau,ox=Math.cos(angle)*.25,oz=Math.sin(angle)*.25;
      const base=new THREE.Color(random()<.5?'#ad7048':'#a06447'),rim=new THREE.Color('#f7c88d');
      const first=positions.length/3,sides=30,rings=5;
      for(let j=0;j<=rings;j++)for(let k=0;k<sides;k++){
        const a=k*tau/sides,t=j/rings,wave=Math.sin(a*7+phase)+.42*Math.sin(a*13+phase);
        const rad=(.015+t)*radius*(1+.065*wave);
        positions.push(px+rad*Math.cos(a),height+t*t*.24+t*(ox*Math.cos(a)+oz*Math.sin(a))+.075*wave*t*t,pz+rad*Math.sin(a));
        const c=base.clone().lerp(rim,t**7*.9).multiplyScalar(.92+.08*Math.cos(j*2.4+k*.08));
        colors.push(c.r,c.g,c.b);
        if(j){const b=first+j*sides+k,n=first+j*sides+(k+1)%sides;indices.push(b-sides,n-sides,b,b,n-sides,n);}
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  return new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.85}));
}

function reefHorizon(random){
  // Overlapping submerged limestone ridges soften the far edge of the sand.
  const meshes=[];
  for(let i=0;i<44;i++){
    const g=new THREE.IcosahedronGeometry(1,1);
    const x=-37+i*1.73,z=-18-random()*5;
    const h=.6+1.65*(.5+.5*Math.sin(x*.29))+random()*.55;
    g.scale(2+random()*2,h,1.5+random()*2);g.rotateY(random()*tau);g.translate(x,-4.5,z);
    meshes.push(g);
  }
  const g=mergeGeometries(meshes);meshes.forEach(m=>m.dispose());
  return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#466d6c',flatShading:true,roughness:1}));
}

export function reefLife(scene) {
  const rng=seededRandom(422),colonies=reefColonies(rng),garden=coralGarden(rng),shelves=reefShelves(rng),horizon=reefHorizon(rng);
  const members=Array.from({length:54},(_,i)=>({school:i%3,phase:rng()*tau,x:(rng()-.5)*2.8,y:(rng()-.5)*1.25,z:(rng()-.5)*1.8,size:.58+rng()*.58}));
  const {fish,clock}=silversides(members.length);
  fish.frustumCulled=false;fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const dummy=new THREE.Object3D();scene.add(colonies,garden,shelves,horizon,fish);
  return {update(t,bounds) {
    clock.value=t;colonies.scale.x=shelves.scale.x=garden.scale.x=Math.min(1,bounds/13);
    members.forEach((m,i)=>{
      const a=t*(.13+m.school*.013)+m.school*2.1, span=Math.min(bounds*.8,10), beat=t*5+m.phase;
      dummy.position.set(span*Math.sin(a)+m.x+.14*Math.sin(beat*.4),1.5-m.school*1.35+m.y+.48*Math.sin(2*a)+.10*Math.sin(beat*.5),-7-m.school*1.9+2.4*Math.cos(a)+m.z);
      dummy.rotation.set(0,Math.atan2(2.4*Math.sin(a),span*Math.cos(a))+.075*Math.sin(beat),.08*Math.cos(2*a));dummy.scale.setScalar(m.size*.63);dummy.updateMatrix();fish.setMatrixAt(i,dummy.matrix);
    });
    fish.instanceMatrix.needsUpdate=true;
  },dispose(){scene.remove(colonies,garden,shelves,horizon,fish);for(const m of [colonies,garden,shelves,horizon,fish]){m.geometry.dispose();m.material.dispose();}fish.dispose();}};
}
