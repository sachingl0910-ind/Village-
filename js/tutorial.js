// Level labels, and the step-by-step coach shown during level 1.
window.VM = window.VM || {};

VM.createTutorial = (player, mail) => {
  const W = VM.World;
  const $ = (id) => document.getElementById(id);
  const touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const move = touch ? 'Drag on the screen' : 'Use WASD or the arrow keys';
  const act = touch ? 'tap “Collect letters”' : 'press E';
  const plan = touch ? 'Tap “Plan route”' : 'Press P';
  const run = touch ? 'Drag farther to run' : 'Hold Shift to run';

  $('level-name').textContent = W.level === 1 ? 'Level 1 · Tutorial' : 'Level 2 · The village';
  $('level-link').textContent = W.level === 1 ? 'Skip to Level 2' : 'Replay tutorial';
  $('level-link').href = '?level=' + (W.level === 1 ? 2 : 1);

  const steps = [
    { title: 'Walk', text: move + ' to take a few steps.' },
    { title: 'Collect the mail', text: 'Go to the red MAIL box by the Post Office, under the envelope, and ' + act + '.' },
    { title: 'Plan a route', text: plan + ', pick a name, then a route. The red triangle is mud: it slows you and costs points. The clock waits while the map is open.' },
    { title: 'Deliver', text: 'The clock is now running. Follow the yellow arrow to the villager. ' + run + '. Sheep cross the road here: watch them and pass when they are aside. A hit costs a life and 5 seconds, and so does running head-on into a wall.' },
    { title: 'Watch the clock', text: plan + ' for the next letter. Deliver all 3 before the clock reaches 0:00. It turns yellow, then red, as time runs out.' },
    { title: 'Beat the clock', text: 'Plan the last letter. For a speed bonus, ' + run.toLowerCase() + ' and do not bump into anything. The panel counts down the bonus time.' },
  ];
  let shown = -1;

  function current() {
    const { collected, done, over } = mail.progress();
    if (over) return -1;
    const following = !!mail.next().route;
    if (!collected) return Math.hypot(player.x - W.spawn.x, player.y - W.spawn.y) < 60 && shown < 1 ? 0 : 1;
    if (done === 0) return following ? 3 : 2;
    return done === 1 ? 4 : 5;
  }

  function update() {
    if (W.level !== 1) return;
    const step = current();
    if (step === shown) return;
    shown = step;
    $('coach').hidden = step < 0;
    // Draw the eye to the clock when the lesson is about time.
    $('timer').classList.toggle('spotlight', step === 3 || step === 4);
    if (step < 0) return;
    $('coach-step').textContent = 'Step ' + (step + 1) + ' of ' + steps.length + ': ' + steps[step].title;
    $('coach-text').textContent = steps[step].text;
  }

  update();
  return { update };
};
