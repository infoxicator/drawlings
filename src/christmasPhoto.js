import {scanCanvas} from './scanCanvas.js';
import {homography,project,rectify} from './scan.js';
import {SHEET} from './templateMarkers.js';

// The approved board has unprinted gutters immediately above and below the
// drawing. Measure illumination there, away from the child's pale pigments.
function gutterLight(photo,corners){
 const c=scanCanvas();c.width=512;c.height=Math.round(512*(photo.naturalHeight||photo.height)/(photo.naturalWidth||photo.width));
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(photo,0,0,c.width,c.height);
 const p=g.getImageData(0,0,c.width,c.height).data;
 const h=homography(corners.map(([x,y])=>[x*c.width,y*c.height]));
 const rows=[-14,654].map(y=>Array.from({length:9},(_,i)=>{
  const channels=[[],[],[]];
  for(let dy=-5;dy<=5;dy+=2)for(let dx=-6;dx<=6;dx+=2){
   const [u,v]=project(h,i*125+dx,y+dy),x=Math.round(u),j=Math.round(v);
   if(x<0||j<0||x>=c.width||j>=c.height)continue;
   for(let k=0;k<3;k++)channels[k].push(p[4*(j*c.width+x)+k]);
  }
  return channels.map(values=>values.sort((a,b)=>a-b)[Math.floor(values.length*.65)]);
 }));
 // Discard unreliable gutters (a crop, fingers, or very dark backgrounds).
 if(rows.flat(2).some(v=>!Number.isFinite(v)||v<75))return;
 if(rows.flat(2).every(v=>v>246))return;
 for(const row of rows)for(let i=1;i<row.length;i++){
  if(row[i].some((v,k)=>Math.abs(v-row[i-1][k])>34))return;
 }
 return rows;
}

function balance(pixels,rows){
 for(let x=0;x<1000;x++){
  const bin=Math.min(7,Math.floor(x/125)),t=x/125-bin;
  for(let k=0;k<3;k++){
   const [top,bottom]=rows.map(row=>row[bin][k]*(1-t)+row[bin+1][k]*t);
   for(let y=0;y<640;y++){
    const pos=4*(y*1000+x)+k,white=top+(bottom-top)*(y+14)/668;
    pixels[pos]*=255/white;
   }
  }
 }
}

// Estimate a broad paper bow from the printed contours. Only sample narrow,
// dark lines with clean paper on both sides in the approved sheet; a solid
// region of crayon contributes very little directional evidence.
export async function loadPrintedSheet(type){
 const img=new Image();img.src='/templates/'+type+'.svg';
 // A previously printed sheet can still be scanned with a cold or offline
 // template cache. Its four markers already supply the planar registration.
 try{await img.decode();return img;}catch{return null;}
}

function contours(img){
 if(!img)return [];
 const c=scanCanvas();c.width=1000;c.height=640;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,-SHEET.x,-SHEET.y);
 const data=g.getImageData(0,0,1000,640).data,points=[];
 for(let y=6;y<634;y+=2)for(let x=6;x<994;x+=2){
  const i=4*(y*1000+x);
  if(data[i]>105)continue;
  if((data[i-16]>225&&data[i+16]>225)||(data[i-16000]>225&&data[i+16000]>225))points.push([x,y]);
 }
 return points;
}

function fitBow(pixels,points){
 // A flat projective fit already uses sixteen marker corners. Deform it only
 // if a smooth bow also improves ink registration on held-out printed lines.
 const value=(x,y)=>pixels[4*(Math.round(y)*1000+Math.round(x))+1];
 const anchors=points.filter(([x,y])=>x>12&&x<988&&y>12&&y<628);
 if(anchors.length<80)return;
 const score=(axis,direction,amount,offset)=>{
  let sum=0,count=0;
  for(let i=offset;i<anchors.length;i+=4){
   const [x,y]=anchors[i],u=axis?y/640:x/1000,d=4*u*(1-u)*amount;
   sum+=value(x+(direction?0:d),y+(direction?d:0));count++;
  }
  return sum/count;
 };
 const flat=score(0,0,0,0);
 let best={loss:flat};
 for(const axis of [0,1])for(const direction of [0,1])for(let amount=-8;amount<=8;amount++){
  if(Math.abs(amount)<2)continue;
  const loss=score(axis,direction,amount,0);
  if(loss<best.loss)best={axis,direction,amount,loss};
 }
 if(flat-best.loss<12)return;
 const {axis,direction,amount}=best;
 if(score(0,0,0,2)-score(axis,direction,amount,2)<10)return;
 return best;
}

export async function rectifyChristmasPhoto(photo,corners,type,reference){
 const canvas=rectify(photo,corners),g=canvas.getContext('2d',{willReadFrequently:true}),image=g.getImageData(0,0,1000,640);
 const light=gutterLight(photo,corners);if(light)balance(image.data,light);
 const sheet=reference===undefined?await loadPrintedSheet(type):reference;
 const bow=fitBow(image.data,contours(sheet));
 if(bow){
  const input=image.data,out=g.createImageData(1000,640);
  for(let y=0;y<640;y++)for(let x=0;x<1000;x++){
   const t=bow.axis?y/640:x/1000,d=4*t*(1-t)*bow.amount;
   const value=bow.direction?y+d:x+d,max=bow.direction?639:999;
   const v=Math.max(0,Math.min(value,max)),n=Math.min(max-1,Math.floor(v)),f=v-n;
   const i=4*(y*1000+x),a=bow.direction?4*(n*1000+x):4*(y*1000+n),b=a+(bow.direction?4000:4);
   for(let k=0;k<3;k++)out.data[i+k]=input[a+k]*(1-f)+input[b+k]*f;
   out.data[i+3]=255;
  }
  g.putImageData(out,0,0);
 }else if(light)g.putImageData(image,0,0);
 return canvas;
}
