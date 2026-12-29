// Letters: collecting them at the Post Office, delivering them, and the mail HUD.
window.VM = window.VM || {};

VM.createMail = (player, isPaused) => {
  const W = VM.World;
  const REACH = 60; // how close the messenger must be to interact

  // Each villager is waiting for one message.
  const letters = W.villagers.map((v) => ({ villager: v, place: v.place, to: v.name, text: v.message, delivered: false }));
  let collected = false;

  const bagLabel = document.getElementById('bag-count');
  const remainingLabel = document.getElementById('remaining-count');
  const list = document.getElementById('letter-list');
  const panel = document.getElementById('letters');
  const button = document.getElementById('action');
  const toast = document.getElementById('toast');
  let toastTimer = 0;
  const card = document.getElementById('confirm');
  let cardTimer = 0;

  // Start with the list folded away on small screens, so it does not cover the village.
  panel.open = window.innerWidth >= 700 && window.innerHeight >= 600;

  function say(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
  }

  function refresh() {
    const waiting = letters.filter((l) => !l.delivered);
    bagLabel.textContent = collected ? waiting.length : 0;
    remainingLabel.textContent = waiting.length + ' of ' + letters.length;

    list.replaceChildren();
    if (!collected) {
      const item = document.createElement('li');
      item.textContent = 'Collect the mail at the Post Office.';
      list.append(item);
      return;
    }
    for (const letter of letters) {
      const item = document.createElement('li');
      item.className = letter.delivered ? 'done' : '';
      const title = document.createElement('strong');
      title.textContent = (letter.delivered ? '✓ ' : '') + letter.place.id + ' · ' + letter.place.name + ' (' + letter.to + ')';
      const text = document.createElement('span');
      text.textContent = letter.text;
      item.append(title, text);
      list.append(item);
    }
  }

  const near = (x, y) => Math.hypot(player.x - x, player.y - y) < REACH;

  // Collecting is the only thing that needs a key or button press.
  function available() {
    if (collected || !near(W.mailPoint.x, W.mailPoint.y)) return null;
    return {
      label: 'Collect letters',
      run() {
        collected = true;
        say('You collected ' + letters.length + ' letters.');
      },
    };
  }

  function interact() {
    const action = !isPaused() && available();
    if (!action) return;
    action.run();
    refresh();
  }

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code !== 'KeyE' && e.code !== 'Space') return;
    e.preventDefault(); // stops Space also pressing a focused button
    interact();
  });
  button.addEventListener('click', () => { interact(); button.blur(); });
  panel.addEventListener('toggle', () => panel.querySelector('summary').blur());

  let noteShownAt = null; // villager already told "no mail yet" on this visit

  function deliver(letter) {
    letter.delivered = true;
    const done = letters.filter((l) => l.delivered).length;
    const all = done === letters.length;
    document.getElementById('confirm-title').textContent = all ? '★ All messages delivered!' : '✓ Message delivered!';
    document.getElementById('confirm-who').textContent = letter.to + ' at the ' + letter.place.name;
    document.getElementById('confirm-reply').textContent = '“' + letter.villager.thanks + '”';
    document.getElementById('confirm-progress').textContent = done + ' of ' + letters.length + ' delivered';
    toast.hidden = true;
    card.hidden = false;
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { card.hidden = true; }, all ? 8000 : 4000);
    refresh();
  }

  // At the villager's side, or on their doorstep.
  const reached = (v) => near(v.x, v.y) || near(v.place.x + v.place.w / 2, v.place.y + v.place.h + 20);

  function checkArrival() {
    const villager = W.villagers.find(reached);
    if (!villager) { noteShownAt = null; return; }
    if (!collected) {
      if (noteShownAt !== villager) say(villager.name + ': “Any post? Collect the mail first.”');
      noteShownAt = villager;
      return;
    }
    const letter = letters.find((l) => l.villager === villager);
    if (!letter.delivered) deliver(letter);
  }

  // Delivers on arrival, and shows the action button when there is mail to collect.
  function update() {
    if (!isPaused()) checkArrival();
    const action = !isPaused() && available();
    button.hidden = !action;
    const text = action ? action.label + ' (E)' : '';
    if (button.textContent !== text) button.textContent = text;
  }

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

  const isDelivered = (id) => letters.some((l) => l.place.id === id && l.delivered);

  refresh();
  return { update, draw, isDelivered };
};
