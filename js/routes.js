// Route planning: turns the roads and lanes into a graph and finds different ways through it.
window.VM = window.VM || {};

VM.Routes = (() => {
  const W = VM.World;
  const RING = 90; // routes go round the fountain at this distance

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // Closest point to p on the segment a-b.
  function project(p, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return [a[0] + dx * t, a[1] + dy * t];
  }

  function crossing([a, b], [c, d]) {
    const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
    if (!den) return null;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
    const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : null;
  }

  // ---------- Build the street graph once ----------

  const B = W.bounds;
  const inside = ([x, y]) => [Math.max(B.left + 20, Math.min(B.right - 20, x)), Math.max(B.top + 20, Math.min(B.bottom - 20, y))];
  const segments = [];
  for (const route of [...W.roads, ...W.paths]) {
    for (let i = 1; i < route.points.length; i++) {
      segments.push({ ends: [inside(route.points[i - 1]), inside(route.points[i])], ring: false });
    }
  }
  const ring = [];
  for (let i = 0; i <= 8; i++) {
    ring.push([W.fountain.x + Math.round(Math.cos((i * Math.PI) / 4) * RING), W.fountain.y + Math.round(Math.sin((i * Math.PI) / 4) * RING)]);
  }
  for (let i = 1; i < ring.length; i++) segments.push({ ends: [ring[i - 1], ring[i]], ring: true });

  const edges = []; // pairs of points
  for (const segment of segments) {
    const [a, b] = segment.ends;
    const cuts = [a, b];
    for (const other of segments) {
      if (other === segment) continue;
      const x = crossing(segment.ends, other.ends);
      if (x) cuts.push(x);
      for (const end of other.ends) if (dist(end, project(end, a, b)) < 1) cuts.push(end);
    }
    cuts.sort((p, q) => dist(a, p) - dist(a, q));
    for (let i = 1; i < cuts.length; i++) {
      const p = cuts[i - 1];
      const q = cuts[i];
      const middle = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const throughFountain = !segment.ring && dist(middle, [W.fountain.x, W.fountain.y]) < RING - 1;
      if (dist(p, q) > 0.5 && !throughFountain) edges.push([p, q]);
    }
  }

  // ---------- Hazards ----------

  const touches = (hazard, points) =>
    points.some((p, i) => i > 0 && dist([hazard.x, hazard.y], project([hazard.x, hazard.y], points[i - 1], p)) < hazard.r);

  const hazardsOn = (points) => W.hazards.filter((h) => touches(h, points));

  // Moving obstacles whose track crosses or runs along these streets.
  const moversOn = (points) => W.movers.filter((m) => points.some((p, i) => {
    if (!i) return false;
    for (let k = 0; k <= 8; k++) {
      const at = [m.from[0] + ((m.to[0] - m.from[0]) * k) / 8, m.from[1] + ((m.to[1] - m.from[1]) * k) / 8];
      if (dist(at, project(at, points[i - 1], p)) < m.r) return true;
    }
    return false;
  }));

  // Seconds a gate or blockage may hold you up.
  const delay = (g) => (g.closed ? g.left : g.stage_ === 'warning' ? 12 : 0);

  const gatesOn = (points) => W.gates.filter((g) => {
    const b = W.gateBox(g);
    return points.some((p, i) => {
      if (!i) return false;
      const q = project([g.x, g.y], points[i - 1], p);
      return q[0] >= b.left - 1 && q[0] <= b.right + 1 && q[1] >= b.top - 1 && q[1] <= b.bottom + 1;
    });
  });

  // True away from every road, lane and the square.
  function offRoad(x, y) {
    if (Math.hypot(x - W.square.x, y - W.square.y) < W.square.r) return false;
    return ![...W.roads, ...W.paths].some((r) => r.points.some((p, i) =>
      i > 0 && dist([x, y], project([x, y], r.points[i - 1], p)) < r.width / 2 + 8));
  }

  // ---------- Route search ----------

  // Can the messenger walk straight from a to b?
  function clear(a, b) {
    const steps = Math.max(1, Math.ceil(dist(a, b) / 6));
    for (let i = 1; i <= steps; i++) {
      if (W.isBlocked(a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps, 12)) return false;
    }
    return true;
  }

  // Splits street number i at q and returns the point.
  function split(list, i, q) {
    const [a, b] = list[i];
    list.splice(i, 1, [a, q], [q, b]);
    return q;
  }

  const nearest = (list, p) => list
    .map(([a, b], i) => ({ i, q: project(p, a, b) }))
    .map((s) => ({ ...s, d: dist(p, s.q) }))
    .sort((a, b) => a.d - b.d);

  // Joins p to the streets: straight across if the way is open, otherwise round the obstacles.
  function connect(list, p) {
    const spots = nearest(list, p);
    const direct = spots.slice(0, 8).find((s) => clear(p, s.q));
    if (direct) {
      list.push([split(list, direct.i, direct.q), p]);
      return;
    }
    // Flood outwards on a fine grid until a street is in plain reach.
    const STEP = 12;
    const seen = new Set(['0,0']);
    const queue = [{ x: 0, y: 0, point: p, previous: null }];
    for (let n = 0; n < queue.length && n < 6000; n++) {
      const node = queue[n];
      if (n % 4 === 0) {
        const spot = nearest(list, node.point)[0];
        if (spot.d < 40 && clear(node.point, spot.q)) {
          const trail = [];
          for (let t = node; t; t = t.previous) trail.unshift(t.point);
          // Drop the corners that are not needed.
          const path = [trail[0]];
          for (let i = 0; i < trail.length - 1;) {
            let j = trail.length - 1;
            while (j > i + 1 && !clear(trail[i], trail[j])) j--;
            path.push(trail[j]);
            i = j;
          }
          path.push(split(list, spot.i, spot.q));
          for (let i = 1; i < path.length; i++) list.push([path[i - 1], path[i]]);
          return;
        }
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = node.x + dx;
        const y = node.y + dy;
        const point = [p[0] + x * STEP, p[1] + y * STEP];
        if (!seen.has(x + ',' + y) && !W.isBlocked(point[0], point[1], 13)) {
          seen.add(x + ',' + y);
          queue.push({ x, y, point, previous: node });
        }
      }
    }
    list.push([split(list, spots[0].i, spots[0].q), p]); // wedged: fall back to the nearest street
  }

  const key = (p) => Math.round(p[0]) + ',' + Math.round(p[1]);

  // Dijkstra's algorithm with an adjustable cost per street.
  function search(list, from, to, cost) {
    const links = new Map();
    for (const [a, b] of list) {
      if (key(a) === key(b)) continue;
      for (const [p, q] of [[a, b], [b, a]]) {
        if (!links.has(key(p))) links.set(key(p), []);
        links.get(key(p)).push(q);
      }
    }
    const best = new Map([[key(from), { total: 0, point: from, previous: null }]]);
    const done = new Set();
    for (;;) {
      let current = null;
      for (const [k, node] of best) if (!done.has(k) && (!current || node.total < current.total)) current = node;
      if (!current) return null;
      if (key(current.point) === key(to)) break;
      done.add(key(current.point));
      for (const next of links.get(key(current.point)) || []) {
        const total = current.total + cost(current.point, next);
        const known = best.get(key(next));
        if (!known || total < known.total) best.set(key(next), { total, point: next, previous: current });
      }
    }
    const points = [];
    for (let node = best.get(key(to)); node; node = node.previous) points.unshift(node.point);
    return points;
  }

  const lengthOf = (points) => points.reduce((sum, p, i) => (i ? sum + dist(points[i - 1], p) : 0), 0);

  // Up to three clearly different routes: the shortest, the safest and another way round.
  // How dangerous a stretch of road is: biting animals count most, slow spots least.
  const risk = (points) => hazardsOn(points).reduce((sum, h) => sum + (h.type === 'dog' || h.type === 'geese' ? 3 : 1), 0)
    + moversOn(points).length + gatesOn(points).filter((g) => delay(g)).length * 2;
  const riskLevel = (value) => (value <= 1 ? 'Low' : value <= 4 ? 'Medium' : 'High');

  function plan(from, to) {
    const list = edges.slice();
    connect(list, from);
    connect(list, to);
    const routes = [];
    const used = new Map(); // how often each street is already on a suggested route
    const streetKey = (a, b) => [key(a), key(b)].sort().join('|');
    const danger = (a, b) => hazardsOn([a, b]).length * 1500
      + gatesOn([a, b]).reduce((sum, g) => sum + delay(g) * 170, 0); // waiting costs distance

    function add(cost) {
      const points = search(list, from, to, cost);
      if (!points) return;
      const length = lengthOf(points);
      // Skip routes that are mostly the same as one already offered.
      const same = routes.some((r) => {
        let shared = 0;
        for (let i = 1; i < points.length; i++) {
          if (r.streets.has(streetKey(points[i - 1], points[i]))) shared += dist(points[i - 1], points[i]);
        }
        return shared > length * 0.8;
      });
      const streets = new Set();
      for (let i = 1; i < points.length; i++) {
        const k = streetKey(points[i - 1], points[i]);
        streets.add(k);
        used.set(k, (used.get(k) || 0) + 1);
      }
      if (!same) routes.push({ points, length, streets, hazards: hazardsOn(points) });
    }

    add(dist); // fastest, whatever is in the way
    add((a, b) => dist(a, b) + risk([a, b]) * 700); // goes far out of its way to stay safe
    add((a, b) => dist(a, b) + risk([a, b]) * 150); // a short detour for a fair amount of safety
    for (let tries = 0; tries < 12 && routes.length < 3; tries++) {
      add((a, b) => dist(a, b) * (1 + (0.4 + tries * 0.4) * (used.get(streetKey(a, b)) || 0)) + danger(a, b) * 0.2);
    }

    const shortest = Math.min(...routes.map((r) => r.length));
    for (const r of routes) r.risk = risk(r.points);
    const quickest = routes.find((r) => r.length <= shortest + 1);
    const safest = [...routes].sort((a, b) => a.risk - b.risk || a.length - b.length)[0];
    // Only one route is called the shortest, even if two tie.
    const short = safest.length <= shortest + 1 ? safest : quickest;
    for (const r of routes) {
      r.extra = Math.round((r.length / shortest - 1) * 100); // percent longer than the shortest
      r.level = riskLevel(r.risk);
      r.label = r === short ? (r === safest ? 'Shortest and safest' : 'Shortest')
        : r === safest ? 'Safest'
        : r.risk < short.risk && r.length < safest.length ? 'Balanced' : 'Alternative';
    }
    return routes;
  }

  return { plan, clear, risk, riskLevel, delay, gatesOn, moversOn, hazardsOn, offRoad, lengthOf };
})();
