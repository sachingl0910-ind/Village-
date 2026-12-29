// Village music and sound effects, synthesised in the browser (no audio files).
window.VM = window.VM || {};

VM.createAudio = () => {
  const Context = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let music = null; // separate volume controls for the tune and the effects
  let effects = null;
  let muted = false;
  let playing = true;
  let hurry = false;
  let beat = 0;
  let nextBeat = 0;

  try { muted = window.localStorage.getItem('vm-muted') === '1'; } catch { /* storage may be unavailable */ }

  const hz = (note) => 440 * 2 ** ((note - 69) / 12); // MIDI note number to frequency

  // An original 32-step tune in G major pentatonic; 0 is a rest.
  const MELODY = [74, 0, 79, 76, 74, 0, 71, 0, 69, 71, 74, 0, 71, 0, 67, 0, 76, 0, 79, 81, 79, 0, 76, 74, 71, 74, 69, 0, 67, 0, 0, 0];
  const BASS = [43, 50, 48, 55, 40, 47, 50, 45];

  function tone(out, freq, start, length, type, volume, slideTo) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  // Queues the next few notes; called often, so timing stays steady.
  function schedule() {
    if (!ctx || ctx.state !== 'running' || !playing) return;
    const stepLength = hurry ? 0.19 : 0.27;
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
    while (nextBeat < ctx.currentTime + 0.4) {
      const note = MELODY[beat % MELODY.length];
      if (note) tone(music, hz(note), nextBeat, stepLength * 1.6, 'triangle', 0.5);
      if (beat % 4 === 0) tone(music, hz(BASS[(beat / 4) % BASS.length]), nextBeat, stepLength * 3.5, 'sine', 0.8);
      beat++;
      nextBeat += stepLength;
    }
  }

  // Browsers only allow sound after the player has pressed or tapped something.
  function unlock() {
    if (!Context) return;
    if (!ctx) {
      ctx = new Context();
      const master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
      music = ctx.createGain();
      music.gain.value = 0.12;
      effects = ctx.createGain();
      effects.gain.value = 0.35;
      music.connect(master);
      effects.connect(master);
      ctx.master = master;
      window.setInterval(schedule, 100);
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  }

  // Each effect is a few notes: [pitch, delay, length, wave, volume, slide to].
  const SOUNDS = {
    step: [[110, 0, 0.05, 'triangle', 0.12, 70]],
    collect: [[523, 0, 0.1, 'square', 0.25], [659, 0.08, 0.1, 'square', 0.25], [784, 0.16, 0.22, 'square', 0.25]],
    route: [[587, 0, 0.08, 'triangle', 0.4], [880, 0.08, 0.14, 'triangle', 0.4]],
    deliver: [[659, 0, 0.12, 'triangle', 0.7], [880, 0.1, 0.12, 'triangle', 0.7], [1175, 0.2, 0.35, 'triangle', 0.6]],
    bump: [[150, 0, 0.12, 'sine', 0.6, 60]],
    hit: [[320, 0, 0.3, 'sawtooth', 0.6, 60], [90, 0, 0.35, 'square', 0.4, 40]],
    splash: [[260, 0, 0.18, 'sine', 0.5, 90]],
    round: [[523, 0, 0.14, 'square', 0.3], [784, 0.14, 0.14, 'square', 0.3], [1047, 0.28, 0.3, 'square', 0.3]],
    tick: [[1000, 0, 0.06, 'square', 0.25]],
    win: [[523, 0, 0.18, 'triangle', 0.8], [659, 0.16, 0.18, 'triangle', 0.8], [784, 0.32, 0.18, 'triangle', 0.8], [1047, 0.48, 0.7, 'triangle', 0.8]],
    lose: [[392, 0, 0.3, 'triangle', 0.7], [330, 0.28, 0.3, 'triangle', 0.7], [262, 0.56, 0.8, 'triangle', 0.7]],
  };

  function play(name) {
    if (!ctx || muted || ctx.state !== 'running') return;
    for (const [freq, delay, length, type, volume, slide] of SOUNDS[name] || []) {
      tone(effects, freq, ctx.currentTime + delay, length, type, volume, slide);
    }
  }

  const button = document.getElementById('sound');
  function showMuted() {
    button.textContent = muted ? '🔇 Sound off (N)' : '🔊 Sound on (N)';
    button.setAttribute('aria-pressed', String(!muted));
  }
  function toggle() {
    muted = !muted;
    unlock();
    if (ctx) ctx.master.gain.value = muted ? 0 : 1;
    try { window.localStorage.setItem('vm-muted', muted ? '1' : '0'); } catch { /* not saved */ }
    showMuted();
    button.blur();
  }
  button.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    unlock();
    if (e.code === 'KeyN' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggle();
  });
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('pointerup', unlock); // some touch browsers only unlock on release
  document.addEventListener('visibilitychange', () => {
    if (ctx) document.hidden ? ctx.suspend() : ctx.resume();
  });
  showMuted();

  return {
    play,
    setHurry: (value) => { hurry = value; },
    stopMusic: () => { playing = false; },
  };
};
