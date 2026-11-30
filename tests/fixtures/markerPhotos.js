import {SHEET,DRAWING_CORNERS,MARKER_POSITIONS} from '../../src/templateMarkers.js';
import {homography,project,rectify} from '../../src/scan.js';
import {identifyTemplate,rotatePhoto} from '../../src/identifyTemplate.js';
export async function imageFrom(src){const im=new Image();im.src=src;await im.decode();return im;}
export async function markerPhoto(type,{tilted=false,turns=0,missing=0,blue=false,paint,scale=1,mime='image/png'}={}){
 const source=document.createElement('canvas');source.width=SHEET.width;source.height=SHEET.height;
 const g=source.getContext('2d',{willReadFrequently:true});g.drawImage(await imageFrom('/templates/'+type+'.svg'),0,0);
 // Handwritten-style MIA strokes and a colour patch at known texture coordinates.
 g.save();g.translate(SHEET.x,SHEET.y);
 if(paint)paint(g);
 else{
  g.fillStyle='#65cbd5';g.fillRect(300,290,440,150);
  g.strokeStyle='#d53865';g.lineWidth=15;g.lineCap='round';g.lineJoin='round';g.stroke(new Path2D('M345 390V315L385 370L425 315V390M460 315V390M492 390L527 315L565 390M503 365H551'));
 }
 g.restore();
 for(let n=0;n<missing;n++){const [x,y]=MARKER_POSITIONS[n];g.fillStyle='white';g.fillRect(x-12,y-12,88,88);}
 let expected=DRAWING_CORNERS.map(([x,y])=>[x/source.width,y/source.height]),canvas=source;
 if(tilted){
  const quad=[[140,180],[1340,70],[1230,1090],[230,1020]],h=homography(quad,SHEET.width,SHEET.height),[a,b,c,d,e,f,g0,h0]=h,I=a*e-b*d,inv=[(e-f*h0)/I,(c*h0-b)/I,(b*f-c*e)/I,(f*g0-d)/I,(a-c*g0)/I,(c*d-a*f)/I,(d*h0-e*g0)/I,(b*g0-a*h0)/I];
  canvas=document.createElement('canvas');canvas.width=Math.round(1480*scale);canvas.height=Math.round(1200*scale);const ctx=canvas.getContext('2d'),input=g.getImageData(0,0,source.width,source.height).data,out=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const [sx,sy]=project(inv,x/scale,y/scale),xx=Math.round(sx),yy=Math.round(sy),p=(y*canvas.width+x)*4;
   for(let ch=0;ch<3;ch++)out.data[p+ch]=xx>=0&&xx<source.width&&yy>=0&&yy<source.height?input[(yy*source.width+xx)*4+ch]:[100,120,135][ch];out.data[p+3]=255;
  }
  ctx.putImageData(out,0,0);expected=DRAWING_CORNERS.map(p=>project(h,...p)).map(([x,y])=>[x*scale/canvas.width,y*scale/canvas.height]);
 }
 if(blue){const ctx=canvas.getContext('2d'),im=ctx.getImageData(0,0,canvas.width,canvas.height);for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const p=(y*canvas.width+x)*4,shade=.55+.45*x/canvas.width;im.data[p]*=.55*shade;im.data[p+1]*=.7*shade;im.data[p+2]*=shade;}ctx.putImageData(im,0,0);}
 let image=await rotatePhoto(await imageFrom(canvas.toDataURL('image/png')),turns);
 if(mime==='image/jpeg'){
  const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
  c.getContext('2d').drawImage(image,0,0);image=await imageFrom(c.toDataURL(mime,.92));
 }
 return {image,expected,data:image.src};
}
function assert(value,message){if(!value)throw new Error(message);}
export async function verifyMarkerPhotos(){
 const results=[];
 for(const type of ['tropical','puffer','dolphin','jellyfish'])for(const turns of [0,1,2,3]){
  const fixture=await markerPhoto(type,{tilted:true,turns,blue:turns===3});let im=fixture.image,result=identifyTemplate(im);
  assert(result.type===type,`${type}/${turns}: wrong species ${JSON.stringify(result)}`);
  im=await rotatePhoto(im,-result.quarterTurns);result=identifyTemplate(im);
  assert(result.alignment==='automatic',`${type}/${turns}: needs review ${JSON.stringify(result)}`);
  const error=Math.max(...result.corners.map((p,i)=>Math.hypot((p[0]-fixture.expected[i][0])*im.naturalWidth,(p[1]-fixture.expected[i][1])*im.naturalHeight)));
  assert(error<3,`${type}/${turns}: alignment error ${error}px`);
  const texture=rectify(im,result.corners),g=texture.getContext('2d'),writing=Array.from(g.getImageData(460,350,1,1).data),colour=Array.from(g.getImageData(620,350,1,1).data);
  assert(writing[0]>writing[1]*1.3,`${type}/${turns}: writing lost`);assert(colour[1]>colour[0]*1.5,`${type}/${turns}: colour lost`);
  results.push({type,turns,error,alignment:result.alignment,writing,colour});
 }
 for(const missing of [1,2,3,4]){const f=await markerPhoto('tropical',{missing}),r=identifyTemplate(f.image);assert(r.alignment!=='automatic',`Missing ${missing} incorrectly automatic`);results.push({missing,status:r.status,alignment:r.alignment,markerCount:r.markerCount});}
 return results;
}
