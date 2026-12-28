import * as THREE from 'three';
const TAU=2*Math.PI;

// One indexed surface for the bell, another for the four pleated oral arms.
// Fine marginal tentacles bend further from the bell, with a delayed travelling wave.
export function medusa(phase=0){
  const group=new THREE.Group(),clock={value:phase},parts=[];
  function applyDrift(material){
    material.onBeforeCompile=s=>{
      s.uniforms.jellyTime=clock;s.vertexShader='uniform float jellyTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
       float trail=max(0.,-position.y);transformed.x+=trail*trail*.11*sin(jellyTime*1.6+position.y*4.2);
       transformed.z+=trail*.09*cos(jellyTime*1.25+position.y*3.4+position.x*2.);`);
    };
    material.customProgramCacheKey=()=>'medusa-drift';
  }
  function surface(name,nu,nv,sample,material,drift=false){
    const p=[],c=[],idx=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const [x,y,z,col]=sample(i/nu,j/nv);p.push(x,y,z);c.push(col.r,col.g,col.b);
      if(i&&j){const k=j*(nu+1)+i;idx.push(k-nu-2,k-1,k,k-nu-2,k,k-nu-1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();
    if(drift)applyDrift(material);
    const o=new THREE.Mesh(g,material);o.name=name;group.add(o);parts.push(o);return o;
  }
  const tissue=(opacity)=>new THREE.MeshPhysicalMaterial({vertexColors:true,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,roughness:.25,clearcoat:.45});
  const amber=new THREE.Color(phase%2?'#a15a4d':'#b87849'),milk=new THREE.Color('#f2d8bd'),rim=new THREE.Color('#e4bb98');
  const bell=surface('Scalloped bell',144,28,(u,v)=>{
    const a=u*TAU,b=.012+v*Math.PI*.54,scallop=Math.cos(a*24);
    const r=.57*Math.sin(b)*(1+.028*scallop*v**4),y=.36*Math.cos(b)-.025*(1-scallop)*v**6;
    const band=Math.pow(Math.max(0,Math.cos(a*16+.48*Math.sin(v*9))),8)*Math.sin(v*Math.PI)**.7;
    return [r*Math.cos(a),y,r*Math.sin(a),milk.clone().lerp(amber,band*.96).lerp(rim,v**8*.5)];
  },tissue(.58));bell.renderOrder=3;
  // Combine all four oral arms into one indexed geometry sharing a single material.
  const armPos=[],armCol=[],armIdx=[],nu=8,nv=42;
  for(let arm=0;arm<4;arm++){
    const a=arm*Math.PI/2+.3,base=armPos.length/3;
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const u=i/nu,v=j/nv,curl=Math.sin(v*37+arm),width=(.065+.085*Math.sin(v*Math.PI))*(1-.67*v);
      const rad=.045+.11*v+Math.sin(v*6+arm)*.045+(u-.5)*width*2;
      const fold=(u-.5)*curl*.13+.027*Math.sin(v*62+arm);
      const col=milk.clone().lerp(amber,.25+.35*Math.abs(u-.5));
      armPos.push(Math.cos(a)*rad-Math.sin(a)*fold,-.015-v*(.84+.07*(arm%2)),Math.sin(a)*rad+Math.cos(a)*fold);
      armCol.push(col.r,col.g,col.b);
      if(i&&j){const k=base+j*(nu+1)+i;armIdx.push(k-nu-2,k-1,k,k-nu-2,k,k-nu-1);}
    }
  }
  const armGeo=new THREE.BufferGeometry();
  armGeo.setAttribute('position',new THREE.Float32BufferAttribute(armPos,3));
  armGeo.setAttribute('color',new THREE.Float32BufferAttribute(armCol,3));
  armGeo.setIndex(armIdx);armGeo.computeVertexNormals();
  const armMat=tissue(.72);applyDrift(armMat);
  const arms=new THREE.Mesh(armGeo,armMat);arms.name='Frilled oral arm';group.add(arms);parts.push(arms);
  // Multiple tubes in a single indexed mesh, with degenerate bridges between strands.
  const strands=24,points=[],triangles=[];
  for(let s=0;s<strands;s++){
    const a=s*TAU/strands,len=.68+.51*(.5+.5*Math.sin(s*2.4)),first=points.length/3;
    for(let j=0;j<=18;j++){
      const v=j/18,r=.558-.10*v+.028*Math.sin(v*9+s)*v,w=.007*(1-v*.83);
      for(let k=0;k<3;k++){
        const angle=k*TAU/3;points.push(Math.cos(a)*r+w*Math.cos(angle),-.035-v*len,Math.sin(a)*r+w*Math.sin(angle));
        if(j){const b=first+j*3+k,n=first+j*3+(k+1)%3;triangles.push(b-3,b,n,n,n-3,b-3);}
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setIndex(triangles);g.computeVertexNormals();
  const m=new THREE.MeshStandardMaterial({color:'#e9bb91',transparent:true,opacity:.68,depthWrite:false,side:THREE.DoubleSide});applyDrift(m);
  const tentacles=new THREE.Mesh(g,m);group.add(tentacles);parts.push(tentacles);
  return {group,update(t){clock.value=t+phase;const squeeze=Math.pow(.5+.5*Math.sin(clock.value*2.4),3);group.scale.set(1-.15*squeeze,1+.12*squeeze,1-.15*squeeze);},dispose(){group.removeFromParent();for(const o of parts){o.geometry.dispose();o.material.dispose();}}};
}
