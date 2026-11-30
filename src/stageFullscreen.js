// iPhone Safari can expand video natively while leaving ordinary elements
// in the page. Give the patrol the visual viewport on those devices.
export function stageIsFullscreen(stage){
 return !!stage&&(document.fullscreenElement===stage||stage.classList.contains('stage-expanded'));
}
export async function toggleStageFullscreen(stage){
 if(!stage)return;
 if(document.fullscreenElement===stage){await document.exitFullscreen();return;}
 if(stage.classList.contains('stage-expanded'))stage.classList.remove('stage-expanded');
 else{
  if(document.fullscreenEnabled&&stage.requestFullscreen){
   try{await stage.requestFullscreen();return;}catch{/* The browser can deny element fullscreen. */}
  }
  stage.classList.add('stage-expanded');
 }
 document.dispatchEvent(new Event('fullscreenchange'));
}
