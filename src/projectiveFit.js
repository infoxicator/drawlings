import {project} from './scan.js';
function solve(matrix){
 for(let col=0;col<8;col++){
  let pivot=col;for(let row=col+1;row<8;row++)if(Math.abs(matrix[row][col])>Math.abs(matrix[pivot][col]))pivot=row;
  [matrix[col],matrix[pivot]]=[matrix[pivot],matrix[col]];
  const divisor=matrix[col][col];if(Math.abs(divisor)<1e-10)throw new Error('Unstable marker geometry');
  for(let j=col;j<=8;j++)matrix[col][j]/=divisor;
  for(let row=0;row<8;row++)if(row!==col){const f=matrix[row][col];for(let j=col;j<=8;j++)matrix[row][j]-=f*matrix[col][j];}
 }
 return matrix.map(r=>r[8]);
}
function normalise(points){
 const mean=points.reduce((a,p)=>[a[0]+p[0]/points.length,a[1]+p[1]/points.length],[0,0]);
 const scale=Math.sqrt(2/ (points.reduce((sum,p)=>sum+(p[0]-mean[0])**2+(p[1]-mean[1])**2,0)/points.length));
 if(!Number.isFinite(scale))throw new Error('Collapsed marker geometry');
 return {points:points.map(p=>[(p[0]-mean[0])*scale,(p[1]-mean[1])*scale]),matrix:[scale,0,-mean[0]*scale,0,scale,-mean[1]*scale,0,0,1],inverse:[1/scale,0,mean[0],0,1/scale,mean[1],0,0,1]};
}
function multiply(a,b){return Array.from({length:9},(_,i)=>[0,1,2].reduce((s,k)=>s+a[Math.floor(i/3)*3+k]*b[k*3+i%3],0));}
// Fit all 16 observed marker corners, not just four bounding-box extremes.
export function fitProjective(from,to){
 if(from.length!==to.length||from.length<4)throw new Error('Not enough marker correspondences');
 const a=normalise(from),b=normalise(to),rows=[];
 a.points.forEach(([x,y],i)=>{const [u,v]=b.points[i];rows.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);});
 const normal=Array.from({length:8},(_,i)=>Array.from({length:9},(_,j)=>rows.reduce((sum,r)=>sum+r[i]*r[j],0)));
 const h=multiply(multiply(b.inverse,[...solve(normal),1]),a.matrix);
 return h.slice(0,8).map(v=>v/h[8]);
}
export function reprojectionErrors(h,from,to){return from.map((p,i)=>{const mapped=project(h,...p);return Math.hypot(mapped[0]-to[i][0],mapped[1]-to[i][1]);});}
