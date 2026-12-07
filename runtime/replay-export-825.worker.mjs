import { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, VideoSample, VideoSampleSource, AudioSample, AudioSampleSource, canEncodeVideo, canEncodeAudio } from "../assets/vendor/mediabunny/mediabunny-1.66.5.min.mjs";

const width = 1280, height = 720, fps = 30, sampleRate = 48000, bitrate = 3_500_000;
const options = {
  mp4: [["avc", "aac", "H.264 + AAC"], ["vp9", "opus", "VP9 + Opus"]],
  webm: [["vp9", "opus", "VP9 + Opus"], ["vp8", "opus", "VP8 + Opus"]]
};
let session = null;
async function formats(){
  const choices = await Promise.all(Object.entries(options).map(async ([extension, pairs])=>{
    for (const [video, audio, label] of pairs) {
      if (await canEncodeVideo(video, {width, height, bitrate}) && await canEncodeAudio(audio, {numberOfChannels:2, sampleRate, bitrate:128000}))
        return {extension, video, audio, label:(extension==="mp4"?"MP4":"WebM")+" ("+label+")", offline:true};
    }
    return null;
  }));
  return choices.filter(Boolean);
}
async function addAudio(index) {
  const count = 9600, s = session;
  const length = Math.min(count,s.samples-index);
  if (length <= 0) return;
  const data = new Float32Array(length*2);
  for(let i=0;i<2;i++) data.set(s.pcm[i].subarray(index,index+length),i*length);
  const sample = new AudioSample({data,format:"f32-planar",numberOfChannels:2,sampleRate,timestamp:index/sampleRate});
  try { await s.audio.add(sample); } finally { sample.close(); }
  s.audioIndex += length;
}
self.onmessage = async ({data:{id,op,format,frame,index,pcm}})=>{
  try {
    let result;
    if(op==="probe") result=await formats();
    else if(op==="open") {
      const pairs = options[format.extension];
      if (!pairs?.some(pair=>pair[0]===format.video && pair[1]===format.audio) || pcm.length!==2 ||
          pcm[0].length!==pcm[1].length || pcm[0].length>sampleRate*605) throw Error("Invalid background export settings.");
      const output=new Output({format:format.extension==="mp4"?new Mp4OutputFormat():new WebMOutputFormat(),target:new BufferTarget()});
      const video=new VideoSampleSource({codec:format.video, bitrate});
      const audio=new AudioSampleSource({codec:format.audio, bitrate:128000});
      output.addVideoTrack(video,{frameRate:fps});
      output.addAudioTrack(audio);
      await output.start();
      session={output,video,audio,pcm,samples:pcm[0].length,audioIndex:0,next:0};
    } else if(op==="frame") {
      if (!session || index!==session.next++ || !(frame instanceof VideoFrame)) throw Error("Missing replay frame.");
      const sample=new VideoSample(frame);
      try { await session.video.add(sample); } finally { sample.close(); }
      while (session.audioIndex<session.samples && session.audioIndex/sampleRate <= index/fps) await addAudio(session.audioIndex);
    } else if(op==="finish"){
      if (!session) throw Error("Background export was not started.");
      session.video.close();
      while(session.audioIndex<session.samples) await addAudio(session.audioIndex);
      session.audio.close();
      await session.output.finalize();
      result=session.output.target.buffer;
      session=null;
    } else throw Error("Unknown export request.");
    self.postMessage({id,result},result instanceof ArrayBuffer?[result]:[]);
  } catch(e) { self.postMessage({id,error:e.message || "Background export failed."}); }
  finally {frame?.close();}
};
