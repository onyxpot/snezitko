(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const mute = byId('audio');
  const files = {whisk:'sound/oteze.wav?v=177ae8a', rub:'sound/treni.wav', voice: 'sound/santa.wav', bells: 'sound/rolnicky.wav'};
  const decoded = {}, requests = {};
  const AC = window.AudioContext || window.webkitAudioContext;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let ac, pan, mix, voice, bells;
  let muted = false, airborne = false, heard = false, firstCall = true, call = true;
  let flightStart = 0;

  function read(name) {
    if (!requests[name]) {
      requests[name] = fetch(files[name])
        .then(reply => {
          if (!reply.ok) throw new Error(reply.status + ' ' + files[name]);
          return reply.arrayBuffer();
        })
        .then(bytes => ac.decodeAudioData(bytes))
        .then(buffer => decoded[name] = buffer)
        .catch(error => {
          delete requests[name];
          console.warn('Zvuk se nepodařilo načíst', error);
        });
    }
    return requests[name];
  }

  // Never wait on an earlier blocked resume() before trying again in a gesture.
  async function activate() {
    if (!AC) return false;
    try {
      if (!ac) {
        ac = new AC();
        pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
        mix = ac.createGain();
        mix.gain.value = 0;
        pan.connect(mix).connect(ac.destination);
        read('voice');
        read('bells');
        read('whisk');
        read('rub');
      }
      if (ac.state !== 'running') await ac.resume();
      return ac.state === 'running';
    } catch (error) {
      if (error.name !== 'NotAllowedError') console.warn('Zvuk není dostupný', error);
      return false;
    }
  }

  // Overlap two copies with an equal-power crossfade to span the full orbit.
  let longBells;
  function bellTrack(){
    if (longBells) return longBells;
    const source = decoded.bells, rate = source.sampleRate;
    const n = source.length, overlap = Math.round(1.15 * rate);
    const out = ac.createBuffer(1, n * 2 - overlap, rate);
    const samples = source.getChannelData(0), target = out.getChannelData(0);
    target.set(samples);
    for (let i=0; i<overlap; i++) {
      const t = Math.PI * .5 * i / overlap, j = n - overlap + i;
      target[j] = target[j] * Math.cos(t) + samples[i] * Math.sin(t);
    }
    target.set(samples.subarray(overlap), n);
    return longBells = out;
  }

  function play(buffer, output, level, offset = 0) {
    if (!buffer) return null;
    const looping = buffer === longBells;
    if (looping && offset >= decoded.bells.duration) {
      offset = 1.15 + (offset-1.15) % (decoded.bells.duration-1.15);
    }
    if (offset >= buffer.duration) return null;
    const source = ac.createBufferSource(), gain = ac.createGain();
    source.buffer = buffer;
    if (looping) {
      source.loop = true;
      source.loopStart = 1.15;
      source.loopEnd = decoded.bells.duration;
    }
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(level, ac.currentTime + 0.016);
    source.connect(gain).connect(output);
    source.start(0, Math.max(0, offset));
    return {source, gain};
  }

  function fade(out) {
    if (!out) return;
    const now = ac.currentTime;
    out.gain.gain.cancelScheduledValues(now);
    out.gain.gain.setTargetAtTime(0, now, .009);
    out.source.stop(now + .06);
  }

  const ropes = new Set();
  let nextRub=0,previousRub=-1,alternate=0,lastWhisk=-1;
  function leather(buffer,position,gain,rate,offset=0,duration=buffer.duration){
    const output=ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    if(output.pan)output.pan.value=Math.max(-.94,Math.min(.94,position));
    output.connect(ac.destination);
    const source=ac.createBufferSource(), level=ac.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;
    level.gain.setValueAtTime(0,ac.currentTime);
    level.gain.linearRampToValueAtTime(gain,ac.currentTime+.012);
    source.connect(level).connect(output);
    const hit={source,gain:level};ropes.add(hit);
    source.onended=()=>{ropes.delete(hit);output.disconnect()};
    source.start(0,offset,duration);
  }
  // Alternate short, irregular pulls, driven by stride phase. No noise loop.
  function friction(x,volume,stride,cue){
    if (!decoded.rub||stride<nextRub||volume<.035) return;
    const tension=Math.exp(-(((cue-.44)/.28)**2));
    nextRub=stride+.279+.189*Math.random()-.058*tension;
    const pick=(previousRub+1+Math.floor(Math.random()*7))%8;
    previousRub=pick;
    const side=alternate++%2?1:-1;
    const weight=(.032+.018*Math.random()+.019*tension)*(.23+.77*volume);
    leather(decoded.rub,x+.079*side,weight,.875+.19*Math.random()+.058*tension,pick*.42,.419)
  }
  async function swish(x,power,audition=false){
    if(!AC||muted||document.hidden||!airborne)return;
    if(ac?.state!=='running'){
      if(!audition||!await activate())return
    }
    const hit=decoded.whisk||await read('whisk');
    if(!hit||muted||document.hidden||!airborne||ac.currentTime-lastWhisk<.3)return;
    lastWhisk=ac.currentTime;
    leather(hit,x,.255*power,.97+Math.random()*.06)
  }
  function quiet() {
    for(const hit of ropes)fade(hit);
    ropes.clear();nextRub=0;lastWhisk=-1;
    fade(bells);
    fade(voice);
    bells = voice = null;
    if (mix) mix.gain.setTargetAtTime(0, ac.currentTime, .02);
  }

  function stop() {
    airborne = false;
    quiet();
  }

  function restart() {
    quiet();
    airborne = true;
    heard = false;
    call = firstCall || Math.random() < .54;
    flightStart = performance.now();
    if (!muted && !document.hidden && !reduced.matches) activate();
  }

  function music(x, volume, speak, seconds = (performance.now() - flightStart) / 1000, stride=seconds, cue=9) {
    if (!airborne || muted || document.hidden || ac?.state !== 'running') return;
    const now = ac.currentTime;
    friction(x,volume,stride,cue);
    pan.pan?.setTargetAtTime(Math.max(-.92, Math.min(.92, x)), now, .08);
    mix.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), now, .2);
    if (!bells && decoded.bells) bells = play(bellTrack(), pan, .37, seconds);
    if (speak && call && !heard && decoded.voice && seconds < 90) {
      firstCall = false;
      heard = true;
      voice = play(decoded.voice, pan, .69);
      if (bells) {
        const gain = bells.gain.gain;
        gain.setTargetAtTime(.22, now, .055);
        gain.setTargetAtTime(.37, now + 1.94, .17);
      }
    }
  }

  function syncButton() {
    mute.setAttribute('aria-pressed', String(!muted));
    mute.title = muted ? 'Zapnout zvuk průletu' : 'Ztlumit zvuk průletu';
    mute.setAttribute('aria-label', 'Zvuk průletu');
  }

  function gesture(event) {
    if (!event.isTrusted || muted || !airborne || ac?.state === 'running') return;
    if (mute.contains(event.target)) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.type === 'keydown' && !['ArrowLeft','ArrowRight','+','=','-','Enter',' '].includes(event.key)) return;
    if (event.type === 'pointerdown' && (event.pointerType !== 'mouse' || event.button !== 0)) return;
    if (event.type === 'pointerup' && event.pointerType === 'mouse') return;
    activate();
  }

  window.teamAudio = {music, restart, stop, swish};
  if (!AC) {
    mute.disabled = true;
    return;
  }
  syncButton();
  mute.addEventListener('click', () => {
    muted = !muted;
    syncButton();
    if (muted) quiet();
    else activate();
  });
  for (const type of ['pointerdown','pointerup','keydown','click']) {
    addEventListener(type, gesture, {capture: true});
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      quiet();
    } else if (airborne && !muted && !reduced.matches) activate();
  });
})();
