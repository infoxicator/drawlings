import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export class PortraitControls extends OrbitControls{
 disconnect(){
  // Three r180 installs this extra document listener while Control is held.
  // Escape can unmount the inspector before the matching keyup arrives.
  this.domElement.getRootNode().removeEventListener('keyup',this._interceptControlUp,true);
  super.disconnect();
 }
}
