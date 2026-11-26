import fs from 'node:fs';
import {ALL_TYPES,templateSVG} from '../src/fish.js';
for(const [type,definition] of Object.entries(ALL_TYPES)){
 if(definition.habitat==='zoo')fs.writeFileSync(`public/templates/${type}.svg`,templateSVG(type));
}
console.log('Synced eight zoo sheets with the Blender paper projections.');
