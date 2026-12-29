import {graphicsWorkedBefore,lastLoss,onConsole,recogniseConsole,rememberGraphicsTrouble,rememberGraphicsWorked,rememberLoss} from './device.js';

const RESTORE_TIME=4000;
let scenes=0;
// Three r180 throws these before initializing any WebGL resources. Keep scene
// errors on the regular error path and let Three make the only context attempt.
export function webGL2Unavailable(error) {
 return error?.message === 'Error creating WebGL context.' ||
  error?.message === 'Error creating WebGL context with your selected attributes.';
}

// Browsers restore a lost context by themselves unless they have switched 3D off.
// The scene is replaced when that wait runs out, instead of staying frozen.
export function watchGraphics(renderer, onLost, where) {
 let timer;
 const canvas = renderer.domElement, gl = renderer.getContext(), names = gl.getExtension('WEBGL_debug_renderer_info');
 const card = names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : '';
 recogniseConsole(card);
 rememberGraphicsWorked();
 canvas.addEventListener('webglcontextlost', () => {
  // A disposed scene gives up its own context after leaving the page.
  if (!canvas.isConnected) return;
  rememberLoss({...where(), size: `${canvas.width}×${canvas.height}`, card, frame: renderer.info.render.frame, shadows: renderer.shadowMap.enabled});
  rememberGraphicsTrouble();
  clearTimeout(timer);
  timer = setTimeout(() => {if (canvas.isConnected) onLost?.();}, RESTORE_TIME);
 });
 canvas.addEventListener('webglcontextrestored', () => clearTimeout(timer));
}

// Some TVs have never had WebGL 2, and play the 2D version without a notice.
// An Xbox does have it, so a refusal there means Edge has most likely switched it off.
export function graphicsRefusal() {
 if (!graphicsWorkedBefore() && !onConsole()) return null;
 rememberGraphicsTrouble();
 let reason = '';
 const probe = document.createElement('canvas');
 probe.addEventListener('webglcontextcreationerror', event => {reason = event.statusMessage;});
 probe.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
 // Chromium lists the graphics card first and the actual error last.
 return {reason: reason.length > 400 ? '…' + reason.slice(-400) : reason, loss: lastLoss()};
}

export function startStage(createScene, host, options, world) {
 let readyAt;
 const started = {...options, onReady: () => {readyAt ??= performance.now();options.onReady?.();}};
 try {
  const scene = createScene(host, started), number = ++scenes;
  const {startPatrol, endPatrol} = scene;
  let ride = false, since = performance.now();
  if (startPatrol) {
   scene.startPatrol = (...args) => {ride = true;since = performance.now();return startPatrol(...args);};
   scene.endPatrol = () => {if (ride) since = readyAt = performance.now();ride = false;endPatrol();};
  }
  watchGraphics(scene.state.renderer, options.onGraphicsLost, () => ({world: options.preview ? `${world} close-up` : world, ride, since, readyAt, scenes: number}));
  return scene;
 } catch (error) {
  if (!webGL2Unavailable(error)) throw error;
  options.onRefused?.(graphicsRefusal());
 }

 let scene, disposed = false, patrolAttempt = 0;
 let residents, arrival, paused, suspended, feeding;
 const ready = import('./fallback/canvasStage.js').then(({createCanvasStage}) => {
  if (disposed) return;
  scene = createCanvasStage(host, {...options, world});
  if (residents) scene.setFish(residents, arrival);
  scene.setPaused(paused);
  scene.setSuspended(suspended);
  if (feeding) scene.feed();
 }).catch(error => {
  if (!disposed) options.onError?.(error);
 });
 return {
  get state() {return scene?.state ?? {renderer:{domElement:host}, patrol:null};},
  setFish(list, options) {
   if (scene) scene.setFish(list, options);
   else {residents = list;arrival = options;}
  },
  setPaused(value) {paused = value;scene?.setPaused(value);},
  setSuspended(value) {suspended = value;scene?.setSuspended(value);},
  feed() {feeding = true;scene?.feed();},
  capture() {return scene?.capture();},
  async startPatrol(...args) {
   const attempt = ++patrolAttempt;
   await ready;
   if (disposed || attempt !== patrolAttempt) return false;
   return scene?.startPatrol(...args) ?? false;
  },
  endPatrol() {patrolAttempt++;scene?.endPatrol();},
  dispose() {disposed = true;scene?.dispose();},
 };
}
