import React from 'react';
import {Camera, Palette, PenLine, Upload} from 'lucide-react';

export default function DrawingSource({processing, onUpload, onDraw, onCamera, onSheets}) {
  return <>
    <div className="source-grid">
      <button className="source-card" disabled={processing} onClick={onUpload}>
        <span className="source-icon mint"><Upload size={24}/></span>
        <span className="source-action">{processing ? 'Reading drawing…' : 'Upload a drawing'}</span>
      </button>
      <button className="source-card" disabled={processing} onClick={onDraw}>
        <span className="source-icon peach"><PenLine size={24}/></span>
        <span className="source-action">Draw on screen</span>
      </button>
    </div>
    <div className="upload-extras">
      <button className="text-button" disabled={processing} onClick={onCamera}><Camera size={16}/> Take a photo</button>
      <button className="text-button" disabled={processing} onClick={onSheets}><Palette size={16}/> Browse colouring sheets</button>
    </div>
    <p className="paper-tip">Keep the sheet flat and all four corner markers visible in your photo.</p>
  </>;
}
