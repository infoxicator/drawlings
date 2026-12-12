import React,{lazy,Suspense} from 'react';
import {loadDrawings} from './loadDrawings.js';
import {WORLDS} from './WorldUI.jsx';

async function loadEdition(habitat,scenePromise){
 const [page,scene,rewards]=await Promise.all([import('./ZooPage.jsx'),scenePromise,
  habitat==='christmas'?import('./SleighRewards.jsx'):null,loadDrawings(habitat)]);
 const Page=page.default,createScene=habitat==='christmas'?scene.createChristmasScene:scene.createZoo;
 return {default:props=><Page {...props} habitat={habitat} createScene={createScene} savedOutline={scene.savedZooOutline} rewardsLayer={rewards?.default}/>};
}

export const ChristmasEdition=lazy(()=>loadEdition('christmas',import('./christmasScene.js')));
export const RoomEdition=lazy(()=>import('./room/RoomPage.jsx'));
export const ZooEdition=lazy(()=>loadEdition('zoo',import('./Zoo.jsx')));

export class EditionBoundary extends React.Component{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  const {world,children}=this.props;
  const label=WORLDS[world].label;
  if(this.state.failed)return <p className="edition-status" role="alert">Couldn’t open {label}. <button className="outline-button" onClick={()=>location.reload()}>Reload</button></p>;
  return <Suspense fallback={<p className="edition-status" role="status">Opening {label}…</p>}>{children}</Suspense>;
 }
}
