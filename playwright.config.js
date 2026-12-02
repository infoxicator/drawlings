import {defineConfig} from '@playwright/test';

export default defineConfig({
 testDir:'./tests',testMatch:'**/*e2e.spec.js',timeout:120000,expect:{timeout:15000},workers:1,
 use:{baseURL:process.env.PLAYWRIGHT_BASE_URL||'http://localhost:5173',viewport:{width:1440,height:1000},trace:'retain-on-failure'},
 projects:[
  {name:'chromium',use:{browserName:'chromium',channel:'chrome',launchOptions:{args:['--enable-webgl']}}},
  {name:'webkit',use:{browserName:'webkit',hasTouch:true,isMobile:true,viewport:{width:1024,height:768}}},
  {name:'firefox',use:{browserName:'firefox'}}
 ],
 reporter:[['list'],['html',{open:'never'}]]
});
