import * as T from 'three';

// The village camera is stationary. Cache the landscape and its depth together
// so friends still walk behind scenery. Snow and lamps stay live. The sleigh
// uses the ordinary moving-camera render.
export function winterBackdrop(scene,landscape,renderer){
 const cache=new T.WebGLRenderTarget(1,1,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(1,1)});
 const backdrop=new T.Scene();
 backdrop.fog=scene.fog;
 for(const child of scene.children)if(child.isLight)backdrop.add(child.clone());
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{colour:{value:cache.texture},depth:{value:cache.depthTexture}},depthFunc:T.AlwaysDepth,
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 coord;uniform sampler2D colour;uniform sampler2D depth;
   void main(){gl_FragColor=texture2D(colour,coord);gl_FragDepth=texture2D(depth,coord).r;
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   }`
 }));
 quad.renderOrder=-10000;quad.frustumCulled=false;quad.visible=false;scene.add(quad);
 let stale=true;
 return {
  invalidate(){stale=true;},
  paint(camera,fixed){
   if(!fixed){landscape.visible=true;quad.visible=false;return;}
   if(stale){
    const canvas=renderer.domElement;
    cache.setSize(canvas.width,canvas.height);
    backdrop.add(landscape);landscape.visible=true;renderer.setRenderTarget(cache);
    try{renderer.render(backdrop,camera);}finally{renderer.setRenderTarget(null);scene.add(landscape);}
    stale=false;
   }
   landscape.visible=false;quad.visible=true;
  },
  dispose(){quad.removeFromParent();quad.geometry.dispose();quad.material.dispose();cache.dispose();}
 };
}
