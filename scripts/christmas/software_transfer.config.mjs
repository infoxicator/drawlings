import {defineConfig} from '@playwright/test';
import base from '../../playwright.config.js';

export default defineConfig({
 ...base,projects:[{name:"software",use:{browserName:"chromium",channel:"chrome"}}],
 testDir:'../../tests',testMatch:['christmasTransfer.e2e.spec.js','christmasLifetime.e2e.spec.js'],timeout:900000,
 use:{...base.use,viewport:{width:1920,height:1080},launchOptions:{...base.use.launchOptions,
  args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}}
});
