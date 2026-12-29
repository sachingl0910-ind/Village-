// Keyboard and pointer (touch or mouse drag) input, merged into one movement vector.
window.VM = window.VM || {};

VM.createInput = (canvas) => {
  const keys = new Set();
  const stick = { active: false, id: null, startX: 0, startY: 0, x: 0, y: 0 };
  const RADIUS = 60; // joystick travel in CSS pixels
  const MOVES = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    const inDialog = e.target && e.target.closest && e.target.closest('[role$="dialog"], #letters');
    if (MOVES[e.code] && !inDialog) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  const release = () => { stick.active = false; stick.id = null; };
  // Without this, a key held while switching tabs stays "pressed".
  window.addEventListener('blur', () => { keys.clear(); release(); });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (stick.active || e.button !== 0) return;
    Object.assign(stick, { active: true, id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => { if (e.pointerId === stick.id) release(); });
  }

  function read() {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      if (MOVES[code]) { x += MOVES[code][0]; y += MOVES[code][1]; }
    }
    x = Math.sign(x);
    y = Math.sign(y);
    let run = keys.has('ShiftLeft') || keys.has('ShiftRight');

    if (stick.active) {
      const dx = stick.x - stick.startX;
      const dy = stick.y - stick.startY;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        const strength = Math.min(d / RADIUS, 1);
        x = (dx / d) * strength;
        y = (dy / d) * strength;
        run = d > RADIUS * 1.5;
      }
    }

    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; } // diagonals are not faster
    return { x, y, run };
  }

  // Draws the on-screen joystick in CSS pixel coordinates.
  function draw(c) {
    if (!stick.active) return;
    const dx = stick.x - stick.startX;
    const dy = stick.y - stick.startY;
    const k = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    VM.Renderer.ellipse(c, stick.startX, stick.startY, RADIUS, RADIUS, 'rgba(255, 244, 214, 0.3)');
    VM.Renderer.ellipse(c, stick.startX + dx * k, stick.startY + dy * k, 24, 24, 'rgba(138, 90, 50, 0.75)');
  }

  return { read, draw };
};
