const url=new URL('../assets/sfx/wuffhero-guitar-hit.ogg',import.meta.url);
const decoded=new WeakMap();

export function guitarHitAudio(ctx,volume=()=>.08){
  let buffer=null, disposed=false;
  const players=new Set();
  if(ctx){
    if(!decoded.has(ctx))decoded.set(ctx,fetch(url).then(response=>{
      if(!response.ok)throw Error('Guitar hit cue unavailable');
      return response.arrayBuffer();
    }).then(bytes=>ctx.decodeAudioData(bytes)).catch(()=>{
      decoded.delete(ctx);
      return null;
    }));
    void decoded.get(ctx).then(value=>{if(!disposed)buffer=value;});
  }
  return {
    play(){
      const level=Math.max(0,Math.min(1,Number(volume())||0));
      if(disposed||!buffer||!level||ctx.state!=='running')return;
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      source.buffer=buffer;
      gain.gain.value=level;
      source.connect(gain);gain.connect(ctx.destination);
      const clear=()=>{players.delete(source);source.disconnect();gain.disconnect();};
      source.onended=clear;
      players.add(source);
      try{source.start();}catch{clear();}
    },
    stop(){for(const source of players)try{source.stop();}catch{}},
    dispose(){disposed=true;this.stop();}
  };
}
