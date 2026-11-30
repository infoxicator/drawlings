import React,{lazy,Suspense} from 'react';
import {loadDrawings} from './loadDrawings.js';

async function loadEdition(habitat,scenePromise){
 const [page,scene,rewards]=await Promise.all([import('./ZooPage.jsx'),scenePromise,
  habitat==='christmas'?import('./SleighRewards.jsx'):null,loadDrawings(habitat)]);
 const Page=page.default,createScene=habitat==='christmas'?scene.createChristmasScene:scene.createZoo;
 return {default:props=><Page {...props} habitat={habitat} createScene={createScene} savedOutline={scene.savedZooOutline} rewardsLayer={rewards?.default}/>};
}

export const ChristmasEdition=lazy(()=>loadEdition('christmas',import('./christmasScene.js')));
export const ZooEdition=lazy(()=>loadEdition('zoo',import('./Zoo.jsx')));

export class EditionBoundary extends React.Component{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(this.state.failed)return <p role="alert">This habitat could not load. <button onClick={()=>location.reload()}>Reload</button></p>;
  return <Suspense fallback={<p role="status">Opening the habitat…</p>}>{this.props.children}</Suspense>;
 }
}
