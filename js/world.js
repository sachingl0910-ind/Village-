// World layout: where everything is, and what blocks movement. No drawing here.
window.VM = window.VM || {};

VM.World = (() => {
  // Level 1 is the tutorial; add ?level=2 to the address for the full village.
  const levelId = /[?&]level=2\b/.test((window.location && window.location.search) || '') ? 2 : 1;

  const road = (name, width, ...points) => ({ name, width, points });
  const lane = (name, ...points) => ({ name, width: 46, points });
  // x/y is the top-left of the whole drawing (roof included). The door is bottom-centre.
  // Delivery destinations have an id, a name and their own roof colour. The rest are cottages.
  const house = (x, y, w, h, wall, roof, extra) => ({ x, y, w, h, wall, roof, ...extra });
  const place = (id, name, type) => ({ id, name, type, sign: name.toUpperCase() });
  const hazard = (type, name, x, y, r, warning, stage = 1) => ({ type, name, x, y, r, warning, stage });
  const spots = (list) => list.map(([x, y]) => ({ x, y }));

  // Moving obstacles. Patrols travel from one point to the other and back; r is the danger radius.
  const SIZES = { cart: [24, 11], sheep: [20, 10], barrel: [14, 9], dog: [15, 8], goose: [12, 8], cow: [25, 11], spout: [22, 14] };
  const sized = (type) => ({ type, rx: SIZES[type][0], ry: SIZES[type][1], r: SIZES[type][0] });
  const patrol = (type, name, from, to, speed, pause, stage = 1) => ({ ...sized(type), name, from, to, speed, pause, stage });
  const spout = (at, offset, stage) => ({ ...sized('spout'), name: 'burst pipe', from: at, to: at, quiet: 2.5, warn: 1.2, spray: 1.8, offset, stage });
  // Animals wander anywhere inside a zone [left, top, right, bottom].
  const roam = (type, name, zone, speed, stage) => {
    const [x1, y1, x2, y2] = zone;
    const flat = x2 - x1 >= y2 - y1;
    const from = flat ? [x1, (y1 + y2) / 2] : [(x1 + x2) / 2, y1];
    const to = flat ? [x2, (y1 + y2) / 2] : [(x1 + x2) / 2, y2];
    return { ...sized(type), name, zone, from, to, speed, stage };
  };
  // Something falls across the road at one of several spots [x, y, roadRunsUpAndDown].
  const blockage = (name, spots, first, stage) => ({ name, spots, warn: 4, stage, stage_: 'away', left: first, x: -999, y: -999, vertical: false, closed: false });

  const gate = (x, y, vertical, offset, stage) => ({ x, y, vertical, offset, stage, open: 14, shut: 9, closed: false, left: 14 - offset });
  const pair = (a, b, stage) => [gate(...a, 0, stage), gate(...b, 11.5, stage)];

  // ---------- Level 1: a small village for learning the job ----------
  const tutorialVillage = () => ({
    seconds: 90,
    width: 1500,
    height: 1200,
    bounds: { left: 150, top: 160, right: 1350, bottom: 1090 },
    square: { x: 750, y: 700, r: 130 },
    pond: { x: 1100, y: 950, rx: 130, ry: 80 },
    field: { x: 200, y: 820, w: 300, h: 200 },
    spawn: { x: 750, y: 820 },
    roads: [
      road('North Lane', 90, [420, 420], [1110, 420]),
      road('Market Road', 100, [250, 700], [1250, 700]),
      road('West Lane', 90, [420, 420], [420, 700]),
      road('Post Walk', 90, [750, 420], [750, 940]),
      road('East Lane', 90, [1110, 420], [1110, 700]),
    ],
      houses: [
      house(470, 450, 200, 185, '#e9eef2', '#2f68b0', place(1, 'Post Office')),
      house(190, 455, 175, 180, '#f3dfb6', '#c2452d', place(2, 'Bakery')),
      house(860, 450, 190, 185, '#efe3c8', '#8a3f7d', place(3, 'Inn')),
      house(800, 175, 220, 185, '#f8ecc4', '#d98a1f', place(4, 'School')),
      house(470, 180, 190, 180, '#dbe8cf', '#8d7a62'),
    ],
    lanes: [],
    fountain: { x: 750, y: 700, r: 52 },
    well: { x: 640, y: 890 },
    lamps: spots([[590, 775], [910, 775], [1045, 775], [340, 775]]),
    benches: spots([[645, 790], [855, 790]]),
    mailboxes: [],
    mailPoint: { x: 690, y: 605 },
    villagers: [
      [2, 'Marta', ['#e9855b', '#7a4a2a', '#ffffff'], 'The flour cart arrives on Monday.', 'Monday! I will warm up the ovens.'],
      [3, 'Rosa', ['#b4548f', '#3a2418', null], 'Please save two rooms for Friday.', 'Two rooms, with fresh sheets. Done!'],
      [4, 'Miss Ivy', ['#4f8f8b', '#c0672f', null], 'The chalk and slates have shipped.', 'The children will be delighted.'],
    ],
    hazards: [hazard('mud', 'mud', 750, 545, 47, 'Deep mud! It slows you down and costs safety points.')],
    movers: [patrol('sheep', 'sheep crossing', [875, 645], [875, 755], 40, 2)],
    labels: [['North Lane', 600, 420], ['Market Road', 320, 700], ['West Lane', 420, 560, true], ['Post Walk', 750, 870, true], ['East Lane', 1110, 560, true]],
  });

  // ---------- Level 2: the full village ----------
  const bigVillage = () => ({
    seconds: 210,
    width: 3000,
    height: 2080,
    bounds: { left: 150, top: 160, right: 2850, bottom: 1970 },
    square: { x: 1200, y: 900, r: 150 },
    pond: { x: 2300, y: 1560, rx: 150, ry: 95 },
    field: { x: 170, y: 1450, w: 200, h: 200 },
    spawn: { x: 1200, y: 1010 },
    // Three roads across and three down, so there is always another way round.
    roads: [
      road('North Road', 90, [250, 420], [2750, 420]),
      road('Market Road', 110, [-60, 900], [3060, 900]),
      road('South Road', 90, [250, 1360], [2750, 1360]),
      road('Lower Road', 90, [250, 1860], [2750, 1860]),
      road('West Lane', 90, [420, 420], [420, 1860]),
      road('Chapel Lane', 100, [1200, -60], [1200, 2140]),
      road('East Lane', 90, [1980, 420], [1980, 1860]),
      road('Orchard Road', 90, [2600, 420], [2600, 1860]),
    ],
    houses: [
      // North row
      house(230, 175, 180, 185, '#f6efe0', '#8b8f99', place(8, 'Windmill', 'mill')),
      house(620, 185, 190, 170, '#f6d9c4', '#c2477a', place(11, 'Tailor')),
      house(940, 175, 200, 185, '#f4f1ea', '#5d6b8a', place(3, 'Chapel', 'chapel')),
      house(1350, 175, 240, 180, '#f8ecc4', '#d98a1f', place(6, 'School')),
      house(1740, 185, 180, 170, '#dbe8cf', '#8d7a62'),
      // Above Market Road
      house(175, 640, 180, 170, '#e8d5ee', '#8d7a62'),
      house(520, 615, 200, 190, '#f3dfb6', '#c2452d', place(2, 'Bakery')),
      house(805, 610, 210, 195, '#e9eef2', '#2f68b0', place(1, 'Post Office')),
      house(1395, 605, 230, 200, '#efe3c8', '#8a3f7d', place(4, 'Inn')),
      house(1710, 630, 185, 175, '#e9eef2', '#4b4a9e', place(12, 'Library')),
      house(2045, 635, 175, 170, '#f4d0c8', '#d4b21c', place(13, 'Beekeeper')),
      // Above South Road
      house(175, 1085, 190, 185, '#f6e3b4', '#a8791c', place(9, 'Farmhouse')),
      house(540, 1095, 190, 175, '#dbe8cf', '#8d7a62'),
      house(830, 1085, 210, 185, '#eef6e8', '#3d8a52', place(7, 'Healer')),
      house(1390, 1085, 215, 185, '#d9d3cc', '#41414c', place(5, 'Smithy')),
      house(1710, 1095, 180, 175, '#f8ecc4', '#8d7a62'),
      house(2045, 1095, 175, 175, '#d8eef2', '#1f8c8c', place(10, "Fisher's Hut")),
      // The eastern and lower districts
      house(2280, 185, 190, 170, '#f6d9c4', '#8d7a62'),
      house(2660, 635, 170, 170, '#e8d5ee', '#8d7a62'),
      house(2280, 1090, 190, 175, '#dbe8cf', '#8d7a62'),
      house(2665, 1085, 170, 175, '#eef6e8', '#6b8e23', place(16, 'Shepherd')),
      house(850, 1630, 190, 175, '#f8e0ea', '#a3324f', place(15, 'Weaver')),
      house(1350, 1630, 200, 175, '#f8ecc4', '#8d7a62'),
      house(2250, 1630, 190, 175, '#d8eef2', '#2c4a7c', place(14, 'Ferry House')),
      house(2660, 1630, 170, 175, '#e9eef2', '#8d7a62'),
    ],
    // Shortcuts between the roads and an orchard loop.
    lanes: [
      lane("Baker's Walk", [765, 420], [765, 1360]),
      lane('Inn Walk', [1660, 420], [1660, 1360]),
      lane('Orchard Path', [765, 1360], [765, 1560], [1660, 1560], [1660, 1360]),
      lane('Farm Gate', [330, 1360], [330, 1460]),
      lane('Pond Steps', [2300, 1360], [2300, 1470]),
      lane('Hill Cut', [1980, 420], [2600, 900]),
      lane('Meadow Cut', [765, 1560], [420, 1860]),
      lane('Ferry Cut', [1660, 1560], [1980, 1860]),
      lane('Weir Walk', [765, 1560], [765, 1860]),
    ],
    fountain: { x: 1200, y: 900, r: 52 },
    well: { x: 620, y: 1035 },
    lamps: spots([[1065, 825], [1335, 825], [1065, 1000], [1335, 1000], [485, 485], [1915, 485], [485, 1295], [1915, 1295]]),
    benches: spots([[1105, 775], [1295, 775], [1845, 1500]]),
    mailboxes: spots([[1140, 1130]]),
    mailPoint: { x: 975, y: 832 },
    // Looks are [shirt, hair, hat or null].
    villagers: [
      [2, 'Marta', ['#e9855b', '#7a4a2a', '#ffffff'], 'The flour cart arrives on Monday.', 'Monday! I will warm up the ovens.'],
      [3, 'Brother Aldo', ['#7a5a48', '#b9b2a6', null], 'The new bell rope is ready.', 'At last, the bell can ring again.'],
      [4, 'Rosa', ['#b4548f', '#3a2418', null], 'Please save two rooms for Friday.', 'Two rooms, with fresh sheets. Done!'],
      [5, 'Bram', ['#5f6472', '#2b2b2b', '#8a5a32'], 'Four horseshoes needed by noon.', 'By noon? I had better light the forge.', 2],
      [6, 'Miss Ivy', ['#4f8f8b', '#c0672f', null], 'The chalk and slates have shipped.', 'The children will be delighted.', 2],
      [7, 'Sage', ['#6fa352', '#e8d9a0', '#8d6bb0'], 'Could you spare some mint tea?', 'Of course. I picked it this morning.'],
      [8, 'Old Piet', ['#8b8f99', '#e8e8e8', '#4a5a78'], 'Strong winds are due this week.', 'Good! The sails will turn all week.', 3],
      [9, 'Hattie Hollin', ['#d1a13b', '#8a4b24', '#e6cf7a'], 'Your seed order is in.', 'Just in time for planting.', 3],
      [10, 'Finn', ['#2f8f9e', '#5a3a22', '#e8b23c'], 'The inn would like six trout.', 'Six trout! Off to the pond I go.', 3],
      [11, 'Nell', ['#c2477a', '#1f1410', null], 'Your blue thread has arrived.', 'Now I can finish the wedding coat.', 2],
      [12, 'Mr Quill', ['#4b4a9e', '#d9d4c8', '#2b2b2b'], 'Two books are overdue at the school.', 'I shall remind them politely.', 2],
      [13, 'Bea', ['#d4b21c', '#6b3a1c', '#fff1cc'], 'The baker wants three jars of honey.', 'Fresh from the hive this week!', 3],
      [14, 'Captain Rowe', ['#2c4a7c', '#c9c4ba', '#1f2f4f'], 'The river is rising. Tie up the ferry.', 'Aye, I will see to the ropes.', 3],
      [15, 'Wenna', ['#a3324f', '#5a2a1a', null], 'Ten fleeces are ready for you.', 'The loom will be busy!', 3],
      [16, 'Old Tam', ['#6b8e23', '#e8e8e8', '#8a5a32'], 'A stray lamb was seen by the mill.', 'That rascal. Thank you!', 3],
    ],
    hazards: [
      hazard('geese', 'geese', 1355, 900, 55, 'Hissing geese! They bite, so keep clear.'),
      hazard('cart', 'broken cart', 1200, 640, 52, 'You squeeze past a broken cart. Safety bonus reduced.'),
      hazard('mud', 'mud', 900, 420, 47, 'Deep mud! Safety bonus reduced.', 2),
      hazard('dog', 'grumpy dog', 1075, 1360, 47, 'A grumpy dog! It bites, so keep clear.', 2),
      hazard('mud', 'mud', 765, 1150, 28, 'Deep mud! Safety bonus reduced.', 3),
      hazard('cart', 'broken cart', 1980, 660, 47, 'You squeeze past a broken cart. Safety bonus reduced.', 3),
      hazard('geese', 'geese', 1660, 640, 28, 'Hissing geese! They bite, so keep clear.', 2),
      hazard('dog', 'grumpy dog', 420, 1130, 47, 'A grumpy dog! It bites, so keep clear.', 3),
    ],
    movers: [
      patrol('cart', 'hay cart', [1300, 900], [1850, 900], 90, 1),
      patrol('sheep', 'sheep crossing', [1143, 520], [1257, 520], 40, 2),
      patrol('barrel', 'rolling barrel', [1270, 420], [1850, 420], 120, 0.8, 2),
      patrol('sheep', 'sheep crossing', [1330, 1310], [1330, 1410], 40, 2, 2),
      patrol('cart', 'hay cart', [480, 1360], [1100, 1360], 100, 1, 3),
      patrol('barrel', 'rolling barrel', [420, 500], [420, 1000], 130, 0.8, 3),
      spout([1980, 1240], 0, 3),
      patrol('cart', 'hay cart', [1300, 1860], [1850, 1860], 95, 1, 2),
      patrol('barrel', 'rolling barrel', [2600, 500], [2600, 800], 125, 0.8, 3),
      roam('dog', 'stray dog', [1400, 1340, 1620, 1380], 70, 1),
      roam('goose', 'loose goose', [2300, 405, 2540, 435], 55, 2),
      roam('cow', 'wandering cow', [520, 1845, 740, 1875], 35, 2),
      roam('dog', 'stray dog', [2585, 1450, 2615, 1700], 75, 3),
      spout([765, 700], 2.5, 3),
    ],
    // `vertical` means the gate sits on a road running up and down.
    gates: [
      ...pair([1900, 900, false], [1900, 420, false], 1),
      ...pair([1200, 1150, true], [765, 1050, true], 2),
      ...pair([1980, 1080, true], [2600, 1100, true], 3),
      blockage('Fallen tree', [[700, 900, false], [1750, 1360, false], [2200, 420, false]], 6, 2),
      blockage('Fallen branch', [[420, 1180, true], [2050, 1860, false], [2460, 1360, false]], 9, 3),
    ],
    labels: [
      ['North Road', 1010, 420], ['Market Road', 600, 900], ['South Road', 1420, 1360],
      ['West Lane', 420, 535, true], ['Chapel Lane', 1200, 570, true], ['East Lane', 1980, 1060, true],
      ["Baker's Walk", 765, 1040, true], ['Inn Walk', 1660, 1040, true], ['Orchard Path', 970, 1560],
      ['Lower Road', 1500, 1860], ['Orchard Road', 2600, 1200, true],
    ],
  });

  const layout = levelId === 2 ? bigVillage() : tutorialVillage();
  const { width, height, square, pond, field, bounds, roads, houses, fountain, well, lamps, benches, mailboxes, mailPoint } = layout;
  // Only the hazards for the current delivery round are out on the roads.
  const hazards = [];
  const movers = [];
  const gates = [];
  const setStage = (stage) => {
    hazards.splice(0, hazards.length, ...layout.hazards.filter((h) => h.stage <= stage));
    movers.splice(0, movers.length, ...layout.movers.filter((m) => m.stage <= stage));
    gates.splice(0, gates.length, ...(layout.gates || []).filter((g) => g.stage <= stage));
  };
  setStage(1);
  const destinations = houses.filter((h) => h.id).sort((a, b) => a.id - b.id);

  // Footpaths: the level's own lanes, then a doorstep path from each house to the road below it.
  const streetsAcross = roads.filter((r) => r.points[0][1] === r.points[1][1]).map((r) => r.points[0][1]);
  const doorRoad = (h) => Math.min(...streetsAcross.filter((y) => y > h.y + h.h));
  const paths = [
    ...layout.lanes,
    ...houses.map((h) => lane(null, [h.x + h.w / 2, h.y + h.h - 10], [h.x + h.w / 2, doorRoad(h)])),
  ];

  // One villager beside each delivery door (the Post Office, id 1, is where mail starts).
  const villagers = layout.villagers.map(([id, name, [shirt, hair, hat], message, thanks, stage = 1]) => {
    const place = destinations.find((d) => d.id === id);
    return { id, name, shirt, hair, hat, message, thanks, stage, place, x: place.x + place.w / 2 + 46, y: place.y + place.h + 12 };
  });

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
  const amountOfTrees = (width * height) / (2400 * 1800);
  for (let i = 0; i < 900 * Math.max(1, amountOfTrees) && trees.length < 320 * Math.max(1, amountOfTrees); i++) {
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
  const amount = (width * height) / (2400 * 1800); // fewer decorations on a small map
  const flowers = scatter(260 * amount, 8, (x, y) => ({ x, y, color: flowerColors[(random() * flowerColors.length) | 0] }));
  const tufts = scatter(700 * amount, 4, (x, y) => ({ x, y }));
  const bushes = scatter(70 * amount, 26, (x, y) => ({ x, y, size: 0.7 + random() * 0.6 }));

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

  // A shut gate is solid. It reaches past the road on both sides.
  function gateBox(g) {
    const across = (g.vertical ? 50 : 55) + 36;
    const w = g.vertical ? across : 8;
    const h = g.vertical ? 8 : across;
    return box(g.x - w, g.y - h, g.x + w, g.y + h);
  }
  const shutGates = () => gates.filter((g) => g.closed).map(gateBox);

  // Solid shapes sorted into square cells, so a check only tests its neighbourhood.
  const CELL = 128;
  const REACH = 32; // larger than any radius that is checked
  const cells = new Map();
  for (const s of solids) {
    const [l, t, r, b] = s.type === 'box' ? [s.left, s.top, s.right, s.bottom] : [s.x - s.rx, s.y - s.ry, s.x + s.rx, s.y + s.ry];
    for (let cx = Math.floor((l - REACH) / CELL); cx <= Math.floor((r + REACH) / CELL); cx++) {
      for (let cy = Math.floor((t - REACH) / CELL); cy <= Math.floor((b + REACH) / CELL); cy++) {
        const id = cx + ',' + cy;
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(s);
      }
    }
  }
  const nearby = (x, y) => cells.get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL)) || [];

  const outside = (x, y, r) => x < bounds.left + r || y < bounds.top + r || x > bounds.right - r || y > bounds.bottom - r;

  // Would a circle of radius r at (x, y) overlap something solid?
  function isBlocked(x, y, r) {
    return outside(x, y, r) || nearby(x, y).some((s) => pushOut(s, x, y, r)) || shutGates().some((s) => pushOut(s, x, y, r));
  }

  // The nearest free spot to where the messenger wants to be, or null if wedged.
  function resolve(x, y, r) {
    for (let pass = 0; pass < 4; pass++) {
      x = Math.max(bounds.left + r, Math.min(bounds.right - r, x));
      y = Math.max(bounds.top + r, Math.min(bounds.bottom - r, y));
      let moved = false;
      for (const s of [...nearby(x, y), ...shutGates()]) {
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
    width, height, bounds, square, pond, field, roads, paths, houses, destinations, mailPoint, villagers, hazards, movers, gates, gateBox, setStage, fountain, well,
    lamps, benches, mailboxes, fences, trees, flowers, tufts, bushes,
    spawn: layout.spawn, level: levelId, seconds: layout.seconds, labels: layout.labels,
    makeRandom, isBlocked, resolve, placeName,
  };
})();
