// Moving obstacles, roaming animals, timed water pipes, gates and temporary blockages.
// Their timing varies, but every change is announced first and every hit area is drawn.
window.VM = window.VM || {};

VM.createMovers = (seed = Date.now()) => {
  const W = VM.World;
  const random = W.makeRandom(seed | 0);
  const between = (low, high) => low + random() * (high - low);
  const NOTICE = 1; // seconds of warning before anything sets off
  const FOOT = { x: 8, y: 6 }; // size of the messenger's feet, added to every hit area
  let time = 0;
  const memory = new Map(); // what each hazard is doing right now

  // ---------- Behaviour ----------

  function fresh(m) {
    if (m.type === 'spout') return { phase: m.offset || 0, quiet: m.quiet };
    if (m.zone) {
      const [x1, y1, x2, y2] = m.zone;
      return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, wait: between(1, 3), target: null, speed: m.speed, facing: 1 };
    }
    return { along: 0, direction: 1, wait: between(NOTICE, 2.5), speed: m.speed };
  }

  function of(m) {
    if (!memory.has(m)) {
      const s = fresh(m);
      if (m.zone) pickTarget(m, s);
      memory.set(m, s);
    }
    return memory.get(m);
  }

  function pickTarget(m, s) {
    const [x1, y1, x2, y2] = m.zone;
    s.target = [between(x1, x2), between(y1, y2)];
    s.speed = m.speed * between(0.7, 1.5);
    if (Math.abs(s.target[0] - s.x) > 2) s.facing = Math.sign(s.target[0] - s.x);
  }

  function step(m, dt) {
    const s = of(m);
    if (m.type === 'spout') {
      s.phase += dt;
      if (s.phase >= s.quiet + m.warn + m.spray) {
        s.phase = 0;
        s.quiet = m.quiet * between(0.7, 1.8);
      }
    } else if (s.wait > 0) {
      s.wait -= dt;
    } else if (m.zone) {
      // Animals wander to a spot, rest, then choose another.
      const dx = s.target[0] - s.x;
      const dy = s.target[1] - s.y;
      const d = Math.hypot(dx, dy);
      if (d <= s.speed * dt) {
        [s.x, s.y] = s.target;
        s.wait = between(NOTICE, 3);
        pickTarget(m, s);
      } else {
        s.x += (dx / d) * s.speed * dt;
        s.y += (dy / d) * s.speed * dt;
      }
    } else {
      // Patrols run end to end, with a new pace and rest on every leg.
      const length = Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]);
      s.along += (s.direction * s.speed * dt) / length;
      if (s.along >= 1 || s.along <= 0) {
        s.along = Math.max(0, Math.min(1, s.along));
        s.direction *= -1;
        s.wait = Math.max(NOTICE, m.pause * between(0.6, 2));
        s.speed = m.speed * between(0.7, 1.35);
      }
    }
  }

  function state(m) {
    const s = of(m);
    if (m.type === 'spout') {
      return {
        x: m.from[0], y: m.from[1],
        warning: s.phase >= s.quiet && s.phase < s.quiet + m.warn,
        active: s.phase >= s.quiet + m.warn,
      };
    }
    const resting = s.wait > 0;
    const about = resting && s.wait <= NOTICE; // about to set off
    if (m.zone) return { x: s.x, y: s.y, facing: s.facing, moving: !resting, warning: about, next: s.target, active: true };
    const x = m.from[0] + (m.to[0] - m.from[0]) * s.along;
    const y = m.from[1] + (m.to[1] - m.from[1]) * s.along;
    const end = s.direction > 0 ? m.to : m.from;
    return {
      x, y, moving: !resting, warning: about, next: end, fast: s.speed > m.speed * 1.1,
      facing: Math.sign(end[0] - x) || 1, active: true,
    };
  }

  // The hit area is exactly the red oval drawn under each hazard.
  const area = (m) => ({ rx: m.rx + FOOT.x, ry: m.ry + FOOT.y });
  const hit = (x, y) => W.movers.find((m) => {
    const s = state(m);
    const a = area(m);
    return s.active && ((x - s.x) / a.rx) ** 2 + ((y - s.y) / a.ry) ** 2 < 1;
  }) || null;

  // Gates open and shut on a fixed beat. Blockages appear at varying spots and times.
  // Neither ever closes on top of the messenger.
  function updateBarriers(dt, player) {
    const clearOf = (g) => {
      const b = W.gateBox(g);
      return !player || player.x < b.left - 16 || player.x > b.right + 16 || player.y < b.top - 16 || player.y > b.bottom + 16;
    };
    for (const g of W.gates) {
      if (!g.spots) {
        const phase = (time + g.offset) % (g.open + g.shut);
        const due = phase >= g.open;
        g.closed = due && (g.closed || clearOf(g));
        g.left = due ? g.open + g.shut - phase : g.open - phase;
        continue;
      }
      g.left -= dt;
      if (g.stage_ === 'warning' && g.left <= 0) {
        if (clearOf(g)) Object.assign(g, { stage_: 'blocked', closed: true, left: between(9, 14) });
        else g.left = 0.5;
      } else if (g.stage_ === 'blocked' && g.left <= 0) {
        Object.assign(g, { stage_: 'away', closed: false, left: between(4, 9), x: -999, y: -999 });
      } else if (g.stage_ === 'away' && g.left <= 0) {
        const [x, y, vertical] = g.spots[Math.floor(random() * g.spots.length)];
        Object.assign(g, { stage_: 'warning', left: g.warn, x, y, vertical });
      }
    }
  }

  // ---------- Drawing ----------

  function sign(c, x, y, text) {
    const { rect } = VM.Renderer;
    c.font = 'bold 13px "Trebuchet MS", sans-serif';
    const width = c.measureText(text).width + 14;
    rect(c, x - width / 2, y - 10, width, 20, '#ffd84d', 6);
    c.fillStyle = '#5c1f1a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y + 1);
  }

  // Flat markings: routes, roaming areas, hit areas, pipes and where a blockage will land.
  function drawGround(c) {
    const { ellipse, stroke, rect } = VM.Renderer;
    for (const g of W.gates) {
      if (g.spots && g.stage_ === 'warning') {
        const b = W.gateBox(g);
        rect(c, b.left, b.top, b.right - b.left, b.bottom - b.top, Math.sin(time * 10) > 0 ? 'rgba(255, 216, 77, 0.85)' : 'rgba(201, 42, 30, 0.45)', 4);
        sign(c, g.x, g.y - 30, '! ' + g.name + ' in ' + Math.ceil(g.left) + 's');
      }
    }
    for (const m of W.movers) {
      const s = state(m);
      const a = area(m);
      c.save();
      c.setLineDash([10, 12]);
      if (m.zone) {
        const [x1, y1, x2, y2] = m.zone;
        c.strokeStyle = 'rgba(201, 122, 20, 0.6)';
        c.lineWidth = 3;
        c.strokeRect(x1 - a.rx, y1 - a.ry, x2 - x1 + a.rx * 2, y2 - y1 + a.ry * 2);
      } else if (m.type !== 'spout') stroke(c, [m.from, m.to], 4, 'rgba(201, 42, 30, 0.35)');
      c.restore();

      if (m.type === 'spout') {
        ellipse(c, s.x, s.y, a.rx, a.ry, s.warning && Math.sin(time * 18) > 0 ? '#ffd84d' : s.active ? 'rgba(220, 40, 30, 0.35)' : 'rgba(60, 110, 150, 0.3)');
        ellipse(c, s.x, s.y, 9, 6, '#4a4f57');
      } else {
        ellipse(c, s.x, s.y, a.rx, a.ry, 'rgba(220, 40, 30, 0.28)');
        // Where it is about to go.
        if (s.warning) stroke(c, [[s.x, s.y], s.next], 5, 'rgba(255, 216, 77, 0.85)');
      }
    }
  }

  function legs(c, x, y, offsets, height, color) {
    for (const dx of offsets) VM.Renderer.rect(c, x + dx - 2, y - height, 4, height, color);
  }

  function drawCart(c, m, s) {
    const { ellipse, rect, stroke } = VM.Renderer;
    const { x, y, facing } = s;
    stroke(c, [[x + facing * 18, y - 14], [x + facing * 32, y - 8]], 4, '#7a5236');
    rect(c, x - 24, y - 28, 48, 18, '#a5673c', 4);
    ellipse(c, x - 4, y - 32, 22, 11, '#e6c35c');
    for (const dx of [-15, 15]) {
      ellipse(c, x + dx, y - 7, 10, 10, '#4a2f1b');
      const a = x / 10 + y / 10;
      stroke(c, [[x + dx - Math.cos(a) * 8, y - 7 - Math.sin(a) * 8], [x + dx + Math.cos(a) * 8, y - 7 + Math.sin(a) * 8]], 2, '#d9b27c');
    }
  }

  // Four-legged animals share a shape: body, head, legs.
  function animal(c, s, look) {
    const { ellipse } = VM.Renderer;
    const { x, y, facing, moving } = s;
    const bob = moving ? Math.abs(Math.sin(time * 9)) * 3 : 0;
    legs(c, x, y, [-look.w * 0.6, -look.w * 0.2, look.w * 0.25, look.w * 0.65], 10, look.legs);
    ellipse(c, x, y - 17 - bob, look.w, look.h, look.body);
    for (const [dx, dy, r] of look.patches || []) ellipse(c, x + dx, y - 17 - bob + dy, r, r * 0.8, look.patch);
    ellipse(c, x + facing * (look.w + 3), y - 22 - bob, 8, 8, look.head);
    ellipse(c, x + facing * (look.w + 5), y - 24 - bob, 1.8, 1.8, look.eye);
  }

  const drawSheep = (c, m, s) => animal(c, s, { w: 18, h: 13, body: '#f7f3ea', head: '#3a2f2a', legs: '#3a2f2a', eye: '#ffffff' });
  const drawDog = (c, m, s) => animal(c, s, { w: 13, h: 8, body: '#a5673c', head: '#8a5a32', legs: '#5c3a2a', eye: '#1d1410' });
  const drawCow = (c, m, s) => animal(c, s, { w: 23, h: 14, body: '#f4efe6', head: '#4a3a32', legs: '#4a3a32', eye: '#ffffff', patch: '#4a3a32', patches: [[-9, -3, 8], [8, 3, 7]] });

  function drawGoose(c, m, s) {
    const { ellipse, stroke, polygon } = VM.Renderer;
    const { x, y, facing } = s;
    legs(c, x, y, [-4, 4], 7, '#f2902e');
    ellipse(c, x, y - 12, 12, 8, '#ffffff');
    stroke(c, [[x + facing * 8, y - 15], [x + facing * 12, y - 27]], 5, '#ffffff');
    ellipse(c, x + facing * 13, y - 28, 4, 4, '#ffffff');
    polygon(c, [[x + facing * 16, y - 29], [x + facing * 23, y - 27], [x + facing * 16, y - 25]], '#f2902e');
  }

  function drawBarrel(c, m, s) {
    const { ellipse, stroke } = VM.Renderer;
    const { x, y } = s;
    const spin = (x + y) / 16;
    ellipse(c, x, y - 14, 14, 14, '#96603a');
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI) / 3;
      stroke(c, [[x - Math.cos(a) * 12, y - 14 - Math.sin(a) * 12], [x + Math.cos(a) * 12, y - 14 + Math.sin(a) * 12]], 3, '#5c3a2a');
    }
  }

  function drawSpray(c, m, s) {
    if (s.warning) for (let i = 0; i < 3; i++) VM.Renderer.ellipse(c, s.x - 10 + i * 10, s.y - 8 - ((time * 30 + i * 7) % 12), 3, 3, '#d5f4ff');
    if (!s.active) return;
    const { ellipse } = VM.Renderer;
    ellipse(c, s.x, s.y - 22, 9, 26, 'rgba(150, 215, 245, 0.75)');
    for (let i = 0; i < 14; i++) {
      const t = (time * 1.6 + i / 14) % 1;
      ellipse(c, s.x + Math.cos(i * 2.4) * t * m.rx, s.y - 48 * (1 - t) - Math.sin(t * Math.PI) * 14, 4, 4, '#d5f4ff');
    }
  }

  const painters = { cart: drawCart, sheep: drawSheep, dog: drawDog, cow: drawCow, goose: drawGoose, barrel: drawBarrel, spout: drawSpray };

  // Red bar across the road when shut; posts with a countdown either way.
  function drawGate(c, g) {
    const { ellipse, rect, stroke } = VM.Renderer;
    const b = W.gateBox(g);
    const ends = g.vertical ? [[b.left, g.y], [b.right, g.y]] : [[g.x, b.top], [g.x, b.bottom]];
    const warning = !g.closed && g.left < 3;
    if (g.closed) {
      const bar = ends.map(([x, y]) => [x, y - 18]);
      stroke(c, bar, 10, '#c92a1e');
      c.save();
      c.setLineDash([12, 14]);
      stroke(c, bar, 10, '#ffffff');
      c.restore();
    }
    for (const [x, y] of ends) {
      rect(c, x - 5, y - 34, 10, 36, '#5c3a2a', 3);
      ellipse(c, x, y - 36, 7, 7, g.closed ? '#e5231b' : warning && Math.sin(time * 14) > 0 ? '#ffd84d' : '#35b04a');
    }
    sign(c, ends[0][0], ends[0][1] - 52, Math.ceil(g.left) + 's');
  }

  // Fallen timber fills the blocked strip, so what you see is what stops you.
  function drawBlockage(c, g) {
    const { ellipse, stroke } = VM.Renderer;
    const b = W.gateBox(g);
    const from = g.vertical ? [b.left + 6, g.y] : [g.x, b.top + 6];
    const to = g.vertical ? [b.right - 6, g.y] : [g.x, b.bottom - 6];
    stroke(c, [from, to], 16, '#7b5236');
    stroke(c, [from, to], 4, '#96683f');
    for (let k = 0.15; k < 1; k += 0.23) {
      const x = from[0] + (to[0] - from[0]) * k;
      const y = from[1] + (to[1] - from[1]) * k;
      ellipse(c, x + 7, y - 8, 11, 8, '#4e9a3f');
      ellipse(c, x - 7, y - 3, 9, 7, '#3f7f35');
    }
    sign(c, g.x, (g.vertical ? g.y : b.top) - 30, g.name + ' · ' + Math.ceil(g.left) + 's');
  }

  return {
    state,
    hit,
    area,
    drawGround,
    update(dt, player) {
      time += dt;
      for (const m of W.movers) step(m, dt);
      updateBarriers(dt, player);
    },
    // Standing things, for the game to sort by depth alongside the player.
    actors: () => [
      ...W.movers.map((m) => {
        const s = state(m);
        return {
          depth: s.y,
          draw: (c) => {
            painters[m.type](c, m, s);
            if (s.warning) sign(c, s.x, s.y - 58, m.type === 'spout' ? '! water' : s.fast ? '!! fast' : '!');
          },
        };
      }),
      ...W.gates.filter((g) => !g.spots || g.closed).map((g) => ({ depth: W.gateBox(g).bottom, draw: (c) => (g.spots ? drawBlockage : drawGate)(c, g) })),
    ],
  };
};
