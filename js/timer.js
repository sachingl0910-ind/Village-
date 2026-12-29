// The delivery countdown: time keeping and the on-screen clock with its urgency stages.
window.VM = window.VM || {};

VM.createTimer = (seconds) => {
  const panel = document.getElementById('timer');
  const clock = document.getElementById('timer-clock');
  const note = document.getElementById('timer-note');
  const stages = [
    { from: 10, name: 'final', note: 'Last seconds!' },
    { from: 30, name: 'urgent', note: 'Hurry!' },
    { from: 60, name: 'warning', note: 'Time is running short' },
    { from: Infinity, name: 'calm', note: 'Time left' },
  ];
  let remaining = seconds;
  let running = false;
  let onExpire = () => {};

  function show() {
    const whole = Math.ceil(remaining);
    const text = Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
    if (clock.textContent !== text) clock.textContent = text;
    const stage = stages.find((s) => remaining <= s.from);
    if (panel.dataset.stage !== stage.name) {
      panel.dataset.stage = stage.name;
      note.textContent = stage.note;
    }
  }

  function start() {
    running = true;
    panel.hidden = false;
    show();
  }

  function tick(elapsed) {
    if (!running) return;
    remaining = Math.max(0, remaining - elapsed);
    show();
    if (remaining === 0) {
      running = false;
      onExpire();
    }
  }

  show(); // the full time is on screen from the start

  return {
    start,
    tick,
    stop: () => { running = false; },
    remaining: () => remaining,
    onExpire: (listener) => { onExpire = listener; },
  };
};
