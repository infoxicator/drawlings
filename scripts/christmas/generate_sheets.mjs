import fs from 'node:fs';
import path from 'node:path';
import {christmasOutlineSVG} from '../../src/christmasArt.js';
import {SHEET, markerSheetSVG} from '../../src/templateMarkers.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT_DIR = path.join(ROOT, 'output/christmas-sheets');
const SVG_DIR = path.join(OUT_DIR, 'svg');
const COLOURED_DIR = path.join(OUT_DIR, 'coloured');

fs.mkdirSync(SVG_DIR, {recursive: true});
fs.mkdirSync(COLOURED_DIR, {recursive: true});

const defs = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'christmas-definitions.json'), 'utf8'));

function sheetSVG(id, def, {coloured = false} = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}" height="${SHEET.height}" viewBox="0 0 ${SHEET.width} ${SHEET.height}"><rect width="${SHEET.width}" height="${SHEET.height}" fill="white"/>${markerSheetSVG(id)}<g id="drawing-area" transform="translate(${SHEET.x},${SHEET.y})"><rect x="0" y="0" width="1000" height="640" fill="${coloured ? '#fdfbf5' : 'none'}" stroke="#87999b" stroke-width="1.5"/>${christmasOutlineSVG(id, def, {coloured})}</g></svg>`;
}

for (const [id, def] of Object.entries(defs)) {
  fs.writeFileSync(path.join(SVG_DIR, `${id}.svg`), sheetSVG(id, def, {coloured: false}));
  fs.writeFileSync(path.join(COLOURED_DIR, `${id}.svg`), sheetSVG(id, def, {coloured: true}));
}

console.log(`Generated ${Object.keys(defs).length} perfected printable SVGs and coloured previews in ${OUT_DIR}`);
