import {rivalSubtitle} from "./cinematic-rival-locales.mjs?v=rival-dialogue";
import {pickRivalExchange,rivalStoryBeat,rivalComicTiming} from "./rival-dialogue.mjs";
export const DUEL_COMIC_HOLD_MS = 850;

const DOG_IDS = new Set(["beauceron", "corgi", "collie", "husky", "beagle", "swiss", "aussie", "malinois", "staffie"]);
const LEAD_EXCHANGES = [
  ["One song for the band’s lead spot?", "You’re on. We can split the snacks after.", "tap"],
  ["Let’s play for the front mic.", "Deal. Whoever wins has to count us in.", "clink", "tap"],
  ["You take the first verse. I’ll take the chorus.", "Then we’ll see who gets to lead the band.", null, "tap"]
];
const MISSING_EXCHANGES = [
  ["Did you finish the kibble backstage?", "No. I was saving mine for after the song.", "rustle"],
  ["My bowl’s empty. Yours too?", "Yep. I was hoping you’d brought extra.", "clink"],
  ["I looked all over for the snack bag.", "I found the bag. It’s the snacks that are missing.", null, "rustle"]
];
const SIGNAL_EXCHANGES = [
  ["Even the spare bowls are empty.", "Ours too. Wait… do you hear that beat?", "clink"],
  ["All that kibble, and not one crumb left.", "I heard a low beat before it went quiet.", "thud"],
  ["The cupboard was full before rehearsal.", "Then that low beat started. Did you hear it too?", "rustle", "thud"]
];
const FOLLOW_EXCHANGES = [
  ["That beat is getting louder.", "Let’s finish this song, then find where it’s coming from.", "thud", "tap"],
  ["That sound wasn’t part of our song.", "No. It came from outside. We should look together.", null, "thud"]
];
const TOGETHER_EXCHANGES = [
  ["Someone’s taking our kibble. One last round?", "Deal. Then we follow that sound together.", "tap"],
  ["One more song as rivals?", "One more. After that, we find the kibble together.", null, "tap"],
  ["One last duel. Then we find the missing kibble.", "Together. I’ve got a good nose. You’ve got good ears.", "clink", "rustle"]
];
const now = () => performance.now();
const space = event => event.code === "Space" || event.key === " " || event.key === "Spacebar";
const tidy = (value, limit) => typeof value === "string" ? Array.from(value.trim()).slice(0, limit).join("") : "";

function cast(list, single, fallback) {
  const rows = Array.isArray(list) ? list : single ? [single] : [];
  return rows.filter(row => row && typeof row === "object").slice(0, 4).map(row => ({
    id: DOG_IDS.has(row.id) ? row.id : null,
    name: tidy(row.name, 32) || fallback,
    player: tidy(row.player, 24)
  }));
}

export function duelComicScript({companion, rival, companions, rivals, stageIndex = 0, stageCount, runId = "",subtitleLanguage} = {}) {
  const players = cast(companions, companion, "Companion"), challengers = cast(rivals, rival, "Rival");
  if (!players.length || !challengers.length) return [];
  let hash = 0;
  for (const char of String(runId).slice(0, 128)) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
  const index = Number.isSafeInteger(stageIndex) && stageIndex >= 0 ? stageIndex : 0;
  const last = Number.isSafeInteger(stageCount) && stageCount >= 3 ? stageCount - 1 : 2;
  const {phase,slot}=rivalStoryBeat(index,last);
  const seed=String(runId).slice(0,128);
  const variant=pickRivalExchange(phase,slot,seed,subtitleLanguage);
  const legacy={lead:LEAD_EXCHANGES,missing:MISSING_EXCHANGES,signal:SIGNAL_EXCHANGES,follow:FOLLOW_EXCHANGES,together:TOGETHER_EXCHANGES}[phase];
  const exchange=legacy[(hash+index)%legacy.length];
  const quotes=variant?.quotes??exchange.slice(0,2).map(text=>rivalSubtitle(text,subtitleLanguage));
  const effects=variant?.effects??exchange.slice(2);
  return [
    {kind:"companion", cast:players, speaker:(hash + index) % players.length, quote:quotes[0],effect:effects[0]??null},
    {kind:"rival", cast:challengers, speaker:(hash + index + 1) % challengers.length, quote:quotes[1],effect:effects[1]??null}
  ];
}

function element(tag, className, value) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (value) item.textContent = value;
  return item;
}

const asset = path => new URL("../assets/" + path, import.meta.url).href;
const FOLEY_GAINS = Object.freeze({"step-a":.54,"step-b":.53,clink:.75,tap:.70,thud:.43,rustle:.98});
const FOLEY_INK = Object.freeze({clink:"CLINK!",tap:"TAP!",thud:"THUMP!",rustle:"FWIP!"});

function mountFoley(config, effects) {
  const sources = new Set(), buffers = new Map(), controller = new AbortController();
  const volume=Number.isFinite(config?.volume) ? Math.min(1,Math.max(0,config.volume)) : 0;
  let closed = false, context;
  if (volume && typeof config?.context === "function") void Promise.resolve().then(()=>config.context()).then(async ac=>{
    if (closed || ac?.state !== "running") return;
    context=ac;
    await Promise.all([...new Set(["step-a","step-b",...effects.filter(Boolean)])].map(async cue=>{
      if(!Object.hasOwn(FOLEY_GAINS,cue))return;
      try{
        const response=await fetch(asset(`cinematics/rival-foley/${cue}.mp3`),{signal:controller.signal});
        if(!response.ok||closed)return;
        const buffer=await ac.decodeAudioData(await response.arrayBuffer());
        if(!closed)buffers.set(cue,buffer);
      }catch{}
    }));
  }).catch(()=>{});
  return {
    play(cue) {
      if(closed||!cue||context?.state!=="running"||document.hidden||!buffers.has(cue))return;
      const source=context.createBufferSource(), gain=context.createGain();
      source.buffer=buffers.get(cue);gain.gain.value=volume*FOLEY_GAINS[cue];
      source.connect(gain);gain.connect(context.destination);
      sources.add(source);
      source.onended=()=>{sources.delete(source);source.disconnect();gain.disconnect();};
      source.start();
    },
    close() {
      closed=true;controller.abort();buffers.clear();
      for(const source of sources)try{source.stop();}catch{}
      sources.clear();
    }
  };
}
const idlePath = id => id === "husky" ? "gamine/idle.webp?v=1" : `idle/${id}.webp?v=4`;
const dogSprite = id => id ? asset("side-stage/" + idlePath(id)) : "";
const matchupArt = id => asset(`campaign-matchup/${id}.webp`);
const STANCE_FACES_LEFT = new Set(["beauceron","beagle","staffie"]);
const STANCE_SINGLE_ROW = new Set(["aussie","husky","swiss","corgi"]);

function actorSprite(row, side, index, speaker, teamSize) {
  const sprite = element("div", "duel-actor");
  const image = element("span", "duel-actor-art");
  const shadow = element("span", "duel-actor-shadow");
  const gesture = element("span","duel-actor-gesture");
  sprite.dataset.side = side;
  sprite.dataset.speaker = String(index === speaker);
  sprite.dataset.packSize = teamSize;
  sprite.style.setProperty("--actor-lane", (index + .5) / teamSize);
  sprite.style.setProperty("--actor-order", index);
  sprite.style.setProperty("--actor-scale", teamSize > 2 ? .73 : teamSize === 2 ? .88 : 1);
  if (row.id) {
    image.style.backgroundImage = `url("${dogSprite(row.id)}")`;
    if (index === speaker) {
      gesture.style.backgroundImage = `url("${asset(`side-stage/stance/${row.id}.webp?v=1`)}")`;
      gesture.style.setProperty("--gesture-rows", STANCE_SINGLE_ROW.has(row.id) ? 1 : 3);
      gesture.style.setProperty("--gesture-direction", (side === "rival") === STANCE_FACES_LEFT.has(row.id) ? 1 : -1);
      sprite.dataset.gesture = "";
    }
  } else image.classList.add("duel-actor-unknown");
  sprite.append(shadow,image,gesture);
  return sprite;
}

function dialogue(frame,subtitleLanguage) {
  const row = frame.cast[frame.speaker];
  const panel = element("div","duel-ink-panel");
  panel.dataset.side = frame.kind;
  const portrait = element("span","duel-ink-portrait");
  portrait.setAttribute("aria-hidden","true");
  if (row.id) {
    portrait.style.backgroundImage = `url("${asset(`side-stage/stance/${row.id}.webp?v=1`)}")`;
    portrait.style.setProperty("--ink-rows", STANCE_SINGLE_ROW.has(row.id) ? 1 : 3);
  }
  const portraitWindow = element("span","duel-ink-character");
  portraitWindow.append(portrait);
  const bubble = element("blockquote","duel-ink-bubble");
  const tail = element("span","duel-ink-tail");
  tail.setAttribute("aria-hidden","true");
  const quote=element("p","duel-scene-quote",frame.quote);
  if(subtitleLanguage)quote.lang=subtitleLanguage;
  bubble.append(tail,element("cite","duel-scene-speaker",row.name),quote);
  if(FOLEY_INK[frame.effect]){
    const impact=element("span","duel-ink-impact",FOLEY_INK[frame.effect]);
    impact.setAttribute("aria-hidden","true");
    portraitWindow.append(impact);
  }
  panel.append(portraitWindow,bubble);
  return panel;
}

function shieldSpaceRelease() {
  const detach = () => {
    clearTimeout(timeout);
    window.removeEventListener("keydown", down, true);
    window.removeEventListener("keyup", up, true);
  };
  const suppress = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  const down = event => {
    if (!space(event)) return;
    if (event.repeat) suppress(event);
    else detach();
  };
  const up = event => {
    if (!space(event)) return;
    suppress(event);
    detach();
  };
  const timeout = setTimeout(detach, 16000);
  window.addEventListener("keydown", down, true);
  window.addEventListener("keyup", up, true);
}

function showModal(dialog) {
  document.body.append(dialog);
  try { dialog.showModal(); return true; }
  catch { dialog.remove(); return false; }
}

export function playCampaignDuelComic(options = {}) {
  return new Promise(resolve => {
    if (options.signal?.aborted) { resolve("aborted"); return; }
    const script = duelComicScript(options);
    if (!script.length || typeof document === "undefined") { resolve("finished"); return; }

    const dialog = element("dialog", "campaign-theater duel-scene");
    dialog.setAttribute("aria-label", "Rival encounter");
    dialog.dataset.shot = "establish";
    if (script[0].cast.length + script[1].cast.length > 2) dialog.dataset.ensemble = "";
    dialog.style.setProperty("--duel-scene-image", `url("${asset("campaign-matchup/arena.webp")}")`);
    const camera = element("div","duel-scene-camera");
    camera.setAttribute("aria-hidden", "true");
    camera.append(element("div","duel-scene-atmosphere"));
    for (const team of script)
      for (const [index, actor] of team.cast.entries())
        camera.append(actorSprite(actor, team.kind, index, team.speaker, team.cast.length));
    const kicker = element("p", "duel-scene-kicker", `CAMPAIGN / DUEL ${Math.max(0,Number(options.stageIndex) || 0) + 1}`);
    const captions = element("div","duel-scene-captions");
    captions.setAttribute("role","status");
    const footer = element("div","duel-scene-controls");
    const skip = element("button", "duel-scene-skip");
    skip.type = "button";
    skip.hidden = Boolean(options.spectator);
    skip.setAttribute("aria-keyshortcuts", "Space");
    skip.setAttribute("aria-label", options.voteToSkip ? "Hold Space or press Enter to vote to skip" : "Hold Space or press Enter to skip");
    const key = element("kbd", "duel-scene-key", "Space");
    key.setAttribute("aria-hidden","true");
    const label = element("span", "duel-scene-skip-label", options.voteToSkip ? "Hold to vote skip" : "Hold to skip");
    const progress = element("i", "duel-scene-progress");
    progress.setAttribute("aria-hidden","true");
    const waiting = element("span","duel-scene-votes");
    waiting.setAttribute("role","status");
    const votes = element("span","duel-scene-votes");
    votes.setAttribute("role","status");
    skip.append(key,label,progress);
    footer.append(waiting,votes,skip);
    dialog.append(camera,kicker,captions,footer);

    const foley=mountFoley(options.audio,script.map(frame=>frame.effect));
    const opened = now();
    const started = (typeof options.startedAt === "number" && Number.isFinite(options.startedAt)) ? Math.min(opened, options.startedAt) : opened;
    const timers = [];
    let raf, holding = null, since = 0, done = false, voted = false, unsubscribe;
    const setProgress = value => skip.style.setProperty("--duel-skip-progress", value);
    const finish = outcome => {
      if (done) return;
      done = true;
      foley.close();
      if (holding === "space") shieldSpaceRelease();
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", beginKey, true);
      window.removeEventListener("keyup", endKey, true);
      window.removeEventListener("blur", abortHold);
      document.removeEventListener("visibilitychange", abortHold);
      options.signal?.removeEventListener("abort", abort);
      if (typeof unsubscribe === "function") unsubscribe();
      if (dialog.open) dialog.close();
      dialog.remove();
      if (outcome === "skipped") {
        try { options.onSkip?.(); } finally { resolve(outcome); }
      } else resolve(outcome);
    };
    const abort = () => finish("aborted");
    function requestSkip() {
      if (done || voted || options.spectator) return;
      if (!options.voteToSkip) { finish("skipped"); return; }
      voted = true;
      if (holding === "space") shieldSpaceRelease();
      holding = null;
      label.textContent = "Vote sent";
      key.hidden = true;
      skip.setAttribute("aria-disabled","true");
      setProgress(1);
      options.onSkip?.();
    }
    function tick(timestamp) {
      if (!holding || done) return;
      const fill = Math.min(1, Math.max(0, (timestamp - since) / DUEL_COMIC_HOLD_MS));
      setProgress(fill);
      if (fill >= 1) requestSkip();
      else raf = requestAnimationFrame(tick);
    }
    function startHold(source) {
      if (holding || done || voted || options.spectator) return;
      holding = source;
      since = now();
      setProgress(0);
      skip.dataset.holding = "";
      raf = requestAnimationFrame(tick);
    }
    function abortHold() {
      holding = null;
      cancelAnimationFrame(raf);
      delete skip.dataset.holding;
      if (!voted) setProgress(0);
    }
    function beginKey(event) {
      if (!space(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) startHold("space");
    }
    function endKey(event) {
      if (!space(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (holding === "space") abortHold();
    }

    skip.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      skip.setPointerCapture?.(event.pointerId);
      startHold(event.pointerId);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) skip.addEventListener(type, event => {
      if (holding === event.pointerId) abortHold();
    });
    skip.addEventListener("click", event => { if (event.detail === 0) requestSkip(); });
    skip.addEventListener("contextmenu", event => event.preventDefault());
    dialog.addEventListener("cancel", event => event.preventDefault());
    dialog.addEventListener("close", abort);
    if (!showModal(dialog)) { finish("finished"); return; }
    if (!skip.hidden) skip.focus({preventScroll:true});
    options.signal?.addEventListener("abort", abort, {once:true});
    window.addEventListener("keydown", beginKey, true);
    window.addEventListener("keyup", endKey, true);
    window.addEventListener("blur", abortHold);
    document.addEventListener("visibilitychange", abortHold);
    unsubscribe = options.skipStatus?.subscribe?.(({votes:count, required} = {}) => {
      const have = Math.max(0, Number(count) || 0);
      const need = Math.max(0, Number(required) || 0);
      votes.textContent = have > 0 && need ? `${have}/${need} skip votes` : "";
    });
    const elapsed = now() - started;
    const timing = rivalComicTiming(script.map(frame=>frame.quote),options.subtitleLanguage);
    const schedule = (at, action) => {
      if (elapsed >= at) action(); else timers.push(setTimeout(action, at - elapsed));
    };
    const shot = (index) => {
      dialog.dataset.shot = script[index].kind;
      captions.replaceChildren(dialogue(script[index],options.subtitleLanguage));
      if(script[index].effect&&now()-started < (index===0?timing.ask:timing.reply)+400){
        timers.push(setTimeout(()=>foley.play(script[index].effect),180));
      }
    };
    if(elapsed<120){
      schedule(80,()=>foley.play("step-a"));
      schedule(260,()=>foley.play("step-b"));
    }
    schedule(timing.ask,()=>shot(0));
    schedule(timing.reply,()=>shot(1));
    schedule(timing.clear,()=>{
      dialog.dataset.shot = "return";
      captions.replaceChildren();
    });
    if (options.voteToSkip && typeof options.onEnded === "function") {
      schedule(timing.end,()=>{
        dialog.dataset.shot = "establish";
        waiting.textContent = "Waiting for the pack…";
        options.onEnded();
      });
    } else {
      schedule(timing.end - 300,()=>{dialog.dataset.shot = "fade";});
      schedule(timing.end,()=>finish("finished"));
    }
  });
}

function mediaURL(input) {
  if (typeof input !== "string" || !input || input.length > 4096) return "";
  try {
    const url = new URL(input, document.baseURI);
    return url.origin === location.origin && ["http:","https:","blob:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}

function teamLabel(title, rows) {
  const group = element("div","duel-matchup-team");
  group.append(element("b",null,title));
  const names = element("p",null,rows.map(row=>row.name).join(" · "));
  group.append(names);
  return group;
}

function matchupPose(row) {
  const visual = element("span","duel-lineup-pose");
  if (row.id) {
    visual.style.backgroundImage = `url("${asset(`side-stage/stance/${row.id}.webp?v=1`)}")`;
    visual.style.setProperty("--pose-rows", STANCE_SINGLE_ROW.has(row.id) ? 1 : 3);
  }
  return visual;
}

function matchupLineup(team, rivals) {
  const lineup = element("div","duel-matchup-lineup");
  lineup.setAttribute("aria-hidden","true");
  const duel = team.length === 1 && rivals.length === 1;
  lineup.dataset.layout = duel ? "duel" : "pack";
  for (const [side, rows] of [["companion",team],["rival",rivals]]) {
    const group = element("div","duel-lineup-side");
    group.dataset.side = side;
    group.dataset.count = rows.length;
    group.style.setProperty("--lineup-count", Math.max(1,rows.length));
    for (const row of rows) {
      const dog = element("div","duel-lineup-dog");
      dog.dataset.dog = row.id ?? "";
      const pose = matchupPose(row);
      // Gamine's current stage sprite has the right Australian Shepherd design.
      if (duel && row.id && row.id !== "husky") {
        const portrait = element("img","duel-lineup-portrait");
        portrait.alt = "";
        portrait.draggable = false;
        portrait.src = matchupArt(row.id);
        dog.dataset.illustrated = "";
        portrait.addEventListener("error",()=>{
          portrait.remove();
          delete dog.dataset.illustrated;
        },{once:true});
        dog.append(portrait);
      }
      dog.append(pose);
      group.append(dog);
    }
    lineup.append(group);
  }
  if (team.length && rivals.length) {
    const center = element("span","duel-lineup-versus");
    center.append(element("b",null,"VS"));
    lineup.append(center);
  }
  return lineup;
}

function keyCanReady(event) {
  if (event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      /^(?:Escape|Tab|Shift|Control|Alt|AltGraph|Meta|CapsLock|NumLock|ScrollLock|ContextMenu|Dead|Unidentified|F[0-9]+)$/.test(event.key))
    return false;
  return typeof event.key === "string" && Boolean(event.key);
}

export function showCampaignMatchup(options = {}) {
  const noop = () => {};
  if (options.signal?.aborted || typeof document === "undefined") return {close:noop,updateWaiting:noop,updateReturnVote:noop};
  const team = cast(options.companions,options.companion,"Companion");
  const rivals = cast(options.rivals,options.rival,"Rival");
  const dialog = element("dialog","campaign-theater duel-matchup");
  dialog.setAttribute("aria-label", "Next track");
  let visual;
  if (options.boss) {
    dialog.dataset.boss = "";
    visual = element("img","duel-matchup-art");
    visual.alt = "";
    visual.draggable = false;
    visual.src = matchupArt("boss");
    visual.addEventListener("error",()=>{visual.hidden = true;},{once:true});
  } else {
    visual = matchupLineup(team,rivals);
  }
  const panel = element("div","duel-matchup-panel");
  panel.tabIndex = -1;
  const eyebrow = element("p","duel-matchup-eyebrow",options.boss ? "CAMPAIGN / WORLD BOSS" : "CAMPAIGN / NEXT TRACK");
  const track = element("div","duel-matchup-track");
  const cover = mediaURL(options.cover);
  if (cover) {
    const sleeve = element("img","duel-matchup-cover");
    sleeve.alt = "";
    sleeve.draggable = false;
    sleeve.src = cover;
    sleeve.addEventListener("error",()=>sleeve.remove(),{once:true});
    track.append(sleeve);
  }
  const metadata = element("div","duel-matchup-meta");
  metadata.append(element("h2",null,tidy(options.title,150) || "Next track"));
  if (options.subtitle) metadata.append(element("p",null,tidy(options.subtitle,100)));
  if (options.difficulty) metadata.append(element("span","duel-matchup-difficulty",tidy(options.difficulty,48)));
  if (options.loadout) metadata.append(element("span","duel-matchup-loadout","Voted loadout · "+tidy(options.loadout,40)));
  if (options.perk) metadata.append(element("span","duel-matchup-loadout","Track perk · "+tidy(options.perk,38)));
  track.append(metadata);
  const matchup = element("div","duel-matchup-teams");
  if (team.length) matchup.append(teamLabel("Your pack",team));
  if (rivals.length) matchup.append(teamLabel(options.boss ? "World boss" : "Rival pack",rivals));
  const action = element("div","duel-matchup-action");
  const ready = element("button","duel-matchup-ready","Press any key to continue");
  ready.type = "button";
  ready.setAttribute("aria-label","Press any key to continue");
  ready.hidden = Boolean(options.spectator);
  if (!options.spectator) {
    ready.textContent = "";
    ready.append(element("span",null,"Press any key to continue"),element("span",null,"Tap when ready"));
  }
  const status = element("p","duel-matchup-status");
  status.setAttribute("role","status");
  const returnPrompt=element("section","duel-matchup-return");
  returnPrompt.hidden=true;
  const returnTitle=element("strong",null,options.onReturnVote?"Return to the lobby?":"Return to the Campaign menu?");
  const returnStatus=element("p",null);
  returnStatus.setAttribute("role","status");
  const decisions=element("div","duel-matchup-return-actions");
  const yes=element("button","primary",options.onReturnVote?"Agree":"Return to menu"), no=element("button","secondary","Stay");
  yes.type=no.type="button";
  yes.addEventListener("click",()=>options.onReturnVote ? options.onReturnVote(true) : options.onCancel?.());
  no.addEventListener("click",()=>{
    if(options.onReturnVote) options.onReturnVote(false);
    else cancelLocalReturn();
  });
  decisions.append(yes,no);returnPrompt.append(returnTitle,returnStatus,decisions);
  action.append(ready,status,returnPrompt);
  panel.append(eyebrow,track,matchup,action);
  if (options.onCancel && !options.spectator) {
    const back = element("button","duel-matchup-back","×");
    back.type = "button";
    back.draggable = false;
    back.setAttribute("aria-label",options.onReturnVote?"Propose returning to the lobby":"Back to campaign");
    back.title=options.onReturnVote?"Vote to return to the lobby (Esc)":"Back to campaign (Esc)";
    back.addEventListener("click",requestReturn);
    dialog.append(back);
  }
  dialog.append(visual,panel);

  let active = true;
  let confirmed = false;
  let waiting = [], returnVote=null, localReturn=false;
  function requestReturn(){
    if(!active||options.spectator||!options.onCancel||returnVote||localReturn)return;
    if(options.onReturnVote) options.onCancel();
    else {
      localReturn=true;
      render();
      no.focus({preventScroll:true});
    }
  }
  function cancelLocalReturn(){
    if(!localReturn)return;
    localReturn=false;
    render();
    (confirmed||options.autoAdvance?panel:ready).focus({preventScroll:true});
  }
  const render = () => {
    ready.hidden=Boolean(confirmed||options.spectator||options.autoAdvance||returnVote||localReturn);
    returnPrompt.hidden=!returnVote&&!localReturn;
    if(localReturn){
      returnStatus.textContent="The track won’t start. You can resume from Campaign.";
      decisions.hidden=false;
      yes.disabled=false;
      status.hidden=true;
      return;
    }
    if(returnVote){
      const proposer=tidy(returnVote.proposer,32)||"A teammate";
      returnStatus.textContent=proposer+" proposed returning. "+returnVote.agreed+"/"+returnVote.required+" agreed. Everyone must agree.";
      decisions.hidden=Boolean(options.spectator||!options.onReturnVote);
      yes.disabled=Boolean(returnVote.mine);
      status.hidden=true;
      return;
    }
    status.textContent = (confirmed || options.spectator || options.autoAdvance) ?
      (waiting.length ? `${options.autoAdvance?"Loading track for":"Waiting for"} ${waiting.join(", ")}` :
        options.autoAdvance?"Preparing the track…":options.spectator&&!confirmed?"Waiting for players":"Starting…") : "";
    status.hidden = !status.textContent;
  };
  const updateWaiting = names => {
    waiting = Array.isArray(names) ? names.map(name=>tidy(typeof name === "object" ? name?.name : name,32)).filter(Boolean).slice(0,4) : [];
    if (active) render();
  };
  const updateReturnVote = value => {
    const changed=Boolean(value)!==Boolean(returnVote);
    returnVote=value??null;
    if(!active)return;
    render();
    if(changed&&!options.spectator){
      (returnVote?(yes.disabled?no:yes):confirmed||options.autoAdvance?panel:ready).focus({preventScroll:true});
    }
  };
  const confirm = () => {
    if (!active || confirmed || options.spectator || options.autoAdvance || returnVote || localReturn) return;
    confirmed = true;
    ready.hidden = true;
    render();
    options.onReady?.();
  };
  const keydown = event => {
    if (!active) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) (localReturn ? cancelLocalReturn : requestReturn)();
      return;
    }
    if (!keyCanReady(event) || options.spectator || options.autoAdvance || returnVote || localReturn) return;
    if ((event.key === "Enter" || space(event)) && event.target instanceof Element && event.target.closest(".duel-matchup-back")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    confirm();
  };
  function close() {
    if (!active) return;
    active = false;
    window.removeEventListener("keydown",keydown,true);
    options.signal?.removeEventListener("abort",close);
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  let pointerOrigin = null;
  ready.addEventListener("click",confirm);
  dialog.addEventListener("pointerdown",event=>{
    pointerOrigin = event.pointerType === "mouse" && event.button === 0 ? [event.clientX,event.clientY] : null;
  });
  dialog.addEventListener("click",event=>{
    const origin = pointerOrigin;
    pointerOrigin = null;
    if (!origin || event.button !== 0 || !event.detail || !(event.target instanceof Element) ||
        event.target.closest("button, a, input, [role=button]") ||
        Math.hypot(event.clientX-origin[0],event.clientY-origin[1]) > 7) return;
    const selection = document.getSelection();
    if (selection && !selection.isCollapsed && dialog.contains(selection.anchorNode)) return;
    confirm();
  });
  dialog.addEventListener("cancel",event=>{
    event.preventDefault();
    (localReturn ? cancelLocalReturn : requestReturn)();
  });
  dialog.addEventListener("close",close);
  if (!showModal(dialog)) { close(); return {close,updateWaiting,updateReturnVote}; }
  panel.focus({preventScroll:true});
  window.addEventListener("keydown",keydown,true);
  options.signal?.addEventListener("abort",close,{once:true});
  render();
  return {close,updateWaiting,updateReturnVote};
}
