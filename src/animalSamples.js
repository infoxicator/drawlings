import {ALL_TYPES} from './artCatalogue.js';

const names = {
 zebra:'Stripes', lion:'Sunny', pangolin:'Pip', elephant:'Willow', buffalo:'Bruno', rhino:'Pebble', butterfly:'Flutter', eagle:'Sky',
 santa:'Santa', reindeer:'Juniper', snowman:'Frosty', elf:'Pippin', penguin:'Pudding', polarbear:'Marshmallow', gingerbread:'Ginger', snowyowl:'Luna',
};
export function createAnimalSamples(habitat, types = Object.entries(ALL_TYPES).filter(([, type]) => type.habitat === habitat)) {
 return types.map(([type, def], i) => ({
  id:`${habitat}-sample-${type}`, type, name:names[type], habitat, modelVersion:def.modelVersion, palette:i % 6,
 }));
}
