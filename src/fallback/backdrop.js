import {seededRandom} from '../artCatalogue.js';

const fullTurn = Math.PI * 2;
const themes = {
 aquarium:{sky:['#0c3c61','#207f90','#082d47'], hills:['#266f77','#1a5e68','#194959'], floor:['#7fa197','#315f64'], horizon:.77},
 zoo:{sky:['#77acbc','#cce2ca','#f1e0b1'], hills:['#a5b99d','#809f85','#63836c'], floor:['#b8bd76','#68783e'], horizon:.56},
 christmas:{sky:['#334866','#819ab5','#e1beaa'], hills:['#cedbeb','#a8bfd4','#9db4cc'], floor:['#e3eff5','#a4bad3'], horizon:.56},
};

export function oval(ctx,x,y,rx,ry,fill) {
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,fullTurn);ctx.fillStyle=fill;ctx.fill();
}

function gradient(ctx, x0, y0, x1, y1, colours) {
 const fill = ctx.createLinearGradient(x0,y0,x1,y1);
 colours.forEach((colour, i) => fill.addColorStop(i / (colours.length - 1), colour));
 return fill;
}

function hillside(ctx,y,amplitude,colour,phase) {
 ctx.fillStyle=colour;ctx.beginPath();ctx.moveTo(0,1);
 for (let i=0;i<=48;i++) {
  const x=i/48;
  ctx.lineTo(x,y+Math.sin(x*9+phase)*amplitude+Math.cos(x*17+phase)*amplitude*.35);
 }
 ctx.lineTo(1,1);ctx.fill();
}

function tree(ctx,x,y,size,winter) {
 ctx.fillStyle=winter?'#546c80':'#5c6144';ctx.fillRect(x-size*.06,y-size*.55,size*.12,size*.63);
 if (winter) {
  for (let i=0;i<3;i++) {
   const base=y-size*i*.21,radius=size*(.36-i*.053);
   ctx.fillStyle=i%2?'#547787':'#476e7a';ctx.beginPath();
   ctx.moveTo(x,base-size*.51);ctx.lineTo(x-radius,base);ctx.lineTo(x+radius,base);ctx.fill();
   ctx.strokeStyle='#d6e4ecb0';ctx.lineWidth=size*.022;ctx.beginPath();
   ctx.moveTo(x,base-size*.5);ctx.lineTo(x-radius*.87,base-size*.05);ctx.stroke();
  }
 } else {
  oval(ctx,x,y-size*.62,size*.41,size*.21,'#698451');
  oval(ctx,x-size*.16,y-size*.66,size*.27,size*.14,'#8da06a');
  oval(ctx,x+size*.15,y-size*.68,size*.24,size*.14,'#a1ae6a');
 }
}

function cabin(ctx,x,y,size) {
 ctx.fillStyle='#a26367';ctx.fillRect(x-size*.52,y-size*.48,size*1.05,size*.48);
 ctx.fillStyle='#8e535c';ctx.fillRect(x+size*.35,y-size*.86,size*.11,size*.31);
 ctx.fillStyle='#5b5269';ctx.beginPath();ctx.moveTo(x-size*.67,y-size*.45);
 ctx.lineTo(x,y-size*.93);ctx.lineTo(x+size*.68,y-size*.45);ctx.fill();
 ctx.strokeStyle='#edf3f7';ctx.lineWidth=size*.05;ctx.stroke();
 ctx.fillStyle='#fee19b';
 for (const dx of [-.33,.18]) ctx.fillRect(x+dx*size,y-size*.33,size*.16,size*.15);
 ctx.fillStyle='#5f4651';ctx.fillRect(x-size*.075,y-size*.31,size*.15,size*.31);
}

function reef(ctx,x,y,size,colour,random) {
 ctx.strokeStyle=colour;ctx.lineCap='round';ctx.lineWidth=size*.085;
 for (let i=0;i<5;i++) {
  const bend=(i-2)*size*.22,height=size*(.5+random()*.5);
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.bezierCurveTo(x+bend*.2,y-height*.28,x+bend,y-height*.6,x+bend,y-height);ctx.stroke();
 }
}

export function paintBackdrop(ctx,width,height,world,room) {
 if (room) {
  ctx.drawImage(room.photo,0,0,width,height);
  return;
 }
 const theme=themes[world],random=seededRandom(618);
 ctx.save();ctx.scale(width,height);
 ctx.fillStyle=gradient(ctx,0,0,0,1,theme.sky);ctx.fillRect(0,0,1,1);
 if (world==='aquarium') {
  for (let i=0;i<6;i++) {
   const x=.02+i*.19;
   ctx.fillStyle=gradient(ctx,0,0,0,.85,['#c8fff238','#c8fff200']);
   ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+.05,0);ctx.lineTo(x+.32,.86);ctx.lineTo(x+.16,.86);ctx.fill();
  }
 } else {
  const moon=world==='christmas',x=moon ? .79:.19,y=.20;
  oval(ctx,x,y,.047,.047*width/height,moon?'#e8f5ff30':'#fff4bf50');
  oval(ctx,x,y,.029,.029*width/height,moon?'#ebf6fc':'#f9e6ab');
 }
 theme.hills.forEach((colour,i)=>hillside(ctx,theme.horizon-.075+i*.033,.055-i*.01,colour,i*4));
 hillside(ctx,theme.horizon,.032,gradient(ctx,0,theme.horizon,0,1,theme.floor),8);
 if (world==='aquarium') {
  for (let i=0;i<42;i++) {
   const x=random(),y=.77+random()*.23,s=.006+random()*.027;
   oval(ctx,x,y,s,s*.26,'#274e5d70');
   oval(ctx,x,y-s*.08,s*.8,s*.26,i%2?'#607f79':'#476e70');
  }
  for(let i=0;i<15;i++){
   const x=random(),y=.80+random()*.18;
   reef(ctx,x,y,.05+random()*.21,['#185c61','#37796f','#6b737e','#b28780','#bb9a7d'][i%5],random);
  }
 } else {
  const winter=world==='christmas';
  for (let i=0;i<28;i++) {
   const x=random(),y=.49+random()*.116;
   tree(ctx,x,y,.055+random()*.135,winter);
  }
  if (winter) {
   cabin(ctx,.16,.65,.12);cabin(ctx,.34,.58,.086);cabin(ctx,.77,.64,.112);
   hillside(ctx,.83,.027,'#e6eff5',3);
  } else {
   ctx.strokeStyle='#e2c186';ctx.lineWidth=.067;ctx.beginPath();
   ctx.moveTo(.47,.57);ctx.bezierCurveTo(.42,.72,.79,.72,.9,1.08);ctx.stroke();
   for (let i=0;i<145;i++) {
    const x=random(),y=.61+random()*.4;
    if (Math.abs(x-(.47+2.3*(y-.58)**2))<.064) continue;
    const size=.002+random()*.007;
    oval(ctx,x,y,size*.51,size*.29,i%5===0?'#ead796':'#c1cb885f');
   }
  }
 }
 ctx.restore();
}
