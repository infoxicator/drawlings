import * as THREE from 'three';
const tau=2*Math.PI;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

// A gorgonian grows as a porous fan. Small cross-branches join adjacent ribs.
export function reefColonies(random){
  const pos=[],colors=[],indices=[],axis=V(0,1,0);
  function vertex(x,y,z,c){pos.push(x,y,z);colors.push(c.r,c.g,c.b);}
  function tube(a,b,r,tip,c){
    const rotation=new THREE.Quaternion().setFromUnitVectors(axis,b.clone().sub(a).normalize()),first=pos.length/3,sides=4;
    for(let j=0;j<2;j++)for(let k=0;k<sides;k++){
      const theta=k*tau/sides,w=j?tip:r,p=V(Math.cos(theta)*w,0,Math.sin(theta)*w).applyQuaternion(rotation).add(j?b:a);
      vertex(p.x,p.y,p.z,c);if(j){const s=first+k,n=first+(k+1)%sides;indices.push(s,s+sides,n,n,s+sides,n+sides);}
    }
  }
  function fan(x,z,height,angle,hue){
    const ribs=29,tiers=19,grid=[],base=V(x,-4.56,z);
    for(let i=0;i<=ribs;i++){
      const rib=[],theta=(i/ribs-.5)*2.64,reach=height*(.76+.20*Math.cos(theta)+.16*random());
      for(let j=0;j<=tiers;j++){
        const t=j/tiers,r=reach*t,wander=(.048*Math.sin(i*.8+t*13)+.028*Math.sin(i*1.9-t*29))*(.28+t);
        const offset=r*Math.sin(theta)*(1+.2*t)+wander*t,fold=(.23*Math.sin(theta*3+t*4)+wander)*t;
        const p=V(base.x+Math.cos(angle)*offset-Math.sin(angle)*fold,base.y+r*Math.cos(theta)+.17*t,base.z+Math.sin(angle)*offset+Math.cos(angle)*fold);
        if(j){
          const c=hue.clone().multiplyScalar(.69+.39*t+.09*random());tube(rib[j-1],p,.019+.038*(1-t)**2,.014+.028*(1-t)**2,c);
          if(i&&j>2&&random()>.27){
            const other=grid[i-1][j-(random()>.5?1:0)],knot=p.clone().lerp(other,.48);
            knot.y+=.05*random();tube(p,knot,.013+.007*(1-t),.010,c);tube(knot,other,.012,.009,c);
          }
          if(j>tiers*.62){const tip=p.clone().add(V(.045*Math.cos(angle)*(random()-.3),.045+random()*.055,.025*Math.sin(i)));tube(p,tip,.012,.006,c);}
        }
        rib.push(p);
      }
      grid.push(rib);
    }
  }
  for(const [x,z,h,a,col] of [[-8,0,2.65,.5,'#b65339'],[7.9,-1,2.45,-.55,'#ac5543'],[-4.9,-8,2.0,-.7,'#b88047'],[5,-9,1.9,.38,'#b87049'],[.8,-12,1.55,.3,'#b25844']])fan(x,z,h,a,new THREE.Color(col));
  // Continuous meandering ridges on lobed brain-coral domes. Sample them in 3D
  // to avoid seams or a pinched texture at the crown.
  for(const [x,z,r] of [[-7.4,1.0,1.22],[6.9,-.6,.99],[-4.7,-5.1,.77],[3.8,-7.9,1.05],[-.9,-10.7,.83],[9.8,-5.9,1.13]]){
    const first=pos.length/3,nu=80,nv=32,phase=random()*tau;
    const high=new THREE.Color(random()>.5?'#bda873':'#aeaf80'),low=new THREE.Color('#827b57');
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const theta=i*tau/nu,phi=(.003+j/nv*1.68),nx=Math.cos(theta)*Math.sin(phi),ny=Math.cos(phi),nz=Math.sin(theta)*Math.sin(phi);
      const groove=Math.cos(34*nx+11*nz+6.8*Math.sin(nz*6+ny*3+phase)+3.1*Math.sin(nx*8-ny*6)+1.2*Math.sin(nx*13+nz*8));
      const ridge=THREE.MathUtils.smoothstep(groove,-.72,.66);
      const radius=r*(1+.027*ridge+.047*Math.sin(nx*4+nz*5)*Math.sin(ny*4+phase));
      const c=low.clone().lerp(high,ridge*.92+.08).multiplyScalar(.78+.22*ny);
      vertex(x+nx*radius,-4.47+ny*radius*.86,z+nz*radius*.90,c);
      if(i&&j){const k=first+j*(nu+1)+i;indices.push(k-nu-2,k-nu-1,k,k-nu-2,k,k-1);}
    }
  }
  // Flared cup corals grow from a common encrusting base. Raised radial septa
  // on the inner wall converge into the darker central corallite.
  for(const [x,z,size] of [[-6.4,.25,1.0],[6.15,1.1,.88],[-4.2,-6,.82],[3.2,-6.6,.71],[9.4,-6.8,1.0],[.55,-11,.78]]){
    const terra=new THREE.Color('#aa542d'),gold=new THREE.Color('#f4b16c'),throat=new THREE.Color('#874125');
    for(let i=0;i<23;i++){
      const a=i*2.39996,r=Math.sqrt(i/23)*size*.76,px=x+r*Math.cos(a),pz=z+r*Math.sin(a);
      const width=(.105+.075*random())*size,h=(.24+.28*(1-r/size)+.12*random())*size,tilt=.42*r/size;
      const profile=[[.0,.72],[.36,.63],[.66,.83],[.90,.91],[1,1.0],[.97,.85],[.73,.58],[.58,.15],[.57,.015]];
      const first=pos.length/3,n=30;
      profile.forEach(([y,rad],j)=>{
        for(let k=0;k<n;k++){
          const t=k*tau/n,septum=.5+.5*Math.cos(12*t+a);
          const rib=j>=4&&j<=7?septum:.25*septum;
          const scale=width*(rad+.038*rib),lift=(j>=3&&j<=6?.065:0)*width*Math.sin(8*t);
          const c=terra.clone().lerp(gold,j<4?.15+j*.12:j<7?.58+.39*septum:.15).lerp(throat,j>6?.7:0);
          vertex(px+Math.cos(t)*scale+Math.cos(a)*tilt*y*h,-4.49+y*h+lift,pz+Math.sin(t)*scale+Math.sin(a)*tilt*y*h,c);
          if(j){const b=first+j*n+k,end=first+j*n+(k+1)%n;indices.push(b-n,b,end,b-n,end,end-n);}
        }
      });
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89,side:THREE.DoubleSide});
  const reef=new THREE.Mesh(g,m);reef.name='Sea fans and brain coral';return reef;
}
