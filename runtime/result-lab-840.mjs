const number = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const grades = ["Marvelous", "Perfect", "Great", "Good", "Bad", "Miss"];
const share = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const isNoteCount = n => Number.isSafeInteger(n) && n >= 0;
const colors = ["#7fe4cf", "#fac37d", "#a2b9ff", "#efa7d9"];
const maximumSamples = 420;
const minimumStep = 500;
const metrics = {
  combo: { label: "Current combo", show: n => number.format(n) },
  accuracy: { label: "Cumulative accuracy", maximum: 100, show: n => percent.format(n) + "%" },
  score: { label: "Cumulative raw score", show: n => number.format(n) }
};
const timestamp = ms => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");

export function resultWithChartNotes(result, total = result?.total, finished = false) {
  if (!result || !isNoteCount(total) || total < 1) return result;
  const counts = result.counts;
  const rawMisses = counts?.Miss;
  if (!isNoteCount(rawMisses) || isNoteCount(result.noteMisses)) return {...result, total};
  if (!finished || !grades.slice(0, -1).every(grade => isNoteCount(counts[grade]))) return {...result, total};
  const missed = total - grades.slice(0, -1).reduce((sum, grade) => sum + counts[grade], 0);
  return {...result, total, ...(missed >= 0 && missed <= rawMisses && {noteMisses: missed})};
}

export function formatJudgmentCount(result, judgment) {
  const raw = result?.counts?.[judgment];
  if (!isNoteCount(raw)) return "—";
  const count = judgment === "Miss" && isNoteCount(result.noteMisses) && result.noteMisses <= raw ? result.noteMisses : raw;
  const total = result.total;
  const known = isNoteCount(total) && total > 0 && count <= total && (judgment !== "Miss" || count === result.noteMisses);
  if (!known) return number.format(count);
  const fraction = count / total;
  const ratio = fraction > 0 && fraction < 0.001 ? "under 0.1%"
    : fraction > 0.999 && fraction < 1 ? "over 99.9%" : share.format(fraction);
  return number.format(count) + " (" + ratio + ")";
}

export function createResultTimeline(duration, count = 4) {
  const end = Math.round(duration * 1000);
  const step = Math.max(minimumStep, Math.ceil(end / (maximumSamples - 2)));
  const tracks = new Map();
  return {
    add(seat, time, score, combo, accuracy, force = false) {
      if (!Number.isFinite(end) || end <= 0 || !Number.isInteger(seat) || seat < 0 || seat >= 4
        || ![time, score, combo, accuracy].every(Number.isFinite) || time < 0 || time > end + 1000
        || score < 0 || score > 2e6 || combo < 0 || combo > 1e6 || accuracy < 0 || accuracy > 100) return;
      let track = tracks.get(seat);
      if (!track) {
        if (tracks.size >= count) return;
        tracks.set(seat, track = []);
      }
      const t = Math.min(end, Math.round(time)), last = track.at(-1);
      if (force && last?.t===t) {track[track.length-1]={t,score,combo,accuracy};return;}
      if (last && t <= last.t || !force && last && t - last.t < step || track.length >= maximumSamples) return;
      track.push({ t, score, combo, accuracy });
    },
    step, end, get: seat => tracks.get(seat) ?? []
  };
}

export function timelineSegments(points, gap) {
  const lines = [];
  for (const point of points) {
    const line = lines.at(-1);
    if (!line || point.t - line.at(-1).t > gap) lines.push([point]);
    else line.push(point);
  }
  return lines;
}
export function sampleAt(points, time, bound) {
  let lo=0, hi=points.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(points[mid].t<=time)lo=mid+1;else hi=mid;}
  const point=points[lo-1];
  return point && time-point.t<=bound ? point : undefined;
}

const tabsMarkup = '<div class="result-lab" id="resultLab"><div class="result-lab-tabs" role="tablist" aria-label="Results views"><button type="button" id="resultOverviewTab" role="tab" aria-selected="true" aria-controls="resultOverview">Overview</button><button type="button" id="resultDetailsTab" role="tab" aria-selected="false" aria-controls="resultDetails" tabindex="-1">Details</button><button type="button" id="resultTimelineTab" role="tab" aria-selected="false" aria-controls="resultTimeline" tabindex="-1">Timeline</button></div><div id="resultOverview" role="tabpanel" aria-labelledby="resultOverviewTab">';
export const resultViews = summary => tabsMarkup + summary + '</div><div id="resultDetails" role="tabpanel" aria-labelledby="resultDetailsTab" hidden></div><div id="resultTimeline" role="tabpanel" aria-labelledby="resultTimelineTab" hidden></div></div>';

export function mountResultLab(root, players, samples) {
  if (!root || !players?.length) return;
  const doc = root.ownerDocument;
  const make = (tag, text, cls) => {
    const el = doc.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const cell = (tag, text, scope) => {const node=make(tag,text);if(scope)node.scope=scope;return node;};
  const table = (labels, description) => {
    const outer=make("div", "", "result-lab-table-wrap");
    outer.tabIndex=0;
    outer.setAttribute("role","region");
    outer.setAttribute("aria-label",description);
    const el=make("table");
    const row=el.createTHead().insertRow();
    for(const label of labels)row.append(cell("th",label,"col"));
    outer.append(el);
    return { outer, body:el.createTBody() };
  };
  function details(panel) {
    const { outer, body }=table(["Player","Accuracy","Max combo",...grades,"Holds","Chart notes","Average timing"],"Judgment and timing comparison");
    for(const {name,difficulty,result:r,you} of players) {
      const row=body.insertRow(), identity=cell("th",name+(you?" (you)":""),"row");
      if(difficulty)identity.append(make("small",difficulty));
      row.append(identity);
      for(const value of [
        Number.isFinite(r?.accuracy)?percent.format(r.accuracy)+"%":"—",
        Number.isFinite(r?.maxCombo)?number.format(r.maxCombo):"—",
        ...grades.map(judgment=>formatJudgmentCount(r,judgment)),
        Number.isFinite(r?.completedHolds)?number.format(r.completedHolds):"—",
        Number.isFinite(r?.total)?number.format(r.total):"—",
        grades.some(judgment=>judgment!=="Miss"&&r?.counts?.[judgment]>0)&&Number.isFinite(r?.meanOffset)?(r.meanOffset>=0?"+":"") + r.meanOffset.toFixed(1)+" ms":"—"
      ])row.append(cell("td",value));
    }
    const tip=make("p","Percentages use each player’s full chart. Miss percentages exclude extra keypress penalties. Older runs may only have counts. Negative timing means early; positive means late. A dash means the stat is unavailable.");
    panel.append(outer,tip);
  }
  function timeline(panel) {
    const series=players.map((player,i)=>({...player,color:colors[i%colors.length],points:samples?.get(player.seat)??[]}));
    if(!series.some(line=>line.points.length>=2)){
      panel.append(make("p","Not enough samples to draw a timeline for this run."));return;
    }
    let metric="combo";
    const bound=Math.max(1500,samples.step*2.7), total=samples.end;
    const controls=make("div","", "result-lab-chart-controls");
    const group=make("div","","result-lab-metric-buttons");
    group.setAttribute("role","group");group.setAttribute("aria-label","Timeline metric");
    const chart=make("div","","result-lab-chart");
    const seek=make("input");seek.type="range";seek.min="0";seek.max=String(total);seek.step=String(Math.max(1,Math.floor(samples.step/2)));seek.value=String(Math.floor(total/2));
    seek.setAttribute("aria-label","Inspect song time");
    const title=make("output");title.setAttribute("for","resultTimelineSeek");seek.id="resultTimelineSeek";
    const {outer,body}=table(["Player","At selected time","Raw score gained over last 10 s"],"Timeline values");
    const slider=make("div","","result-lab-chart-range");slider.append(title,seek);
    const toggles=new Map();
    for(const [key,def] of Object.entries(metrics)){
      const button=make("button",def.label);button.type="button";button.setAttribute("aria-pressed",String(key===metric));
      button.onclick=()=>{metric=key;for(const [id,b] of toggles)b.setAttribute("aria-pressed",String(id===key));render();};
      toggles.set(key,button);group.append(button);
    }
    const visible=new Set(series.map(player=>player.seat));
    let syncPlayers=()=>{};
    controls.append(group);
    if(series.length>1){
      const legend=make("div","","result-lab-player-legend");
      legend.setAttribute("role","group");
      legend.setAttribute("aria-label","Players on timeline");
      const heading=make("span","Players","result-lab-player-legend-label");
      const chips=new Map();
      for(const player of series){
        const label=player.name+(player.you?" (you)":"");
        const chip=make("button",null,"result-lab-player-chip");
        chip.type="button";chip.title=label;
        const swatch=make("span",null,"result-lab-swatch");
        swatch.style.backgroundColor=player.color;swatch.setAttribute("aria-hidden","true");
        chip.append(swatch,make("span",label,"result-lab-chip-name"));
        chip.onclick=()=>{
          if(visible.has(player.seat))visible.delete(player.seat);
          else visible.add(player.seat);
          syncPlayers();render();
        };
        chips.set(player.seat,chip);legend.append(chip);
      }
      const showAll=make("button","Show all","result-lab-show-all");
      showAll.type="button";
      showAll.onclick=()=>{
        for(const player of series)visible.add(player.seat);
        syncPlayers();render();chips.values().next().value?.focus({preventScroll:true});
      };
      syncPlayers=()=>{
        for(const [seat,chip] of chips)chip.setAttribute("aria-pressed",String(visible.has(seat)));
        showAll.disabled=visible.size===series.length;
      };
      legend.prepend(heading);legend.append(showAll);controls.append(legend);
      syncPlayers();
    }
    const empty=make("p","No players selected. Select a player or choose Show all to display their curves.","result-lab-chart-empty");
    empty.setAttribute("role","status");empty.hidden=true;
    panel.append(controls,chart,slider,empty,outer,make("p","Samples align to song time. Gaps are left blank. Score gains use the closest recorded samples; they aren’t adjusted for different chart difficulties."));
    seek.oninput=render;
    function render(){
      const time=Number(seek.value), hasPlayers=visible.size>0, def=metrics[metric], ymax=def.maximum || Math.max(1,...series.flatMap(line=>line.points.map(p=>p[metric])));
      const ns="http://www.w3.org/2000/svg";
      const part=(tag,attrs,text)=>{const el=doc.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);if(text!=null)el.textContent=text;return el;};
      const svg=part("svg",{viewBox:"0 0 640 186",role:"img","aria-label":def.label+" by song time. "+(hasPlayers?"Use the slider for exact recorded samples.":"No player curves displayed.")});
      const x=t=>60+t/total*554, y=value=>147-(value/ymax)*128;
      for(const ratio of [0,.5,1]){
        svg.append(part("line",{x1:60,x2:614,y1:y(ymax*ratio),y2:y(ymax*ratio),class:"result-lab-gridline"}));
        svg.append(part("text",{x:53,y:y(ymax*ratio)+4,"text-anchor":"end"},Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1}).format(ymax*ratio)+(metric==="accuracy"?"%":"")));
      }
      for(const ratio of [0,.25,.5,.75,1])svg.append(part("text",{x:x(total*ratio),y:169,"text-anchor":"middle"},timestamp(total*ratio)));
      if(hasPlayers)svg.append(part("line",{x1:x(time),x2:x(time),y1:18,y2:147,class:"result-lab-cursor"}));
      body.replaceChildren();
      for(const player of series){
        if(!visible.has(player.seat))continue;
        for(const segment of timelineSegments(player.points,bound)){
          for(const points of segment.reduce((runs,p)=>{
            if(!Number.isFinite(p[metric])){if(runs.at(-1).length)runs.push([]);}
            else runs.at(-1).push(p);
            return runs;
          },[[]]).filter(run=>run.length)){
            const d=points.map((p,i)=>(i?"L":"M")+x(p.t).toFixed(1)+","+y(p[metric]).toFixed(1)).join(" ");
            svg.append(points.length===1 ? part("circle",{cx:x(points[0].t),cy:y(points[0][metric]),r:2,fill:player.color}) : part("path",{d,stroke:player.color,fill:"none","stroke-width":2,"stroke-linejoin":"round","vector-effect":"non-scaling-stroke"}));
          }
        }
        const current=sampleAt(player.points,time,bound), prior=sampleAt(player.points,time-10000,bound);
        const hasValue=Number.isFinite(current?.[metric]);
        if(hasValue)svg.append(part("circle",{cx:x(current.t),cy:y(current[metric]),r:4,fill:player.color}));
        const row=body.insertRow(), name=cell("th",player.name+(player.you?" (you)":""),"row");
        const swatch=make("span","","result-lab-swatch");swatch.style.backgroundColor=player.color;swatch.setAttribute("aria-hidden","true");name.prepend(swatch);
        row.append(name,cell("td",hasValue?def.show(current[metric]):"—"),cell("td",current&&prior&&prior.t<current.t&&current.score>=prior.score&&timelineSegments(player.points.filter(p=>p.t>=prior.t&&p.t<=current.t),bound).length===1?"+"+number.format(current.score-prior.score):"—"));
      }
      seek.setAttribute("aria-valuetext",timestamp(time));
      title.textContent="Song time · "+timestamp(time);
      chart.replaceChildren(svg);
      empty.hidden=hasPlayers;
      outer.hidden=!hasPlayers;
    }
    render();
  }
  const tabs=[...root.querySelectorAll('[role="tab"]')], built=new Set();
  function activate(i, focus=false) {
    for(const [j,tab] of tabs.entries()){
      const selected=i===j, panel=doc.getElementById(tab.getAttribute("aria-controls"));
      tab.setAttribute("aria-selected",String(selected));tab.tabIndex=selected?0:-1;panel.hidden=!selected;
      if(selected&&!built.has(j)){built.add(j);if(j===1)details(panel);if(j===2)timeline(panel);}
    }
    if(focus)tabs[i].focus();
  }
  for(const [i,tab] of tabs.entries()){
    tab.onclick=()=>activate(i);
    tab.onkeydown=event=>{
      const target=event.key==="ArrowLeft"?(i+tabs.length-1)%tabs.length:event.key==="ArrowRight"?(i+1)%tabs.length:event.key==="Home"?0:event.key==="End"?tabs.length-1:null;
      if(target!==null){event.preventDefault();activate(target,true);}
    };
  }
}

export function mountResultUpNext(root, source, drawArtwork) {
  if (!root || typeof source?.subscribe!=="function") return () => {};
  const doc=root.ownerDocument;
  const make=(tag,cls)=>{const node=doc.createElement(tag);if(cls)node.className=cls;return node;};
  const heading=make("h3");heading.textContent="Up next";
  const trackRow=make("div","result-up-next-track");
  const art=make("div","result-track-art"), image=make("img"), placeholder=make("b");
  image.alt="";image.hidden=true;placeholder.textContent="♪";
  art.setAttribute("aria-hidden","true");art.append(image,placeholder);
  image.onerror=()=>{image.hidden=true;art.classList.remove("has-cover");};
  const title=make("strong"), preview=make("button","secondary");
  preview.type="button";preview.textContent="Listen";
  preview.onclick=()=>source.togglePreview?.();
  trackRow.append(art,title,preview);
  const controls=make("div","result-up-next-settings");
  const field=(text,callback)=>{
    const label=make("label"), select=make("select");
    select.setAttribute("data-native-select","");select.setAttribute("aria-label",text);select.onchange=()=>callback?.(select.value);
    label.append(text,select);controls.append(label);return select;
  };
  const difficulty=field("Difficulty",id=>source.setDifficulty?.(id)), view=field("View",id=>source.setView?.(id));
  for(const [id,label] of [["perspective","Perspective"],["down","Classic top-down"],["up","Classic bottom-up"],["right","Sideways"]])view.add(new Option(label,id));
  root.replaceChildren(heading,trackRow,controls);
  let currentTrack=null, currentDifficulties="";
  const dispose=source.subscribe(state=>{
    if(!root.isConnected)return;
    const track=state?.track;
    root.hidden=!track;
    if(!track)return;
    if(track!==currentTrack){currentTrack=track;title.textContent=track.title;drawArtwork?.(art,image,track);}
    const list=Array.isArray(state.difficulties)?state.difficulties:[];
    const signature=JSON.stringify(list);
    if(signature!==currentDifficulties){currentDifficulties=signature;difficulty.replaceChildren(...list.map(({id,label})=>new Option(label,id)));}
    if(list.some(x=>x.id===state.difficulty))difficulty.value=state.difficulty;
    difficulty.disabled=!list.length;
    const direction=state.view==="left"?"right":state.view;
    if([...view.options].some(o=>o.value===direction))view.value=direction;
    view.disabled=typeof source.setView!=="function";
    preview.disabled=state.canPreview===false||typeof source.togglePreview!=="function";
    preview.textContent=state.previewing?"Stop preview":"Listen";
    preview.setAttribute("aria-pressed",String(Boolean(state.previewing)));
  });
  return typeof dispose==="function"?dispose:()=>{};
}
