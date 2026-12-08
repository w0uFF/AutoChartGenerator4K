const AUDIO_TAIL_SECONDS = .55;
const LAST_NOTE_SECONDS = 1;
const MIN_SAVED_SECONDS = 3;
const AUDIO_LENGTH_TOLERANCE = .25;

export function officialPlaybackEnd(track, audioDuration) {
  const measured=track?.terminalSilence;
  if(track?.official!==true||!Number.isFinite(audioDuration)||!Number.isFinite(measured?.from)||
      !Number.isFinite(measured?.duration)||measured.from<0||
      Math.abs(audioDuration-measured.duration)>AUDIO_LENGTH_TOLERANCE)return null;
  const charts=Object.values(track.charts??{});
  if(!charts.length)return null;
  let last=0;
  for(const chart of charts){
    if(!Array.isArray(chart?.notes)||!chart.notes.length)return null;
    for(const note of chart.notes){
      if(!Number.isFinite(note?.t)||note.end!=null&&!Number.isFinite(note.end))return null;
      last=Math.max(last,note.t,note.end??0);
    }
  }
  // All charts share one endpoint. Leave both the audio decay and the final judgment window intact.
  const end=Math.ceil(Math.max(measured.from+AUDIO_TAIL_SECONDS,last+LAST_NOTE_SECONDS)*100)/100;
  return audioDuration-end>=MIN_SAVED_SECONDS?end:null;
}
