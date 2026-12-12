import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {localRoomMapping} from './scripts/room/local-mapping.mjs';

export default defineConfig(({mode})=>({
 plugins:[react(),localRoomMapping(loadEnv(mode,process.cwd(),'GEMINI_').GEMINI_API_KEY?.trim())],
 worker:{format:'es'},
 build:{
  target:['chrome106','edge107','firefox104','safari16'],
  rollupOptions:{output:{
   // Three publishes its math/geometry core and WebGL renderer as separate modules.
   manualChunks(id){
    if(id.endsWith('/three/build/three.core.js'))return 'three-core';
    if(id.endsWith('/three/build/three.module.js'))return 'three-webgl';
   },
   onlyExplicitManualChunks:true,
  }},
 },
}));
