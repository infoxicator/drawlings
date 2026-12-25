const FOCUSABLE='button:not(:disabled),input:not(:disabled),a[href],[tabindex="0"]:not(canvas)';

export function padScope(){
 return [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1)??document.querySelector('.patrol-dock')??document.body;
}

// Pick the nearest box in a direction, favouring boxes in the same row or column.
export function nearestBox(from,boxes,direction){
 const across=direction==='left'||direction==='right',sign=direction==='right'||direction==='down'?1:-1;
 const near=across?'left':'top',far=across?'right':'bottom',sideNear=across?'top':'left',sideFar=across?'bottom':'right';
 const middle=(box,a,b)=>(box[a]+box[b])/2;
 let best=-1,bestScore=Infinity;
 boxes.forEach((box,i)=>{
  if((middle(box,near,far)-middle(from,near,far))*sign<=2)return;
  const gap=Math.max(0,sign>0?box[near]-from[far]:from[near]-box[far]);
  // Overlapping boxes on this axis are neighbours on the other one.
  const overlap=Math.min(box[far],from[far])-Math.max(box[near],from[near]);
  if(overlap>.5*Math.min(box[far]-box[near],from[far]-from[near]))return;
  const aside=Math.max(0,box[sideNear]-from[sideFar],from[sideNear]-box[sideFar]);
  const drift=Math.abs(middle(box,sideNear,sideFar)-middle(from,sideNear,sideFar));
  // Left and right stay in the row whenever it has anything left to offer.
  const score=gap+aside*2.5+drift*.15+(across&&aside?10000:0);
  if(score<bestScore){best=i;bestScore=score;}
 });
 return best;
}

function candidates(scope){
 return [...scope.querySelectorAll(FOCUSABLE)].filter(element=>element.tabIndex>=0&&!element.closest('[inert]')&&
  element.getClientRects().length&&getComputedStyle(element).visibility!=='hidden');
}
function current(scope){
 const element=document.activeElement;
 return element&&element!==document.body&&scope.contains(element)&&element.matches(FOCUSABLE)&&!element.closest('[inert]')?element:null;
}
function focus(element){
 element.focus({preventScroll:true});
 element.scrollIntoView({block:'nearest',inline:'nearest'});
}
function focusFirst(scope){
 const first=scope.querySelector('.next-patrol')??scope.querySelector('.dive-launch:not(:disabled)')??candidates(scope)[0];
 if(first)focus(first);
}

export function movePadFocus(scope,direction){
 const element=current(scope);
 if(!element){focusFirst(scope);return;}
 if(!direction){focus(element);return;}
 if(element.type==='range'&&(direction==='left'||direction==='right')){
  const before=element.value;
  if(direction==='right')element.stepUp(3);else element.stepDown(3);
  if(element.value!==before)element.dispatchEvent(new Event('input',{bubbles:true}));
  return;
 }
 const others=candidates(scope).filter(item=>item!==element);
 const next=others[nearestBox(element.getBoundingClientRect(),others.map(item=>item.getBoundingClientRect()),direction)];
 if(next)focus(next);
 else if(direction==='up'||direction==='down')scrollPadScope(scope,direction==='down'?140:-140);
}

// The first press after touch or mouse only shows where the highlight is.
export function pressPadFocus(scope,woke){
 const element=current(scope);
 if(!element){focusFirst(scope);return;}
 if(woke){focus(element);return;}
 if(element.matches('button,a,input'))element.click();
 else element.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
}

export function scrollPadScope(scope,distance){
 for(let element=scope;element&&element!==document.body;element=element.parentElement){
  if(element.scrollHeight>element.clientHeight+1&&/auto|scroll/.test(getComputedStyle(element).overflowY)){element.scrollTop+=distance;return;}
 }
 if(scope===document.body)window.scrollBy(0,distance);
}
