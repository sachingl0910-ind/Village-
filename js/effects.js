// Game feedback: animations, particles, flying letters and celebrations.
window.VM = window.VM || {};

VM.createEffects = (player, audio) => {
  const W = VM.World;
  const TAU = Math.PI * 2;
  const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const COLORS = ['#ffd84d', '#e9546b', '#54abcc', '#7ac35a', '#b79cff', '#ffffff'];
  let particles = [];
  let letters = []; // envelopes in flight
  let confetti = []; // in screen coordinates
  let bumps = player.bumps;
  let stepCount = 0;
  let lastSecond = 0;
  let painted = false; // the confetti canvas has something on it

  const canvas = document.getElementById('fx');
  const screen = canvas.getContext('2d');
  const between = (a, b) => a + Math.random() * (b - a);

  function burst(x, y, count, { colors = COLORS, speed = 120, gravity = 220, size = 4, life = 0.8, shape = 'dot' } = {}) {
    for (let i = 0; i < (calm ? Math.ceil(count / 4) : count); i++) {
      const a = between(0, TAU);
      const v = between(speed * 0.3, speed);
      particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, gravity, shape,
        size: between(size * 0.6, size * 1.4), color: colors[(Math.random() * colors.length) | 0], age: 0, life: between(life * 0.7, life * 1.2),
      });
    }
  }

  // An envelope that arcs from one moving or fixed point to another.
  const fly = (from, to, delay) => letters.push({ from, to, t: -delay, x: from()[0], y: from()[1] });

  function celebrate() {
    if (calm) return;
    for (let i = 0; i < 160; i++) {
      confetti.push({
        x: between(0, window.innerWidth), y: between(-window.innerHeight, 0), vy: between(90, 220), sway: between(0, TAU),
        size: between(5, 10), color: COLORS[(Math.random() * COLORS.length) | 0], age: 0,
      });
    }
  }

  const pose = (name, time) => { player.pose = { name, left: time, length: time }; };
  const hands = () => [player.x, player.y - 30];

  // Called by the mail system whenever something worth showing happens.
  function emit(event, data) {
    if (event === 'collect') {
      pose('reach', 0.9);
      const box = () => [W.mailPoint.x, W.mailPoint.y - 40];
      for (let i = 0; i < 4; i++) fly(box, hands, i * 0.14);
      burst(W.mailPoint.x, W.mailPoint.y - 45, 24, { shape: 'star', speed: 90, gravity: 60 });
    } else if (event === 'deliver') {
      const villager = data;
      pose('cheer', 1.4);
      villager.cheer = 1.8;
      fly(hands, () => [villager.x, villager.y - 30], 0);
      burst(villager.x, villager.y - 50, 34, { shape: 'star', speed: 150 });
    } else if (event === 'hit') {
      burst(player.x, player.y - 30, 22, { colors: ['#e5231b', '#ff8a5c', '#ffd84d'], speed: 170, shape: 'star' });
    } else if (event === 'splash') {
      burst(player.x, player.y - 4, 16, { colors: ['#7a5634', '#94704a'], speed: 80, size: 3 });
    } else if (event === 'win') {
      pose('cheer', 60);
      for (const v of W.villagers) v.cheer = 60;
      celebrate();
      audio.stopMusic();
    } else if (event === 'lose') {
      burst(player.x, player.y - 30, 20, { colors: ['#8d8478', '#b7ad9d'], speed: 60, gravity: -30, size: 7, life: 1.4 });
      audio.stopMusic();
    }
    audio.play(event);
  }

  function update(dt, timer) {
    for (const p of particles) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    particles = particles.filter((p) => p.age < p.life);

    for (const l of letters) {
      l.t += dt / 0.55;
      const k = Math.max(0, Math.min(1, l.t));
      const [ax, ay] = l.from();
      const [bx, by] = l.to();
      const ease = k * k * (3 - 2 * k);
      l.x = ax + (bx - ax) * ease;
      l.y = ay + (by - ay) * ease - Math.sin(k * Math.PI) * 60;
      if (l.t >= 1) burst(bx, by, 6, { colors: ['#fff8e6', '#ffd84d'], speed: 50, size: 3, life: 0.4 });
    }
    letters = letters.filter((l) => l.t < 1);

    for (const p of confetti) {
      p.age += dt;
      p.y += p.vy * dt;
      p.x += Math.sin(p.age * 3 + p.sway) * 40 * dt;
    }
    confetti = confetti.filter((p) => p.y < window.innerHeight + 20 && p.age < 9);

    if (player.pose && (player.pose.left -= dt) <= 0) player.pose = null;
    for (const v of W.villagers) if (v.cheer > 0) v.cheer -= dt;

    // Footsteps: one for every half turn of the walk cycle.
    const steps = Math.floor(player.walk / Math.PI);
    if (steps !== stepCount && player.stride > 0.4) audio.play('step');
    stepCount = steps;

    if (player.bumps > bumps) {
      burst(player.x, player.y - 14, 8, { colors: ['#d8cfbf', '#b7ad9d'], speed: 60, size: 3, life: 0.4 });
      audio.play('bump');
    }
    bumps = player.bumps;

    // The music quickens and the last ten seconds tick.
    const left = timer.remaining();
    audio.setHurry(left <= 30);
    const second = Math.ceil(left);
    if (second !== lastSecond && second <= 10 && second > 0) audio.play('tick');
    lastSecond = second;
  }

  function star(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const k = i % 2 ? r * 0.45 : r * 1.6;
      c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    c.fill();
  }

  // Drawn in world coordinates, over the village.
  function drawWorld(c) {
    for (const p of particles) {
      c.globalAlpha = 1 - p.age / p.life;
      if (p.shape === 'star') star(c, p.x, p.y, p.size, p.color);
      else VM.Renderer.ellipse(c, p.x, p.y, p.size, p.size, p.color);
    }
    c.globalAlpha = 1;
    for (const l of letters) {
      if (l.t <= 0) continue;
      VM.Renderer.rect(c, l.x - 11, l.y - 8, 22, 16, '#8a5a32', 3);
      VM.Renderer.rect(c, l.x - 9, l.y - 6, 18, 12, '#fff8e6', 2);
      VM.Renderer.stroke(c, [[l.x - 8, l.y - 5], [l.x, l.y + 2], [l.x + 8, l.y - 5]], 1.5, '#d6483c');
    }
  }

  // Confetti has its own canvas, above the end screen.
  function drawScreen() {
    if (!confetti.length && !painted) return; // nothing to draw or wipe
    painted = confetti.length > 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    screen.setTransform(dpr, 0, 0, dpr, 0, 0);
    screen.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of confetti) {
      screen.save();
      screen.translate(p.x, p.y);
      screen.rotate(p.age * 4 + p.sway);
      screen.fillStyle = p.color;
      screen.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      screen.restore();
    }
  }

  return { emit, update, drawWorld, drawScreen };
};
