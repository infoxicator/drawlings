import {ALL_TYPES,seededRandom,toPaper} from '../../src/fish.js';
import {SHEET} from '../../src/templateMarkers.js';
import {markerPhoto} from './markerPhotos.js';

const palettes={
 elephant:{body:'#5cadd7',ear:'#e87e9a'},
 rhino:{body:'#aa88d4',ear:'#efa4aa',horn:'#e7bd64'},
 lion:{body:'#eda449',mane:'#aa64bd',cream:'#f4cc84',ear:'#e48d79'},
 buffalo:{body:'#d99565',far:'#c17d62',mane:'#778acd',ear:'#e7a3a0',muzzle:'#eab07c',horn:'#f3d57c'},
 zebra:{body:'#f2c788',mane:'#7974b7',stripe:'#6d96b5',ear:'#e7a797',muzzle:'#c799ac'},
 pangolin:{body:'#e2ac69',face:'#eeb987',scale:['#73c0a4','#7fb6ce','#9cc879','#73baba']},
 eagle:{body:'#e8ae63',wing:'#719acb',tail:'#aa86c0',head:'#edd48a',beak:'#eb9259'},
 butterfly:{body:'#a385cc',head:'#e8ae72',wing:'#ee8a9d',lower:'#b78bd5',spot:['#f6ce65','#70c8be']},
};

// Lay down short overlapping sweeps in different directions in each printed
// area. Uneven pressure and exposed paper remain part of the uploaded ink.
function crayonArea(g,points,colour,random){
 const xy=points.map(toPaper),xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);
 const left=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-top;
 const path=new Path2D();xy.forEach(([x,y],i)=>path[i?'lineTo':'moveTo'](x,y));path.closePath();
 g.save();g.clip(path);g.fillStyle='#fffaf0';g.fillRect(left,top,w,h);
 const size=Math.min(13,Math.max(4,Math.min(w,h)/6));
 const span=Math.hypot(w,h)+2*size;
 g.translate(left+w/2,top+h/2);g.rotate((random()-.5)*1.5-.25);
 g.strokeStyle=colour;g.lineCap='round';
 for(let pass=0;pass<2;pass++){
  g.rotate(pass*.32);
  for(let y=-span/2;y<span/2+size;y+=size*(.52+random()*.28)){
   for(let x=-span/2-size*random();x<span/2;){
    const length=size*(3+random()*7),dy=(random()-.5)*size;
    g.globalAlpha=pass?.16+random()*.28:.60+random()*.35;
    g.lineWidth=size*(.72+random()*.52);
    g.beginPath();g.moveTo(x,y+dy);
    g.quadraticCurveTo(x+length*.46,y+dy+(random()-.5)*size*1.4,x+length,y+(random()-.5)*size);
    g.stroke();x+=length-size*.34;
   }
  }
 }
 g.restore();
}

export async function crayonZooPhoto(type){
 return crayonPhoto(type,palettes[type],117+Object.keys(palettes).indexOf(type));
}

export async function crayonPhoto(type,palette,seed,{decorate,turns=1,scale=1,mime='image/png',tilted=true}={}){
 const d=ALL_TYPES[type],random=seededRandom(seed);
 let reference;
 const photo=await markerPhoto(type,{tilted,turns,scale,mime,paint(g){
  const layer=document.createElement('canvas');layer.width=1000;layer.height=640;
  const pencil=layer.getContext('2d');
  // The buffalo printable joins its near legs and body into one coat panel.
  const parts=d.coatOutline?[...d.parts.filter(p=>['Tail','FarHindLeg','FarFrontLeg'].includes(p.name)),
   {points:d.coatOutline,color:'body'},...d.parts.filter(p=>['Cape','HornFar','Ear','HornNear','Muzzle'].includes(p.name))]:d.parts;
  for(const p of parts){
   const colours=palette[p.color]||d.palette[p.color];
   pencil.save();
   if(p.clipTo){
    const parent=parts.find(part=>part.name===p.clipTo),clip=new Path2D();
    parent.points.forEach((xy,i)=>clip[i?'lineTo':'moveTo'](...toPaper(xy)));
    pencil.clip(clip);
   }
   crayonArea(pencil,p.points,Array.isArray(colours)?colours[Math.floor(random()*colours.length)]:colours,random);
   pencil.restore();
  }
  const grain=pencil.getImageData(0,0,1000,640);
  for(let i=0;i<grain.data.length;i+=4){
   if(!grain.data[i+3])continue;
   const fleck=random()>.91?.3+random()*.45:random()*.055;
   for(let k=0;k<3;k++)grain.data[i+k]+=(255-grain.data[i+k])*fleck;
  }
  pencil.putImageData(grain,0,0);
  // Translucent wax on the actual printable preserves every original line.
  g.save();g.globalCompositeOperation='multiply';g.drawImage(layer,0,0);g.restore();
  decorate?.(g);
  pencil.clearRect(0,0,1000,640);
  pencil.drawImage(g.canvas,SHEET.x,SHEET.y,1000,640,0,0,1000,640);
  reference=layer.toDataURL();
 }});
 return {photo:photo.data,reference};
}

// Compare against the photographed page before rectification. Walking animals
// return to their printed stance. For flyers the wings unfold into the pose on
// the page using their reference coordinates, independent of the skin UVs.
export function measurePrintedPose({THREE,model,meshes,type,scene,camera,img,width,height,paint,uploaded},localMeasurement){
 const d=ALL_TYPES[type],unfold=type==='butterfly'||type==='eagle'||type==='snowyowl',flat=[];
 const halfHeight=1.056;
 Object.assign(camera,{left:-1.65,right:1.65,top:halfHeight,bottom:-halfHeight});
 camera.position.set(0,1,6);camera.lookAt(0,1,0);camera.updateProjectionMatrix();
 if(unfold){
  model.visible=false;
  // Unfold each original paper part at its approved depth, including rigid
  // parts that share one indexed draw in the compact habitat. The real orbit
  // comparison still draws the uploaded coat on the batched 3D geometry.
  const sections=meshes.flatMap(mesh=>{
   if(mesh.userData.paperGroups)return mesh.geometry.groups.map(({start,count,materialIndex})=>
    ({mesh,start,count,name:mesh.userData.paperGroups[materialIndex][0]}));
   return [{mesh,name:mesh.userData.paperPart||mesh.name.replace(/^Paint_/,'').replace(/_?\d{3}$/,'')}];
  });
  for(const {mesh,name,start,count} of sections){
   const geometry=mesh.geometry.clone(),uv=geometry.attributes.uv,positions=new Float32Array(uv.count*3);
   if(count!==undefined)geometry.setDrawRange(start,count);
   let rank=d.parts.findIndex(p=>p.name===name);
   if(name.startsWith('Eye'))rank=d.parts.length;
   if(name.startsWith('FeelerTip')||name.startsWith('Antenna'))rank=d.parts.length+1;
   const physical=geometry.attributes.position;
   for(let i=0;i<uv.count;i++){
    positions[3*i]=(uv.getX(i)-.5)*3.3;
    positions[3*i+1]=1+(.5-uv.getY(i))*2.112;
    if(type==='butterfly'&&name==='Head'){
     // Undo the head rotation that presents the face in forward flight.
     positions[3*i]=physical.getZ(i);
     positions[3*i+1]=1.34+(.23*(physical.getX(i)-.315)+.94*(physical.getY(i)-1.105))/(.94*.90+.26*.23);
    }
    if(type==='butterfly'&&name.startsWith('Antenna')){
     const t=Math.max(0,Math.min(1,(physical.getY(i)-1.235)/.17));
     positions[3*i+1]+=.07*(1-t)/.83;
    }
    positions[3*i+2]=rank*.05;
   }
   geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
   geometry.morphAttributes={};geometry.computeBoundingSphere();
   const surface=new THREE.Mesh(geometry,uploaded);surface.frustumCulled=false;
   scene.add(surface);flat.push(surface);
  }
 }
 try{
  const actual=paint(uploaded),visible=unfold?flat:meshes;
  const labels=[];let regionId=1;
  for(const surface of visible){
   const next=()=>{const mat=new THREE.MeshBasicMaterial({color:regionId++*58691%0xffffff,side:THREE.DoubleSide,toneMapped:false});labels.push(mat);return mat;};
   surface.material=surface.userData.paperGroups?surface.userData.paperGroups.map(next):next();
  }
  const regions=paint(null);
  labels.forEach(m=>m.dispose());
  const paper=document.createElement('canvas');paper.width=width;paper.height=height;
  const ctx=paper.getContext('2d');
  // readRenderTargetPixels starts on the bottom row.
  ctx.translate(0,height);ctx.scale(width/1000,-height/640);
  for(const part of d.parts){
   if(part.clipTo)continue;
   const p=new Path2D();part.points.forEach((pt,i)=>p[i?'lineTo':'moveTo'](...toPaper(pt)));p.closePath();
   // Fill individually because overlapping paths can have opposite winding.
   ctx.fill(p);
  }
  // Include antennae and any other printed strokes outside a closed contour.
  for(const line of d.details){
   ctx.beginPath();line.points.forEach((pt,i)=>ctx[i?'lineTo':'moveTo'](...toPaper(pt)));
   ctx.lineWidth=Math.max(1.7,line.width*1000/3.3);ctx.stroke();
  }
  ctx.globalCompositeOperation='source-in';ctx.drawImage(img,0,0);
  const expected=ctx.getImageData(0,0,width,height).data;
  const result=measureCrayonLines(actual,expected,width,height,regions,d);
  if(localMeasurement)result.handwriting=localMeasurement(actual,expected,width,height);
  return result;
 }finally{for(const surface of flat){scene.remove(surface);surface.geometry.dispose();}}
}

// An outline on paper can become a silhouette, a boundary between two fills,
// or printed ink on a continuous surface. Compare well-defined dark strokes
// against all three. Two pixels allow for antialiasing and photo rectification.
function measureCrayonLines(actual,expected,width,height,regions,definition){
 const count=width*height;
 function features(data){
  const dark=new Uint8Array(count),edges=new Uint8Array(count);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
   const p=y*width+x,i=p*4;
   dark[p]=data[i+3]>200&&Math.max(data[i],data[i+1],data[i+2])<115;
   if(dark[p]){edges[p]=1;continue;}
   for(const q of [i-4,i+4,i-width*4,i+width*4]){
    if(Math.abs(data[i+3]-data[q+3])>110||
     (data[i+3]>200&&data[q+3]>200&&Math.max(Math.abs(data[i]-data[q]),Math.abs(data[i+1]-data[q+1]),Math.abs(data[i+2]-data[q+2]))>42)){
     edges[p]=1;break;
    }
   }
  }
  return {dark,edges};
 }
 const a=features(actual),e=features(expected);
 if(regions){
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
   const p=y*width+x,i=p*4;
   for(const q of [i-4,i+4,i-width*4,i+width*4]){
    if(regions[i]!==regions[q]||regions[i+1]!==regions[q+1]||regions[i+2]!==regions[q+2]){
     a.edges[p]=1;break;
    }
   }
  }
 }
 // Eyes wrap forward to remain readable head-on. Compare each printed eye to
 // its local ink footprint, separately from the two-pixel contour check.
 const eyes=[];
 for(const eye of definition.eyes){
  const cx=(.5+eye.x/3.3)*width,cy=(.5+eye.y/2.112)*height;
  const rx=eye.rx/3.3*width,ry=eye.ry/2.112*height;
  let ax=0,ay=0,ex=0,ey=0,an=0,en=0;
  for(let y=Math.max(0,Math.floor(cy-ry*1.8));y<Math.min(height,cy+ry*1.8);y++)
   for(let x=Math.max(0,Math.floor(cx-rx*2.3));x<Math.min(width,cx+rx*2.3);x++){
    const dx=(x-cx)/rx,dy=(y-cy)/ry;
    if((dx/2.3)**2+(dy/1.8)**2>1)continue;
    const p=y*width+x;
    if(a.dark[p]){ax+=x;ay+=y;an++;a.dark[p]=0;}
    if(e.dark[p]){ex+=x;ey+=y;en++;e.dark[p]=0;}
   }
  eyes.push({coverage:an/en,offset:Math.hypot((ax/an-ex/en)/rx,(ay/an-ey/en)/ry)});
 }
 let coloured=0,matching=0,union=0,both=0;
 for(let p=0;p<count;p++){
  const i=4*p,onSkin=actual[i+3]>127,onSheet=expected[i+3]>127;
  if(onSheet||onSkin)union++;
  if(onSheet&&onSkin)both++;
  if(expected[i+3]<245||e.dark[p]||Math.min(expected[i],expected[i+1],expected[i+2])>220)continue;
  coloured++;
  if(onSkin&&Math.max(Math.abs(actual[i]-expected[i]),Math.abs(actual[i+1]-expected[i+1]),Math.abs(actual[i+2]-expected[i+2]))<=40)matching++;
 }
 function nearby(from,to){
  let hits=0,total=0;
  for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
   const p=y*width+x;if(!from[p])continue;
   total++;
   let hit=false;
   for(let dy=-2;dy<=2&&!hit;dy++)for(let dx=-2;dx<=2;dx++){
    if(dx*dx+dy*dy<=5&&to[p+dy*width+dx]){hit=true;break;}
   }
   if(hit)hits++;
  }
  return {hits,total};
 }
 return {paperLines:nearby(e.dark,a.edges),modelLines:nearby(a.dark,e.edges),coloured,matching,outline:both/union,eyes};
}
