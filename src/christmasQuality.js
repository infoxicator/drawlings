// RAF gaps are measured only while the scene is actively animating. Ignore
// tab suspension, shader compilation and a single slow frame.
export function winterQuality(software,initialTier=0,onReduce){
 let tier=software?2:initialTier,frames=0,slow=0,severe=0;
 return {
  get tier(){return tier;},
  observe(ms){
   if(!Number.isFinite(ms)||ms<=0||ms>1500||tier===2)return false;
   slow+=Number(ms>25);frames++;
   severe=ms>65?severe+1:0;
   if(frames<90&&severe<12)return false;
   const reduce=slow>=50||severe>=12;frames=slow=severe=0;
   if(reduce){tier++;onReduce?.(tier);}
   return reduce;
  }
 };
}

let device;
export function winterDevice(){
 if(device)return device;
 // WebGL antialiasing is immutable once a context is created. Probe once,
 // then immediately release the probe before allocating the real renderer.
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1;
 const gl=canvas.getContext('webgl2'),info=gl?.getExtension('WEBGL_debug_renderer_info');
 const name=info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
 device={identified:!!name,software:/swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(name||''),tier:0};
 gl?.getExtension('WEBGL_lose_context')?.loseContext();
 return device;
}
export function winterPixelBudget(tier,preview){
 return tier===0?1500000:tier===1?(preview?230000:650000):(preview?130000:140000);
}

// In the village the light sources are fixed. Interpolate their diffuse
// contribution across the triangles and retain the original paper texture,
// fog, emissive ornaments and output colour transform.
const litMaterials=new WeakSet();
export function useWinterVertexLight(root){
 root.traverse(o=>{
  const m=o.material;
  if(!m?.isMeshStandardMaterial||litMaterials.has(m))return;
  litMaterials.add(m);
  m.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 winterLight;\n'+shader.vertexShader.replace('#include <defaultnormal_vertex>',`
    #include <defaultnormal_vertex>
    vec3 wn=normalize(transformedNormal);
    float top=dot(wn,mat3(viewMatrix)*vec3(0.,1.,0.))*.5+.5;
    float key=max(0.,dot(wn,mat3(viewMatrix)*normalize(vec3(-5.,8.,6.))));
    float rim=max(0.,dot(wn,mat3(viewMatrix)*normalize(vec3(3.,5.,-6.))));
    winterLight=mix(vec3(.48,.42,.46),vec3(.72,.76,.85),top)
      +key*vec3(.66,.58,.49)+rim*vec3(.36,.40,.48);
   `);
   shader.fragmentShader='varying vec3 winterLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
    'outgoingLight=diffuseColor.rgb*winterLight+totalEmissiveRadiance;\n#include <opaque_fragment>');
  };
  m.needsUpdate=true;
 });
}
