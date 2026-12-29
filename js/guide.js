// Directional guidance to the next delivery: an arrow by the messenger and an
// edge-of-screen pointer while the destination house is out of view.
window.VM = window.VM || {};

VM.createGuide = (player, mail) => {
  const LOOK_AHEAD = 70; // how far along the route the arrow aims

  const door = (p) => [p.x + p.w / 2, p.y + p.h + 20];

  // The point a little further along the route than the spot closest to the messenger.
  function aim(points, look) {
    let best = null;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const dx = points[i][0] - ax;
      const dy = points[i][1] - ay;
      const t = Math.max(0, Math.min(1, ((player.x - ax) * dx + (player.y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(player.x - ax - dx * t, player.y - ay - dy * t);
      if (!best || d < best.d) best = { d, i, x: ax + dx * t, y: ay + dy * t };
    }
    let { i, x, y } = best;
    let left = look;
    for (; i < points.length; i++) {
      const length = Math.hypot(points[i][0] - x, points[i][1] - y);
      if (length >= left) return [x + ((points[i][0] - x) * left) / length, y + ((points[i][1] - y) * left) / length];
      left -= length;
      [x, y] = points[i];
    }
    return [x, y];
  }

  // Where to head now, or null when no delivery is selected.
  function heading() {
    const { letter, route } = mail.next();
    if (!letter) return null;
    const goal = door(letter.place);
    let to = goal;
    if (route) {
      const here = [player.x, player.y];
      const visible = (p) => !VM.Routes || VM.Routes.clear(here, p);
      if (Math.hypot(goal[0] - player.x, goal[1] - player.y) > LOOK_AHEAD || !visible(goal)) {
        // Shorten the look-ahead until nothing is in the way.
        for (const look of [LOOK_AHEAD, 44, 24, 10]) {
          to = aim(route.points, look);
          if (visible(to)) break;
        }
      }
    }
    return { letter, goal, angle: Math.atan2(to[1] - player.y, to[0] - player.x) };
  }

  function arrow(c, x, y, angle, size) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(size, 0);
    c.lineTo(-size * 0.7, -size * 0.8);
    c.lineTo(-size * 0.25, 0);
    c.lineTo(-size * 0.7, size * 0.8);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 4;
    c.strokeStyle = '#4a2f1b';
    c.stroke();
    c.fillStyle = '#ffd84d';
    c.fill();
    c.restore();
  }

  // Drawn in world coordinates, circling the messenger's feet.
  function drawWorld(c, time) {
    const h = heading();
    if (!h) return;
    const reach = 42 + Math.sin(time * 6) * 4;
    arrow(c, player.x + Math.cos(h.angle) * reach, player.y - 16 + Math.sin(h.angle) * reach, h.angle, 12);
  }

  // Drawn in screen (CSS pixel) coordinates.
  function drawScreen(c, view, camera) {
    const h = heading();
    if (!h) return;
    const { place, to } = h.letter;
    // Screen position of the destination house.
    const x = (place.x + place.w / 2 - camera.x) * view.zoom + view.width / 2;
    const y = (place.y + place.h / 2 - camera.y) * view.zoom + view.height / 2;
    if (x > 0 && x < view.width && y > 0 && y < view.height) return; // already visible

    const paces = Math.round(Math.hypot(h.goal[0] - player.x, h.goal[1] - player.y) / 20);
    const text = place.id + ' · ' + to + ' · ' + paces + ' paces';
    c.font = 'bold 13px "Trebuchet MS", sans-serif';
    const width = c.measureText(text).width + 44;

    let px = Math.max(width / 2 + 8, Math.min(view.width - width / 2 - 8, x));
    let py = Math.max(30, Math.min(view.height - 140, y));
    // Slide below the HUD or minimap if the pointer would be hidden behind them.
    for (const selector of ['#status', '.hud', '#minimap-button']) {
      const box = document.querySelector(selector).getBoundingClientRect();
      if (px + width / 2 > box.left && px - width / 2 < box.right && py - 15 < box.bottom) py = box.bottom + 22;
    }

    VM.Renderer.rect(c, px - width / 2, py - 15, width, 30, '#fff4d6', 15);
    c.fillStyle = '#4a2f1b';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(text, px - width / 2 + 34, py + 1);
    arrow(c, px - width / 2 + 18, py, Math.atan2(y - py, x - px), 9);
  }

  return { heading, drawWorld, drawScreen };
};
