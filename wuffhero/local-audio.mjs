export async function analyzeGuitarAudio(file,{signal,progress=()=>{}}={}){
  if(file.size>100*1024*1024)throw Error('Choose an audio file smaller than 100 MB.');
  progress('Reading audio…');
  const bytes=await file.arrayBuffer();
  signal?.throwIfAborted();
  const context=new AudioContext();
  let decoded;
  try {decoded=await context.decodeAudioData(bytes);}
  catch {throw Error('This audio format could not be decoded. Try MP3, WAV or Ogg.');}
  finally {await context.close();}
  if(decoded.duration<2||decoded.duration>600)throw Error('For this playtest, choose audio from 2 seconds to 10 minutes.');
  signal?.throwIfAborted();
  const rate=22050;
  const mono=new OfflineAudioContext(1,Math.ceil(decoded.duration*rate),rate);
  const input=mono.createBufferSource();
  input.buffer=decoded; input.connect(mono.destination);input.start();
  const pcm=(await mono.startRendering()).getChannelData(0);
  signal?.throwIfAborted();
  progress('Finding beats and musical attacks…');
  const worker=new Worker(new URL('../runtime/chart-layered-851.js',import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    const done=(error,charts)=>{
      worker.terminate();signal?.removeEventListener('abort',cancel);
      if(error)reject(error);
      else if(!charts?.normal?.notes?.length)reject(Error('No playable musical attacks found.'));
      else resolve(charts);
    };
    const cancel=()=>done(signal.reason);
    signal?.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>done(data?.error?Error('Could not generate charts for this file.'):null,data?.charts);
    worker.onerror=worker.onmessageerror=()=>done(Error('Could not start the chart generator. Reload and retry.'));
    try {worker.postMessage({pcm:pcm.buffer,rate},[pcm.buffer]);}
    catch (error) {done(error);}
  });
}
