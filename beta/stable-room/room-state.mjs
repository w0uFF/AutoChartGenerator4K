export const GRACE_MS=10_000;
export const SOCKET_SETUP_MS=15_000;
export const ROOM_CODE=/^[a-f0-9]{24}$/;
export const DEVICE=/^[a-f0-9]{32}$/;
export const TOKEN=/^[a-f0-9]{64}$/;
export const SESSION=/^[a-f0-9]{24}$/;
export const PROTOCOL="wuffbeat-room-v3";
export const MAX_FRAME=13_000;
export const PLAYER_SEATS=4, WATCH_SEATS=2, ROOM_SEATS=PLAYER_SEATS+WATCH_SEATS;
export const HEX=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,"0")).join("");
const nameOf=name=>[...String(name??"").replace(/[\p{Cc}\p{Cf}]/gu,"").trim()].slice(0,24).join("")||"Player";

export function createRoom(code,name,hash,now,deviceHash=null){
 return {code,revision:1,blocked:[],players:Array.from({length:ROOM_SEATS},(_,seat)=>seat===0?member(name,hash,now,deviceHash):null)};
}
const validRole=role=>role==="player"||role==="spectator";
const roleOf=(person,seat)=>person.role??(seat>=PLAYER_SEATS?"spectator":"player");
const roleFull=(room,role)=>room.players.filter((p,seat)=>p&&roleOf(p,seat)===role).length >=
 (role==="spectator"?WATCH_SEATS:PLAYER_SEATS);
function member(name,tokenHash,now,deviceHash,role="player"){
 return {id:HEX(12),name:nameOf(name),tokenHash,deviceHash,role,binding:null,until:now+SOCKET_SETUP_MS};
}
export function admit(room,name,hash,now,deviceHash=null, role="player"){
 if(deviceHash&&room.blocked?.includes(deviceHash))return -2;
 if(!validRole(role))return -3;
 if(roleFull(room,role))return -1;
 const available=Array.from({length:ROOM_SEATS-1},(_,i)=>i+1).filter(seat=>!room.players[seat]);
 const seat=available.find(seat=>role==="spectator"?seat>=PLAYER_SEATS:seat<PLAYER_SEATS)??available[0]??-1;
 if(seat<0)return -1;
 room.players[seat]=member(name,hash,now,deviceHash,role);room.revision++;
 return seat;
}
export function changeRole(room,seat,role){
 const p=room.players[seat];
 if(!p||!validRole(role))return "invalid_role";
 if(roleOf(p,seat)===role)return null;
 if(roleFull(room,role))return role==="spectator"?"spectators_full":"players_full";
 p.role=role;room.revision++;
 return null;
}
export function findSeat(room,hash){return room.players.findIndex(player=>player?.tokenHash===hash);}
export function expire(room,now){
 if(!room)return {room:null,removed:[]};
 const removed=[];
 for(let seat=0;seat<room.players.length;seat++){
  const p=room.players[seat];
  if(!p||p.binding||p.until>now)continue;
  if(seat===0)return {room:null,removed:[0]};
  room.players[seat]=null;room.revision++;removed.push(seat);
 }
 return {room,removed};
}
export function roster(room){
 return {code:room.code,revision:room.revision,peers:room.players.flatMap((p,seat)=>p?
   [{seat,id:p.id,name:p.name,role:roleOf(p,seat),binding:p.binding,connected:!!p.binding,until:p.binding?null:p.until}]:[])};
}
export function bind(room,seat,id,now){
 const p=room.players[seat];
 if(!p||(!p.binding&&p.until<=now))return false;
 p.binding=id;p.until=null;room.revision++;return true;
}
export function pause(room,seat,id,now){
 const p=room.players[seat];
 if(!p||p.binding!==id)return false;
 p.binding=null;p.until=now+GRACE_MS;room.revision++;return true;
}
export function remove(room,seat){
 if(seat<1||seat>=ROOM_SEATS||!room.players[seat])return false;
 room.players[seat]=null;room.revision++;return true;
}
export function ban(room,seat){
 const blocked=room.players[seat]?.deviceHash;
 if(seat<1||seat>=ROOM_SEATS||!blocked)return [];
 room.blocked??=[];
 if(!room.blocked.includes(blocked)){
  if(room.blocked.length>=128)return [];
  room.blocked.push(blocked);
 }
 return room.players.flatMap((p,index)=>index>0&&p?.deviceHash===blocked?[index]:[]);
}
export function deadline(room){
 return room?Math.min(Infinity,...room.players.flatMap(p=>p&&!p.binding?[p.until]:[])):Infinity;
}
export function route(room,from,source,payload){
 if(!room||payload?.op!=="frame"||!Number.isInteger(payload.to)||payload.to<0||payload.to>=ROOM_SEATS||payload.to===from||
   (from!==0&&payload.to!==0)||!room.players[from]||room.players[from].binding!==source)return null;
 const receiver=room.players[payload.to];
 if(!receiver?.binding||receiver.id!==payload.toId||receiver.binding!==payload.toBinding)return null;
 if(payload.kind==="key"){
  if(typeof payload.body!=="string"||!/^k:[A-Za-z0-9+/]{87}=$/.test(payload.body))return null;
 }else if(payload.kind!=="data"||typeof payload.body!=="string"||payload.body.length<24||payload.body.length>10700||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.body))return null;
 return {op:"frame",from,fromId:room.players[from].id,fromBinding:source,toBinding:receiver.binding,kind:payload.kind,body:payload.body};
}
