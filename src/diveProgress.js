const reefKey='little-ocean-pelagic-log-v1';
export const SAFARI_LOG='little-zoo-safari-log-v1';
export const EQUIPMENT=[
  {id:'motor',name:'Turbo impellers',cost:5,benefit:'Longer boosts and faster cruising'},
  {id:'buddy',name:'Hatch a reef helper',cost:6,benefit:'A baby fish fetches nearby shells'},
  {id:'feeder',name:'Long-range feeder',cost:7,benefit:'Send snacks twice as far'},
];
export const SAFARI_EQUIPMENT=[
  {id:'motor',name:'All-terrain tyres',cost:5,benefit:'Longer boosts and faster driving'},
  {id:'buddy',name:'Adopt a trail dog',cost:6,benefit:'Your dog fetches nearby tokens'},
  EQUIPMENT[2]
];
const visits=new Map();
export function loadLog(key=reefKey){
  let raw=visits.get(key);
  try{raw=JSON.parse(localStorage.getItem(key))??raw;}catch{}
  const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  return {shells:integer(raw?.shells),trips:integer(raw?.trips),motor:raw?.motor===true,feeder:raw?.feeder===true,buddy:raw?.buddy===true};
}
export function saveLog(log,key=reefKey){visits.set(key,{...log});try{localStorage.setItem(key,JSON.stringify(log));}catch{}}
export const SLEIGH_LOG='little-north-pole-sleigh-v1';
export const SLEIGH_EQUIPMENT=[
 {id:'motor',name:'Polished runners',cost:5,benefit:'Fly faster and boost for longer'},
 {id:'buddy',name:'Star sprite',cost:6,benefit:'Your helper flies out to collect nearby ornaments'},
 {id:'feeder',name:'Magic gift sack',cost:7,benefit:'Deliver presents from twice as far away'},
];
