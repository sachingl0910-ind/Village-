// Minimap and full-screen village map.
window.VM = window.VM || {};

VM.createMap = (player) => {
  const W = VM.World;
  const B = W.bounds;
  const BW = B.right - B.left;
  const BH = B.bottom - B.top;
  const mini = document.getElementById('minimap');
  const big = document.getElementById('bigmap');
  const screen = document.getElementById('map-screen');
  const openButton = document.getElementById('minimap-button');

  for (const d of W.destinations) {
    const item = document.createElement('li');
    const badge = document.createElement('b');
    badge.textContent = d.id;
    badge.style.background = d.roof;
    item.append(badge, d.name);
    document.getElementById('legend').append(item);
  }

  // Sizes a canvas and returns a context that draws in world coordinates.
  function prepare(canvas, width) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const height = (width * BH) / BW;
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const c = canvas.getContext('2d');
    const scale = w / BW;
    c.setTransform(scale, 0, 0, scale, -B.left * scale, -B.top * scale);
    return c;
  }

  function paint(c, width, detailed, routes, showPin) {
    const { ellipse, rect, stroke, drawMarker } = VM.Renderer;
    const unit = BW / width; // world units in one screen pixel
    rect(c, B.left, B.top, BW, BH, '#8cc665');
    rect(c, W.field.x, W.field.y, W.field.w, W.field.h, '#b08258');
    ellipse(c, W.pond.x, W.pond.y, W.pond.rx, W.pond.ry, '#54abcc');
    ellipse(c, W.square.x, W.square.y, W.square.r, W.square.r, '#cfc6b6');
    for (const p of W.paths) stroke(c, p.points, Math.max(p.width * 0.7, 1.5 * unit), '#f0dfb0');
    for (const r of W.roads) stroke(c, r.points, r.width * 0.8, '#e3c583');
    for (const h of W.houses) rect(c, h.x + 10, h.y + h.h * 0.3, h.w - 20, h.h * 0.7, h.roof, 16);

    if (detailed) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#4a2f1b';
      c.font = 'bold ' + 11 * unit + 'px "Trebuchet MS", sans-serif';
      // Each road name sits on a clear stretch of its road.
      for (const [name, x, y, turned] of W.labels) {
        c.save();
        c.translate(x, y);
        if (turned) c.rotate(-Math.PI / 2);
        c.fillText(name, 0, 0);
        c.restore();
      }
    }

    // Later routes are drawn thinner, so shared stretches still show every colour.
    routes.forEach((r, i) => stroke(c, r.points, (detailed ? 9 - i * 3 : 3) * unit, r.color));
    for (const g of W.gates) {
      const b = W.gateBox(g);
      const thick = (detailed ? 6 : 3) * unit;
      rect(c, g.vertical ? b.left : g.x - thick / 2, g.vertical ? g.y - thick / 2 : b.top,
        g.vertical ? b.right - b.left : thick, g.vertical ? thick : b.bottom - b.top, g.closed ? '#c92a1e' : '#2e9e45');
    }
    for (const m of W.movers) {
      c.save();
      c.setLineDash([4 * unit, 3 * unit]);
      if (m.type === 'spout') ellipse(c, m.from[0], m.from[1], 5 * unit, 5 * unit, '#2f7fd0');
      else stroke(c, [m.from, m.to], (detailed ? 4 : 2) * unit, '#c92a1e');
      c.restore();
    }
    for (const h of W.hazards) {
      const s = (detailed ? 9 : 4) * unit;
      VM.Renderer.polygon(c, [[h.x, h.y - s], [h.x - s, h.y + s * 0.8], [h.x + s, h.y + s * 0.8]], '#d6231b');
      if (detailed) rect(c, h.x - unit, h.y - s * 0.4, 2 * unit, s * 0.8, '#ffffff');
    }

    const radius = (detailed ? 11 : 6) * unit;
    for (const d of W.destinations) if (showPin(d.id)) drawMarker(c, d.x + d.w / 2, d.y + d.h * 0.55, d.id, d.roof, radius);

    // "You are here".
    ellipse(c, player.x, player.y, 7 * unit, 7 * unit, '#ffffff');
    ellipse(c, player.x, player.y, 5 * unit, 5 * unit, '#e5231b');
  }

  let openListener = () => {};

  function toggle(open = screen.hidden) {
    if (open && (!document.getElementById('end-screen').hidden || !document.getElementById('menu').hidden)) return;
    const opening = open && screen.hidden;
    screen.hidden = !open;
    if (opening) openListener();
    openButton.blur();
  }

  openButton.addEventListener('click', () => toggle(true));
  document.getElementById('map-close').addEventListener('click', () => toggle(false));
  screen.addEventListener('click', (e) => { if (e.target === screen) toggle(false); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'KeyM' || e.code === 'KeyP') toggle();
    if (e.code === 'Escape') toggle(false);
  });

  function draw(routes = [], showPin = () => true) {
    const miniWidth = mini.clientWidth;
    paint(prepare(mini, miniWidth), miniWidth, false, routes, showPin);
    if (screen.hidden) return;
    // Leave room for the legend beside (landscape) or below (portrait) the map.
    const landscape = window.innerWidth > window.innerHeight;
    const width = Math.max(240, Math.min(
      window.innerWidth - (landscape ? 280 : 56),
      ((window.innerHeight - (landscape ? 56 : 260)) * BW) / BH,
    ));
    big.style.width = width + 'px';
    big.style.height = (width * BH) / BW + 'px';
    paint(prepare(big, width), width, true, routes, showPin);
  }

  return { draw, toggle, isOpen: () => !screen.hidden, onOpen: (listener) => { openListener = listener; } };
};
