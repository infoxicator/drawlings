import fs from 'node:fs';
import {TYPES,bodySections,templateSVG} from '../src/fish.js';
fs.writeFileSync('scripts/fish-definitions.json',JSON.stringify(Object.fromEntries(Object.entries(TYPES).map(([key,value])=>[key,{...value,sections:bodySections(key)}])),null,2));
for(const type of Object.keys(TYPES))fs.writeFileSync(`public/templates/${type}.svg`,templateSVG(type));
console.log('Synced five print silhouettes and Blender cross-sections.');
