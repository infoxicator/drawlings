import React, {useEffect, useState} from 'react';
import {Camera, Maximize, Minimize, Pause, Play, Volume2, VolumeX} from 'lucide-react';
import {stageIsFullscreen, toggleStageFullscreen} from './stageFullscreen.js';

export default function StageControls({stage, label, paused, onPause, feed, onCapture, audio, notify}) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    function sync() { setExpanded(stageIsFullscreen(stage.current)); }
    function onKey(event) {
      if (event.key === 'Escape' && stage.current?.classList.contains('stage-expanded') && !stage.current.querySelector('.patrol')) {
        void toggleStageFullscreen(stage.current);
      }
    }
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', onKey);
    };
  }, [stage]);

  async function fullscreen() {
    try { await toggleStageFullscreen(stage.current); }
    catch { notify('Full screen is unavailable.'); }
  }

  const audioLabel = audio?.enabled ? audio?.muteLabel : audio?.playLabel;
  const fullscreenLabel = expanded ? 'Exit full screen' : 'Full screen';
  return <>
    <div className="stage-top"><div className="stage-top-actions">
      <button className="glass-icon" aria-label={`${expanded ? 'Exit' : 'Enter'} full-screen ${label}`} title={fullscreenLabel} onClick={fullscreen}>
        {expanded ? <Minimize size={17}/> : <Maximize size={17}/>}
      </button>
    </div></div>
    <div className="stage-bottom">
      <div className="ocean-controls">
        <button aria-label={`${paused ? 'Play' : 'Pause'} ${label}`} title={paused ? 'Play' : 'Pause'} onClick={onPause}>
          {paused ? <Play size={16}/> : <Pause size={16}/>}
        </button>
        <i aria-hidden="true"/>
        <button aria-label={feed.label} disabled={feed.disabled} onClick={feed.onClick}>
          <feed.Icon size={16}/><span>{feed.text ?? feed.label}</span>
        </button>
      </div>
      <div className="stage-utilities">
        <button className="glass-icon" aria-label={`Save ${label} picture`} title="Save picture" onClick={onCapture}><Camera size={17}/></button>
        {audio && <button className="glass-icon" aria-label={audioLabel} title={audioLabel} aria-pressed={audio.enabled} onClick={audio.onToggle}>
          {audio.enabled ? <Volume2 size={18}/> : <VolumeX size={18}/>}
        </button>}
      </div>
    </div>
  </>;
}
