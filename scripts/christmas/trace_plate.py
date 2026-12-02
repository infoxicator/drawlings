"""Extract the actual Chrome trace spans for a compact, local timeline view."""
import gzip
import json
from pathlib import Path

root=Path(__file__).resolve().parents[2]/'output/verification/christmas/round-six'
width=1180
parts=['''<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;padding:26px;background:#f4f6f5;color:#1f3438;font:16px system-ui}
h1{font-size:25px;margin:0 0 4px}p{margin:0 0 18px;font-size:15px}h2{margin:18px 0 6px;font-size:18px}
svg{background:white;border:1px solid #dce3e3;display:block}svg text{font:13px system-ui;fill:#334b50}
</style><h1>First three seconds of sleigh flight</h1>
<p>Chrome GPU-process and renderer events · 1080p SwiftShader · 4× CPU throttle · same departure route</p>''']
for name,label in [('flight-before','Original flight'),('flight-after','Revised flight')]:
    run=json.loads((root/(name+'.json')).read_text())
    with gzip.open(root/(name+'.trace.json.gz')) as f:
        events=json.load(f)['traceEvents']
    input_time=next(e['ts'] for e in events if e['name']=='pilot-forward')
    samples=[f for f in run['frames'] if run['input']<=f['start']<run['input']+10000]
    ordered=sorted(f['ms'] for f in samples)
    parts.append(f'<h2>{label} · max {ordered[-1]:.1f} ms · p99 {ordered[(len(ordered)*99+99)//100-1]:.1f} ms over 10 s</h2>')
    parts.append('<svg viewBox="0 0 1180 158" width="1180" height="158">')
    start=135;scale=(width-start-24)/3000
    def rect(t,ms,row,color):
        left=max(0,t);right=min(3000,t+ms)
        if right<=left:return
        parts.append(f'<rect x="{start+left*scale:.2f}" y="{34+row*29}" width="{max(.55,(right-left)*scale):.2f}" height="17" fill="{color}"/>')
    for tick in range(0,3001,500):
        x=start+tick*scale;parts.append(f'<line x1="{x}" y1="22" x2="{x}" y2="147" stroke="#e0e8e8"/><text x="{x}" y="17" text-anchor="middle">{tick/1000:g}s</text>')
    for idx,text in enumerate(['Frame intervals','WebGL queue','Raster worker','Renderer JS']):
        parts.append(f'<text x="12" y="{47+idx*29}">{text}</text>')
    for f in run['frames']:
        ms=f['ms'];rect(f['start']-run['input'],ms-.9,0,'#c3483e' if ms>32 else '#55a38a')
    tracks={'WebGL':(1,'#5b7fa3'),'RasterDecoderImpl::DoEndRasterCHROMIUM':(2,'#bc845a'),'FireAnimationFrame':(3,'#8d79a6')}
    for e in events:
        if e.get('ph')!='X' or e['name'] not in tracks:continue
        row,color=tracks[e['name']]
        rect((e['ts']-input_time)/1000,e.get('dur',0)/1000,row,color)
    parts.append('</svg>')
parts.append('<p>Red intervals exceed 32 ms. The first interval is clipped at input. GPU rows show wall time inside recorded command scopes, including driver waits. The raw .trace.json.gz files retain all threads.</p>')
(root/'flight-timeline.html').write_text(''.join(parts))
