import {ALL_TYPES, bodyOutline, demoCanvas, toPaper} from '../artCatalogue.js';
import {christmasOutlineSVG} from '../christmasArt.js';
const olderOutlines = {
 legacy:new URL('../zoo-legacy-definitions.json',import.meta.url),
 lion:new URL('../lion-v2-clip.json',import.meta.url),
 buffalo:new URL('../buffalo-v2-clip.json',import.meta.url),
};
const outlines = new Map();

async function outline(fish) {
 const def = ALL_TYPES[fish.type];
 if (!fish.artwork || def.habitat !== 'zoo') return def;
 const legacy=(fish.modelVersion??1)===1;
 const key=legacy?'legacy':fish.modelVersion===2&&fish.type;
 if(!olderOutlines[key])return def;
 if(!outlines.has(key)){
  const url=new URL(olderOutlines[key]);url.searchParams.set('format','json');
  outlines.set(key,fetch(url,{headers:{Accept:'application/json'}}).then(response=>{
   if(!response.ok)throw new Error('Could not open the older drawing outline.');
   return response.json();
  }).catch(()=>{outlines.delete(key);return null;}));
 }
 const older=await outlines.get(key);
 return (legacy?older?.[fish.type]:older)??def;
}

function loadImage(url) {
 const image = new Image();
 image.src = url;
 return image.decode().then(() => image);
}

function sample(fish, def) {
 if (def.habitat !== 'christmas') return demoCanvas(fish.type, fish.palette ?? 0, fish.name);
 const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="256" viewBox="0 0 1000 640">' +
  christmasOutlineSVG('sprite', def, {coloured:true}) + '</svg>';
 return loadImage('data:image/svg+xml,' + encodeURIComponent(svg));
}

// Bake the existing paper silhouette and art into one small, transparent sprite.
export async function createSprite(fish, limit) {
 const def = await outline(fish);
 const polygons = (def.parts ? def.parts.filter(part => !part.clipTo).map(part => part.points) :
  [def.outline ?? bodyOutline(fish.type), ...def.fins]).map(points => points.map(toPaper));
 const nose = def.nose && {
  center:toPaper([def.nose.x, def.nose.y]), rx:def.nose.width * 1000 / 3.3, ry:def.nose.height * 1000 / 3.3,
 };
 let left = 1000, right = 0, top = 640, bottom = 0;
 const include = (x, y) => {
  left = Math.min(left, x);right = Math.max(right, x);
  top = Math.min(top, y);bottom = Math.max(bottom, y);
 };
 for (const polygon of polygons) for (const [x,y] of polygon) include(x,y);
 if (nose) {
  const [x,y] = nose.center;
  include(x - nose.rx, y - nose.ry);include(x + nose.rx, y + nose.ry);
 }
 const scale = limit / Math.max(right - left, bottom - top);
 const sprite = document.createElement('canvas');
 sprite.width = Math.ceil((right - left) * scale) + 4;
 sprite.height = Math.ceil((bottom - top) * scale) + 4;
 const ctx = sprite.getContext('2d');
 ctx.setTransform(scale, 0, 0, scale, 2 - left * scale, 2 - top * scale);
 const builtInChristmas = !fish.artwork && def.habitat === 'christmas';
 if (!builtInChristmas) {
  for (const polygon of polygons) {
   ctx.beginPath();
   ctx.moveTo(...polygon[0]);
   for (let i = 1; i < polygon.length; i++) ctx.lineTo(...polygon[i]);
   ctx.closePath();ctx.fill();
  }
  if (nose) {
   ctx.beginPath();
   ctx.ellipse(...nose.center, nose.rx, nose.ry, 0, 0, Math.PI * 2);
   ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-in';
 }
 let image;
 try {
  image = fish.artwork ? await loadImage(fish.artwork) : await sample(fish, def);
 } catch (error) {
  if (!fish.artwork) throw error;
  image = await sample(fish, def);
 }
 ctx.drawImage(image, 0, 0, 1000, 640);
 return sprite;
}
