import qrcode from 'qrcode-generator';
export const TEMPLATE_VERSION = 5;
export const CHRISTMAS_TYPES = ['santa','reindeer','snowman','elf','penguin','polarbear','gingerbread','snowyowl'];
const QR_TYPES = ['tropical','puffer','dolphin','jellyfish','zebra','lion','pangolin','elephant','buffalo','rhino','butterfly','eagle'];
export const TEMPLATE_TYPES=[...QR_TYPES,...CHRISTMAS_TYPES];
export function templatePayload(type){
 if(!QR_TYPES.includes(type))throw new Error('Unknown colouring sheet');
 return `LITTLEOCEAN:4:${type.toUpperCase()}`;
}
export function parseTemplatePayload(data){
 const match=/^LITTLEOCEAN:(\d+):([A-Z]+)$/.exec(data);
 if(!match)return null;
 const version=Number(match[1]),type=match[2].toLowerCase();
 return {version,type,supported:version===4&&QR_TYPES.includes(type)};
}
// Four quiet modules protect the code from nearby text and children's colouring.
export function templateCodeSVG(type,x,y,size=96){
 const code=qrcode(0,'Q');code.addData(templatePayload(type),'Alphanumeric');code.make();
 const n=code.getModuleCount(),cell=size/(n+8),rects=[];
 for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(code.isDark(row,col))rects.push(`<rect x="${(col+4)*cell}" y="${(row+4)*cell}" width="${cell+.01}" height="${cell+.01}"/>`);
 return `<g class="template-qr" transform="translate(${x},${y})"><rect width="${size}" height="${size}" fill="white"/><g fill="black">${rects.join('')}</g></g>`;
}
