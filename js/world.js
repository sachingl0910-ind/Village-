// World layout: where everything is, and what blocks movement. No drawing here.
window.VM = window.VM || {};

VM.World = (() => {
  const width = 2400;
  const height = 1800;

  const square = { x: 1200, y: 900, r: 190 };
  const pond = { x: 2050, y: 1440, rx: 170, ry: 110 };
  // The playable area. The forest outside it is scenery only.
  const bounds = { left: 150, top: 160, right: 2250, bottom: 1690 };
  const field = { x: 180, y: 1410, w: 380, h: 240 };

  const roads = [
    { width: 110, points: [[-60, 900], [2460, 900]] },
    { width: 100, points: [[1200, -60], [1200, 1860]] },
  ];

  // x/y is the top-left of the whole drawing (roof included). The door is bottom-centre.
  const houses = [
    { x: 260, y: 520, w: 220, h: 190, wall: '#f3dfb6', roof: '#b4533c', sign: 'BAKERY' },
    { x: 620, y: 480, w: 200, h: 180, wall: '#e9eef2', roof: '#3f6f9e', sign: 'POST' },
    { x: 880, y: 240, w: 190, h: 170, wall: '#f6d9c4', roof: '#6d8f4e' },
    { x: 1380, y: 500, w: 230, h: 200, wall: '#efe3c8', roof: '#8a4f7d', sign: 'INN' },
    { x: 1780, y: 460, w: 200, h: 180, wall: '#dbe8cf', roof: '#a9713b' },
    { x: 1450, y: 190, w: 190, h: 170, wall: '#f8ecc4', roof: '#b4533c' },
    { x: 380, y: 1040, w: 210, h: 180, wall: '#e8d5ee', roof: '#57658f' },
    { x: 800, y: 1100, w: 200, h: 190, wall: '#f3dfb6', roof: '#3f7f78' },
    { x: 1440, y: 1070, w: 220, h: 190, wall: '#f4d0c8', roof: '#8d5a36', sign: 'SMITHY' },
    { x: 1840, y: 1050, w: 200, h: 180, wall: '#e9eef2', roof: '#b4533c' },
  ];

  // Footpaths joining each door to a road.
  const paths = [
    [[370, 700], [370, 900]],
    [[720, 650], [720, 900]],
    [[975, 400], [975, 465], [1200, 465]],
    [[1495, 690], [1495, 900]],
    [[1880, 630], [1880, 900]],
    [[1545, 350], [1545, 420], [1200, 420]],
    [[485, 1210], [485, 1255], [640, 1255], [640, 900]],
    [[900, 1280], [900, 1335], [1200, 1335]],
    [[1550, 1250], [1550, 1310], [1200, 1310]],
    [[1940, 1220], [1940, 1265], [1780, 1265], [1780, 900]],
    [[2090, 900], [2090, 1345]],
    [[340, 900], [340, 1405]],
  ].map((points) => ({ width: 46, points }));

  const fountain = { x: 1200, y: 900, r: 52 };
  const well = { x: 760, y: 1030 };
  const lamps = [[1075, 775], [1325, 775], [1075, 1025], [1325, 1025], [560, 830], [1700, 970], [2070, 830]]
    .map(([x, y]) => ({ x, y }));
  const benches = [[1100, 735], [1300, 735], [1990, 1312]].map(([x, y]) => ({ x, y }));
  const mailboxes = [[655, 690], [1140, 1130]].map(([x, y]) => ({ x, y }));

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
    const props = [well, ...lamps, ...benches, ...mailboxes];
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

  // Anything solid: rectangles {x, y, w, h} and circles {x, y, r}.
  const solidRects = [
    ...houses.map((h) => ({ x: h.x + 6, y: h.y + h.h * 0.38, w: h.w - 12, h: h.h * 0.62 })),
    ...fences.map((f) => (f.vertical ? { x: f.x - 5, y: f.y, w: 10, h: f.len } : { x: f.x, y: f.y - 8, w: f.len, h: 10 })),
    ...benches.map((b) => ({ x: b.x - 30, y: b.y - 12, w: 60, h: 14 })),
  ];
  const solidCircles = [
    ...trees.map((t) => ({ x: t.x, y: t.y - 4, r: 13 * t.size })),
    ...bushes.map((b) => ({ x: b.x, y: b.y - 6, r: 14 * b.size })),
    ...lamps.map((l) => ({ x: l.x, y: l.y - 3, r: 7 })),
    ...mailboxes.map((m) => ({ x: m.x, y: m.y - 3, r: 10 })),
    { x: fountain.x, y: fountain.y, r: fountain.r },
    { x: well.x, y: well.y - 12, r: 30 },
  ];

  // Would a circle of radius r at (x, y) overlap something solid?
  function isBlocked(x, y, r) {
    if (x < bounds.left + r || y < bounds.top + r || x > bounds.right - r || y > bounds.bottom - r) return true;
    if (((x - pond.x) / (pond.rx + r)) ** 2 + ((y - pond.y) / (pond.ry + r)) ** 2 < 1) return true;
    for (const s of solidRects) {
      const nx = Math.max(s.x, Math.min(x, s.x + s.w));
      const ny = Math.max(s.y, Math.min(y, s.y + s.h));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
    return solidCircles.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < (r + c.r) ** 2);
  }

  const signNames = { BAKERY: 'Bakery', POST: 'Post Office', INN: 'The Sleepy Inn', SMITHY: 'Smithy' };

  function placeName(x, y) {
    const house = houses.find((h) => h.sign && Math.hypot(x - (h.x + h.w / 2), y - (h.y + h.h)) < 110);
    if (house) return signNames[house.sign];
    if (Math.hypot(x - square.x, y - square.y) < square.r + 20) return 'Village Square';
    if (Math.hypot(x - pond.x, y - pond.y) < 300) return 'Lily Pond';
    if (x < field.x + field.w + 80 && y > field.y - 80) return 'Meadow Farm';
    if (Math.abs(y - 900) < 70) return 'Market Road';
    if (Math.abs(x - 1200) < 70) return 'Chapel Lane';
    return 'Village Green';
  }

  return {
    width, height, bounds, square, pond, field, roads, paths, houses, fountain, well,
    lamps, benches, mailboxes, fences, trees, flowers, tufts, bushes,
    spawn: { x: 1200, y: 1010 },
    makeRandom, isBlocked, placeName,
  };
})();
