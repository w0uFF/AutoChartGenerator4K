import {isRoomPlace} from "../group/match/room-places.mjs?v=839";

const protocol = "wuffbeat-group-1";
const request = "coop-chat-post";
const broadcast = "coop-chat-line";
const rejected = "coop-chat-rejected";
const maxText = 280;
const maxHistory = 48;
const rateWindow = 8000;
const rateCount = 5;
const ackWait = 4500;
const safeName = value => normalizeChatText(value)?.slice(0,48) || "Player";

export function normalizeChatText(value) {
  if (typeof value !== "string" || value.length > maxText * 2) return "";
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").trim();
  return [...clean].length <= maxText ? clean : "";
}

export function createCoopRoomChat({send, onLine=()=>{}, onDelivery=()=>{}, now=()=>Date.now(), timers=globalThis}) {
  let seat = null, members = new Map(), active = false;
  let sequence = 0, lastSequence = 0, clientNumber = 0, pending = null;
  let history = [];
  const nextAt = new Map(), lastClient = new Map(), lastRejection = new Map();
  const validNumber = value => Number.isSafeInteger(value) && value > 0;
  const wire = (to, op, fields) => Boolean(send?.(to, {protocol, op, ...fields}));
  function line(message) {
    history.push(message);
    if (history.length > maxHistory) history.shift();
    onLine(message);
  }
  function finish(ok, message = "") {
    if (!pending) return;
    timers.clearTimeout(pending.timer);
    pending = null;
    onDelivery(ok, message);
  }
  function update(view, currentSeat) {
    seat = isRoomPlace(currentSeat) ? currentSeat : null;
    members = new Map((view?.members ?? []).filter(member => member?.connected === true && !member.bot &&
      isRoomPlace(member.seat) && typeof member.id === "string" && member.id.length <= 96)
      .map(member => [member.seat, member]));
    active = seat !== null && members.has(seat) && ["coop","ffa"].includes(view?.mode) && ["lobby","intermission","syncing","playing"].includes(view.phase);
    const ids = new Set([...members.values()].map(member => member.id));
    for (const id of new Set([...nextAt.keys(),...lastRejection.keys()])) {
      if (!ids.has(id)) {
        nextAt.delete(id);
        lastClient.delete(id);
        lastRejection.delete(id);
      }
    }
    if (!active && pending) finish(false, "Connect to a room to send a message.");
    return active;
  }
  function accept(from, text, client) {
    const member = members.get(from);
    if (!active || seat !== 0 || !member || !validNumber(client) || client <= (lastClient.get(member.id) ?? 0)) return false;
    const time = now();
    const recent = (nextAt.get(member.id) ?? []).filter(at => time - at < rateWindow);
    if (recent.length >= rateCount || (recent.length && time - recent.at(-1) < 400)) return false;
    if (!text || normalizeChatText(text) !== text) return false;
    recent.push(time);
    nextAt.set(member.id, recent);
    lastClient.set(member.id, client);
    const message = {seq: ++sequence, seat: from, sender: member.id, client, text};
    line({name: safeName(member.name), text, own: from === seat});
    for (const to of members.keys()) if (to !== seat) wire(to, broadcast, message);
    return true;
  }
  function post(value) {
    if (!active) return {ok:false, message:"Connect to a room to send a message."};
    const text = normalizeChatText(value);
    if (!text) return {ok:false, message:"Enter a message of up to 280 characters."};
    if (pending) return {ok:false, message:"Waiting for the previous message."};
    const client = ++clientNumber;
    if (seat === 0) return accept(seat, text, client) ? {ok:true} : {ok:false, message:"Wait a moment before sending another message."};
    if (!members.has(0)) return {ok:false, message:"The host is not connected."};
    const timer = timers.setTimeout(() => finish(false, "Message not confirmed. You can try again."), ackWait);
    pending = {client, timer};
    if (wire(0, request, {client, text})) return {ok:true, pending:true};
    finish(false, "Could not send right now.");
    return {ok:false, message:"Could not send right now."};
  }
  function receive(from, packet) {
    if (packet?.protocol !== protocol || ![request,broadcast,rejected].includes(packet.op)) return false;
    if (!active) return true;
    if (seat === 0 && from !== 0 && members.has(from) && packet.op === request) {
      const id = members.get(from).id;
      if (!accept(from, packet.text, packet.client) && validNumber(packet.client) && now() - (lastRejection.get(id) ?? -Infinity) >= 400) {
        lastRejection.set(id, now());
        wire(from, rejected, {client:packet.client});
      }
    } else if (seat !== 0 && from === 0) {
      if (packet.op === rejected && pending && packet.client === pending.client) finish(false, "Wait a moment before sending another message.");
      if (packet.op !== broadcast || !validNumber(packet.seq) || packet.seq <= lastSequence || !validNumber(packet.client)) return true;
      const member = members.get(packet.seat);
      if (!member || member.id !== packet.sender || !packet.text || normalizeChatText(packet.text) !== packet.text) return true;
      lastSequence = packet.seq;
      line({name: safeName(member.name), text: packet.text, own: packet.seat === seat});
      if (packet.seat === seat && pending && pending.client === packet.client) finish(true);
    }
    return true;
  }
  function reset() {
    finish(false);
    seat = null; members.clear(); active = false; history = [];
    sequence = lastSequence = clientNumber = 0;
    nextAt.clear(); lastClient.clear(); lastRejection.clear();
  }
  return {update, post, receive, reset, history:()=>history.map(row=>({...row}))};
}

export function mountCoopRoomChat(dock, {send, onIncoming, allowShortcut} = {}) {
  const d=dock.ownerDocument, w=d.defaultView;
  const make=(tag,cls,text)=>{
    const node=d.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    return node;
  };
  dock.hidden=true;
  dock.classList.add("room-chat-dock");
  const launcher=make("button","room-chat-launcher"), hint=make("kbd","room-chat-shortcut","Enter");
  const launcherIcon=d.createElementNS("http://www.w3.org/2000/svg","svg");
  launcherIcon.setAttribute("viewBox","0 0 24 24");launcherIcon.setAttribute("aria-hidden","true");
  const bubble=d.createElementNS("http://www.w3.org/2000/svg","path");
  bubble.setAttribute("d","M4 5h16v11H9l-5 4V5Zm4 4h8m-8 3h5");
  launcherIcon.append(bubble);
  launcher.append(launcherIcon,make("span","room-chat-open-label","Room chat"),hint);
  launcher.type="button";launcher.setAttribute("aria-keyshortcuts","Enter");
  const unreadBadge=make("span","room-chat-unread");unreadBadge.hidden=true;
  launcher.append(unreadBadge);
  const preview=make("ol","room-chat-preview");preview.setAttribute("aria-hidden","true");
  const root=make("section","coop-room-chat");root.id="roomChatDockPanel";root.hidden=true;
  root.setAttribute("aria-label","Room chat");
  launcher.setAttribute("aria-controls",root.id);
  const heading=make("h3",null,"Room chat"), caption=make("small","coop-chat-caption","Private room · not saved"), header=make("header");
  const collapse=make("button","room-chat-collapse","−");collapse.type="button";
  collapse.setAttribute("aria-label","Minimize room chat");collapse.title="Minimize chat (Esc)";
  header.append(heading,caption,collapse);
  const empty=make("p","coop-chat-empty","No messages yet.");
  const list=make("ol","coop-chat-log");
  list.setAttribute("role","log");
  list.setAttribute("aria-label","Room messages");
  list.setAttribute("aria-relevant","additions");
  list.tabIndex=0;
  const form=make("form","coop-chat-compose"), input=make("input");
  input.type="text";input.maxLength=maxText;input.autocomplete="off";input.placeholder="Message the room";
  input.setAttribute("aria-label","Message the room");
  const button=make("button","secondary","Send");button.type="submit";button.disabled=true;
  const notice=make("p","coop-chat-status");notice.setAttribute("role","status");
  form.append(input,button);root.append(header,empty,list,form,notice);dock.append(launcher,preview,root);
  d.body.append(dock);
  let sending=false,draft="",active=false,expanded=false,unread=0,fadeTimer;
  const clearFade=()=>{w.clearTimeout(fadeTimer);fadeTimer=undefined;};
  const readyButton=()=>{button.disabled=!active||sending||!normalizeChatText(input.value);};
  function renderUnread(){
    unreadBadge.hidden=!unread;
    unreadBadge.textContent=String(unread>9?"9+":unread);
    launcher.setAttribute("aria-label",unread?"Room chat, "+unread+" unread":"Room chat");
  }
  let currentModal=null;
  function activeModal(){
    const dialogs=[...d.querySelectorAll("dialog[open]")];
    return dialogs.filter(dialog=>dialog.matches(":modal")).at(-1)??null;
  }
  function positionDock(){
    const next=active?activeModal():null;
    if(next!==currentModal&&expanded)setExpanded(false);
    currentModal=next;
    const target=next??d.body;
    const useTopLayer=Boolean(next&&typeof dock.showPopover==="function");
    if(dock.parentElement!==target||dock.hasAttribute("popover")!==useTopLayer){
      if(dock.hasAttribute("popover")){
        dock.hidePopover();
        dock.removeAttribute("popover");
      }
      if(dock.parentElement!==target)target.append(dock);
      if(useTopLayer){
        dock.setAttribute("popover","manual");
        dock.showPopover();
      }
    }
  }
  const domObserver=new w.MutationObserver(records=>{
    if(!active)return;
    if(records.some(record=>record.type==="attributes"?record.target.tagName==="DIALOG":
      [...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&(node.tagName==="DIALOG"||node.querySelector?.("dialog[open]")))))
      positionDock();
  });
  domObserver.observe(d.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
  function setExpanded(next,focus=false,returnFocus=false){
    expanded=Boolean(active&&next);
    dock.toggleAttribute("data-expanded",expanded);
    launcher.setAttribute("aria-expanded",String(expanded));
    launcher.hidden=expanded;
    root.hidden=!expanded;
    preview.hidden=expanded;
    if(expanded){
      unread=0;renderUnread();list.scrollTop=list.scrollHeight;
      if(focus)input.focus({preventScroll:true});
    }else if(returnFocus&&active)launcher.focus({preventScroll:true});
  }
  function previewLine({name,text}){
    clearFade();
    const previous=preview.lastElementChild;
    preview.replaceChildren();
    if(previous){
      previous.setAttribute("data-fading","");
      preview.append(previous);
      fadeTimer=w.setTimeout(()=>previous.remove(),3200);
      previous.addEventListener("animationend",()=>previous.remove(),{once:true});
    }
    const row=make("li","room-chat-preview-row"), author=make("span","room-chat-preview-author",name);
    const copy=make("span","room-chat-preview-text",text);copy.dir="auto";
    row.append(author,copy);preview.append(row);
  }
  const chat=createCoopRoomChat({send,
    onLine({name,text,own}){
      const follow=list.scrollHeight-list.scrollTop-list.clientHeight<38||own;
      const row=make("li"), author=make("strong",null,typeof name==="string"?name:"Player");
      const content=make("span",null,text);author.dir=content.dir="auto";
      if(own)row.dataset.self="";
      row.append(author,content);list.append(row);empty.hidden=true;
      while(list.childElementCount>maxHistory)list.firstElementChild.remove();
      if(follow)list.scrollTop=list.scrollHeight;
      previewLine({name,text});
      if(!own){if(!expanded){unread++;renderUnread();}onIncoming?.();}
    },
    onDelivery(ok,message){
      sending=false;
      if(ok&&input.value===draft)input.value="";
      notice.textContent=message;
      readyButton();
    }
  });
  launcher.onclick=()=>setExpanded(true,true);
  collapse.onclick=()=>setExpanded(false,false,true);
  dock.addEventListener("click",event=>event.stopPropagation());
  w.addEventListener("keydown",event=>{
    if(!active||event.defaultPrevented||event.isComposing)return;
    const inside=dock.contains(event.target), enter=event.key==="Enter", escape=event.key==="Escape";
    if(expanded&&escape&&(inside||!activeModal())){
      event.preventDefault();event.stopImmediatePropagation();
      if(!event.repeat)setExpanded(false,false,true);
      return;
    }
    if(inside){
      if(expanded&&event.key!=="Tab"||!expanded&&enter){
        if(!expanded&&enter)event.preventDefault();
        event.stopImmediatePropagation();
        if(!expanded&&enter&&!event.repeat)setExpanded(true,true);
      }
      return;
    }
    if(!enter||expanded||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||
      event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),button:focus-visible,a[href]:focus-visible,[role="button"]:focus-visible')||
      allowShortcut?.(event)===false)return;
    event.preventDefault();event.stopImmediatePropagation();positionDock();setExpanded(true,true);
  },true);
  input.addEventListener("input",readyButton);
  form.addEventListener("submit",event=>{
    event.preventDefault();
    draft=input.value;
    const result=chat.post(draft);
    sending=Boolean(result.pending);
    notice.textContent=result.message??"";
    if(result.ok&&!sending)input.value="";
    readyButton();
  });
  setExpanded(false);renderUnread();
  return {
    receive:chat.receive,
    update(view,seat){
      active=chat.update(view,seat);dock.hidden=!active;
      if(!active)setExpanded(false);
      positionDock();readyButton();
    },
    reset(){
      chat.reset();active=false;dock.hidden=true;setExpanded(false);
      clearFade();preview.replaceChildren();list.replaceChildren();empty.hidden=false;
      notice.textContent="";input.value=draft="";sending=false;unread=0;
      positionDock();renderUnread();readyButton();
    }
  };
}
