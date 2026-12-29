// Start and pause screens, the buttons on the end screen, and what carries over between reloads.
window.VM = window.VM || {};

VM.createScreens = (map, mail) => {
  const level = VM.World.level;
  const $ = (id) => document.getElementById(id);
  const menu = $('menu');
  let mode = 'start'; // 'start', 'pause', or null while playing
  let summarised = false; // the end screen has been filled in

  // Browser storage can be blocked; the game still works without it.
  const read = (area, key) => { try { return window[area].getItem(key); } catch { return null; } };
  const write = (area, key, value) => { try { window[area].setItem(key, value); } catch { /* not saved */ } };

  // The highest score reached on each level, kept between visits.
  const best = (n) => Number(read('localStorage', 'vm-best-' + n)) || 0;

  function showBest() {
    const parts = [1, 2].filter(best).map((n) => 'Level ' + n + ': ' + best(n));
    $('menu-best').textContent = 'Best scores · ' + parts.join(' · ');
    $('menu-best').hidden = mode !== 'start' || !parts.length;
  }

  // Reloading gives a clean level. The flag says to skip the start screen afterwards.
  function load(nextLevel, skipStart) {
    write('sessionStorage', 'vm-skip-start', skipStart ? '1' : '0');
    if (nextLevel === level) window.location.reload();
    else window.location.search = '?level=' + nextLevel;
  }

  // The same four figures as the top bar, so every screen reports them alike.
  function summary(box) {
    box.replaceChildren();
    for (const [label, id] of [['Time left', 'timer-clock'], ['Score', 'score'], ['Deliveries left', 'remaining-count'], ['Lives', 'health']]) {
      const tile = document.createElement('div');
      const name = document.createElement('span');
      const value = document.createElement('strong');
      name.textContent = label;
      value.textContent = String($(id).textContent);
      tile.append(name, value);
      box.append(tile);
    }
  }

  function button(text, primary, action) {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = text;
    node.className = primary ? 'menu-button primary' : 'menu-button';
    node.addEventListener('click', action);
    return node;
  }

  function show(next) {
    mode = next;
    menu.hidden = !mode;
    $('pause').hidden = !!mode;
    showBest();
    if (!mode) return;

    const box = $('menu-buttons');
    box.replaceChildren();
    const paused = mode === 'pause';
    $('menu-title').textContent = paused ? 'Paused' : '✉ Village Messenger';
    $('menu-text').textContent = paused
      ? 'The clock and the village are waiting for you.'
      : 'Collect the letters, plan your route and deliver them before the time runs out.';
    $('menu-summary').hidden = !paused;
    $('menu-help').hidden = paused;
    let first;
    if (paused) {
      summary($('menu-summary'));
      first = button('Continue', true, () => show(null));
      box.append(first, button('Restart level', false, () => load(level, true)), button('Main menu', false, () => load(level, false)));
    } else {
      // Once the tutorial has been passed, the village is the natural place to carry on.
      const unlocked = read('localStorage', 'vm-unlocked') === '2';
      const start = (n) => () => (n === level ? show(null) : load(n, true));
      first = button(unlocked ? 'Continue · Level 2' : 'Start · Level 1 tutorial', true, start(unlocked ? 2 : 1));
      box.append(first, button(unlocked ? 'Replay the tutorial' : 'Skip to Level 2', false, start(unlocked ? 1 : 2)));
    }
    first.focus();
  }

  const canPause = () => !mode && !mail.isOver() && !map.isOpen();
  const pause = () => { if (canPause()) show('pause'); };

  // Capture phase: sees Escape before the map does, so closing the map does not also pause.
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || e.repeat) return;
    if (mode === 'pause') show(null);
    else pause();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  $('pause').addEventListener('click', () => { $('pause').blur(); pause(); });
  $('play-again').addEventListener('click', () => load(level, true));
  $('next-level').addEventListener('click', () => load(2, true));
  $('main-menu').addEventListener('click', () => load(level, false));

  function update() {
    if (summarised || !mail.isOver()) return;
    summarised = true;
    $('pause').hidden = true;
    summary($('end-summary-tiles'));
    const score = Number($('score').textContent) || 0;
    const previous = best(level);
    if (score > previous) write('localStorage', 'vm-best-' + level, String(score));
    $('end-best').textContent = score > previous
      ? (previous ? '★ New best! Previous: ' + previous : '★ First score saved. Can you beat it?')
      : previous ? 'Best on this level: ' + previous : '';
    // Only a finished level can be "played again"; otherwise it is another try.
    $('play-again').textContent = $('end-title').textContent.includes('complete!') ? 'Play again' : 'Try again';
    if (!$('next-level').hidden) write('localStorage', 'vm-unlocked', '2');
  }

  const skip = read('sessionStorage', 'vm-skip-start') === '1';
  write('sessionStorage', 'vm-skip-start', '0');
  show(skip ? null : 'start');

  return { update, isOpen: () => !!mode };
};
