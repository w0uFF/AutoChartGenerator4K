import {isPlayerPlace,isRoomPlace} from "./room-places.mjs";

export const VR_PLAYER_LIMIT=2;

export function lobbyGameModeChange(view,actor,target){
  const members=view?.members;
  if(!Array.isArray(members)||!Number.isInteger(actor)||actor!==view.hostSeat||
     !members.some(row=>row.seat===actor&&row.connected===true&&!row.bot))
    return {ok:false,reason:"host-only"};
  if(view.phase!=="lobby"||view.vrPresent?.length)return {ok:false,reason:"round-active"};
  if(["pulsefour","wuffmania","wuffhero"].includes(target))return {ok:true};
  if(target!=="kibble-run")return {ok:false,reason:"mode-unavailable"};
  if(view.mode!=="ffa")return {ok:false,reason:"campaign-active"};
  if(members.some(row=>!isRoomPlace(row.place)))return {ok:false,reason:"roster-changing"};
  if(members.some(row=>!isPlayerPlace(row.place)))return {ok:false,reason:"spectators"};
  if(members.length>VR_PLAYER_LIMIT)return {ok:false,reason:"too-many-players"};
  if(members.some(row=>row.bot))return {ok:false,reason:"practice-bots"};
  if(view.swaps?.length||members.some(row=>!row.connected))return {ok:false,reason:"roster-changing"};
  if(members.some(row=>row.lobbyVR===false))return {ok:false,reason:"update-required"};
  return {ok:true};
}
