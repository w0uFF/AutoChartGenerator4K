import {ACTIONS,assertRunChart} from "./chart.mjs?v=repeat-limit-1026";

const VERSION=1;
const MAX_EVENTS=60000;
const scoreFormat=new Intl.NumberFormat("en");

export function makeReplay({chart,events,companion,theme,appearance,endedAt,failed}){
  return assertReplay({version:VERSION,difficulty:chart.difficulty,chart,events,companion,theme,appearance,endedAt,failed});
}

export function assertReplay(replay){
  if(!replay||replay.version!==VERSION||typeof replay.failed!=="boolean"||
    !Number.isFinite(replay.endedAt)||typeof replay.companion!=="string"||typeof replay.theme!=="string"||
    !Array.isArray(replay.events)||replay.events.length>MAX_EVENTS)throw Error("This WuffRun replay could not be read.");
  const chart=assertRunChart(replay.chart);
  if(replay.difficulty!==chart.difficulty||replay.endedAt<0||replay.endedAt>chart.duration+.5||
    !replay.failed&&Math.abs(replay.endedAt-chart.duration)>.25)throw Error("This WuffRun replay does not match the course.");
  if(replay.appearance!==undefined){
    const changes=replay.appearance;
    if(!Array.isArray(changes)||changes.length>2048)throw Error("Invalid WuffRun appearance changes.");
    let last=-3;
    for(const entry of changes){
      if(!entry||!Number.isFinite(entry.t)||entry.t<last||entry.t>replay.endedAt||
        ![entry.companion,entry.theme].every(id=>typeof id==="string"&&/^[a-z0-9-]{1,48}$/.test(id)))
        throw Error("Invalid WuffRun appearance changes.");
      last=entry.t;
    }
  }
  let prior=0;
  const held=new Set();
  for(const event of replay.events){
    if(!event||!Object.hasOwn(ACTIONS,event.action)||!Number.isFinite(event.t)||event.t<prior||
      event.t>replay.endedAt+.001||typeof event.down!=="boolean"||held.has(event.action)===event.down)
      throw Error("This WuffRun replay contains invalid inputs.");
    prior=event.t;
    if(event.down)held.add(event.action);else held.delete(event.action);
  }
  return replay;
}

export class ReplayCursor{
  constructor(replay){
    this.replay=assertReplay(replay);
    this.index=0;
  }
  advance(t,session,drawInput){
    const limit=Math.min(t,this.replay.endedAt),events=this.replay.events;
    while(this.index<events.length&&events[this.index].t<=limit){
      const event=events[this.index++];
      drawInput?.(event);
      if(event.down)session.input(event.action,event.t);
      else session.release(event.action,event.t);
    }
    session.advance(limit);
  }
}

export function canRecordVideo(canvas){
  return typeof canvas?.captureStream==="function"&&typeof globalThis.MediaRecorder==="function";
}

export function startVideoCapture(playfield,context,cueCanvas=null){
  if(!canRecordVideo(playfield)||typeof context.createMediaStreamDestination!=="function")
    throw Error("Video export is not supported by this browser.");
  const frame=document.createElement("canvas");
  frame.width=playfield.width;frame.height=playfield.height;
  const graphics=frame.getContext("2d");
  const stream=frame.captureStream(60);
  const audio=context.createMediaStreamDestination();
  for(const track of audio.stream.getAudioTracks())stream.addTrack(track);
  const parts=[];
  let recorder,failed=null;
  try{
    const mimeType=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm","video/mp4"].find(type=>MediaRecorder.isTypeSupported(type));
    recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:6000000});
  }catch(error){for(const track of stream.getTracks())track.stop();throw error;}
  let finish;
  const completion=new Promise(resolve=>{finish=resolve;});
  let discard=false;
  const cleanup=()=>{for(const track of stream.getTracks())track.stop();};
  recorder.addEventListener("dataavailable",event=>{if(event.data.size&&!discard)parts.push(event.data);});
  recorder.addEventListener("error",event=>{failed=event.error??Error("Recording failed.");});
  recorder.addEventListener("stop",()=>{
    cleanup();
    const mime=recorder.mimeType||parts[0]?.type||"video/webm";
    finish(discard?null:failed?{error:failed}:parts.length?new Blob(parts,{type:mime}):{error:Error("No video was recorded.")});
  });
  const result=async()=>{
    const video=await completion;
    if(video?.error)throw video.error;
    return video;
  };
  return {
    audio,
    draw({score,title,t,countdown}){
      if(recorder.state==="paused")return;
      graphics.drawImage(playfield,0,0);
      if(cueCanvas)graphics.drawImage(cueCanvas,0,0,frame.width,frame.height);
      graphics.fillStyle="#151918dc";graphics.fillRect(12,12,frame.width-24,42);
      graphics.fillStyle="#fff6e8";graphics.font="bold 17px system-ui";graphics.textBaseline="middle";
      graphics.fillText(title,26,34,frame.width*.55);
      graphics.textAlign="right";
      graphics.fillText(countdown?String(countdown):scoreFormat.format(score.score)+"   ·   "+Math.max(0,t).toFixed(1)+" s",frame.width-26,34);
      graphics.textAlign="left";
    },
    begin(){try{recorder.start(1000);}catch(error){cleanup();throw error;}},
    pause(){if(recorder.state==="recording")recorder.pause();},
    resume(){if(recorder.state==="paused")recorder.resume();},
    stop(cancel=false){
      discard||=cancel;
      if(recorder.state!=="inactive")recorder.stop();
      return result();
    }
  };
}
