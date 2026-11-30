import {scanCanvas} from './scanCanvas.js';
// Solve an 8-variable projective transform: output paper coordinates -> photo.
export function homography(points,width=1000,height=640){
 const from=[[0,0],[width,0],[width,height],[0,height]],matrix=[];
 from.forEach(([x,y],i)=>{const [u,v]=points[i];matrix.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);});
 for(let col=0;col<8;col++){let pivot=col;for(let row=col+1;row<8;row++)if(Math.abs(matrix[row][col])>Math.abs(matrix[pivot][col]))pivot=row;
 [matrix[col],matrix[pivot]]=[matrix[pivot],matrix[col]];const div=matrix[col][col];if(Math.abs(div)<1e-10)throw new Error('Spread the four corners out around your drawing.');
 for(let j=col;j<9;j++)matrix[col][j]/=div;for(let row=0;row<8;row++){if(row===col)continue;const f=matrix[row][col];for(let j=col;j<9;j++)matrix[row][j]-=f*matrix[col][j];}}
 return matrix.map(row=>row[8]);
}
export function project(h,x,y){const d=h[6]*x+h[7]*y+1;return [(h[0]*x+h[1]*y+h[2])/d,(h[3]*x+h[4]*y+h[5])/d];}
export function rectify(image,normalizedPoints){
 const sw=(image.naturalWidth||image.width),sh=(image.naturalHeight||image.height);const source=scanCanvas();source.width=sw;source.height=sh;const s=source.getContext('2d',{willReadFrequently:true});s.drawImage(image,0,0);const input=s.getImageData(0,0,sw,sh).data;
 const out=scanCanvas();out.width=1000;out.height=640;const g=out.getContext('2d',{willReadFrequently:true});const data=g.createImageData(1000,640);const h=homography(normalizedPoints.map(([x,y])=>[x*sw,y*sh]));
 for(let y=0;y<640;y++)for(let x=0;x<1000;x++){const [u,v]=project(h,x,y),xx=Math.floor(u),yy=Math.floor(v),a=u-xx,b=v-yy,d=(y*1000+x)*4;
 for(let ch=0;ch<3;ch++){if(xx<0||yy<0||xx>=sw-1||yy>=sh-1){data.data[d+ch]=255;continue;}const i=(yy*sw+xx)*4+ch;data.data[d+ch]=input[i]*(1-a)*(1-b)+input[i+4]*a*(1-b)+input[i+sw*4]*(1-a)*b+input[i+sw*4+4]*a*b;}data.data[d+3]=255;}
 g.putImageData(data,0,0);return out;
}

export function validCorners(points){
 if(points.length!==4||points.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n)||n<0||n>1)))return false;
 let area=0,sign=0;
 for(let i=0;i<4;i++){const a=points[i],b=points[(i+1)%4],c=points[(i+2)%4];area+=a[0]*b[1]-b[0]*a[1];const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(cross)<.0001)return false;if(!sign)sign=Math.sign(cross);else if(Math.sign(cross)!==sign)return false;}
 return area>.025;
}
export function detectCorners(image){
 const canvas=scanCanvas();const scale=Math.min(1,1000/(image.naturalWidth||image.width));canvas.width=Math.round((image.naturalWidth||image.width)*scale);canvas.height=Math.round((image.naturalHeight||image.height)*scale);const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,canvas.width,canvas.height);const w=canvas.width,h=canvas.height,data=g.getImageData(0,0,w,h).data,visited=new Uint8Array(w*h),queue=new Int32Array(w*h),candidates=[];
 for(let start=0;start<visited.length;start++){
  if(visited[start]||data[start*4]>70||data[start*4+1]>70||data[start*4+2]>70)continue;
  let head=0,tail=1,count=0,minX=w,minY=h,maxX=0,maxY=0;queue[0]=start;visited[start]=1;
  while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
   for(const next of [x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1]){if(next<0||visited[next]||data[next*4]>70||data[next*4+1]>70||data[next*4+2]>70)continue;visited[next]=1;queue[tail++]=next;}}
  const bw=maxX-minX+1,bh=maxY-minY+1,fill=count/(bw*bh);if(bw>=8&&bh>=8&&bw<w*.075&&bh<h*.12&&bw/bh>.5&&bw/bh<2&&fill>.72)candidates.push({minX,minY,maxX,maxY,count,fill,cx:(minX+maxX)/2/w,cy:(minY+maxY)/2/h});
 }
 const quads=[candidates.filter(c=>c.cx<.4&&c.cy<.4),candidates.filter(c=>c.cx>.6&&c.cy<.4),candidates.filter(c=>c.cx>.6&&c.cy>.6),candidates.filter(c=>c.cx<.4&&c.cy>.6)];if(quads.some(a=>!a.length))return null;
 const chosen=quads.map(q=>q.sort((a,b)=>b.count*b.fill-a.count*a.fill)[0]);const p=[[chosen[0].minX/w,chosen[0].minY/h],[(chosen[1].maxX+1)/w,chosen[1].minY/h],[(chosen[2].maxX+1)/w,(chosen[2].maxY+1)/h],[chosen[3].minX/w,(chosen[3].maxY+1)/h]];return validCorners(p)?p:null;
}
