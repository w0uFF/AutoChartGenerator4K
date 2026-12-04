export const LOBBY_CHAT_LIMIT=200;
export const LOBBY_CHAT_ROWS=60;
const CHAT_RATE=5,WINDOW_MS=4000,PACKET_BYTES=950;
const line=value=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim():'';

export function normalizeLobbyChatText(value){
 if(typeof value!=='string'||value.length>LOBBY_CHAT_LIMIT*4)return null;
 const text=line(value);
 if(!text||Array.from(text).length>LOBBY_CHAT_LIMIT)return null;
 const encoded=new TextEncoder().encode(JSON.stringify({kind:'match',op:'chat',text}));
 return encoded.byteLength<=PACKET_BYTES?text:null;
}

export function mountLobbyChat(root,{send,getLocalName=()=>'',getRemoteName=()=>'',isConnected=()=>true,clock=()=>performance.now()}={}){
 const q=id=>root.querySelector('#'+id);
 const log=q('roomChatLog'),form=q('roomChatForm'),input=q('roomChatInput'),status=q('roomChatStatus');
 const submit=form.querySelector('button[type="submit"]');
 let connected=Boolean(isConnected()),epoch=0;
 const localRecent=[],remoteRecent=[];
 if(!log.hasAttribute('role'))log.setAttribute('role','log');
 if(!log.hasAttribute('aria-live'))log.setAttribute('aria-live','polite');
 const say=message=>{if(status)status.textContent=message;};
 const active=()=>connected&&Boolean(isConnected());
 function admit(entries){
  const now=clock();
  while(entries.length&&(now<entries[0]||now-entries[0]>=WINDOW_MS))entries.shift();
  if(entries.length>=CHAT_RATE)return false;
  entries.push(now);return true;
 }
 function append(text,local){
  const nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<48;
  const doc=root.ownerDocument,row=doc.createElement('div'),name=doc.createElement('strong'),body=doc.createElement('span');
  row.className='room-chat-message';row.dataset.side=local?'local':'remote';
  name.className='room-chat-name';body.className='room-chat-text';
  name.textContent=Array.from(line((local?getLocalName:getRemoteName)())).slice(0,32).join('')||(local?'You':'Friend');
  body.textContent=text;row.append(name,body);log.append(row);
  while(log.children.length>LOBBY_CHAT_ROWS)log.firstElementChild.remove();
  if(local||nearBottom)log.scrollTop=log.scrollHeight;
 }
 function setConnected(value){
  connected=value===true;
  const disabled=!active();input.disabled=disabled;
  if(submit)submit.disabled=disabled;
  if(disabled)say('');
 }
 setConnected(connected);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!active())return;
  const original=input.value,text=normalizeLobbyChatText(original);
  if(!text){if(line(original))say('Use 200 characters or fewer.');return;}
  if(!admit(localRecent)){say('You’re sending messages too quickly. Try again in a moment.');return;}
  const token=epoch;
  try{
   const sent=await send({kind:'match',op:'chat',text});
   if(token!==epoch||!active())return;
   if(sent===false)throw Error('Not connected');
   append(text,true);
   if(input.value===original)input.value='';
   say('');
  }catch{if(token===epoch&&active())say('Message not sent. Check the connection and try again.');}
 });
 return {
  receive(message){
   if(message?.kind!=='match'||message.op!=='chat')return false;
   if(!active()||!admit(remoteRecent))return true;
   const text=normalizeLobbyChatText(message.text);
   if(text)append(text,false);
   return true;
  },
  reset(){
   epoch++;localRecent.length=0;remoteRecent.length=0;log.replaceChildren();input.value='';say('');
  },
  setConnected
 };
}
