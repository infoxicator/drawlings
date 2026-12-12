// Three r180 throws these before initializing any WebGL resources. Keep scene
// errors on the regular error path and let Three make the only context attempt.
export function webGL2Unavailable(error) {
 return error?.message === 'Error creating WebGL context.' ||
  error?.message === 'Error creating WebGL context with your selected attributes.';
}

export function startStage(createScene, host, options, world) {
 try {
  return createScene(host, options);
 } catch (error) {
  if (!webGL2Unavailable(error)) throw error;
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
