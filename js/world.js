// World layout: where everything is, and what blocks movement. No drawing here.
window.VM = window.VM || {};

VM.World = (() => {
  const width = 2400;
  const height = 1800;

  const square = { x: 1200, y: 900, r: 150 };
  const pond = { x: 2030, y: 1545, rx: 150, ry: 95 };
  // The playable area. The forest outside it is scenery only.
  const bounds = { left: 150, top: 160, right: 2250, bottom: 1690 };
  const field = { x: 200, y: 1450, w: 380, h: 200 };

  // The street grid: three roads across and three down, so there is always another way round.
  const road = (name, width, ...points) => ({ name, width, points });
  const roads = [
    road('North Road', 90, [250, 420], [2150, 420]),
    road('Market Road', 110, [-60, 900], [2460, 900]),
    road('South Road', 90, [250, 1360], [2150, 1360]),
    road('West Lane', 90, [420, 420], [420, 1360]),
    road('Chapel Lane', 100, [1200, -60], [1200, 1860]),
    road('East Lane', 90, [1980, 420], [1980, 1360]),
  ];

  // Delivery destinations have an id, a name and their own roof colour. The rest are cottages.
  // x/y is the top-left of the whole drawing (roof included). The door is bottom-centre.
  const house = (x, y, w, h, wall, roof, extra) => ({ x, y, w, h, wall, roof, ...extra });
  const place = (id, name, type) => ({ id, name, type, sign: name.toUpperCase() });
  const houses = [
    // North row
    house(230, 175, 180, 185, '#f6efe0', '#8b8f99', place(8, 'Windmill', 'mill')),
    house(620, 185, 190, 170, '#f6d9c4', '#8d7a62'),
    house(940, 175, 200, 185, '#f4f1ea', '#5d6b8a', place(3, 'Chapel', 'chapel')),
    house(1350, 175, 240, 180, '#f8ecc4', '#d98a1f', place(6, 'School')),
    house(1740, 185, 180, 170, '#dbe8cf', '#8d7a62'),
    // Above Market Road
    house(175, 640, 180, 170, '#e8d5ee', '#8d7a62'),
    house(520, 615, 200, 190, '#f3dfb6', '#c2452d', place(2, 'Bakery')),
    house(805, 610, 210, 195, '#e9eef2', '#2f68b0', place(1, 'Post Office')),
    house(1395, 605, 230, 200, '#efe3c8', '#8a3f7d', place(4, 'Inn')),
    house(1710, 630, 185, 175, '#e9eef2', '#8d7a62'),
    house(2045, 635, 175, 170, '#f4d0c8', '#8d7a62'),
    // Above South Road
    house(175, 1085, 190, 185, '#f6e3b4', '#a8791c', place(9, 'Farmhouse')),
    house(540, 1095, 190, 175, '#dbe8cf', '#8d7a62'),
    house(830, 1085, 210, 185, '#eef6e8', '#3d8a52', place(7, 'Healer')),
    house(1390, 1085, 215, 185, '#d9d3cc', '#41414c', place(5, 'Smithy')),
    house(1710, 1095, 180, 175, '#f8ecc4', '#8d7a62'),
    house(2045, 1095, 175, 175, '#d8eef2', '#1f8c8c', place(10, "Fisher's Hut")),
  ];
  const destinations = houses.filter((h) => h.id).sort((a, b) => a.id - b.id);

  // Narrow lanes: two shortcuts between the roads, an orchard loop, and the door steps.
  const lane = (name, ...points) => ({ name, width: 46, points });
  const doorRoad = (h) => (h.y + h.h < 420 ? 420 : h.y + h.h < 900 ? 900 : 1360);
  const paths = [
    lane("Baker's Walk", [765, 420], [765, 1360]),
    lane('Inn Walk', [1660, 420], [1660, 1360]),
    lane('Orchard Path', [765, 1360], [765, 1560], [1660, 1560], [1660, 1360]),
    lane('Farm Gate', [360, 1360], [360, 1450]),
    lane('Pond Steps', [1980, 1360], [1980, 1465]),
    ...houses.map((h) => lane(null, [h.x + h.w / 2, h.y + h.h - 10], [h.x + h.w / 2, doorRoad(h)])),
  ];

  const fountain = { x: 1200, y: 900, r: 52 };
  const well = { x: 620, y: 1035 };
  const lamps = [[1065, 825], [1335, 825], [1065, 1000], [1335, 1000], [485, 485], [1915, 485], [485, 1295], [1915, 1295]]
    .map(([x, y]) => ({ x, y }));
  const benches = [[1105, 775], [1295, 775], [1845, 1500]].map(([x, y]) => ({ x, y }));
  const mailboxes = [[1140, 1130]].map(([x, y]) => ({ x, y }));

  const mailPoint = { x: 975, y: 832 }; // letter collection, outside the Post Office

  // One villager beside each delivery door (the Post Office, id 1, is where mail starts).
  // Looks are [shirt, hair, hat or null].
  const villagers = [
    [2, 'Marta', ['#e9855b', '#7a4a2a', '#ffffff'], 'The flour cart arrives on Monday.', 'Monday! I will warm up the ovens.'],
    [3, 'Brother Aldo', ['#7a5a48', '#b9b2a6', null], 'The new bell rope is ready.', 'At last, the bell can ring again.'],
    [4, 'Rosa', ['#b4548f', '#3a2418', null], 'Please save two rooms for Friday.', 'Two rooms, with fresh sheets. Done!'],
    [5, 'Bram', ['#5f6472', '#2b2b2b', '#8a5a32'], 'Four horseshoes needed by noon.', 'By noon? I had better light the forge.'],
    [6, 'Miss Ivy', ['#4f8f8b', '#c0672f', null], 'The chalk and slates have shipped.', 'The children will be delighted.'],
    [7, 'Sage', ['#6fa352', '#e8d9a0', '#8d6bb0'], 'Could you spare some mint tea?', 'Of course. I picked it this morning.'],
    [8, 'Old Piet', ['#8b8f99', '#e8e8e8', '#4a5a78'], 'Strong winds are due this week.', 'Good! The sails will turn all week.'],
    [9, 'Hattie Hollin', ['#d1a13b', '#8a4b24', '#e6cf7a'], 'Your seed order is in.', 'Just in time for planting.'],
    [10, 'Finn', ['#2f8f9e', '#5a3a22', '#e8b23c'], 'The inn would like six trout.', 'Six trout! Off to the pond I go.'],
  ].map(([id, name, [shirt, hair, hat], message, thanks]) => {
    const place = destinations.find((d) => d.id === id);
    return { id, name, shirt, hair, hat, message, thanks, place, x: place.x + place.w / 2 + 46, y: place.y + place.h + 12 };
  });

  // Trouble on the roads: each covers the width of its street, slows you and costs points.
  const hazard = (type, name, x, y, r, warning) => ({ type, name, x, y, r, warning });
  const hazards = [
    hazard('geese', 'geese', 1355, 900, 55, 'Hissing geese! Safety bonus reduced.'),
    hazard('cart', 'broken cart', 1200, 640, 52, 'You squeeze past a broken cart. Safety bonus reduced.'),
    hazard('mud', 'mud', 900, 420, 47, 'Deep mud! Safety bonus reduced.'),
    hazard('dog', 'grumpy dog', 1075, 1360, 47, 'A grumpy dog! Safety bonus reduced.'),
    hazard('mud', 'mud', 765, 1150, 28, 'Deep mud! Safety bonus reduced.'),
    hazard('cart', 'broken cart', 1980, 660, 47, 'You squeeze past a broken cart. Safety bonus reduced.'),
    hazard('geese', 'geese', 1660, 640, 28, 'Hissing geese! Safety bonus reduced.'),
    hazard('dog', 'grumpy dog', 420, 1130, 47, 'A grumpy dog! Safety bonus reduced.'),
  ];

  // Fence around the farm field, with a gate gap on the top edge.
  const fences = [
    { x: field.x, y: field.y, len: 125, vertical: false },
    { x: field.x + 195, y: field.y, len: field.w - 195, vertical: false },
    { x: field.x, y: field.y + field.h, len: field.w, vertical: false },
    { x: field.x, y: field.y, len: field.h, vertical: true },
    { x: field.x + field.w, y: field.y, len: field.h, vertical: true },
  ];

  // Village boundary fence, in short pieces so it layers correctly around the player.
  const PIECE = 64;
  for (let x = bounds.left; x < bounds.right; x += PIECE) {
    const len = Math.min(PIECE, bounds.right - x);
    fences.push({ x, y: bounds.top, len, vertical: false }, { x, y: bounds.bottom, len, vertical: false });
  }
  for (let y = bounds.top; y < bounds.bottom; y += PIECE) {
    const len = Math.min(PIECE, bounds.bottom - y);
    fences.push({ x: bounds.left, y, len, vertical: true }, { x: bounds.right, y, len, vertical: true });
  }

  // Seeded random numbers, so the village looks the same on every visit.
  function makeRandom(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const random = makeRandom(1907);

  function distToSegment(px, py, [ax, ay], [bx, by]) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }

  // True when (x, y) is at least `gap` away from roads, buildings and water.
  function isClear(x, y, gap) {
    for (const route of [...roads, ...paths]) {
      for (let i = 1; i < route.points.length; i++) {
        if (distToSegment(x, y, route.points[i - 1], route.points[i]) < route.width / 2 + gap) return false;
      }
    }
    if (houses.some((h) => x > h.x - gap && x < h.x + h.w + gap && y > h.y - gap && y < h.y + h.h + gap + 30)) return false;
    if (Math.hypot(x - square.x, y - square.y) < square.r + gap) return false;
    if (((x - pond.x) / (pond.rx + gap)) ** 2 + ((y - pond.y) / (pond.ry + gap)) ** 2 < 1) return false;
    if (x > field.x - gap && x < field.x + field.w + gap && y > field.y - gap && y < field.y + field.h + gap) return false;
    const props = [...villagers, mailPoint, well, ...lamps, ...benches, ...mailboxes];
    return !props.some((p) => Math.hypot(x - p.x, y - p.y) < gap + 30);
  }

  const trees = [];
  function addTree(x, y) {
    trees.push({ x, y, size: 0.85 + random() * 0.4, kind: random() < 0.3 ? 'pine' : 'oak', phase: random() * 6.28 });
  }

  // Dense ring of forest around the edge of the map.
  for (let x = 30; x < width; x += 74) {
    for (const y of [50, 118, height - 70, height - 5]) {
      const tx = x + random() * 34 - 17;
      if (isClear(tx, y, 30)) addTree(tx, y + random() * 24 - 12);
    }
  }
  for (let y = 190; y < height - 100; y += 76) {
    for (const x of [35, 105, width - 105, width - 35]) {
      const ty = y + random() * 30 - 15;
      if (isClear(x, ty, 30)) addTree(x + random() * 24 - 12, ty);
    }
  }
  // Scattered trees inside the village.
  for (let i = 0; i < 900 && trees.length < 320; i++) {
    const x = 150 + random() * (width - 300);
    const y = 180 + random() * (height - 300);
    // Keep a little space between trunks, and keep canopies off the rooftops.
    if (isClear(x, y, 58) && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < 88) &&
        !houses.some((h) => x > h.x - 60 && x < h.x + h.w + 60 && y > h.y - 20 && y < h.y + h.h + 130)) {
      addTree(x, y);
    }
  }

  // Small decorations that the player walks over.
  function scatter(count, gap, make) {
    const list = [];
    for (let i = 0; i < count * 4 && list.length < count; i++) {
      const x = random() * width;
      const y = random() * height;
      if (isClear(x, y, gap)) list.push(make(x, y));
    }
    return list;
  }
  const flowerColors = ['#ffffff', '#ffd84d', '#ff8fb1', '#b79cff', '#ff6b5e'];
  const flowers = scatter(260, 8, (x, y) => ({ x, y, color: flowerColors[(random() * flowerColors.length) | 0] }));
  const tufts = scatter(700, 4, (x, y) => ({ x, y }));
  const bushes = scatter(70, 26, (x, y) => ({ x, y, size: 0.7 + random() * 0.6 }));

  // Solid shapes, fitted to what is drawn: rectangles, circles and ellipses.
  const box = (left, top, right, bottom) => ({ type: 'box', left, top, right, bottom });
  const circle = (x, y, r) => ({ type: 'oval', x, y, rx: r, ry: r });
  const oval = (x, y, rx, ry) => ({ type: 'oval', x, y, rx, ry });
  const solids = [
    // Whole buildings, roof included, so the messenger never disappears inside one.
    ...houses.map((h) => box(h.x, h.y + (h.type === 'chapel' ? -20 : 14), h.x + h.w, h.y + h.h)),
    ...fences.map((f) => (f.vertical ? box(f.x - 5, f.y, f.x + 5, f.y + f.len) : box(f.x, f.y - 8, f.x + f.len, f.y + 2))),
    ...benches.map((b) => box(b.x - 32, b.y - 18, b.x + 32, b.y + 2)),
    ...trees.map((t) => circle(t.x, t.y - 5, 11 * t.size)),
    ...bushes.map((b) => oval(b.x, b.y - 9 * b.size, 22 * b.size, 11 * b.size)),
    ...lamps.map((l) => circle(l.x, l.y - 3, 7)),
    ...mailboxes.map((m) => box(m.x - 12, m.y - 9, m.x + 12, m.y + 1)),
    ...villagers.map((v) => circle(v.x, v.y - 4, 11)),
    box(mailPoint.x - 18, mailPoint.y - 16, mailPoint.x + 18, mailPoint.y + 2),
    box(well.x - 30, well.y - 36, well.x + 30, well.y),
    oval(fountain.x, fountain.y + 5, fountain.r, 36),
    oval(pond.x, pond.y, pond.rx + 4, pond.ry + 4),
  ];

  // How to move a circle of radius r at (x, y) out of one shape, or null if clear of it.
  function pushOut(s, x, y, r) {
    if (s.type === 'oval') {
      const dx = x - s.x;
      const dy = y - s.y;
      const k = Math.hypot(dx / (s.rx + r), dy / (s.ry + r));
      if (k >= 1) return null;
      return k ? { x: s.x + dx / (k - 1e-4), y: s.y + dy / (k - 1e-4) } : { x, y: s.y + s.ry + r + 0.01 };
    }
    if (x <= s.left - r || x >= s.right + r || y <= s.top - r || y >= s.bottom + r) return null;
    const nx = Math.max(s.left, Math.min(x, s.right));
    const ny = Math.max(s.top, Math.min(y, s.bottom));
    const d = Math.hypot(x - nx, y - ny);
    if (d >= r) return null;
    // Outside the box: push straight away from the nearest point, which rounds off corners.
    if (d > 0) return { x: nx + ((x - nx) * (r + 0.01)) / d, y: ny + ((y - ny) * (r + 0.01)) / d };
    // Centre inside the box: leave by the nearest side.
    return [
      { x: s.left - r - 0.01, y, depth: x - s.left }, { x: s.right + r + 0.01, y, depth: s.right - x },
      { x, y: s.top - r - 0.01, depth: y - s.top }, { x, y: s.bottom + r + 0.01, depth: s.bottom - y },
    ].sort((a, b) => a.depth - b.depth)[0];
  }

  const outside = (x, y, r) => x < bounds.left + r || y < bounds.top + r || x > bounds.right - r || y > bounds.bottom - r;

  // Would a circle of radius r at (x, y) overlap something solid?
  function isBlocked(x, y, r) {
    return outside(x, y, r) || solids.some((s) => pushOut(s, x, y, r));
  }

  // The nearest free spot to where the messenger wants to be, or null if wedged.
  function resolve(x, y, r) {
    for (let pass = 0; pass < 4; pass++) {
      x = Math.max(bounds.left + r, Math.min(bounds.right - r, x));
      y = Math.max(bounds.top + r, Math.min(bounds.bottom - r, y));
      let moved = false;
      for (const s of solids) {
        const out = pushOut(s, x, y, r);
        if (out) { ({ x, y } = out); moved = true; }
      }
      if (!moved) return { x, y };
    }
    return isBlocked(x, y, r) ? null : { x, y };
  }

  function placeName(x, y) {
    const door = destinations.find((h) => Math.hypot(x - (h.x + h.w / 2), y - (h.y + h.h)) < 100);
    if (door) return door.id + ' · ' + door.name;
    if (Math.hypot(x - square.x, y - square.y) < square.r + 20) return 'Village Square';
    for (const route of [...roads, ...paths]) {
      if (!route.name) continue;
      for (let i = 1; i < route.points.length; i++) {
        if (distToSegment(x, y, route.points[i - 1], route.points[i]) < route.width / 2 + 6) return route.name;
      }
    }
    return 'Village Green';
  }

  return {
    width, height, bounds, square, pond, field, roads, paths, houses, destinations, mailPoint, villagers, hazards, fountain, well,
    lamps, benches, mailboxes, fences, trees, flowers, tufts, bushes,
    spawn: { x: 1200, y: 1010 },
    makeRandom, isBlocked, resolve, placeName,
  };
})();
