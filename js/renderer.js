// All village drawing. The ground is painted once; standing objects are drawn each frame.
window.VM = window.VM || {};

VM.Renderer = (() => {
  const W = VM.World;
  const TAU = Math.PI * 2;

  function ellipse(c, x, y, rx, ry, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.fill();
  }

  function rect(c, x, y, w, h, fill, radius = 0) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect ? c.roundRect(x, y, w, h, radius) : c.rect(x, y, w, h);
    c.fill();
  }

  function polygon(c, points, fill) {
    c.fillStyle = fill;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  }

  function stroke(c, points, width, color) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }

  const shadow = (c, x, y, rx, ry) => ellipse(c, x, y, rx, ry, 'rgba(30, 50, 20, 0.22)');

  // ---------- Ground (pre-rendered to an off-screen canvas) ----------

  function buildGround() {
    const ground = document.createElement('canvas');
    ground.width = W.width;
    ground.height = W.height;
    const c = ground.getContext('2d');
    const random = W.makeRandom(42);

    rect(c, 0, 0, W.width, W.height, '#7cbb55');
    for (let i = 0; i < 900; i++) {
      const color = random() < 0.5 ? 'rgba(150, 205, 95, 0.28)' : 'rgba(75, 140, 55, 0.18)';
      ellipse(c, random() * W.width, random() * W.height, 20 + random() * 60, 12 + random() * 34, color);
    }
    for (const t of W.tufts) {
      stroke(c, [[t.x - 4, t.y - 6], [t.x, t.y], [t.x + 1, t.y - 9]], 2, '#589840');
      stroke(c, [[t.x, t.y], [t.x + 5, t.y - 5]], 2, '#589840');
    }

    drawField(c);

    // Draw all borders first, then all surfaces, so junctions merge cleanly.
    for (const p of W.paths) stroke(c, p.points, p.width + 8, '#a98a58');
    for (const r of W.roads) stroke(c, r.points, r.width + 14, '#9c7b4d');
    ellipse(c, W.square.x, W.square.y, W.square.r + 10, W.square.r + 10, '#8d8478');
    for (const p of W.paths) stroke(c, p.points, p.width, '#dcc48e');
    for (const r of W.roads) stroke(c, r.points, r.width, '#d3b579');

    // Pebbles along the roads and paths.
    for (const route of [...W.roads, ...W.paths]) {
      for (let i = 1; i < route.points.length; i++) {
        const [ax, ay] = route.points[i - 1];
        const [bx, by] = route.points[i];
        const length = Math.hypot(bx - ax, by - ay);
        for (let d = 0; d < length; d += 9) {
          const off = (random() - 0.5) * (route.width - 10);
          const x = ax + ((bx - ax) * d) / length + (ay === by ? 0 : off);
          const y = ay + ((by - ay) * d) / length + (ay === by ? off : 0);
          ellipse(c, x, y, 1.5 + random() * 3, 1 + random() * 2, random() < 0.5 ? '#b99a63' : '#ead7a8');
        }
      }
    }

    drawCobbles(c, random);
    drawPond(c);

    for (const f of W.flowers) {
      ellipse(c, f.x, f.y + 3, 3, 2, '#3f7f35');
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        ellipse(c, f.x + Math.cos(a) * 3.5, f.y + Math.sin(a) * 3.5, 2.8, 2.8, f.color);
      }
      ellipse(c, f.x, f.y, 2, 2, '#f2a821');
    }
    return ground;
  }

  function drawField(c) {
    const f = W.field;
    rect(c, f.x, f.y, f.w, f.h, '#9a6b42', 10);
    for (let y = f.y + 28; y < f.y + f.h - 8; y += 38) {
      rect(c, f.x + 12, y, f.w - 24, 14, '#7c5232', 7);
      for (let x = f.x + 28; x < f.x + f.w - 20; x += 30) {
        ellipse(c, x - 4, y + 2, 7, 4, '#5aa63e');
        ellipse(c, x + 4, y, 6, 5, '#77c251');
      }
    }
  }

  function drawCobbles(c, random) {
    const { x: cx, y: cy, r } = W.square;
    ellipse(c, cx, cy, r, r, '#bdb3a3');
    const tones = ['#cfc6b6', '#b0a696', '#c4baa9', '#d8cfbf'];
    for (let ring = 14; ring < r - 6; ring += 19) {
      const count = Math.floor((TAU * ring) / 24);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + ring;
        ellipse(c, cx + Math.cos(a) * ring, cy + Math.sin(a) * ring, 10, 8, tones[(random() * tones.length) | 0]);
      }
    }
  }

  function drawPond(c) {
    const p = W.pond;
    ellipse(c, p.x, p.y, p.rx + 18, p.ry + 16, '#c9b27c');
    ellipse(c, p.x, p.y, p.rx, p.ry, '#3f93b8');
    ellipse(c, p.x - 10, p.y - 8, p.rx * 0.78, p.ry * 0.7, '#54abcc');
    for (const [dx, dy] of [[-90, 30], [60, -40], [95, 35], [-30, -55]]) {
      ellipse(c, p.x + dx, p.y + dy, 17, 10, '#4f9b48');
      ellipse(c, p.x + dx + 4, p.y + dy - 3, 5, 4, '#ffb3c9');
    }
    for (let a = 0.3; a < TAU; a += 0.55) {
      ellipse(c, p.x + Math.cos(a) * (p.rx + 9), p.y + Math.sin(a) * (p.ry + 8), 9, 6, '#948d80');
    }
  }

  // ---------- Standing objects ----------

  function drawHouse(c, h, time) {
    const { x, y, w, wall, roof, sign } = h;
    const base = y + h.h;
    const eave = y + h.h * 0.48;
    const mid = x + w / 2;

    shadow(c, mid + 14, base, w * 0.6, 20);

    // Chimney and smoke.
    rect(c, x + w * 0.72, y + 6, 24, 52, '#8c6a5a');
    rect(c, x + w * 0.72 - 3, y + 2, 30, 9, '#6f5246', 2);
    for (let i = 0; i < 3; i++) {
      const t = (time * 0.35 + i / 3 + x * 0.01) % 1;
      ellipse(c, x + w * 0.72 + 12 + t * 24, y - t * 55, 6 + t * 10, 6 + t * 9, `rgba(245, 245, 245, ${0.55 * (1 - t)})`);
    }

    // Walls and timber frame.
    rect(c, x + 10, eave, w - 20, base - eave, wall);
    rect(c, x + 10, base - 9, w - 20, 9, '#8d8478');
    rect(c, x + 10, eave, 7, base - eave - 9, '#7a5236');
    rect(c, x + w - 17, eave, 7, base - eave - 9, '#7a5236');

    // Roof with shingle rows.
    const roofShape = [[x - 8, eave + 8], [x + 30, y + 14], [x + w - 30, y + 14], [x + w + 8, eave + 8]];
    polygon(c, roofShape, roof);
    c.save();
    c.clip();
    for (let row = y + 30; row < eave + 8; row += 15) {
      stroke(c, [[x - 10, row], [x + w + 10, row]], 2, 'rgba(0, 0, 0, 0.18)');
      for (let col = x - 8 + ((row - y) % 2 ? 10 : 0); col < x + w + 10; col += 22) {
        stroke(c, [[col, row], [col, row + 14]], 2, 'rgba(0, 0, 0, 0.12)');
      }
    }
    c.restore();
    stroke(c, [[x + 30, y + 14], [x + w - 30, y + 14]], 9, '#5c3a2a');
    stroke(c, [[x - 6, eave + 8], [x + w + 6, eave + 8]], 6, '#5c3a2a');

    // Door.
    const doorH = (base - eave) * 0.72;
    rect(c, mid - 21, base - doorH, 42, doorH, '#8a5a32', [18, 18, 0, 0]);
    stroke(c, [[mid, base - doorH + 4], [mid, base - 3]], 2, '#6b4224');
    ellipse(c, mid + 12, base - doorH * 0.42, 3.5, 3.5, '#f2c14e');
    rect(c, mid - 28, base - 2, 56, 9, '#b7ad9d', 3);

    // Windows with flower boxes.
    for (const wx of [x + 30, x + w - 66]) {
      const wy = eave + 24;
      rect(c, wx - 3, wy - 3, 42, 36, '#7a5236', 3);
      rect(c, wx, wy, 36, 30, '#9fd8ee');
      polygon(c, [[wx + 4, wy + 4], [wx + 15, wy + 4], [wx + 4, wy + 16]], 'rgba(255, 255, 255, 0.6)');
      stroke(c, [[wx + 18, wy], [wx + 18, wy + 30]], 2.5, '#7a5236');
      stroke(c, [[wx, wy + 15], [wx + 36, wy + 15]], 2.5, '#7a5236');
      rect(c, wx - 4, wy + 34, 44, 8, '#a5673c', 2);
      for (let i = 0; i < 5; i++) ellipse(c, wx + 2 + i * 8, wy + 33, 4, 4, i % 2 ? '#ffd84d' : '#e9546b');
    }

    if (sign) {
      c.font = 'bold 13px "Trebuchet MS", sans-serif';
      const boardWidth = c.measureText(sign).width + 18;
      rect(c, mid - boardWidth / 2, eave - 3, boardWidth, 21, '#fff1cc', 5);
      c.fillStyle = '#5c3a2a';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(sign, mid, eave + 8);
    }
  }

  // Landmarks that make the chapel and windmill recognisable from a distance.
  function drawLandmark(c, h, time) {
    const mid = h.x + h.w / 2;
    if (h.type === 'chapel') {
      rect(c, mid - 22, h.y - 24, 44, 66, h.wall);
      ellipse(c, mid, h.y + 6, 11, 11, '#f2c14e');
      polygon(c, [[mid - 29, h.y - 22], [mid, h.y - 70], [mid + 29, h.y - 22]], h.roof);
      stroke(c, [[mid, h.y - 90], [mid, h.y - 68]], 4, '#7a5236');
      stroke(c, [[mid - 8, h.y - 83], [mid + 8, h.y - 83]], 4, '#7a5236');
    } else if (h.type === 'mill') {
      const hub = h.y + 18;
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(mid, hub);
        c.rotate(time * 0.7 + (i * Math.PI) / 2);
        rect(c, 4, -3, 56, 6, '#7a5236');
        rect(c, 18, 3, 40, 14, '#fff8e6', 2);
        c.restore();
      }
      ellipse(c, mid, hub, 9, 9, '#5c3a2a');
    }
  }

  // Numbered pin over each delivery destination; the number matches the map.
  function drawMarker(c, x, y, id, color, radius) {
    polygon(c, [[x - radius * 0.6, y + radius * 0.6], [x + radius * 0.6, y + radius * 0.6], [x, y + radius * 1.6]], '#fff8e6');
    ellipse(c, x, y, radius + 3, radius + 3, '#fff8e6');
    ellipse(c, x, y, radius, radius, color);
    c.fillStyle = '#ffffff';
    c.font = 'bold ' + Math.round(radius * 1.15) + 'px "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(id, x, y + 1);
  }

  // Markers over the houses still waiting for a letter. The next stop is larger and ringed.
  function drawMarkers(c, time, isPending, nextId) {
    for (const h of W.destinations) {
      if (!isPending(h.id)) continue;
      const next = h.id === nextId;
      const radius = next ? 22 : 17;
      const x = h.x + h.w / 2 + (h.type ? h.w / 2 + 8 : 0); // keep clear of the spire and sails
      const y = h.y - (next ? 26 : 14) + Math.sin(time * (next ? 5 : 2.5) + h.id) * (next ? 7 : 4);
      if (next) {
        const pulse = (time * 1.2) % 1;
        ellipse(c, x, y, radius + 6 + pulse * 16, radius + 6 + pulse * 16, `rgba(255, 216, 77, ${0.7 * (1 - pulse)})`);
        ellipse(c, x, y, radius + 7, radius + 7, '#ffd84d');
      }
      drawMarker(c, x, y, h.id, h.roof, radius);
      // Small envelope: a letter is waiting here.
      rect(c, x + radius - 6, y - radius - 6, 22, 16, '#8a5a32', 3);
      rect(c, x + radius - 4, y - radius - 4, 18, 12, '#fff8e6', 2);
      stroke(c, [[x + radius - 3, y - radius - 3], [x + radius + 5, y - radius + 3], [x + radius + 13, y - radius - 3]], 1.5, '#d6483c');
    }
  }

  function drawTree(c, t, time) {
    const s = t.size;
    const sway = Math.sin(time * 1.3 + t.phase) * 1.8;
    shadow(c, t.x + 8, t.y, 36 * s, 13 * s);
    rect(c, t.x - 7 * s, t.y - 34 * s, 14 * s, 34 * s, '#7b5236', 4);
    if (t.kind === 'pine') {
      const colors = ['#2f6b42', '#397c4b', '#468d55'];
      for (let i = 0; i < 3; i++) {
        const y = t.y - (24 + i * 27) * s;
        const half = (38 - i * 8) * s;
        const lean = sway * (i + 1) * 0.4;
        polygon(c, [[t.x - half, y], [t.x + lean, y - 46 * s], [t.x + half, y]], colors[i]);
      }
    } else {
      const x = t.x + sway;
      ellipse(c, x - 20 * s, t.y - 46 * s, 26 * s, 24 * s, '#3f7f35');
      ellipse(c, x + 20 * s, t.y - 46 * s, 26 * s, 24 * s, '#3f7f35');
      ellipse(c, x, t.y - 62 * s, 34 * s, 31 * s, '#4e9a3f');
      ellipse(c, x - 8 * s, t.y - 72 * s, 19 * s, 15 * s, '#6db64f');
    }
  }

  function drawBush(c, b) {
    const s = b.size;
    shadow(c, b.x + 4, b.y, 24 * s, 8 * s);
    ellipse(c, b.x - 11 * s, b.y - 9 * s, 14 * s, 12 * s, '#458a39');
    ellipse(c, b.x + 11 * s, b.y - 9 * s, 14 * s, 12 * s, '#458a39');
    ellipse(c, b.x, b.y - 15 * s, 16 * s, 14 * s, '#5aa446');
    ellipse(c, b.x - 5 * s, b.y - 18 * s, 3, 3, '#e9546b');
    ellipse(c, b.x + 8 * s, b.y - 11 * s, 3, 3, '#e9546b');
  }

  function drawFountain(c, f, time) {
    const { x, y, r } = f;
    shadow(c, x + 8, y + 16, r + 10, r * 0.6);
    ellipse(c, x, y + 10, r, r * 0.62, '#8d8478');
    ellipse(c, x, y, r, r * 0.62, '#cfc6b6');
    ellipse(c, x, y, r - 9, r * 0.62 - 7, '#54abcc');
    rect(c, x - 8, y - 44, 16, 46, '#b0a696', 4);
    ellipse(c, x, y - 44, 20, 8, '#cfc6b6');
    for (let i = 0; i < 10; i++) {
      const t = (time * 0.9 + i / 10) % 1;
      const side = i % 2 ? 1 : -1;
      ellipse(c, x + side * (6 + t * 28), y - 50 - Math.sin(t * Math.PI) * 18 + t * 46, 3, 3, '#d5f4ff');
    }
  }

  function drawWell(c, w) {
    const { x, y } = w;
    shadow(c, x + 6, y, 40, 14);
    rect(c, x - 30, y - 30, 60, 28, '#a49c8e', 8);
    ellipse(c, x, y - 30, 30, 11, '#cfc6b6');
    ellipse(c, x, y - 30, 22, 7, '#274a5c');
    rect(c, x - 28, y - 70, 6, 42, '#7b5236');
    rect(c, x + 22, y - 70, 6, 42, '#7b5236');
    polygon(c, [[x - 42, y - 64], [x, y - 90], [x + 42, y - 64]], '#b4533c');
    stroke(c, [[x, y - 68], [x, y - 46]], 2, '#4a3322');
    rect(c, x - 7, y - 48, 14, 11, '#8a5a32', 2);
  }

  function drawLamp(c, l) {
    shadow(c, l.x + 3, l.y, 11, 4);
    rect(c, l.x - 3, l.y - 58, 6, 58, '#3d3a45', 2);
    ellipse(c, l.x, l.y - 64, 17, 17, 'rgba(255, 220, 120, 0.22)');
    rect(c, l.x - 8, l.y - 73, 16, 17, '#ffdc78', 3);
    polygon(c, [[l.x - 12, l.y - 72], [l.x, l.y - 83], [l.x + 12, l.y - 72]], '#3d3a45');
  }

  function drawBench(c, b) {
    shadow(c, b.x + 4, b.y + 2, 36, 8);
    for (const dx of [-26, 20]) rect(c, b.x + dx, b.y - 14, 6, 16, '#5c3a2a');
    rect(c, b.x - 32, b.y - 30, 64, 8, '#a5673c', 3);
    rect(c, b.x - 32, b.y - 16, 64, 9, '#bd7c49', 3);
  }

  function drawMailbox(c, m) {
    shadow(c, m.x + 3, m.y, 14, 5);
    rect(c, m.x - 3, m.y - 26, 6, 26, '#7b5236');
    rect(c, m.x - 13, m.y - 46, 26, 22, '#d6483c', [11, 11, 2, 2]);
    rect(c, m.x - 8, m.y - 37, 16, 3, '#5c1f1a');
    rect(c, m.x + 12, m.y - 52, 3, 16, '#7b5236');
    rect(c, m.x + 14, m.y - 52, 9, 7, '#ffd84d');
  }

  // The collection point: a tall red pillar box with a MAIL plate.
  function drawMailPoint(c, m) {
    shadow(c, m.x + 4, m.y, 24, 8);
    rect(c, m.x - 19, m.y - 6, 38, 8, '#5c1f1a', 3);
    rect(c, m.x - 15, m.y - 52, 30, 48, '#d6483c', [14, 14, 2, 2]);
    rect(c, m.x - 18, m.y - 44, 36, 6, '#a9342b', 3);
    rect(c, m.x - 9, m.y - 33, 18, 4, '#3a1210', 2);
    rect(c, m.x - 12, m.y - 24, 24, 12, '#fff1cc', 2);
    c.fillStyle = '#5c3a2a';
    c.font = 'bold 8px "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('MAIL', m.x, m.y - 17.5);
  }

  function drawVillager(c, v, time) {
    const { x, y } = v;
    const cheering = v.cheer > 0;
    const hop = cheering ? Math.abs(Math.sin(v.cheer * 9)) * 12 : 0;
    const bob = Math.sin(time * 2 + v.id) * 1.2 - hop;
    shadow(c, x, y, 13, 5);
    for (const dx of [-5, 5]) {
      stroke(c, [[x + dx, y - 16 - hop], [x + dx, y - 4 - hop]], 6, '#4f4660');
      ellipse(c, x + dx, y - 3 - hop, 5, 3.5, '#4a2f1b');
    }
    for (const dx of [-1, 1]) stroke(c, [[x + dx * 9, y - 30 + bob], [x + dx * (cheering ? 18 : 13), y + (cheering ? -48 : -19) + bob]], 5, v.shirt);
    rect(c, x - 10, y - 36 + bob, 20, 23, v.shirt, 7);
    ellipse(c, x, y - 45 + bob, 11, 11, '#f2c49b');
    ellipse(c, x, y - 53 + bob, 11, 5, v.hair);
    for (const dx of [-9, 9]) ellipse(c, x + dx, y - 46 + bob, 3.5, 7, v.hair);
    const blink = (time + v.id * 0.7) % 4 < 0.13;
    for (const dx of [-4, 4]) ellipse(c, x + dx, y - 45 + bob, 1.6, blink ? 0.5 : 2.1, '#33241c');
    stroke(c, [[x - 3, y - 40 + bob], [x, y - 39 + bob], [x + 3, y - 40 + bob]], 1.4, '#a0583f');
    if (v.hat) {
      ellipse(c, x, y - 54 + bob, 13, 4, v.hat);
      ellipse(c, x, y - 57 + bob, 8, 6, v.hat);
    }
    c.fillStyle = '#ffffff';
    c.strokeStyle = 'rgba(40, 30, 20, 0.85)';
    c.lineWidth = 3;
    c.font = 'bold 11px "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeText(v.name, x, y + 10);
    c.fillText(v.name, x, y + 10);
  }

  // Hazards are drawn flat on the road, under everything that stands.
  function drawHazards(c, time) {
    for (const h of W.hazards) {
      const { x, y, r } = h;
      ellipse(c, x, y, r * 0.9, r * 0.6, h.type === 'mud' ? '#7a5634' : 'rgba(214, 72, 60, 0.18)');
      if (h.type === 'mud') {
        ellipse(c, x - r * 0.2, y - 4, r * 0.4, r * 0.2, '#94704a');
        ellipse(c, x + r * 0.3, y + 6, r * 0.25, r * 0.13, '#5e4026');
      } else if (h.type === 'geese') {
        for (const [dx, dy, phase] of [[-13, 4, 0], [14, -6, 2]]) {
          const gx = x + dx + Math.sin(time * 2 + phase) * 4;
          const gy = y + dy;
          ellipse(c, gx, gy, 11, 8, '#ffffff');
          stroke(c, [[gx + 7, gy - 3], [gx + 11, gy - 15]], 5, '#ffffff');
          ellipse(c, gx + 12, gy - 16, 4, 4, '#ffffff');
          polygon(c, [[gx + 15, gy - 17], [gx + 22, gy - 15], [gx + 15, gy - 13]], '#f2902e');
        }
      } else if (h.type === 'dog') {
        const wag = Math.sin(time * 9) * 4;
        rect(c, x - 14, y - 12, 26, 15, '#8a5a32', 6);
        ellipse(c, x + 13, y - 14, 9, 8, '#8a5a32');
        ellipse(c, x + 9, y - 21, 3.5, 6, '#5c3a2a');
        ellipse(c, x + 16, y - 15, 2, 2, '#1d1410');
        stroke(c, [[x - 13, y - 9], [x - 21, y - 18 + wag]], 4, '#8a5a32');
        for (const dx of [-9, 6]) rect(c, x + dx, y, 5, 8, '#5c3a2a');
      } else {
        polygon(c, [[x - 24, y - 16], [x + 20, y - 4], [x + 14, y + 12], [x - 28, y]], '#a5673c');
        for (const [dx, dy] of [[-20, 8], [16, 14]]) {
          ellipse(c, x + dx, y + dy, 10, 7, '#4a2f1b');
          ellipse(c, x + dx, y + dy, 4, 3, '#b7ad9d');
        }
      }
      polygon(c, [[x, y - r * 0.6 - 24], [x - 12, y - r * 0.6 - 4], [x + 12, y - r * 0.6 - 4]], '#ffd84d');
      rect(c, x - 1.5, y - r * 0.6 - 18, 3, 8, '#5c1f1a');
      rect(c, x - 1.5, y - r * 0.6 - 8, 3, 3, '#5c1f1a');
    }
  }

  // Moving dots along the chosen route.
  function drawRoute(c, points, time) {
    c.save();
    c.setLineDash([2, 18]);
    c.lineDashOffset = -time * 30;
    stroke(c, points, 11, '#ffffff');
    stroke(c, points, 7, '#1f6feb');
    c.restore();
  }

  function drawFence(c, f) {
    if (f.vertical) {
      stroke(c, [[f.x, f.y - 16], [f.x, f.y + f.len - 16]], 5, '#b98a57');
      for (let d = 0; d <= f.len; d += 30) rect(c, f.x - 4, f.y + d - 26, 8, 28, '#96683f', 3);
    } else {
      for (const h of [18, 8]) stroke(c, [[f.x, f.y - h], [f.x + f.len, f.y - h]], 5, '#b98a57');
      for (let d = 0; d <= f.len; d += Math.max(f.len / Math.ceil(f.len / 32), 1)) {
        rect(c, f.x + d - 4, f.y - 26, 8, 28, '#96683f', 3);
      }
    }
  }

  // Every standing object with its draw area, so the game can depth-sort and cull.
  function buildScenery() {
    const items = [];
    const add = (depth, left, top, right, bottom, draw, hides) =>
      items.push({ depth, left, top, right, bottom, draw, hides });

    for (const h of W.houses) {
      add(h.y + h.h, h.x - 20, h.y - 100, h.x + h.w + 50, h.y + h.h + 25, (c, t) => { drawHouse(c, h, t); drawLandmark(c, h, t); });
    }
    for (const t of W.trees) {
      const s = t.size;
      // `hides` is the canopy area: the tree turns see-through when the player is behind it.
      add(t.y, t.x - 55 * s, t.y - 125 * s, t.x + 55 * s, t.y + 16, (c, time) => drawTree(c, t, time),
        { left: t.x - 34 * s, right: t.x + 34 * s, top: t.y - 110 * s, bottom: t.y - 4 });
    }
    for (const b of W.bushes) add(b.y, b.x - 35, b.y - 40, b.x + 35, b.y + 12, (c) => drawBush(c, b));
    const f = W.fountain;
    add(f.y + 20, f.x - 75, f.y - 80, f.x + 75, f.y + 55, (c, t) => drawFountain(c, f, t));
    const well = W.well;
    add(well.y, well.x - 50, well.y - 95, well.x + 50, well.y + 15, (c) => drawWell(c, well));
    for (const l of W.lamps) add(l.y, l.x - 20, l.y - 85, l.x + 20, l.y + 6, (c) => drawLamp(c, l));
    for (const b of W.benches) add(b.y, b.x - 42, b.y - 34, b.x + 42, b.y + 12, (c) => drawBench(c, b));
    for (const m of W.mailboxes) add(m.y, m.x - 20, m.y - 55, m.x + 25, m.y + 8, (c) => drawMailbox(c, m));
    const mail = W.mailPoint;
    add(mail.y, mail.x - 26, mail.y - 58, mail.x + 30, mail.y + 10, (c) => drawMailPoint(c, mail));
    for (const v of W.villagers) add(v.y, v.x - 45, v.y - 68, v.x + 45, v.y + 18, (c, t) => drawVillager(c, v, t));
    for (const fence of W.fences) {
      const w = fence.vertical ? 0 : fence.len;
      const h = fence.vertical ? fence.len : 0;
      add(fence.y + h, fence.x - 8, fence.y - 30, fence.x + w + 8, fence.y + h + 6, (c) => drawFence(c, fence));
    }
    return items.sort((a, b) => a.depth - b.depth);
  }

  // Moving light on the pond, drawn over the static ground.
  function drawRipples(c, time) {
    const p = W.pond;
    for (let i = 0; i < 6; i++) {
      const x = p.x + Math.sin(i * 2.4) * p.rx * 0.55;
      const y = p.y + Math.cos(i * 1.7) * p.ry * 0.55;
      const t = (time * 0.3 + i / 6) % 1;
      c.strokeStyle = `rgba(230, 250, 255, ${0.6 * (1 - t)})`;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(x, y, 4 + t * 22, 2 + t * 10, 0, 0, TAU);
      c.stroke();
    }
  }

  return { buildGround, buildScenery, drawRipples, drawHazards, drawRoute, drawMarkers, drawMarker, polygon, ellipse, rect, stroke };
})();
