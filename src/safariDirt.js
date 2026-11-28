import * as THREE from 'three';

const size=256,mask=size-1;
function hash(x,y){
 const value=Math.imul(x+47,374761393)^Math.imul(y+87,668265263);
 return ((Math.imul(value^(value>>>13),1274126177)>>>0)/4294967296);
}
function noise(x,y,period){
 const px=x*period/size,py=y*period/size,ix=Math.floor(px),iy=Math.floor(py);
 const fx=px-ix,fy=py-iy,tx=fx*fx*(3-2*fx),ty=fy*fy*(3-2*fy);
 const a=hash(ix,iy),b=hash((ix+1)%period,iy),c=hash(ix,(iy+1)%period),d=hash((ix+1)%period,(iy+1)%period);
 return (a+(b-a)*tx)*(1-ty)+(c+(d-c)*tx)*ty;
}
function texture(pixels,colorSpace){
 const result=new THREE.DataTexture(pixels,size,size);
 result.colorSpace=colorSpace;
 result.wrapS=result.wrapT=THREE.RepeatWrapping;
 result.magFilter=THREE.LinearFilter;result.minFilter=THREE.LinearMipmapLinearFilter;
 result.generateMipmaps=true;result.anisotropy=4;result.needsUpdate=true;
 return result;
}
export function safariDirt(){
 const height=new Float32Array(size*size),stones=new Float32Array(size*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  height[y*size+x]=.47*noise(x,y,9)+.27*noise(x,y,27)+.09*hash(x,y);
 }
 for(let n=0;n<740;n++){
  const x=Math.floor(hash(n,15)*size),y=Math.floor(hash(n,27)*size);
  const width=1.3+3.5*hash(n,35)**2,depth=.8+2.6*hash(n,57)**2;
  const raise=.10+hash(n,67)*.24,tint=.3+hash(n,81)*.65;
  for(let dy=-Math.ceil(depth);dy<=depth;dy++)for(let dx=-Math.ceil(width);dx<=width;dx++){
   const profile=Math.max(0,1-(dx/width)**2-(dy/depth)**2);
   if(!profile)continue;
   const i=((y+dy)&mask)*size+((x+dx)&mask);
   height[i]+=raise*profile;stones[i]=Math.max(stones[i],tint*profile);
  }
 }
 const paint=new Uint8Array(size*size*4),normals=new Uint8Array(paint.length);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x,p=i*4;
  const grain=noise(x,y,16),stone=stones[i];
  const tone=192+grain*39+hash(x,y)*21;
  paint[p]=Math.min(255,tone+stone*23);
  paint[p+1]=Math.min(255,tone+stone*19-4);
  paint[p+2]=Math.min(255,tone+stone*11-12);
  paint[p+3]=255;
  const dx=(height[y*size+((x-1)&mask)]-height[y*size+((x+1)&mask)])*1.18;
  const dy=(height[((y-1)&mask)*size+x]-height[((y+1)&mask)*size+x])*1.18;
  const scale=127/Math.hypot(dx,dy,1);
  normals[p]=128+dx*scale;normals[p+1]=128+dy*scale;normals[p+2]=128+scale;normals[p+3]=255;
 }
 const map=texture(paint,THREE.SRGBColorSpace),normalMap=texture(normals,THREE.NoColorSpace);
 return {map,normalMap,dispose(){map.dispose();normalMap.dispose();}};
}
