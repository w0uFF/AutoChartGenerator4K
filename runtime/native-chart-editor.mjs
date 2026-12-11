import {markPowerPhrases} from '../wuffhero/scoring.mjs';
import {gridColumns,gridRows} from '../vr-a/note-grid.mjs';

export const heroLevels=['easy','normal','hard','expert'];
export const vrLevels=[...heroLevels,'insane'];
const frets=['Green','Red','Yellow','Blue','Orange'];
const rt=Math.SQRT1_2;
const directions={
  down:[0,-1],up:[0,1],left:[-1,0],right:[1,0],
  'up-left':[-rt,rt],'up-right':[rt,rt],'down-left':[-rt,-rt],'down-right':[rt,-rt],
  any:[0,0]
};
const name=value=>value[0].toUpperCase()+value.slice(1);
const time=value=>Math.round(Number(value)*1000)/1000;

export function makeNativeChart({mode,level,lanes,bpm,duration,events}){
  const hero=mode==='wuffhero';
  if(!['wuffhero','kibble-run'].includes(mode)||!(hero?heroLevels:vrLevels).includes(level)||
    (hero&&![4,5].includes(lanes))||!Number.isFinite(bpm)||bpm<30||bpm>400||!Number.isFinite(duration)||duration<=0)
    throw Error('Check the difficulty, tempo, and song length.');
  if(!events.length)throw Error('Place at least one note before saving.');
  if(events.length>12000)throw Error('A chart can have up to 12,000 notes.');
  const used=new Set();
  const notes=events.map(event=>{
    const t=time(event.t);
    if(!Number.isFinite(t)||t<0||t>=duration)throw Error('Every note must start within the song.');
    if(hero){
      if(!['strum','hopo','tap'].includes(event.kind)||!Array.isArray(event.frets)||
        event.frets.some(fret=>!Number.isInteger(fret)||fret<0||fret>=lanes))
        throw Error('A guitar note uses a fret outside this layout.');
      const positions=[...new Set(event.frets)].sort((a,b)=>a-b);
      if(event.kind!=='strum'&&positions.length!==1)throw Error('HOPO and Tap notes need one fret. Use Strum for chords or open notes.');
      const end=time(event.end??t);
      if(!Number.isFinite(end)||end<t||end>duration)throw Error('A sustain must end between its note and the end of the song.');
      if(used.has(t))throw Error('Combine simultaneous guitar notes into one chord.');
      used.add(t);
      return {t,frets:positions,kind:event.kind,...(end>t?{end}:{})};
    }
    const {hand,column,row,arrow}=event;
    if(![0,1].includes(hand)||!Number.isInteger(column)||!Number.isInteger(row)||gridColumns[column]===undefined||gridRows[row]===undefined||!Object.hasOwn(directions,arrow))
      throw Error('Choose a valid paw, grid cell, and direction.');
    const key=t+':'+hand;
    if(used.has(key))throw Error('The same paw cannot hit two notes at the same time.');
    used.add(key);
    if(event.native&&[event.native.x,event.native.y,event.native.dx,event.native.dy].every(Number.isFinite))return {...event.native,t,hand};
    const [dx,dy]=directions[arrow];
    return {t,hand,x:gridColumns[column],y:gridRows[row],row,dx,dy,...(arrow==='any'?{anyDirection:true}:{}),
      ...(Math.sign(gridColumns[column])!==(hand===0?-1:1)?{crossover:true}:{})};
  }).sort((a,b)=>a.t-b.t);
  if(!hero)return notes;
  for(let i=1;i<notes.length;i++)if((notes[i-1].end??0)>notes[i].t)throw Error('A guitar sustain cannot overlap the next attack.');
  return {version:'wuffhero-2',frets:lanes,difficulty:level,bpm,duration,notes:markPowerPhrases(notes,bpm)};
}

function closest(value,list){return list.reduce((best,n,i)=>Math.abs(n-value)<Math.abs(list[best]-value)?i:best,0);}
export function readNativeEvents(mode,notes){
  return notes.map(n=>{
    if(mode==='wuffhero')return {t:n.t,end:n.end??n.t,frets:[...n.frets],kind:n.kind};
    const arrow=n.anyDirection?'any':Object.entries(directions).filter(([a])=>a!=='any')
      .sort(([,a],[,b])=>b[0]*(n.dx??0)+b[1]*(n.dy??0)-a[0]*(n.dx??0)-a[1]*(n.dy??0))[0][0];
    return {t:n.t,hand:n.hand,column:closest(n.x,gridColumns),row:closest(n.y,gridRows),arrow,native:n};
  });
}

export function mountNativeEditor({modal,show,close,mode,file,title,duration,initial={},onSave}){
  const hero=mode==='wuffhero', levels=hero?heroLevels:vrLevels;
  const label=hero?'WuffHero':'WuffbeatVR';
  const position=(label,items,id)=>`<label>${label}<select id="${id}">${items.map(([value,copy])=>`<option value="${value}">${copy}</option>`).join('')}</select></label>`;
  show(`<section class="native-chart-editor" aria-label="${label} experimental chart editor">
    <span class="eyebrow">${label} · Experimental</span><h2>Chart Editor</h2>
    <p>Place notes against the audio. Save a playable copy for the selected layout and difficulty in My songs. The original stays unchanged.</p>
    <div class="native-chart-fields"><label>Song title<input id="nativeChartTitle" maxlength="160" required></label>
    ${position('Difficulty',levels.map(l=>[l,name(l)]),'nativeChartLevel')}
    ${hero?position('Layout',[[4,'Strum 4K'],[5,'Strum 5K']],'nativeChartLanes'):''}
    <label>BPM<input id="nativeChartBpm" type="number" step=".1" min="30" max="400" value="120"></label></div>
    <audio id="nativeChartAudio" controls preload="metadata"></audio>
    <div class="native-chart-timeline"><canvas id="nativeChartTimeline" width="720" height="70" aria-hidden="true"></canvas>
    <input id="nativeChartScrub" type="range" min="0" step=".001" value="0" aria-label="Seek through chart"></div>
    <div class="native-chart-fields"><label>Time (seconds)<input id="nativeChartTime" type="number" step=".001" min="0" value="0"></label>
    <button class="secondary" type="button" id="nativeChartCursor">Use playhead</button>
    <button class="secondary" type="button" id="nativeChartSeek">Seek to time</button></div>
    <form id="nativeChartForm"><div class="native-chart-fields">${hero
      ?position('Note type',[['strum','Strum'],['hopo','HOPO'],['tap','Tap']],'nativeChartKind')+`<label>Sustain (seconds)<input id="nativeChartSustain" type="number" step=".001" min="0" value="0"></label>`
      :position('Paw',[[0,'Left · Gold'],[1,'Right · Blue']],'nativeChartHand')+position('Column',[[0,'1 · Far left'],[1,'2 · Left'],[2,'3 · Right'],[3,'4 · Far right']],'nativeChartColumn')+
       position('Height',[[0,'Low'],[1,'Middle'],[2,'High']],'nativeChartRow')+position('Direction',Object.keys(directions).map(d=>[d,name(d)]),'nativeChartArrow')}
    </div>${hero?`<fieldset class="native-chart-frets"><legend>Frets (none = open strum)</legend>${frets.map((f,i)=>`<label data-native-fret="${i}"><input type="checkbox" value="${i}">${f}</label>`).join('')}</fieldset>`:''}
    <div class="modal-actions"><button type="submit" class="secondary" id="nativeChartPlace">Place note</button><button type="button" class="secondary" id="nativeChartCancelEdit" hidden>Cancel edit</button></div></form>
    <p id="nativeChartStatus" role="status"></p><ol class="native-chart-events" id="nativeChartEvents" aria-label="Placed notes"></ol>
    <div class="modal-actions"><button class="secondary" type="button" id="nativeChartEarlier">Earlier notes</button><button class="secondary" type="button" id="nativeChartLater">Later notes</button></div>
    <div class="modal-actions"><button class="secondary" type="button" id="nativeChartClose">Back</button><button class="primary" type="button" id="nativeChartSave">Save playable chart</button></div>
  </section>`,{});
  const root=modal.querySelector('.native-chart-editor'), el=id=>root.querySelector('#nativeChart'+id);
  const player=el('Audio'), url=URL.createObjectURL(file);
  player.src=url;el('Title').value=title;el('Time').max=Math.ceil(duration*1000)/1000;
  el('Scrub').max=duration;
  el('Level').value=initial.level??'normal';
  if(hero)el('Lanes').value=String(initial.lanes??4);
  el('Bpm').value=initial.bpm??120;
  const events=readNativeEvents(mode,initial.notes??[]);
  let editing=null, page=0, dirty=false, busy=false, discard=false;
  const pageSize=18;
  const get=id=>Number(el(id).value);
  const setStatus=text=>el('Status').textContent=text;
  function refreshFrets(){
    if(!hero)return;
    for(const input of root.querySelectorAll('[data-native-fret] input')){input.disabled=Number(input.value)>=get('Lanes');}
  }
  function paintTimeline(){
    const canvas=el('Timeline'),ctx=canvas.getContext('2d');
    const {width:w,height:h}=canvas, count=hero?get('Lanes'):2;
    const palette=hero?['#61cd77','#ec7774','#ecd065','#63aef4','#eea34d']:['#e4ad55','#66bdff'];
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<count;i++){
      ctx.fillStyle=i%2?'#33251e':'#271d19';ctx.fillRect(0,i*h/count,w,h/count-1);
    }
    for(const event of events){
      const x=event.t/duration*w;
      for(const lane of hero?(event.frets.length?event.frets:[0]):[event.hand]){
        ctx.fillStyle=hero&&!event.frets.length?'#f4eedf':palette[lane];
        if(hero&&event.end>event.t)ctx.fillRect(x,(lane+.5)*h/count-1,Math.max(1,(event.end-event.t)/duration*w),2);
        ctx.fillRect(x,(lane+.5)*h/count-3,3,6);
      }
    }
    ctx.fillStyle='#ffead8';ctx.fillRect(player.currentTime/duration*w,0,1.5,h);
  }
  function render(){
    events.sort((a,b)=>a.t-b.t);
    paintTimeline();
    page=Math.max(0,Math.min(page,Math.ceil(events.length/pageSize)-1));
    el('Earlier').disabled=page===0;el('Later').disabled=(page+1)*pageSize>=events.length;
    el('Save').disabled=busy||!events.length;el('Place').textContent=editing?'Update note':'Place note';
    el('CancelEdit').hidden=!editing;
    el('Events').replaceChildren(...events.slice(page*pageSize,(page+1)*pageSize).map(event=>{
      const li=document.createElement('li'), copy=document.createElement('span'), edit=document.createElement('button'), remove=document.createElement('button');
      copy.textContent=event.t.toFixed(3)+' s · '+(hero?`${event.frets.map(i=>frets[i]).join(' + ')||'Open'} · ${event.kind}${event.end>event.t?' · sustain':''}`:
        `${event.hand?'Right':'Left'} paw · column ${event.column+1} · ${['Low','Middle','High'][event.row]} · ${event.arrow}`);
      for(const [button,label] of [[edit,'Edit'],[remove,'Remove']]){button.type='button';button.className='secondary';button.textContent=label;button.setAttribute('aria-label',label+' '+copy.textContent);}
      edit.onclick=()=>{
        editing=event;el('Time').value=event.t;
        if(hero){
          el('Kind').value=event.kind;el('Sustain').value=time(event.end-event.t);
          for(const input of root.querySelectorAll('[data-native-fret] input'))input.checked=event.frets.includes(Number(input.value));
        }else for(const [id,value] of [['Hand',event.hand],['Column',event.column],['Row',event.row],['Arrow',event.arrow]])el(id).value=value;
        render();el('Time').focus();
      };
      remove.onclick=()=>{events.splice(events.indexOf(event),1);if(editing===event)editing=null;dirty=true;render();setStatus('Note removed.');};
      li.append(copy,edit,remove);return li;
    }));
  }
  const compile=list=>makeNativeChart({mode,level:el('Level').value,lanes:hero?get('Lanes'):0,bpm:get('Bpm'),duration,events:list});
  el('Form').onsubmit=event=>{
    event.preventDefault();
    try{
      const t=time(get('Time'));
      const note=hero?{t,end:time(t+get('Sustain')),kind:el('Kind').value,frets:[...root.querySelectorAll('[data-native-fret] input:checked:not(:disabled)')].map(input=>Number(input.value))}
        :{t,hand:get('Hand'),column:get('Column'),row:get('Row'),arrow:el('Arrow').value};
      compile([...events.filter(n=>n!==editing),note]);
      if(editing)events.splice(events.indexOf(editing),1,note);else events.push(note);
      page=Math.floor(events.filter(n=>n.t<note.t).length/pageSize);
      setStatus(editing?'Note updated.':'Note placed.');editing=null;dirty=true;render();
    }catch(error){setStatus(error.message);}
  };
  el('Cursor').onclick=()=>{el('Time').value=time(player.currentTime);};
  el('Seek').onclick=()=>{player.currentTime=Math.max(0,Math.min(duration,get('Time')));};
  el('Scrub').oninput=()=>{player.currentTime=get('Scrub');el('Time').value=time(player.currentTime);};
  el('Timeline').onclick=event=>{
    const rect=event.currentTarget.getBoundingClientRect();
    player.currentTime=Math.max(0,Math.min(duration,(event.clientX-rect.x)/rect.width*duration));
    el('Time').value=time(player.currentTime);
  };
  player.ontimeupdate=()=>{el('Scrub').value=player.currentTime;paintTimeline();};
  el('Earlier').onclick=()=>{page--;render();};
  el('Later').onclick=()=>{page++;render();};
  el('CancelEdit').onclick=()=>{editing=null;render();};
  if(hero)el('Lanes').onchange=()=>{refreshFrets();paintTimeline();};
  root.addEventListener('input',()=>{discard=false;});
  function dismiss(){
    if(busy)return;
    if(dirty&&!discard){discard=true;setStatus('Unsaved chart. Press Back again to discard it or save your chart.');return;}
    close();
  }
  el('Close').onclick=dismiss;
  el('Save').onclick=async()=>{
    if(busy)return;
    try{
      const song=el('Title').value.trim();if(!song)throw Error('Give the song a title.');
      const chart=compile(events);
      busy=true;render();setStatus('Saving chart…');
      await onSave({title:song,difficulty:el('Level').value,chart,bpm:get('Bpm')});
      dirty=false;close();
    }catch(error){setStatus(error.message);}
    finally{busy=false;if(root.isConnected)render();}
  };
  modal.addEventListener('close',()=>{player.pause();URL.revokeObjectURL(url);},{once:true});
  refreshFrets();render();el('Title').focus();
  return {root,dismiss};
}
