import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',testMatch:'**/*e2e.spec.js',timeout:120000,expect:{timeout:15000},workers:1,use:{baseURL:'http://localhost:5173',viewport:{width:1440,height:1000},launchOptions:{channel:'chrome',args:['--enable-webgl']},trace:'retain-on-failure'},reporter:[['list'],['html',{open:'never'}]]});
