const key='little-ocean-pelagic-log-v1';
export const EQUIPMENT=[
  {id:'motor',name:'Turbo impellers',cost:5,benefit:'Longer boosts and faster cruising'},
  {id:'buddy',name:'Hatch a reef helper',cost:6,benefit:'A baby fish fetches nearby shells'},
  {id:'feeder',name:'Long-range feeder',cost:7,benefit:'Send snacks twice as far'},
];
let visit;
export function loadLog(){
  let raw=visit;
  try{raw=JSON.parse(localStorage.getItem(key))??visit;}catch{}
  const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  return {shells:integer(raw?.shells),trips:integer(raw?.trips),motor:raw?.motor===true,feeder:raw?.feeder===true,buddy:raw?.buddy===true};
}
export function saveLog(log){visit={...log};try{localStorage.setItem(key,JSON.stringify(log));}catch{}}
