'use strict';

// 4/4 at 120 BPM. Both stems have a downbeat at the same offset.
const wharfScore=(()=>{
  const bar=2, duration={base:96,metal:16};
  const paths={base:'assets/wharf.mp3',metal:'assets/wharf-metal.mp3'};
  const buffers={}, files={};
  const nextBar=t=>(Math.floor(t/bar)+1)*bar;
  let session;

  function load(key) {
    if (key in buffers) return;
    buffers[key]=null;
    fetch(paths[key]).then(response=>{
      if (!response.ok) throw Error(response.status);
      return response.arrayBuffer();
    }).then(bytes=>audio.decodeAudioData(bytes)).then(buffer=>{
      buffers[key]=buffer;
      syncMusic();
    },()=>{
      buffers[key]=false;
      syncMusic(); // Fall back to battle.mp3 or keep just the base.
    });
  }
  function loop(key,start,offset) {
    const source=audio.createBufferSource();
    source.buffer=buffers[key];
    source.loop=true;
    source.loopEnd=Math.min(duration[key],source.buffer.duration);
    source.playbackRate.value=source.loopEnd/duration[key];
    const fade=audio.createGain();
    fade.gain.setValueAtTime(0,start);
    fade.gain.linearRampToValueAtTime(key==='base'?1.3:1,start+.008);
    source.connect(fade);
    const hero=session.match.f[0].hero.id;
    if (key==='base' && offset<4 && (hero==='reina' || hero==='saira')) {
      // Reveal the bass for Reina, open the high end for Saira over two bars.
      const filter=audio.createBiquadFilter();
      const [from,to]=hero==='reina' ? [400,20]:[1400,20000];
      filter.type=hero==='reina'?'highpass':'lowpass';
      filter.frequency.setValueAtTime(from*(to/from)**(offset/4),start);
      filter.frequency.exponentialRampToValueAtTime(to,start+4-offset);
      fade.connect(filter).connect(mixer.music);
    } else fade.connect(mixer.music);
    source.start(start,(offset%duration[key])*source.playbackRate.value);
    return {
      stop() {
        const now=audio.currentTime;
        if (start>now) {source.stop(); return;}
        fade.gain.cancelScheduledValues(now);
        fade.gain.setValueAtTime(fade.gain.value,now);
        fade.gain.linearRampToValueAtTime(0,now+.01);
        source.stop(now+.01);
      }
    };
  }
  function decoded(s,decisive) {
    load('base');
    if (decisive) load('metal');
    // Do not start a split second of battle.mp3 while decoding the theme.
    if (buffers.base===null) return true;
    if (!buffers.base) return false;
    if (!s.base) {
      const start=audio.currentTime+.02;
      s.origin=start-s.offset;
      s.base=loop('base',start,s.offset);
    }
    if (decisive && buffers.metal && !s.metal) {
      s.join??=nextBar(Math.max(s.offset,audio.currentTime-s.origin));
      const position=Math.max(s.offset,s.join);
      s.metal=loop('metal',s.origin+position,position-s.join);
    }
    return true;
  }

  // file: cannot fetch/decode sibling files in many browsers. Native playback
  // uses the base element as its clock, correcting drift on timeupdate.
  function nativeTrack(key) {
    if (!files[key]) {
      const track=files[key]=new Audio(paths[key]);
      track.loop=true;
      track.onerror=()=>{track.failed=true; syncMusic();};
    }
    return files[key];
  }
  function play(track) {
    if (!track.paused || track.failed || track.blocked) return;
    track.play().catch(error=>{
      if (error.name==='AbortError') return;
      if (error.name==='NotAllowedError') {
        track.blocked=true;
        return;
      }
      track.failed=true;
      syncMusic();
    });
  }
  // A decoder error is permanent. An autoplay refusal needs a user gesture.
  function retryBlocked() {
    if (!files.base?.blocked && !files.metal?.blocked) return;
    for (const track of Object.values(files)) track.blocked=false;
    syncMusic();
  }
  function align(s) {
    if (!s.base || !s.metal || s.metal.failed || s.metal.readyState<2) return;
    const t=s.base.currentTime;
    if (t<s.last-duration.base/2) s.elapsed+=duration.base;
    s.last=t;
    const position=s.elapsed+t;
    s.join??=nextBar(position);
    if (position<s.join) {
      clearTimeout(s.timer);
      s.timer=setTimeout(()=>align(s),Math.max(15,(s.join-position)*1000));
      return;
    }
    const phase=(position-s.join)%duration.metal;
    if (s.metal.seekable.length && Math.abs(s.metal.currentTime-phase)>.065) s.metal.currentTime=phase;
    play(s.metal);
  }
  function native(s,decisive,volume) {
    const base=nativeTrack('base');
    if (base.failed) {
      stop(s);
      return false;
    }
    s.base=base;
    // At full volume the two elements plus the 0.64 FX ceiling remain below 1.
    base.volume=volume*.7;
    play(base);
    if (decisive) {
      s.metal=nativeTrack('metal');
      s.metal.volume=volume*.46;
      base.ontimeupdate=()=>align(s);
      align(s);
    }
    return true;
  }
  function stop(s) {
    if (!s?.base) return;
    if (s.native) {
      clearTimeout(s.timer);
      s.base.ontimeupdate=null;
      s.base.pause();
      s.metal?.pause();
    } else {
      s.offset=Math.max(s.offset,audio.currentTime-s.origin);
      s.base.stop();
      s.metal?.stop();
    }
    s.base=s.metal=null;
  }
  function sync(match,volume) {
    if (session?.match!==match) {
      stop(session);
      session=null;
      if (!match) return false;
      session={match,native:!mixer || mixer.local,offset:0,elapsed:0,last:0};
      for (const file of Object.values(files)) file.currentTime=0;
    }
    if (!session) return false;
    if (!volume || dialog) {
      stop(session);
      return true;
    }
    const decisive=['versus','duel','story'].includes(match.mode) && match.wins.every(n=>n===1);
    return session.native ? native(session,decisive,volume):decoded(session,decisive);
  }
  return {sync,retryBlocked};
})();
