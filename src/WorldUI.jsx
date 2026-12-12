import React from 'react';
import {ArrowRight, Compass, Download, FolderOpen, HelpCircle, Home, Palette, PawPrint, PencilLine, Plus, Printer, Snowflake, Sparkles, Upload, Waves, X} from 'lucide-react';
import FishArt, {printTemplate} from './Art.jsx';

export const WORLDS = {
  aquarium: {
    label: 'Aquarium',
    Icon: Waves,
    createLabel: 'Bring a fish to life',
    patrol: 'Board the submarine to feed fish and collect shells.',
    arrival: 'Name your fish, then release it into the aquarium.',
    assetPack: 'little-ocean-colouring-pack.pdf',
  },
  zoo: {
    label: 'Zoo',
    Icon: PawPrint,
    createLabel: 'Bring an animal to life',
    patrol: 'Tap an animal to say hello, or take the safari jeep out to feed it.',
    arrival: 'Name your animal, then let it roam the meadow.',
  },
  christmas: {
    label: 'Christmas',
    Icon: Snowflake,
    createLabel: 'Bring a friend to life',
    patrol: 'Tap a friend to say hello, or fly the sleigh to deliver candy canes.',
    arrival: 'Name your friend, then add it to the snowy village.',
    assetPack: 'little-north-pole-colouring-pack.pdf',
    pngPack: 'little-north-pole-png-pack.zip',
  },
  room: {label: 'My Room', Icon: Home},
};

const views = [
  ['scene', Compass, 'Explore'],
  ['templates', Palette, 'Colouring sheets'],
  ['collection', FolderOpen, 'Collection'],
];

export function Brand() {
  return <span className="logo">
    <span className="logo-mark" aria-hidden="true"><PencilLine size={21}/><Sparkles size={12}/></span>
    Drawlings
  </span>;
}

export function WorldToolbar({world, view, onView, onCreate, createDisabled, onGuide, children}) {
  const {label, createLabel} = WORLDS[world];
  return <div className="world-toolbar">
    <nav className="world-nav" aria-label={`${label} views`}>
      {views.map(([key, Icon, text]) => <button key={key} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => onView(key)}>
        <Icon size={16} aria-hidden="true"/>{text}
      </button>)}
    </nav>
    <div className="world-actions">
      {children}
      <button className="icon-button world-help" aria-label={`${label} guide`} title={`${label} guide`} onClick={onGuide}><HelpCircle size={20}/></button>
      {onCreate && <button className="primary world-create" disabled={createDisabled} onClick={onCreate}><Plus size={18}/>{createLabel}</button>}
    </div>
  </div>;
}

export function WorldGuide({world, shared, viewer, onClose, onSheets}) {
  const {label, patrol, arrival} = WORLDS[world];
  return <div className="modal-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="guide-modal" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <button className="close-button" aria-label="Close guide" onClick={onClose}><X size={21}/></button>
      <h2 id="guide-title">{label} guide</h2>
      <div className="guide-step"><span className="step-icon peach"><Palette size={22}/></span><div>
        <h3>Colour a sheet</h3><p>Print a sheet and keep the four corner markers clear, or draw on screen.</p>
      </div></div>
      <div className="guide-step"><span className="step-icon mint"><Upload size={22}/></span><div>
        <h3>Bring it to life</h3><p>{viewer ? 'To add a fish, open sharing and choose Use my local aquarium.' : `Upload a well-lit photo of the whole sheet. ${arrival}`}</p>
      </div></div>
      <div className="guide-step"><span className="step-icon lavender"><Compass size={22}/></span><div>
        <h3>Explore</h3><p>{patrol}</p>
      </div></div>
      <p className="guide-privacy">{viewer ? 'You’re viewing a shared aquarium.' : shared ? 'Aquarium creations also sync online while sharing is on.' : 'Drawings are saved in this browser.'}</p>
      <button className="primary dark" onClick={onSheets}>Find a colouring sheet <ArrowRight size={17}/></button>
    </section>
  </div>;
}

export function ColouringSheets({world, types, onCreate, notify}) {
  const {assetPack, pngPack} = WORLDS[world];
  return <section aria-label="Colouring sheets">
    {assetPack && <div className="sheet-downloads">
      <a className="outline-button" href={`/templates/${assetPack}`} download><Download size={16}/> All sheets (PDF)</a>
      {pngPack && <a className="outline-button" href={`/templates/${pngPack}`} download><Download size={16}/> All PNGs (ZIP)</a>}
    </div>}
    <div className="template-grid">
      {types.map(([key, type], index) => <article className={`template-card tone-${index % 6}`} key={key}>
        <div className="template-art" aria-hidden="true"><FishArt fish={{type: key}} plain/></div>
        <div className="template-info">
          <h2>{type.label}</h2>
          <div className="template-buttons">
            <button className="primary dark" onClick={() => { try { printTemplate(key); } catch (error) { notify(error.message); } }}><Printer size={15}/> Print sheet</button>
            <a className="outline-button" href={`/templates/${key}.svg`} aria-label={`Download ${type.label} SVG`} download={`drawlings-${key}.svg`}>SVG</a>
            {world !== 'zoo' && <a className="outline-button" href={`/templates/${key}.png`} aria-label={`Download ${type.label} PNG`} download={`drawlings-${key}.png`}>PNG</a>}
          </div>
          {onCreate && <button className="text-button upload-template" onClick={event => onCreate(event, key)}><Upload size={15}/> Add a drawing</button>}
        </div>
      </article>)}
    </div>
  </section>;
}
