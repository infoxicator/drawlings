import {clamp,groundHeight} from './zooMotion.js';

export const COURSE_SCALE_X=1.52,COURSE_SCALE_Z=2.04;
export const COURSE_EDGE=10.3,COURSE_BACK=-4.25,COURSE_FRONT=6.35;
export const STATION={x:-9.30*COURSE_SCALE_X,z:5.46*COURSE_SCALE_Z};
export const LOOKOUT={x:5.04*COURSE_SCALE_X,z:-1.42*COURSE_SCALE_Z};

export const viewingAreas=[
 {name:'West Meadow',x:-6.22*COURSE_SCALE_X,z:5.89*COURSE_SCALE_Z,width:2.25,depth:.95,types:['elephant','butterfly']},
 {name:'Acacia Clearing',x:-2.2*COURSE_SCALE_X,z:1.97*COURSE_SCALE_Z,width:2.5,depth:1.4,types:['zebra']},
 {name:'Pond Bend',x:5.15*COURSE_SCALE_X,z:5.93*COURSE_SCALE_Z,width:2.6,depth:1.05,types:['rhino']},
 {name:'East Grassland',x:11.05*COURSE_SCALE_X,z:.18*COURSE_SCALE_Z,width:1.35,depth:2.1,types:['buffalo']},
 {name:'Birch Grove',x:1.75*COURSE_SCALE_X,z:-4.15*COURSE_SCALE_Z,width:2.45,depth:1.3,types:['eagle','lion']},
 {name:'Fern Hollow',x:-7.28*COURSE_SCALE_X,z:-4.62*COURSE_SCALE_Z,width:2.15,depth:1.05,types:['pangolin']}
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
