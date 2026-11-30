import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
 plugins:[react()],
 worker:{format:'es'},
 build:{
  rollupOptions:{output:{
   // Three publishes its math/geometry core and WebGL renderer as separate modules.
   manualChunks(id){
    if(id.endsWith('/three/build/three.core.js'))return 'three-core';
    if(id.endsWith('/three/build/three.module.js'))return 'three-webgl';
   },
   onlyExplicitManualChunks:true,
  }},
 },
});
