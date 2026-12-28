import StageRecovery from './StageRecovery.jsx';
import {startStage} from './stageFallback.js';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';

export default function HabitatCanvas(props){return <StageRecovery Scene={Habitat} {...props}/>;}
function Habitat({onRefused,onGraphicsLost,createScene,habitatLabel="the zoo",world="zoo",fish,animal,preview=false,habitatPortrait=false,paused=false,suspended=false,feedSignal=0,controlRef,onReady,onPreparation,onTap,arrivalId,onArrivalStarted}){
 const list=fish||animal,host=useRef(),engine=useRef(),callbacks=useRef(),[error,setError]=useState(''),[ready,setReady]=useState(false),[recovering,setRecovering]=useState(false);callbacks.current={onReady,onPreparation,onTap,onArrivalStarted};
 // OrbitControls disconnects from canvas.getRootNode(). Dispose while the
 // canvas is still attached to the document that received its key listener.
 useLayoutEffect(()=>{try{engine.current=startStage(createScene,host.current,{preview,onRefused,onGraphicsLost,habitatPortrait,onContextChange:setRecovering,onPreparation:v=>callbacks.current.onPreparation?.(v),onReady:()=>{setReady(true);callbacks.current.onReady?.();},onTap:()=>callbacks.current.onTap?.(),onArrivalStarted:id=>callbacks.current.onArrivalStarted?.(id),onError:e=>{console.error(e);setError(`Could not load ${habitatLabel}. Please refresh and try again.`);}},world);if(controlRef)controlRef.current=engine.current;}catch(e){setError('Your browser could not start 3D. Please enable WebGL.');}return()=>{engine.current?.dispose();if(controlRef?.current===engine.current)controlRef.current=null;engine.current=null;};},[createScene,preview,habitatPortrait,world]);
 useEffect(()=>{engine.current?.setFish(list,{arrivalId});},[list,arrivalId,preview,habitatPortrait]);useEffect(()=>engine.current?.setPaused(paused),[paused,preview,habitatPortrait]);useEffect(()=>engine.current?.setSuspended(suspended),[suspended,preview,habitatPortrait]);useEffect(()=>{if(feedSignal)engine.current?.feed();},[feedSignal,preview,habitatPortrait]);
 return <div ref={host} className={`ocean-canvas ${preview?'fish-preview':''}`} data-ready={ready} data-animal-count={list.length}>{recovering&&<div className="ocean-loading" role="status">Restoring the 3D view…</div>}{!ready&&!error&&!recovering&&<div className="ocean-loading">Waking up {habitatLabel}…</div>}{error&&<div className="ocean-loading error" role="alert">{error}</div>}</div>;
}
