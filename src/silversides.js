import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function silversides(count){
  const pos=[],colors=[],tri=[],segs=28,sides=20;
  const dorsal=new THREE.Color('#476c74'),flank=new THREE.Color('#97b8ac'),belly=new THREE.Color('#d9d9c2'),silver=new THREE.Color('#dce4cc');
  for(let j=0;j<=segs;j++)for(let i=0;i<=sides;i++){
    const s=j/segs,a=i/sides*2*Math.PI,v=Math.sin(a),x=-.26+.58*s;
    const h=.089*Math.max(.015,Math.sin(Math.PI*s))**.65*(.46+.78*s);
    const c=flank.clone().lerp(v<0?belly:dorsal,Math.abs(v)).lerp(silver,Math.exp(-((v-.02)**2)*100)*.91);
    pos.push(x,h*v,.66*h*Math.cos(a));colors.push(c.r,c.g,c.b);
    if(i&&j){const k=j*(sides+1)+i;tri.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1);}
  }
  const body=new THREE.BufferGeometry();body.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));body.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));body.setIndex(tri);body.computeVertexNormals();
  const pieces=[body.toNonIndexed()];body.dispose();
  function solid(g,color){
    g.deleteAttribute('uv');const c=new THREE.Color(color),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new THREE.BufferAttribute(a,3));const piece=g.index?g.toNonIndexed():g;pieces.push(piece);if(piece!==g)g.dispose();
  }
  function fin(vertices,col){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));g.computeVertexNormals();solid(g,col);
  }
  for(const sign of [-1,1]){
    fin([[-.24,0,0],[-.37,sign*.123,0],[-.32,sign*.028,.005]],'#b4b496');
    fin([[.09,-.012,sign*.042],[.006,-.067,sign*.068],[-.038,-.055,sign*.062]],'#859e94');
    const iris=new THREE.SphereGeometry(.015,10,7);iris.scale(1,1,.44);iris.translate(.226,.016,sign*.039);solid(iris,'#dfc994');
    const pupil=new THREE.SphereGeometry(.010,9,6);pupil.scale(1,1,.46);pupil.translate(.228,.017,sign*.045);solid(pupil,'#162b30');
  }
  fin([[.026,.07,0],[-.061,.121,0],[-.119,.045,0]],'#7a9992');
  const geometry=mergeGeometries(pieces);pieces.forEach(p=>p.dispose());
  const clock={value:0},m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.16,side:THREE.DoubleSide});
  m.onBeforeCompile=s=>{s.uniforms.beat=clock;s.vertexShader='uniform float beat;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float w=1.-smoothstep(-.37,.09,position.x);
    transformed.z+=.067*w*w*sin(beat*8.+position.x*9.+instanceMatrix[3].x*1.3);`);};
  const fish=new THREE.InstancedMesh(geometry,m,count);fish.name='Silverside schools';return {fish,clock};
}
