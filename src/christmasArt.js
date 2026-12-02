const toPaper = ([x, y]) => [500 + (x * 1000) / 3.3, 320 - (y * 1000) / 3.3];
const fmtPoints = shape => shape.map(p => toPaper(p).map(v => v.toFixed(2)).join(',')).join(' ');

function renderLine(d, stroke) {
  const tag = d.closed ? 'polygon' : 'polyline';
  const w = Math.max(1.5, (d.width * 1000) / 3.3).toFixed(2);
  return `<${tag} points="${fmtPoints(d.points)}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function christmasOutlineSVG(id, def, {coloured = false} = {}) {
  const stroke = coloured ? '#30494b' : '#344e56';

  // Identify parts that act as clip containers for flush surface overlays
  const clipParents = new Set(def.parts.filter(p => p.clipTo).map(p => p.clipTo));
  const clipDefs = [];
  const partMap = new Map(def.parts.map(p => [p.name, p]));
  for (const parentName of clipParents) {
    const parent = partMap.get(parentName);
    if (parent) {
      clipDefs.push(`<clipPath id="clip-${id}-${parentName}"><polygon points="${fmtPoints(parent.points)}"/></clipPath>`);
    }
  }

  // Track the last clipped child index for each parent so we can re-stroke the parent's
  // crisp single outer contour right after its clipped overlays (zero double lines!).
  const lastClippedChildIndex = new Map();
  def.parts.forEach((p, idx) => {
    if (p.clipTo) lastClippedChildIndex.set(p.clipTo, idx);
  });

  // Group detail lines that belong right after a specific part (so higher layers overlap them cleanly!)
  const linesAfter = new Map();
  const topLines = [];
  for (const d of def.details) {
    if (d.afterPart) {
      if (!linesAfter.has(d.afterPart)) linesAfter.set(d.afterPart, []);
      linesAfter.get(d.afterPart).push(d);
    } else {
      topLines.push(d);
    }
  }

  const elements = [];
  if (clipDefs.length) elements.push(`<defs>${clipDefs.join('')}</defs>`);

  def.parts.forEach((p, idx) => {
    const fill = coloured
      ? (def.palette[p.color] || '#ffffff')
      : (p.color === 'ink' ? stroke : '#ffffff');
    const poly = `<polygon data-part="${p.name}" points="${fmtPoints(p.points)}" fill="${fill}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/>`;

    if (p.clipTo) {
      elements.push(`<g clip-path="url(#clip-${id}-${p.clipTo})">${poly}</g>`);
    } else {
      elements.push(poly);
    }

    // Re-stroke parent outer boundary once cleanly after its clipped overlays so shared
    // edges never show double lines or gaps.
    for (const [parentName, lastIdx] of lastClippedChildIndex.entries()) {
      if (lastIdx === idx) {
        const parent = partMap.get(parentName);
        if (parent) {
          elements.push(`<polygon points="${fmtPoints(parent.points)}" fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/>`);
        }
      }
    }

    // Render any detail lines bound to this layer (e.g., ScarfTail stripes drawn behind ScarfKnot)
    if (linesAfter.has(p.name)) {
      for (const d of linesAfter.get(p.name)) {
        elements.push(renderLine(d, stroke));
      }
    }
  });

  for (const d of topLines) elements.push(renderLine(d, stroke));

  for (const e of def.eyes) {
    const [x, y] = toPaper([e.x, e.y]);
    const rx = ((e.rx * 1000) / 3.3).toFixed(2);
    const ry = ((e.ry * 1000) / 3.3).toFixed(2);
    elements.push(`<ellipse cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" rx="${rx}" ry="${ry}" fill="${stroke}"/>`);
  }

  return elements.join('');
}
