// Letters, route planning, scoring and the mail HUD.
window.VM = window.VM || {};

VM.createMail = (player, map, timer) => {
  const W = VM.World;
  const Routes = VM.Routes;
  const REACH = 60; // how close the messenger must be to interact
  const BASE = 100; // points for any delivery
  const SHORT_MAX = 60; // extra for a short trip
  const SAFE_MAX = 60; // extra for a safe trip
  const HAZARD_COST = 30;
  const COLORS = ['#1f6feb', '#e8590c', '#8a2be2'];
  const $ = (id) => document.getElementById(id);

  // Each villager is waiting for one message.
  const letters = W.villagers.map((v) => ({ villager: v, place: v.place, to: v.name, text: v.message, delivered: false }));
  let collected = false;
  let score = 0;
  let over = false; // the round has ended, won or lost

  let target = null; // letter being delivered
  let options = []; // routes offered for it
  let preview = -1; // route highlighted in the planner
  let chosen = null; // route being followed
  // A trip runs from the last pickup or delivery. Re-planning does not reset it.
  let trip = null;
  let last = [player.x, player.y];
  let noteShownAt = null;
  let toastTimer = 0;
  let cardTimer = 0;

  const toast = $('toast');
  const card = $('confirm');
  const panel = $('letters');
  const button = $('action');

  panel.open = false;

  function say(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
  }

  const paces = (length) => Math.round(length / 20);
  const startTrip = () => { trip = { from: [player.x, player.y], walked: 0, hit: new Set() }; };
  const door = (place) => [place.x + place.w / 2, place.y + place.h + 20];

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  // ---------- HUD and planner panel ----------

  function refresh() {
    const waiting = letters.filter((l) => !l.delivered);
    $('bag-count').textContent = collected ? waiting.length : 0;
    $('remaining-count').textContent = waiting.length + ' of ' + letters.length;
    $('score').textContent = score;
    $('route-status').textContent = !collected ? 'Collect the mail at the Post Office.'
      : !waiting.length ? 'Round complete!'
      : over ? 'Out of time.'
      : chosen ? 'To ' + target.to + ' · ' + chosen.label + ' · hazards hit: ' + trip.hit.size
      : 'Press P to plan your next route.';

    const list = $('letter-list');
    list.replaceChildren();
    for (const letter of collected ? letters : []) {
      const item = element('li', '', letter.delivered ? 'done' : '');
      item.append(
        element('strong', (letter.delivered ? '✓ ' : '') + letter.place.id + ' · ' + letter.place.name + ' (' + letter.to + ')'),
        element('span', letter.text),
      );
      list.append(item);
    }
    renderPlanner();
  }

  function renderPlanner() {
    const box = $('planner');
    box.replaceChildren();
    $('legend').hidden = collected;
    $('map-title').textContent = !collected ? 'Delivery destinations' : target ? 'Choose a route' : 'Who is next?';
    if (!collected) return;

    if (!target) {
      for (const letter of letters.filter((l) => !l.delivered)) {
        const pick = element('button', letter.place.id + ' · ' + letter.to + ', ' + letter.place.name, 'choice');
        pick.type = 'button';
        pick.addEventListener('click', () => select(letter));
        box.append(pick);
      }
      return;
    }

    box.append(element('p', 'To ' + target.to + ' at the ' + target.place.name));
    options.forEach((route, i) => {
      const pick = element('button', '', 'choice route');
      pick.type = 'button';
      pick.style.borderLeftColor = COLORS[i];
      const risks = route.hazards.length ? route.hazards.map((h) => h.name).join(', ') : 'no hazards';
      pick.append(element('strong', route.label + ' · ' + paces(route.length) + ' paces'), element('span', risks));
      for (const type of ['mouseenter', 'focus']) pick.addEventListener(type, () => { preview = i; });
      for (const type of ['mouseleave', 'blur']) pick.addEventListener(type, () => { preview = -1; });
      pick.addEventListener('click', () => follow(route));
      box.append(pick);
    });
    const back = element('button', '← Other recipient', 'choice');
    back.type = 'button';
    back.addEventListener('click', () => { target = chosen = null; options = []; refresh(); });
    box.append(back);
  }

  function select(letter) {
    target = letter;
    chosen = null;
    preview = -1;
    options = Routes.plan([player.x, player.y], door(letter.place));
    refresh();
  }

  function follow(route) {
    chosen = route;
    map.toggle(false);
    refresh();
    say('Route set. Follow the dotted line to ' + target.to + '.');
  }

  // Routes are recalculated from where the messenger is each time the planner opens.
  function onMapOpen() {
    if (target) {
      options = Routes.plan([player.x, player.y], door(target.place));
      refresh();
    }
  }

  // ---------- Collecting and delivering ----------

  const near = (x, y) => Math.hypot(player.x - x, player.y - y) < REACH;
  const canCollect = () => !collected && near(W.mailPoint.x, W.mailPoint.y);

  function interact() {
    if (over || map.isOpen() || !canCollect()) return;
    collected = true;
    timer.start();
    startTrip();
    refresh();
    say('You collected ' + letters.length + ' letters. Choose who to visit first.');
    map.toggle(true);
  }

  window.addEventListener('keydown', (e) => {
    if (over || e.ctrlKey || e.metaKey || e.altKey || e.repeat || map.isOpen()) return;
    if (e.code !== 'KeyE' && e.code !== 'Space') return;
    e.preventDefault();
    interact();
  });
  button.addEventListener('click', () => {
    button.blur();
    if (canCollect()) interact();
    else map.toggle(true);
  });
  panel.addEventListener('toggle', () => panel.querySelector('summary').blur());

  function score_(trip, place) {
    // The shortest way from where this trip began sets the standard.
    const best = Math.min(...Routes.plan(trip.from, door(place)).map((r) => r.length));
    const extra = Math.max(0, trip.walked / best - 1.03);
    return {
      short: Math.round(SHORT_MAX * Math.max(0, 1 - 2 * extra)),
      safe: Math.max(0, SAFE_MAX - HAZARD_COST * trip.hit.size),
    };
  }

  function deliver(letter) {
    const bonus = score_(trip, letter.place);
    const points = BASE + bonus.short + bonus.safe;
    score += points;
    letter.delivered = true;
    const done = letters.filter((l) => l.delivered).length;
    const all = done === letters.length;
    $('confirm-title').textContent = all ? '★ All messages delivered!' : '✓ Message delivered! +' + points;
    $('confirm-who').textContent = letter.to + ': “' + letter.villager.thanks + '”';
    $('confirm-reply').textContent = 'Delivery ' + BASE + ' · Short route +' + bonus.short + ' · Safe route +' + bonus.safe;
    $('confirm-progress').textContent = all
      ? 'Final score ' + score + ' of ' + letters.length * (BASE + SHORT_MAX + SAFE_MAX)
      : done + ' of ' + letters.length + ' delivered · Press P to plan the next';
    toast.hidden = true;
    card.hidden = false;
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { card.hidden = true; }, all ? 12000 : 6000);
    target = chosen = null;
    options = [];
    startTrip();
    refresh();
    if (all) finish(true);
  }

  // Ends the round, either with every letter delivered or with the clock at zero.
  function finish(won) {
    over = true;
    timer.stop();
    target = chosen = null;
    options = [];
    map.toggle(false);
    card.hidden = toast.hidden = button.hidden = true;
    const done = letters.filter((l) => l.delivered).length;
    $('end-title').textContent = won ? '★ All messages delivered!' : "⏰ Time's up!";
    $('end-summary').textContent = done + ' of ' + letters.length + ' messages delivered'
      + (won ? ' with ' + Math.ceil(timer.remaining()) + ' seconds to spare.' : '.');
    $('end-score').textContent = 'Score: ' + score;
    $('end-screen').hidden = false;
    $('play-again').focus();
    refresh();
  }

  timer.onExpire(() => finish(false));
  $('play-again').addEventListener('click', () => window.location.reload());

  const reached = (v) => near(v.x, v.y) || near(...door(v.place));

  function checkArrival() {
    const villager = W.villagers.find(reached);
    if (!villager) { noteShownAt = null; return; }
    const letter = letters.find((l) => l.villager === villager);
    if (collected && letter === target && chosen) { deliver(letter); return; }
    if (noteShownAt === villager || letter.delivered) return;
    noteShownAt = villager;
    say(villager.name + (collected ? ': “Plan a route to me first (press P).”' : ': “Any post? Collect the mail first.”'));
  }

  // Tracks the trip, applies hazards, delivers on arrival and updates the action button.
  function update() {
    if (over) return;
    const step = Math.hypot(player.x - last[0], player.y - last[1]);
    last = [player.x, player.y];
    const hazard = W.hazards.find((h) => Math.hypot(player.x - h.x, player.y - h.y) < h.r);
    player.drag = hazard ? 0.45 : 1;

    if (collected && letters.some((l) => !l.delivered)) {
      // Cutting across the grass counts as extra distance.
      if (step) trip.walked += step * (Routes.offRoad(player.x, player.y) ? 1.8 : 1);
      if (hazard && !trip.hit.has(hazard)) {
        trip.hit.add(hazard);
        say(hazard.warning);
        refresh();
      }
    }
    if (!map.isOpen()) checkArrival();

    const planning = collected && letters.some((l) => !l.delivered);
    const text = canCollect() ? 'Collect letters (E)' : planning && !chosen ? 'Plan route (P)' : '';
    button.hidden = map.isOpen() || !text;
    if (button.textContent !== text) button.textContent = text;
  }

  // ---------- Drawing ----------

  function envelope(c, x, y) {
    const { rect, stroke } = VM.Renderer;
    rect(c, x - 19, y - 13, 38, 26, '#8a5a32', 5);
    rect(c, x - 16, y - 10, 32, 20, '#fff8e6', 3);
    stroke(c, [[x - 15, y - 9], [x, y + 2], [x + 15, y - 9]], 2.5, '#d6483c');
  }

  // Envelope over the collection point, then over each villager still waiting.
  function draw(c, time) {
    const bounce = Math.sin(time * 3) * 5;
    if (!collected) { envelope(c, W.mailPoint.x, W.mailPoint.y - 92 + bounce); return; }
    for (const { villager: v, delivered } of letters) {
      if (!delivered) envelope(c, v.x, v.y - 86 + bounce);
      else {
        // A heart for a happy villager.
        const y = v.y - 76 + bounce * 0.4;
        VM.Renderer.ellipse(c, v.x - 4, y, 5, 5, '#e9546b');
        VM.Renderer.ellipse(c, v.x + 4, y, 5, 5, '#e9546b');
        VM.Renderer.polygon(c, [[v.x - 9, y + 1], [v.x + 9, y + 1], [v.x, y + 11]], '#e9546b');
      }
    }
  }

  // What the map should show: the options while choosing, then the chosen route.
  function mapRoutes() {
    if (chosen) return [{ points: chosen.points, color: COLORS[Math.max(0, options.indexOf(chosen))] || COLORS[0] }];
    const list = options.map((r, i) => ({ points: r.points, color: COLORS[i] }));
    return preview >= 0 && list[preview] ? [list[preview]] : list;
  }

  // A destination is pending once its letter is in the bag and not yet handed over.
  const isPending = (id) => collected && letters.some((l) => l.place.id === id && !l.delivered);
  // Until the mail is collected the map labels every destination; after that only pending ones.
  const showOnMap = (id) => !collected || isPending(id);
  const next = () => ({ letter: target, route: chosen });

  refresh();
  return { update, draw, isOver: () => over, isPending, showOnMap, next, mapRoutes, onMapOpen, chosenRoute: () => chosen };
};
