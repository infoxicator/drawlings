import {Sprite} from 'three';

// Three's default sprite quad is module-global. A scene owns one clone so
// its WebGL geometry listeners can be released independently of other views.
export function sceneSprites(){
 let geometry;
 return {
  create(material){
   const sprite=new Sprite(material);
   geometry??=sprite.geometry.clone();sprite.geometry=geometry;
   return sprite;
  },
  dispose(){geometry?.dispose();}
 };
}
