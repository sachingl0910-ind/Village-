// The messenger: movement, collision and animation.
window.VM = window.VM || {};

VM.Player = class {
  constructor(x, y) {
    this.x = x; // position of the feet
    this.y = y;
    this.radius = 12;
    this.speed = 170; // world units per second
    this.drag = 1; // below 1 while wading through a hazard
    this.bumps = 0; // collisions with solid things
    this.crashes = 0; // bumps taken head-on while running
    this.contact = 0; // time before touching something counts as a new bump
    this.safe = 0; // recovery time after being hit; the messenger blinks
    this.pose = null; // short animation: reaching for mail, or cheering
    this.facing = 'down';
    this.walk = 0; // position in the step cycle
    this.stride = 0; // 0 = standing, 1 = full step
    this.vx = 0;
    this.vy = 0;
    this.running = false;
    this.puffs = []; // dust kicked up while running
    this.puffTimer = 0;
  }

  update(dt, input) {
    const top = this.speed * (input.run ? 1.7 : 1) * this.drag;
    // Ease the velocity towards the target, so starting, stopping and turning are smooth.
    const blend = 1 - Math.exp(-(input.x || input.y ? 12 : 16) * dt);
    this.vx += (input.x * top - this.vx) * blend;
    this.vy += (input.y * top - this.vy) * blend;
    if (!input.x && !input.y && Math.hypot(this.vx, this.vy) < 4) this.vx = this.vy = 0;

    const beforeX = this.x;
    const beforeY = this.y;
    // Small sub-steps stop the player passing through thin things. Overlaps are pushed
    // back out, which slides them along walls and around corners and tree trunks.
    const steps = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / 2));
    let hit = false;
    let crash = false;
    for (let i = 0; i < steps; i++) {
      const wantX = this.x + (this.vx * dt) / steps;
      const wantY = this.y + (this.vy * dt) / steps;
      const free = VM.World.resolve(wantX, wantY, this.radius);
      // Only running into something counts. A light brush barely moves the player back.
      if (!free || Math.hypot(free.x - wantX, free.y - wantY) > (70 * dt) / steps) hit = true;
      if (input.run && (!free || Math.hypot(free.x - wantX, free.y - wantY) > (170 * dt) / steps)) crash = true;
      if (free) ({ x: this.x, y: this.y } = free);
    }
    // Leaning on a wall is one bump, not one per frame.
    if (hit) {
      if (this.contact <= 0) {
        this.bumps++;
        if (crash) this.crashes++;
      }
      this.contact = 0.5;
    } else this.contact -= dt;

    if (input.x || input.y) {
      // The small bias stops the facing from flickering on diagonals.
      const sideways = this.facing === 'left' || this.facing === 'right';
      if (Math.abs(input.x) > Math.abs(input.y) * (sideways ? 0.8 : 1.2)) this.facing = input.x < 0 ? 'left' : 'right';
      else this.facing = input.y < 0 ? 'up' : 'down';
    }

    // Legs follow the distance actually covered, so feet do not slide.
    const moved = Math.hypot(this.x - beforeX, this.y - beforeY);
    const pace = dt > 0 ? moved / dt : 0;
    this.walk += moved * 0.075;
    this.stride += (Math.min(1, pace / this.speed) - this.stride) * (1 - Math.exp(-14 * dt));
    this.running = pace > this.speed * 1.25;

    for (const puff of this.puffs) puff.age += dt;
    this.puffs = this.puffs.filter((puff) => puff.age < 0.45);
    this.puffTimer -= dt;
    if (this.running && this.puffTimer <= 0) {
      this.puffs.push({ x: this.x - this.vx * 0.04, y: this.y - this.vy * 0.04, age: 0 });
      this.puffTimer = 0.09;
    }
  }

  draw(c, time) {
    const { ellipse, rect, stroke } = VM.Renderer;
    const step = Math.sin(this.walk) * this.stride;
    // Bouncing while walking blends into slow breathing when standing still.
    const bob = Math.abs(Math.cos(this.walk)) * 2.5 * this.stride + Math.sin(time * 2.2) * 0.8 * (1 - this.stride);
    const blinking = time % 3.6 < 0.13;
    const side = this.facing === 'left' || this.facing === 'right';
    const back = this.facing === 'up';

    for (const puff of this.puffs) {
      const k = puff.age / 0.45;
      ellipse(c, puff.x, puff.y - 3 - k * 8, 3 + k * 7, 3 + k * 5, `rgba(226, 205, 160, ${0.7 * (1 - k)})`);
    }

    ellipse(c, this.x, this.y, 15, 6, 'rgba(30, 50, 20, 0.3)');

    c.save();
    if (this.safe > 0 && Math.sin(this.safe * 25) > 0) c.globalAlpha *= 0.35;
    const pose = this.pose;
    // Cheering is a run of little hops; the shadow stays on the ground.
    const jump = pose && pose.name === 'cheer' ? Math.abs(Math.sin((pose.length - pose.left) * 9)) * 14 : 0;
    c.translate(this.x, this.y - jump);
    if (this.facing === 'left') c.scale(-1, 1);

    // Legs and boots.
    for (const [dx, phase] of [[-6, step], [6, -step]]) {
      const footX = side ? phase * 9 : dx;
      const lift = side ? Math.max(0, phase) * 4 : Math.max(0, phase) * 6;
      stroke(c, [[dx * 0.6, -18], [footX, -5 - lift]], 7, '#5b4a78');
      ellipse(c, footX + (side ? 2 : 0), -3 - lift, 6, 4, '#4a2f1b');
    }

    c.translate(0, -bob);
    if (side && this.running) c.rotate(0.12); // lean into a run

    // Satchel sits behind the body when seen from the front.
    if (!back) rect(c, side ? -15 : 8, -27, 13, 14, '#a5673c', 4);

    // Arms, tunic and belt.
    const swing = side ? step * 8 : step * 2.5;
    if (!side && !pose) {
      stroke(c, [[-10, -33], [-14, -21 + swing]], 6, '#d6483c');
      stroke(c, [[10, -33], [14, -21 - swing]], 6, '#d6483c');
      ellipse(c, -14, -20 + swing, 3.5, 3.5, '#f2c49b');
      ellipse(c, 14, -20 - swing, 3.5, 3.5, '#f2c49b');
    }
    rect(c, -11, -38, 22, 23, '#d6483c', 7);
    rect(c, -11, -22, 22, 4, '#4a2f1b');
    if (pose) {
      // Raised arms: straight up to cheer, held forward to take or hand over letters.
      const up = pose.name === 'cheer';
      for (const dx of [-1, 1]) {
        const hand = up ? [dx * 18, -54 - Math.sin(time * 14) * 3] : [dx * 9 + (side ? 14 : 0), -30];
        stroke(c, [[dx * 9, -33], hand], 6, '#d6483c');
        ellipse(c, hand[0], hand[1], 3.5, 3.5, '#f2c49b');
      }
    } else if (side) {
      stroke(c, [[0, -32], [swing, -21]], 6, '#b93a30');
      ellipse(c, swing, -20, 3.5, 3.5, '#f2c49b');
    }

    // Satchel strap, and the bag with a letter when seen from behind.
    stroke(c, [[-9, -36], [9, -20]], 3, '#7b4a2a');
    if (back) {
      rect(c, 3, -27, 15, 15, '#a5673c', 4);
      rect(c, 6, -31, 10, 7, '#fff8e6', 1);
    }

    // Head.
    ellipse(c, 0, -48, 12, 12, '#f2c49b');
    if (back) {
      ellipse(c, 0, -47, 12, 11, '#6b4224');
    } else {
      ellipse(c, side ? -6 : -10, -47, 4, 7, '#6b4224');
      if (!side) ellipse(c, 10, -47, 4, 7, '#6b4224');
      const eyes = side ? [6] : [-4, 4];
      for (const ex of eyes) ellipse(c, ex, -47, 1.8, blinking ? 0.5 : 2.4, '#33241c');
      stroke(c, side ? [[5, -41], [9, -41.5]] : [[-3, -41.5], [0, -40.5], [3, -41.5]], 1.5, '#a0583f');
    }

    // Postal cap.
    ellipse(c, 0, -56, 13, 8, '#2f5f9e');
    rect(c, -13, -57, 26, 5, '#244a7c', 2);
    if (side) rect(c, 6, -55, 12, 4, '#244a7c', 2);
    else if (!back) {
      ellipse(c, 0, -51, 9, 3, '#244a7c');
      rect(c, -4, -61, 8, 5, '#ffd84d', 1);
    }

    c.restore();
  }
};
