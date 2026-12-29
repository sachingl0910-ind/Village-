// Moving obstacles and timed hazards. Every position depends only on the clock,
// so each one repeats the same pattern and can be watched and avoided.
window.VM = window.VM || {};

VM.createMovers = () => {
  const W = VM.World;
  const TAU = Math.PI * 2;
  let time = 0;

  // Where a mover is at this moment. Patrols go back and forth, waiting at each end.
  // Spouts stay put and cycle: quiet, then a warning, then spraying.
  function state(m) {
    if (m.type === 'spout') {
      const phase = (time + (m.offset || 0)) % (m.quiet + m.warn + m.spray);
      return {
        x: m.from[0], y: m.from[1],
        warning: phase >= m.quiet && phase < m.quiet + m.warn,
        active: phase >= m.quiet + m.warn,
      };
    }
    const travel = Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) / m.speed;
    const leg = travel + m.pause;
    const phase = (time + (m.offset || 0)) % (leg * 2);
    const back = phase >= leg;
    const along = Math.min(1, (back ? phase - leg : phase) / travel);
    const k = back ? 1 - along : along;
    const heading = back ? -1 : 1;
    return {
      x: m.from[0] + (m.to[0] - m.from[0]) * k,
      y: m.from[1] + (m.to[1] - m.from[1]) * k,
      facing: (Math.sign(m.to[0] - m.from[0]) || 1) * heading,
      moving: along < 1,
      active: true,
    };
  }

  // The dangerous thing touching a circle at (x, y), or null.
  const hit = (x, y, r) => W.movers.find((m) => {
    const s = state(m);
    return s.active && Math.hypot(x - s.x, y - s.y) < m.r + r;
  }) || null;

  // Flat markings: the track each one follows, and the water pipes.
  function drawGround(c) {
    const { ellipse, stroke } = VM.Renderer;
    for (const m of W.movers) {
      if (m.type === 'spout') {
        const s = state(m);
        ellipse(c, s.x, s.y, m.r, m.r * 0.65, s.warning && Math.sin(time * 18) > 0 ? '#ffd84d' : 'rgba(60, 110, 150, 0.45)');
        ellipse(c, s.x, s.y, 9, 6, '#4a4f57');
        if (s.warning) for (let i = 0; i < 3; i++) ellipse(c, s.x - 10 + i * 10, s.y - 8 - ((time * 30 + i * 7) % 12), 3, 3, '#d5f4ff');
      } else {
        c.save();
        c.setLineDash([10, 12]);
        stroke(c, [m.from, m.to], 4, 'rgba(201, 42, 30, 0.35)');
        c.restore();
      }
    }
  }

  function drawCart(c, m, s) {
    const { ellipse, rect, stroke } = VM.Renderer;
    const { x, y, facing } = s;
    ellipse(c, x, y, 30, 9, 'rgba(30, 50, 20, 0.25)');
    stroke(c, [[x + facing * 18, y - 14], [x + facing * 36, y - 8]], 4, '#7a5236');
    rect(c, x - 24, y - 28, 48, 18, '#a5673c', 4);
    ellipse(c, x - 4, y - 32, 22, 11, '#e6c35c');
    for (const dx of [-15, 15]) {
      ellipse(c, x + dx, y - 7, 10, 10, '#4a2f1b');
      const a = (x / 10) % TAU;
      stroke(c, [[x + dx - Math.cos(a) * 8, y - 7 - Math.sin(a) * 8], [x + dx + Math.cos(a) * 8, y - 7 + Math.sin(a) * 8]], 2, '#d9b27c');
    }
  }

  function drawSheep(c, m, s) {
    const { ellipse, rect } = VM.Renderer;
    const { x, y, facing, moving } = s;
    const bob = moving ? Math.abs(Math.sin(time * 9)) * 3 : 0;
    ellipse(c, x, y, 24, 8, 'rgba(30, 50, 20, 0.25)');
    for (const dx of [-12, -4, 6, 13]) rect(c, x + dx - 2, y - 10, 4, 10, '#3a2f2a');
    for (const [dx, dy, r] of [[-11, -18, 11], [3, -22, 13], [13, -17, 10], [-2, -14, 12]]) ellipse(c, x + dx, y + dy - bob, r, r * 0.85, '#f7f3ea');
    ellipse(c, x + facing * 21, y - 22 - bob, 8, 9, '#3a2f2a');
    ellipse(c, x + facing * 23, y - 24 - bob, 1.8, 1.8, '#ffffff');
  }

  function drawBarrel(c, m, s) {
    const { ellipse, stroke } = VM.Renderer;
    const { x, y } = s;
    const spin = (x + y) / 16;
    ellipse(c, x, y, 17, 6, 'rgba(30, 50, 20, 0.25)');
    ellipse(c, x, y - 15, 15, 15, '#96603a');
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI) / 3;
      stroke(c, [[x - Math.cos(a) * 13, y - 15 - Math.sin(a) * 13], [x + Math.cos(a) * 13, y - 15 + Math.sin(a) * 13]], 3, '#5c3a2a');
    }
  }

  function drawSpray(c, m, s) {
    if (!s.active) return;
    const { ellipse } = VM.Renderer;
    ellipse(c, s.x, s.y - 22, 9, 26, 'rgba(150, 215, 245, 0.75)');
    for (let i = 0; i < 14; i++) {
      const t = (time * 1.6 + i / 14) % 1;
      ellipse(c, s.x + Math.cos(i * 2.4) * t * m.r, s.y - 48 * (1 - t) - Math.sin(t * Math.PI) * 14, 4, 4, '#d5f4ff');
    }
  }

  const painters = { cart: drawCart, sheep: drawSheep, barrel: drawBarrel, spout: drawSpray };

  return {
    state,
    hit,
    drawGround,
    update: (dt) => { time += dt; },
    // Standing things, for the game to sort by depth alongside the player.
    actors: () => W.movers.map((m) => {
      const s = state(m);
      return { depth: s.y, draw: (c) => painters[m.type](c, m, s) };
    }),
  };
};
