// Synchronous full catalogue for sheet generators and offline verification.
import {ALL_TYPES} from './artCatalogue.js';
import zoo from './zoo-definitions.json' with {type:'json'};
import christmas from './christmas-definitions.json' with {type:'json'};
Object.assign(ALL_TYPES,zoo,christmas);
export * from './artCatalogue.js';
