// Canvas setup, responsive scaling, camera and the main loop.
(() => {
  const World = VM.World;
  const Renderer = VM.Renderer;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const placeLabel = document.getElementById('place');

  const ground = Renderer.buildGround();
  const scenery = Renderer.buildScenery();
  const input = VM.createInput(canvas);
  const player = new VM.Player(World.spawn.x, World.spawn.y);
  const map = VM.createMap(player);
  const timer = VM.createTimer(World.seconds);
  const audio = VM.createAudio();
  const effects = VM.createEffects(player, audio);
  const mail = VM.createMail(player, map, timer, effects.emit);
  map.onOpen(mail.onMapOpen);
  const guide = VM.createGuide(player, mail);
  const screens = VM.createScreens(map, mail);
  const movers = VM.createMovers();
  const tutorial = VM.createTutorial(player, mail);

  const view = { width: 0, height: 0, dpr: 1, zoom: 1 };
  const camera = { x: player.x, y: player.y };

  function resize() {
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    // Sharp on dense screens, but never more than about four million pixels to fill.
    const most = Math.sqrt(4e6 / Math.max(1, view.width * view.height));
    view.dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, most));
    canvas.width = Math.round(view.width * view.dpr);
    canvas.height = Math.round(view.height * view.dpr);

    // Show roughly 620 world units across the shorter side, and never past the map edge.
    const comfortable = Math.max(0.65, Math.min(view.width, view.height) / 620);
    view.zoom = Math.max(comfortable, view.width / World.width, view.height / World.height);
  }

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function updateCamera(dt) {
    const halfW = view.width / view.zoom / 2;
    const halfH = view.height / view.zoom / 2;
    const ease = 1 - Math.exp(-8 * dt); // frame-rate independent smoothing
    camera.x += (player.x - camera.x) * ease;
    camera.y += (player.y - 30 - camera.y) * ease;
    camera.x = clamp(camera.x, halfW, World.width - halfW);
    camera.y = clamp(camera.y, halfH, World.height - halfH);
  }

  function render(time) {
    const scale = view.zoom * view.dpr;
    const left = camera.x - view.width / view.zoom / 2;
    const top = camera.y - view.height / view.zoom / 2;
    const right = left + view.width / view.zoom;
    const bottom = top + view.height / view.zoom;

    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    const gx = Math.max(0, Math.floor(left));
    const gy = Math.max(0, Math.floor(top));
    const gw = Math.min(World.width - gx, Math.ceil(right - left) + 2);
    const gh = Math.min(World.height - gy, Math.ceil(bottom - top) + 2);
    ctx.drawImage(ground, gx, gy, gw, gh, gx, gy, gw, gh);
    Renderer.drawRipples(ctx, time);
    Renderer.drawHazards(ctx, time);
    movers.drawGround(ctx);
    const route = mail.chosenRoute();
    if (route) Renderer.drawRoute(ctx, route.points, time);

    // Scenery is already sorted by depth; slot the player and moving things in between.
    const actors = [...movers.actors(), { depth: player.y, draw: (c) => player.draw(c, time) }].sort((a, b) => a.depth - b.depth);
    let drawn = 0;
    for (const item of scenery) {
      while (drawn < actors.length && item.depth > actors[drawn].depth) actors[drawn++].draw(ctx);
      if (item.right < left || item.left > right || item.bottom < top || item.top > bottom) continue;

      const h = item.hides;
      const covering = h && item.depth > player.y &&
        player.x > h.left && player.x < h.right && player.y - 25 > h.top && player.y - 40 < h.bottom;
      ctx.globalAlpha = covering ? 0.45 : 1;
      item.draw(ctx, time);
      ctx.globalAlpha = 1;
    }
    while (drawn < actors.length) actors[drawn++].draw(ctx);

    const nextStop = mail.next().letter;
    Renderer.drawMarkers(ctx, time, mail.isPending, nextStop && nextStop.place.id); // on top, so trees never hide them
    guide.drawWorld(ctx, time);
    effects.drawWorld(ctx);
    mail.draw(ctx, time);

    // Screen-space overlay.
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    guide.drawScreen(ctx, view, camera);
    input.draw(ctx);
  }

  let last = performance.now();
  let place = '';
  let mapDrawn = 0;

  function frame(now) {
    // Cap the step so a background tab cannot teleport the player through walls.
    const elapsed = (now - last) / 1000;
    const dt = clamp(elapsed, 0, 0.033);
    last = now;

    // The clock uses real time, but stops for the map and does not jump after a hidden tab.
    // Everything in the village stands still behind the map, a menu or the end screen.
    const halted = map.isOpen() || screens.isOpen();
    if (!halted) timer.tick(clamp(elapsed, 0, 0.25));
    if (halted) player.vx = player.vy = 0;
    else if (!mail.isOver()) player.update(dt, input.read());
    updateCamera(dt);
    render(now / 1000);
    if (!halted && !mail.isOver()) movers.update(dt, player);
    if (!screens.isOpen()) mail.update();
    screens.update();
    if (!halted) mail.checkDanger(movers.hit(player.x, player.y), dt);
    if (!halted) effects.update(dt, timer);
    tutorial.update();
    // The minimap changes slowly, so ten redraws a second are plenty.
    if (map.isOpen() || now - mapDrawn > 100) {
      map.draw(mail.mapRoutes(), mail.showOnMap);
      mapDrawn = now;
    }
    effects.drawScreen();

    const name = World.placeName(player.x, player.y);
    if (name !== place) placeLabel.textContent = place = name;

    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  updateCamera(1);
  requestAnimationFrame(frame);
})();
