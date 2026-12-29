// The messenger: movement, collision and animation.
window.VM = window.VM || {};

VM.Player = class {
  constructor(x, y) {
    this.x = x; // position of the feet
    this.y = y;
    this.radius = 12;
    this.speed = 170; // world units per second
    this.facing = 'down';
    this.walk = 0;
    this.moving = false;
  }

  update(dt, input) {
    const speed = this.speed * (input.run ? 1.7 : 1);
    const beforeX = this.x;
    const beforeY = this.y;

    // Each axis is tried separately so the player slides along walls.
    const nextX = this.x + input.x * speed * dt;
    if (!VM.World.isBlocked(nextX, this.y, this.radius)) this.x = nextX;
    const nextY = this.y + input.y * speed * dt;
    if (!VM.World.isBlocked(this.x, nextY, this.radius)) this.y = nextY;

    const moved = Math.hypot(this.x - beforeX, this.y - beforeY);
    this.moving = moved > 0.01;
    if (input.x || input.y) {
      if (Math.abs(input.x) > Math.abs(input.y)) this.facing = input.x < 0 ? 'left' : 'right';
      else this.facing = input.y < 0 ? 'up' : 'down';
    }
    this.walk = this.moving ? this.walk + moved * 0.075 : 0;
  }

  draw(c, time) {
    const { ellipse, rect, stroke } = VM.Renderer;
    const step = this.moving ? Math.sin(this.walk) : 0;
    const bob = this.moving ? Math.abs(Math.cos(this.walk)) * 2 : Math.sin(time * 2.2) * 0.8;
    const side = this.facing === 'left' || this.facing === 'right';
    const back = this.facing === 'up';

    ellipse(c, this.x, this.y, 15, 6, 'rgba(30, 50, 20, 0.3)');

    c.save();
    c.translate(this.x, this.y);
    if (this.facing === 'left') c.scale(-1, 1);

    // Legs and boots.
    for (const [dx, phase] of [[-6, step], [6, -step]]) {
      const footX = side ? phase * 9 : dx;
      const lift = side ? Math.max(0, phase) * 4 : Math.max(0, phase) * 6;
      stroke(c, [[dx * 0.6, -18], [footX, -5 - lift]], 7, '#5b4a78');
      ellipse(c, footX + (side ? 2 : 0), -3 - lift, 6, 4, '#4a2f1b');
    }

    c.translate(0, -bob);

    // Satchel sits behind the body when seen from the front.
    if (!back) rect(c, side ? -15 : 8, -27, 13, 14, '#a5673c', 4);

    // Arms, tunic and belt.
    const swing = side ? step * 8 : step * 2.5;
    if (!side) {
      stroke(c, [[-10, -33], [-14, -21 + swing]], 6, '#d6483c');
      stroke(c, [[10, -33], [14, -21 - swing]], 6, '#d6483c');
      ellipse(c, -14, -20 + swing, 3.5, 3.5, '#f2c49b');
      ellipse(c, 14, -20 - swing, 3.5, 3.5, '#f2c49b');
    }
    rect(c, -11, -38, 22, 23, '#d6483c', 7);
    rect(c, -11, -22, 22, 4, '#4a2f1b');
    if (side) {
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
      for (const ex of eyes) ellipse(c, ex, -47, 1.8, 2.4, '#33241c');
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
