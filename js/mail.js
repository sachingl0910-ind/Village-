// Letters, route planning, scoring and the mail HUD.
window.VM = window.VM || {};

VM.createMail = (player, map, timer, emit = () => {}) => {
  const W = VM.World;
  const Routes = VM.Routes;
  const REACH = 60; // how close the messenger must be to interact
  const BASE = 100; // points for any delivery
  const SHORT_MAX = 60; // extra for a short trip
  const SAFE_MAX = 60; // extra for a safe trip
  const HAZARD_COST = 30;
  const LIVES = 5; // for the whole level
  const HIT_SECONDS = 5; // time lost when something dangerous hits
  const RECOVER = 2; // seconds of safety after a hit
  const CHOICE_MAX = 40; // extra for picking an efficient route
  const QUICK = 80; // fast delivery with no collisions
  const STEADY = 40; // slightly slower, still with no collisions
  const BALANCE = 100; // extra for being both fast and safe
  const MOST = BASE + SHORT_MAX + SAFE_MAX + CHOICE_MAX + QUICK + BALANCE; // best possible delivery
  const COLORS = ['#1f6feb', '#e8590c', '#8a2be2'];
  const $ = (id) => document.getElementById(id);

  // Each villager is waiting for one message.
  const letters = W.villagers.map((v) => ({ villager: v, place: v.place, to: v.name, text: v.message, stage: v.stage, delivered: false }));
  const rounds = Math.max(...letters.map((l) => l.stage));
  // A round unlocks once every letter from the rounds before it has been delivered.
  const round = () => Math.min(rounds, ...letters.filter((l) => !l.delivered).map((l) => l.stage));
  const open = (l) => !l.delivered && l.stage <= round();
  let collected = false;
  let score = 0;
  let distance = 0; // everything walked this level, in world units
  let lives = LIVES;
  let lastLoss = ''; // what took the latest life
  let crashesSeen = player.crashes;
  let safeFor = 0; // recovery time left
  let grace = 0; // cover while a new round's hazards arrive
  let hits = 0;
  let over = false; // the round has ended, won or lost

  let target = null; // letter being delivered
  let options = []; // routes offered for it
  let preview = -1; // route highlighted in the planner
  let chosen = null; // route being followed
  // A trip runs from the last pickup or delivery. Re-planning does not reset it.
  let trip = null;
  let last = [player.x, player.y];
  const results = []; // one entry per delivery, for the performance summary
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
  // `choice` remembers the first route picked for each recipient, so re-planning
  // next to the door cannot earn a better mark.
  const startTrip = () => {
    trip = { from: [player.x, player.y], steps: 0, walked: 0, hit: new Set(), damage: 0, choice: {}, left: timer.remaining(), bumps: player.bumps };
  };
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const rating = (points) => Math.max(1, Math.round((points / MOST) * 5));
  const taken = () => trip.left - timer.remaining(); // seconds on this trip, map time excluded
  const bumped = () => player.bumps - trip.bumps;
  // Time limits for the speed bonus, from the shortest way to the door.
  const limits = (best) => ({ quick: Math.max(0, best - REACH) / 210 + 0.5, steady: best / 150 + 2 });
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
    $('remaining-count').textContent = waiting.length + ' of ' + letters.length
      + (rounds > 1 && waiting.length ? ' · Round ' + round() + ' of ' + rounds : '');
    $('score').textContent = score;
    showLives();
    showPerformance();
    $('route-status').textContent = !collected ? 'Collect the mail at the Post Office.'
      : !waiting.length ? 'Round complete!'
      : over ? 'Out of time.'
      : chosen ? 'To ' + target.to + ' · ' + chosen.label + ' · hazards hit: ' + (trip.hit.size + trip.damage)
      : 'Press P to plan your next route.';

    const list = $('letter-list');
    list.replaceChildren();
    for (const letter of collected ? letters.filter((l) => l.stage <= round()) : []) {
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
      for (const letter of letters.filter(open)) {
        const pick = element('button', letter.place.id + ' · ' + letter.to + ', ' + letter.place.name, 'choice');
        pick.type = 'button';
        pick.addEventListener('click', () => select(letter));
        box.append(pick);
      }
      const locked = letters.filter((l) => l.stage > round()).length;
      if (locked) box.append(element('p', locked + ' more letters unlock when this round is done.'));
      return;
    }

    box.append(element('p', 'To ' + target.to + ' at the ' + target.place.name));
    options.forEach((route, i) => {
      const pick = element('button', '', 'choice route');
      pick.type = 'button';
      pick.style.borderLeftColor = COLORS[i];
      const moving = [...new Set(Routes.moversOn(route.points).map((m) => m.name))];
      const risks = (route.hazards.length ? route.hazards.map((h) => h.name + (h.type === 'dog' || h.type === 'geese' ? ' (bites: −1 ♥)' : '')).join(', ') : 'no hazards')
        + (moving.length ? ' · moving: ' + moving.join(', ') : '')
        + Routes.gatesOn(route.points).map((g) => {
          const s = ' ' + Math.ceil(g.left) + 's';
          if (g.spots) return g.closed ? ' · ' + g.name + ' BLOCKS it, clear in' + s : ' · ' + g.name + ' coming in' + s;
          return g.closed ? ' · gate SHUT, opens in' + s : ' · gate open, shuts in' + s;
        }).join('');
      pick.append(
        element('strong', route.label + ' · ' + paces(route.length) + ' paces' + (route.extra ? ' (+' + route.extra + '%)' : '')),
        element('span', risks),
        element('em', route.level + ' risk', 'risk-' + route.level.toLowerCase()),
      );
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
    const cost = (r) => r.length + r.hazards.length * 300
      + Routes.gatesOn(r.points).reduce((sum, g) => sum + Routes.delay(g) * 170, 0);
    const efficiency = cost(route) / Math.min(...options.map(cost)) - 1;
    trip.choice[target.place.id] ??= Math.round(CHOICE_MAX * Math.max(0, 1 - 3 * efficiency));
    // Speed limits are fixed by the first route planned for this recipient.
    trip.par ??= {};
    trip.par[target.place.id] ??= limits(Math.min(...Routes.plan(trip.from, door(target.place)).map((r) => r.length)));
    map.toggle(false);
    refresh();
    emit('route');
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
    emit('collect');
    timer.start();
    startTrip();
    refresh();
    say('You collected ' + letters.length + ' letters. Choose who to visit first.');
    map.toggle(true);
  }

  window.addEventListener('keydown', (e) => {
    if (over || e.ctrlKey || e.metaKey || e.altKey || e.repeat || map.isOpen() || !$('menu').hidden) return;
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

  // Length of a route up to the point where the delivery would count.
  function untilArrival(points, villager) {
    const spot = door(villager.place);
    const arrived = (x, y) => Math.hypot(x - villager.x, y - villager.y) < REACH || Math.hypot(x - spot[0], y - spot[1]) < REACH;
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const piece = Math.hypot(points[i][0] - ax, points[i][1] - ay);
      for (let d = 0; d < piece; d += 4) {
        if (arrived(ax + ((points[i][0] - ax) * d) / piece, ay + ((points[i][1] - ay) * d) / piece)) return length + d;
      }
      length += piece;
    }
    return length;
  }

  function score_(trip, letter) {
    const place = letter.place;
    // The shortest way from where this trip began sets the standard.
    const best = Math.max(20, Math.min(...Routes.plan(trip.from, door(place)).map((r) => untilArrival(r.points, letter.villager))));
    const extra = Math.max(0, trip.walked / best - 1.03);
    // Balance takes the weaker of speed and safety, so neither can be ignored.
    const fair = best / 170 + 1.5; // seconds: a steady walk along the shortest way
    const speed = Math.max(0, Math.min(1, 2 - (trip.left - timer.remaining()) / fair));
    const safety = Math.max(0, 1 - 0.5 * (trip.hit.size + trip.damage));
    return {
      best,
      balance: Math.round(BALANCE * Math.min(speed, safety)),
      short: Math.round(SHORT_MAX * Math.max(0, 1 - 2 * extra)),
      safe: Math.max(0, SAFE_MAX - HAZARD_COST * (trip.hit.size + trip.damage)),
    };
  }

  function deliver(letter) {
    const before = round();
    const bonus = score_(trip, letter);
    const par = trip.par[letter.place.id];
    const clean = !bumped() && !trip.hit.size && !trip.damage;
    const speed = !clean ? 0 : taken() <= par.quick ? QUICK : taken() <= par.steady ? STEADY : 0;
    const choice = trip.choice[letter.place.id];
    const points = BASE + bonus.short + bonus.safe + choice + speed + bonus.balance;
    results.push({
      name: letter.to, points, clean, steps: trip.steps, best: bonus.best,
      efficiency: Math.min(1, bonus.best / Math.max(1, trip.walked)), quick: speed === QUICK, walked: trip.walked, seconds: taken(),
      bumps: bumped(), hazards: trip.hit.size, parts: { Delivery: BASE, 'Route choice': choice, 'Short walk': bonus.short, 'Safe walk': bonus.safe, Speed: speed, Balance: bonus.balance },
    });
    score += points;
    letter.delivered = true;
    emit('deliver', letter.villager);
    const done = letters.filter((l) => l.delivered).length;
    const all = done === letters.length;
    $('confirm-title').textContent = all ? '★ All messages delivered!' : '✓ Message delivered! +' + points;
    $('confirm-who').textContent = letter.to + ': “' + letter.villager.thanks + '”';
    $('confirm-reply').textContent = 'Delivery ' + BASE + ' · Route choice +' + choice + ' · Short +' + bonus.short
      + ' · Safe +' + bonus.safe + ' · Balance +' + bonus.balance + ' · ' + (speed ? (speed === QUICK ? 'Quick and clean +' : 'Clean +') + speed
        : clean ? 'Too slow for a speed bonus' : 'No speed bonus after a collision');
    $('confirm-progress').textContent = all
      ? stars(rating(points)) + ' · Final score ' + score + ' of ' + letters.length * MOST
      : stars(rating(points)) + ' · ' + done + ' of ' + letters.length + ' delivered · Press P for the next';
    toast.hidden = true;
    card.hidden = false;
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { card.hidden = true; }, all ? 12000 : 6000);
    if (!all && round() > before) {
      W.setStage(round());
      grace = 3;
      emit('round');
      $('confirm-progress').textContent = 'Round ' + round() + ' unlocked: farther houses, more gates and hazards. Press P.';
    }
    target = chosen = null;
    options = [];
    startTrip();
    refresh();
    if (all) finish(true);
  }

  // Shortest possible distance against distance walked, over every delivery so far.
  function efficiency() {
    const walked = results.reduce((sum, r) => sum + r.best / r.efficiency, 0);
    return walked ? Math.round((100 * results.reduce((sum, r) => sum + r.best, 0)) / walked) : null;
  }

  function performanceText() {
    if (!results.length) return 'No deliveries yet.';
    const average = Math.round(results.reduce((sum, r) => sum + rating(r.points), 0) / results.length);
    return stars(average) + ' · Clean ' + results.filter((r) => r.clean).length
      + ' · Quick ' + results.filter((r) => r.quick).length;
  }

  // Live HUD lines: how this trip is going, and the record so far.
  function showPerformance() {
    let live = '';
    if (chosen && !over) {
      const par = trip.par[target.place.id];
      const time = taken();
      live = bumped() || trip.hit.size || trip.damage
        ? 'Collisions: ' + (bumped() + trip.hit.size + trip.damage) + ' · speed bonus lost'
        : time <= par.quick ? 'Quick bonus +' + QUICK + ': ' + Math.ceil(par.quick - time) + 's'
        : time <= par.steady ? 'Clean bonus +' + STEADY + ': ' + Math.ceil(par.steady - time) + 's'
        : 'Speed bonus time is up';
    }
    const shut = chosen && !over && Routes.gatesOn(chosen.points).find((g) => g.closed && Math.hypot(player.x - g.x, player.y - g.y) < 500);
    if (shut) live = (shut.spots ? shut.name + ' ahead: ' : 'Gate shut ahead: ') + Math.ceil(shut.left) + 's. Wait, or press P to re-route. ' + live;
    const last = results[results.length - 1];
    const record = last ? performanceText() + ' · Last +' + last.points : '';
    const travel = collected ? 'Walked ' + paces(distance) + ' paces' + (last ? ' · Efficiency ' + efficiency() + '%' : '') : '';
    for (const [id, text] of [['trip-status', live], ['travel', travel], ['performance', record]]) {
      if ($(id).textContent !== text) $(id).textContent = text;
    }
  }

  const clockText = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.round(seconds) % 60).padStart(2, '0');

  // The statistics table on the end screen.
  function showStats() {
    const sum = (read) => results.reduce((total, r) => total + read(r), 0);
    const best = [...results].sort((a, b) => b.points - a.points)[0];
    const rows = [
      ['Deliveries', results.length + ' of ' + letters.length],
      ['Time used', clockText(Math.floor(W.seconds - timer.remaining()))],
      ['Total distance', paces(distance) + ' paces'],
      ['Shortest by road', paces(sum((r) => r.best)) + ' paces'],
      ['Route efficiency', results.length ? efficiency() + '%' : 'none'],
      ['Collisions', sum((r) => r.bumps)],
      ['Hazards hit', sum((r) => r.hazards)],
      ['Dangerous hits', hits],
      ['Lives left', lives + ' of ' + LIVES],
      ['Clean deliveries', sum((r) => (r.clean ? 1 : 0))],
      ['Quick bonuses', sum((r) => (r.quick ? 1 : 0))],
      ['Best delivery', best ? best.name + ' +' + best.points : 'none'],
      ...Object.keys(best ? best.parts : {}).map((part) => [part + ' points', sum((r) => r.parts[part])]),
    ];
    const table = $('end-stats');
    table.replaceChildren();
    for (const [label, value] of rows) table.append(element('dt', label), element('dd', String(value)));
    const log = $('end-log');
    log.replaceChildren();
    for (const r of results) {
      log.append(element('li', r.name + ': ' + paces(r.steps) + ' paces · ' + Math.round(r.efficiency * 100) + '% efficient · '
        + Math.round(r.seconds) + 's · +' + r.points));
    }
  }

  // The level is complete only when every letter is delivered. Running out of time fails it.
  function finish(won) {
    if (over) return;
    over = true;
    player.safe = 0;
    timer.stop();
    target = chosen = null;
    options = [];
    map.toggle(false);
    card.hidden = toast.hidden = button.hidden = true;
    const done = letters.filter((l) => l.delivered).length;
    $('end-title').textContent = won ? '★ Level ' + W.level + ' complete!' : lives ? "⏰ Time's up! Level not complete" : 'GAME OVER';
    $('end-cause').textContent = lives ? '' : 'You lost your last life: ' + lastLoss + '.';
    $('end-screen').classList.toggle('game-over', !lives);
    $('end-summary').textContent = done + ' of ' + letters.length + ' messages delivered'
      + (won ? ' with ' + Math.ceil(timer.remaining()) + ' seconds to spare.'
        : '. Still waiting: ' + letters.filter((l) => !l.delivered).map((l) => l.to).join(', ') + '.');
    $('end-score').textContent = 'Score: ' + score + ' of ' + letters.length * MOST;
    showStats();
    $('end-performance').textContent = performanceText();
    const passed = won && W.level === 1;
    $('next-level').hidden = !passed;
    $('end-screen').hidden = false;
    emit(won ? 'win' : 'lose');
    $(passed ? 'next-level' : 'play-again').focus();
    refresh();
  }

  timer.onExpire(() => finish(false));

  const reached = (v) => near(v.x, v.y) || near(...door(v.place));

  function checkArrival() {
    const villager = W.villagers.find(reached);
    if (!villager) { noteShownAt = null; return; }
    const letter = letters.find((l) => l.villager === villager);
    if (collected && !letter.delivered && letter.stage > round()) {
      if (noteShownAt !== villager) say(villager.name + ': “Not yet. My letter is in round ' + letter.stage + '.”');
      noteShownAt = villager;
      return;
    }
    if (collected && letter === target && chosen) { deliver(letter); return; }
    if (noteShownAt === villager || letter.delivered) return;
    noteShownAt = villager;
    say(villager.name + (collected ? ': “Plan a route to me first (press P).”' : ': “Any post? Collect the mail first.”'));
  }

  function showLives() {
    $('health').textContent = '♥'.repeat(lives) + '♡'.repeat(LIVES - lives);
    $('lives-note').textContent = lives === 1 ? 'Last life!' : lives + ' of ' + LIVES + ' lives';
    $('lives').classList.toggle('danger', lives <= 1);
  }

  // Restarts a CSS animation by removing and re-adding its class.
  function replay(node, name) {
    node.classList.remove(name);
    void node.offsetWidth;
    node.classList.add(name);
  }

  // A life and some time are lost, then there is a moment to get clear.
  function loseLife(cause) {
    lives--;
    lastLoss = cause;
    hits++;
    trip.damage++;
    safeFor = RECOVER;
    player.safe = RECOVER;
    say('Ouch, ' + cause + '! −1 life, −' + HIT_SECONDS + ' seconds.');
    emit('hit');
    const flash = $('hurt');
    flash.hidden = false;
    setTimeout(() => { flash.hidden = true; }, 500);
    replay($('game'), 'shake');
    replay($('lives'), 'lost');
    showLives();
    if (lives) timer.tick(HIT_SECONDS); // may end the level if time runs out
    else finish(false);
    refresh();
  }

  // Called with the moving obstacle touching the messenger, if any.
  function checkDanger(mover, dt) {
    safeFor = Math.max(0, safeFor - dt);
    grace = Math.max(0, grace - dt);
    player.safe = safeFor;
    if (mover && !safeFor && !grace && !over && collected && !map.isOpen()) loseLife('hit by the ' + mover.name);
  }

  // Tracks the trip, applies hazards, delivers on arrival and updates the action button.
  function update() {
    if (over) return;
    const step = Math.hypot(player.x - last[0], player.y - last[1]);
    last = [player.x, player.y];
    const hazard = W.hazards.find((h) => ((player.x - h.x) / (h.r * 0.9)) ** 2 + ((player.y - h.y) / (h.r * 0.6)) ** 2 < 1);
    player.drag = hazard ? 0.45 : 1;

    if (collected && letters.some((l) => !l.delivered)) {
      // Cutting across the grass counts as extra distance.
      if (step) trip.walked += step * (Routes.offRoad(player.x, player.y) ? 1.8 : 1);
      trip.steps += step;
      distance += step;
      if (hazard && !trip.hit.has(hazard)) {
        trip.hit.add(hazard);
        if (hazard.type === 'mud') emit('splash');
        // Animals bite; mud and broken carts only slow you down.
        if ((hazard.type === 'dog' || hazard.type === 'geese') && !safeFor && !grace) loseLife('attacked by the ' + hazard.name);
        else {
          say(hazard.warning);
          refresh();
        }
      }
    }
    // Charging into a wall, gate or anything else solid is a mistake.
    if (player.crashes > crashesSeen) {
      crashesSeen = player.crashes;
      if (collected && !safeFor && !over) loseLife('you ran into something solid');
    }
    if (!map.isOpen()) checkArrival();
    if (!over) showPerformance();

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

  // "−1" floating up from the messenger just after a life is lost.
  function drawLoss(c) {
    const age = RECOVER - safeFor;
    if (!safeFor || age > 1.2) return;
    const y = player.y - 80 - age * 34;
    c.font = 'bold 24px "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 5;
    c.strokeStyle = '#ffffff';
    c.strokeText('−1 ♥', player.x, y);
    c.fillStyle = '#d6231b';
    c.fillText('−1 ♥', player.x, y);
  }

  // Envelope over the collection point, then over each villager still waiting.
  function draw(c, time) {
    drawLoss(c);
    const bounce = Math.sin(time * 3) * 5;
    if (!collected) { envelope(c, W.mailPoint.x, W.mailPoint.y - 92 + bounce); return; }
    for (const { villager: v, delivered, stage } of letters) {
      if (!delivered) { if (stage <= round()) envelope(c, v.x, v.y - 86 + bounce); }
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
  const isPending = (id) => collected && letters.some((l) => l.place.id === id && open(l));
  // Until the mail is collected the map labels every destination; after that only pending ones.
  const showOnMap = (id) => !collected || isPending(id);
  const next = () => ({ letter: target, route: chosen });

  refresh();
  const progress = () => ({ collected, over, done: results.length });
  showLives();
  return { update, checkDanger, draw, progress, isOver: () => over, isPending, showOnMap, next, mapRoutes, onMapOpen, chosenRoute: () => chosen };
};
