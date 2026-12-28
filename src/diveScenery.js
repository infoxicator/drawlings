import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// A wraparound light field gives the lacquer, glass and machined metal distinct reflections.
export function diveLighting(scene,root,renderer){
  const oldFog=scene.fog,oldEnvironment=scene.environment;
  const sky=new THREE.Scene();
  const dome=new THREE.Mesh(new THREE.SphereGeometry(60,32,18),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;void main(){vec3 d=normalize(dir);
      float h=smoothstep(-.42,.8,d.y);
      vec3 c=mix(vec3(.006,.093,.20),vec3(.062,.45,.58),h);
      float sun=max(0.,dot(d,normalize(vec3(-.4,1.,-.3))));
      c+=vec3(.65,.61,.42)*pow(sun,12.)+vec3(2.4,2.1,1.5)*pow(sun,100.);
      float band=exp(-abs(d.y-.42-.08*sin(d.x*5.))*17.);
      c+=vec3(.22,.33,.32)*band;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`}));
  sky.add(dome);
  const baker=new THREE.PMREMGenerator(renderer),map=baker.fromScene(sky,.025,.1,100,{size:128});
  baker.dispose();scene.environment=map.texture;scene.fog=new THREE.FogExp2('#167593',.054);
  root.add(dome);dome.renderOrder=-1000;
  const light=new THREE.DirectionalLight('#fff1ca',2.0);light.position.set(-5,10,3);root.add(light);
  const blades=[],indices=[],colors=[];
  for(let patch=0;patch<22;patch++){
    const a=patch*2.399,radius=patch<14?7+patch%3:13.5+(patch%4)*2.4;
    const x=Math.cos(a)*radius,z=-7+Math.sin(a)*(radius*.95);
    for(let j=0;j<8;j++){
      const start=blades.length/3,tint=new THREE.Color().setHSL(.39+.026*Math.sin(j),.56,.22+.045*(j%4));
      const angle=j*2.4,height=1.2+2.9*((patch*.618+j*.38)%1);
      for(let k=0;k<=12;k++){
        const t=k/12,width=.14*(.12+Math.sin(Math.PI*t)**.65),bend=t*t*(.56*Math.sin(angle)+.26*Math.sin(t*7+angle));
        for(const side of [-1,1]){
          blades.push(x+.5*Math.cos(angle)+bend+side*width*Math.cos(angle),-4.64+t*height,z+.5*Math.sin(angle)+.25*Math.sin(4*t+angle)*t+side*width*Math.sin(angle));
          colors.push(tint.r*(.7+t*.6),tint.g*(.8+t*.5),tint.b*(.8+t*.5));
        }
        if(k){const n=start+k*2;indices.push(n-2,n-1,n,n,n-1,n+1);}
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const tide={value:0},mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.57});
  mat.onBeforeCompile=s=>{s.uniforms.tide=tide;s.vertexShader='uniform float tide;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=.06*pow(max(0.,position.y+4.64),1.4)*sin(tide*.86+position.y*.9+position.z);');};
  mat.customProgramCacheKey=()=>'dive-kelp';
  root.add(new THREE.Mesh(g,mat));
  // Continue the sand below the original reef, out to the far haze behind the pilot.
  const floor=new THREE.PlaneGeometry(115,110,85,72);floor.rotateX(-Math.PI/2);
  const vertices=floor.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i);
    vertices.setY(i,-4.99+.13*Math.sin(x*.47+z*.23)+.11*Math.cos(z*.68));
  }
  floor.computeVertexNormals();
  const sand=new THREE.MeshStandardMaterial({color:'#b4a77e',roughness:1});
  sand.onBeforeCompile=s=>{
    s.uniforms.drift=tide;s.vertexShader='varying vec3 sandPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsandPos=position;');
    s.fragmentShader='varying vec3 sandPos;uniform float drift;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=sandPos.xz*1.5+.65*sin(sandPos.zx+drift*.21);
      float edge=abs(sin(p.x+.35*p.y)+.85*sin(p.y-.32*p.x+drift*.2));
      diffuseColor.rgb*=.87+.085*sin(sandPos.z*8.+sin(sandPos.x*1.3))+.35*(1.-smoothstep(.012,.18,edge));`);
  };
  sand.customProgramCacheKey=()=>'dive-sand';
  root.add(new THREE.Mesh(floor,sand));
  const rocks=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:'#789796',roughness:.92,flatShading:true}),80);
  const stone=new THREE.Object3D();
  for(let i=0;i<rocks.count;i++){
    const a=i*2.4,radius=20+6*Math.sin(i*1.9);
    stone.position.set(radius*Math.cos(a),-4.86,-7+radius*Math.sin(a));stone.scale.set(1.4+1.1*Math.sin(i)**2,.58+1.8*Math.cos(i*1.2)**4,1.2+Math.sin(i*.55)**2);stone.rotation.y=i;stone.updateMatrix();rocks.setMatrixAt(i,stone.matrix);
  }
  root.add(rocks);
  return {update(t){tide.value=t;},restore(){scene.environment=oldEnvironment;scene.fog=oldFog;map.dispose();}};
}

export function supplyBuoy(){
  const group=new THREE.Group(),yellow=new THREE.MeshStandardMaterial({color:'#ffc247',metalness:.34,roughness:.35}),black=new THREE.MeshStandardMaterial({color:'#234654',metalness:.5}),white=new THREE.MeshStandardMaterial({color:'#f9f2cc'}),lit=new THREE.MeshStandardMaterial({color:'#95ffe0',emissive:'#5df2cc',emissiveIntensity:1.5});
  function part(g,m,y){const o=new THREE.Mesh(g,m);o.position.y=y;group.add(o);return o;}
  part(new THREE.CylinderGeometry(.84,.58,.5,32),yellow,-.25);
  part(new THREE.CylinderGeometry(.88,.88,.12,32),black,-.06);
  part(new THREE.CylinderGeometry(.74,.83,.12,32),white,.05);
  part(new THREE.CylinderGeometry(.08,.11,.8,16),black,.44);
  part(new THREE.CapsuleGeometry(.12,.22,5,16),lit,.87);
  part(new THREE.CylinderGeometry(.026,.035,2,8),black,-1.48);
  return group;
}
// Mint the relief on both faces so a spinning shell coin reads from either side.
export function coinInstances(count){
  const pieces=[];
  function add(g){pieces.push(g.index?g.toNonIndexed():g);if(pieces.at(-1)!==g)g.dispose();}
  const disc=new THREE.CylinderGeometry(.36,.36,.075,48);disc.rotateX(Math.PI/2);add(disc);
  const shell=new THREE.Shape();shell.moveTo(-.075,-.155);
  shell.quadraticCurveTo(-.27,.005,-.204,.112);
  for(let j=0;j<7;j++){
    const a=Math.PI*(1-j/7),n=a-Math.PI/7,mid=(a+n)/2;
    shell.quadraticCurveTo(.224*Math.cos(mid),.115+.118*Math.sin(mid),.205*Math.cos(n),.112+.103*Math.sin(n));
  }
  shell.quadraticCurveTo(.265,.015,.075,-.155);shell.closePath();
  for(const sign of [-1,1]){
    const relief=new THREE.ExtrudeGeometry(shell,{depth:.017,bevelSize:.007,bevelThickness:.006,bevelSegments:1,curveSegments:5});
    relief.translate(0,0,.039);if(sign<0)relief.rotateY(Math.PI);add(relief);
    const rim=new THREE.TorusGeometry(.318,.013,5,48);rim.translate(0,0,sign*.039);add(rim);
    for(let k=-2;k<=2;k++){
      const rib=new THREE.CapsuleGeometry(.009,.20,2,5);rib.rotateZ(-k*.25);rib.translate(k*.044,.021,sign*.064);add(rib);
    }
  }
  const g=mergeGeometries(pieces);pieces.forEach(p=>p.dispose());
  const mesh=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({color:'#ffd35b',metalness:.73,roughness:.26,emissive:'#9b5310',emissiveIntensity:.23}),count);
  mesh.name='Gold shell coins';mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return mesh;
}

// The open centre is the trigger. Two strands of moving bubbles show the current direction.
export function bubbleGate(){
  const group=new THREE.Group(),beads=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,7),
    new THREE.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:`varying vec3 n;varying vec3 eye;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(normalMatrix*mat3(instanceMatrix)*normal);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec3 n;varying vec3 eye;void main(){vec3 N=normalize(n);float edge=pow(1.-abs(dot(N,normalize(eye))),1.5);float gleam=smoothstep(.88,.995,dot(N,normalize(vec3(-.42,.56,.71))));gl_FragColor=vec4(mix(vec3(.30,.88,.81),vec3(.93,1.,.94),edge+gleam),.20+.66*edge+.72*gleam);}`}),42);
  const dummy=new THREE.Object3D();
  for(let i=0;i<beads.count;i++){
    const a=(i%28)*Math.PI*2/28*(i>=28?2:1),r=i<28?1.12:1.24;
    dummy.position.set(Math.cos(a)*r,Math.sin(a)*r,i<28?0:-.26);dummy.scale.setScalar(i<28?.059+.032*(i%3):.038);dummy.updateMatrix();beads.setMatrixAt(i,dummy.matrix);
  }
  group.add(beads);return group;
}

export function playPatrolCue(ctx,kind,streak=0){
  if(!ctx||ctx.state!=='running')return;
  if(kind==='refuse'){
    [195,155].forEach((hz,i)=>{
      const at=ctx.currentTime+i*.032,voice=ctx.createOscillator(),gain=ctx.createGain();
      voice.type='triangle';voice.frequency.setValueAtTime(hz,at);voice.frequency.exponentialRampToValueAtTime(hz*.9,at+.05);
      gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.036,at+.006);gain.gain.exponentialRampToValueAtTime(.0001,at+.055);
      voice.connect(gain);gain.connect(ctx.destination);voice.start(at);voice.stop(at+.06);voice.onended=()=>{voice.disconnect();gain.disconnect();};
    });
    return;
  }
  if(kind==='snack'&&streak<0){
    const at=ctx.currentTime,voice=ctx.createOscillator(),gain=ctx.createGain();
    voice.type='triangle';voice.frequency.setValueAtTime(235,at);voice.frequency.exponentialRampToValueAtTime(168,at+.13);
    gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.045,at+.01);gain.gain.exponentialRampToValueAtTime(.0001,at+.15);
    voice.connect(gain);gain.connect(ctx.destination);voice.start(at);voice.stop(at+.16);voice.onended=()=>{voice.disconnect();gain.disconnect();};
    return;
  }
  const notes={feed:[440,554,659],shell:[740,988],gate:[392,588,784],dock:[392,494,587,784],snack:[310,465],boost:[145,220,330],beacon:[825,620],buy:[659,880,1046]}[kind];
  if(!notes)return;
  const lift=kind==='gate'||kind==='shell'||kind==='feed'?Math.pow(1.06,Math.min(6,Math.max(0,streak))):1;
  notes.forEach((hz,i)=>{
    const at=ctx.currentTime+i*.074,voice=ctx.createOscillator(),gain=ctx.createGain();
    voice.type='sine';voice.frequency.setValueAtTime(hz*lift,at);voice.frequency.exponentialRampToValueAtTime(hz*lift*1.04,at+.16);
    gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.07,at+.012);gain.gain.exponentialRampToValueAtTime(.0001,at+.24);
    voice.connect(gain);gain.connect(ctx.destination);voice.start(at);voice.stop(at+.25);voice.onended=()=>{voice.disconnect();gain.disconnect();};
  });
}
