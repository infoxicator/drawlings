import {clamp,groundHeight} from './zooMotion.js';

export const COURSE_SCALE_X=1.52*3.45,COURSE_SCALE_Z=2.04*3.45;
export const COURSE_EDGE=11.75,COURSE_BACK=-5.4,COURSE_FRONT=6.35;
export const ROAD_HALF_WIDTH=2.8;
export const SAFARI_CRUISE_SPEED=11;
export const SAFARI_UPGRADED_SPEED=14;

export const viewingStops=[
 {name:'West Meadow',progress:.057,side:1,width:3.5,depth:1.6,types:['elephant','butterfly']},
 {name:'Acacia Clearing',progress:.129,side:-1,width:3.25,depth:2.0,types:['zebra']},
 {name:'Pond Bend',progress:.261,side:1,width:3.3,depth:1.8,types:['rhino']},
 {name:'East Grassland',progress:.422,side:1,width:1.8,depth:3.4,types:['buffalo']},
 {name:'Birch Grove',progress:.605,side:1,width:3.35,depth:1.8,types:['eagle','lion']},
 {name:'Fern Hollow',progress:.793,side:1,width:3.4,depth:2.0,types:['pangolin']}
];

// Match the terrain baked by scripts/zoo/build_habitat.py in habitat coordinates.
export function courseHeight(x,z){
 x/=COURSE_SCALE_X;z/=COURSE_SCALE_Z;
 const height=groundHeight(x,z);
 if(Math.abs(x)<=10&&z>=-4)return height;
 const rim=clamp((Math.abs(x)-10)/4,0,1)+clamp((-z-4)/5,0,1);
 const back=clamp((-z-5)/8,0,1);
 return height+rim*(.35+.29*Math.sin(x*.51+z*.27)+.21*Math.sin(z*.78-x*.37))
  +back*(.96+.45*Math.cos(x*.45+z*.24));
}
