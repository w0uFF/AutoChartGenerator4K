const PREFIX = "/api/discord-invites";
const SITE = "https://wuffbeat.org";
export const COMMAND = "Invite to WuffBeat";
const PAIR_MODAL = "wuffbeat_pair_v1";
const CODE = /^[0-9A-F]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const DISCORD_ID = /^[0-9]{17,20}$/;
const ROOM = /^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/;
const LEASE = 45;
const PAIR_TTL = 300;
const LINK_TTL = 90 * 86400;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal:true});

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {status, headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
const none = () => new Response(null, {status:204, headers:{"Cache-Control":"no-store"}});
const onlyYou = content => json({type:4,data:{content,flags:64,allowed_mentions:{parse:[]}}});
const epoch = () => Math.floor(Date.now()/1000);
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,"0")).join("");
const unhex = s => Uint8Array.from(s.match(/../g), h => parseInt(h,16));
const random = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const hash = async s => hex(await crypto.subtle.digest("SHA-256",encoder.encode(s)));
const tokenFor = req => {
  const match = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get("Authorization") ?? "");
  return match && TOKEN.test(match[1]) ? match[1] : "";
};

async function readBody(req, max) {
  const declared = req.headers.get("Content-Length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared)>max)) throw Error("body limit");
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader(), chunks=[];
  let size=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>max) { await reader.cancel(); throw Error("body limit"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes=new Uint8Array(size);
  let offset=0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.length; }
  return bytes;
}

async function verifiedDiscord(req, publicKey, now) {
  const signature=req.headers.get("X-Signature-Ed25519")??"", timestamp=req.headers.get("X-Signature-Timestamp")??"";
  if (!/^[0-9a-f]{128}$/i.test(signature)||!/^\d{10}$/.test(timestamp)||Math.abs(now-Number(timestamp))>300) return null;
  try {
    const body=await readBody(req,32768), prefix=encoder.encode(timestamp);
    const message=new Uint8Array(prefix.length+body.length);
    message.set(prefix); message.set(body,prefix.length);
    const key=await crypto.subtle.importKey("raw",unhex(publicKey),{name:"Ed25519"},false,["verify"]);
    if (!await crypto.subtle.verify("Ed25519",key,unhex(signature),message)) return null;
    return JSON.parse(decoder.decode(body));
  } catch { return null; }
}

const usable = env => env.DISCORD_INVITES_ENABLED==="true" && /^\d{17,20}$/.test(env.DISCORD_APP_ID??"") && /^[0-9a-f]{64}$/i.test(env.DISCORD_PUBLIC_KEY??"") && !!env.INVITES_DB && !!env.PAIR_LIMIT;
const snapshot = (env,sql,...args) => env.INVITES_DB.prepare(sql).bind(...args);

function privateDm(interaction) {
  return interaction.context===2 && interaction.channel?.type===1 && DISCORD_ID.test(interaction.channel_id??interaction.channel?.id??"") &&
    DISCORD_ID.test(interaction.user?.id??"") && interaction.authorizing_integration_owners?.["1"]===interaction.user.id;
}

function readPairCode(data) {
  for (const row of data?.components??[]) {
    for (const input of row.components??(row.component?[row.component]:[])) {
      if (input.custom_id==="pair_code") return String(input.value??"").trim().toUpperCase();
    }
  }
  return "";
}

function linkModal() {
  return json({type:9,data:{custom_id:PAIR_MODAL,title:"Link WuffBeat",
    components:[{type:18,label:"Pairing code from WuffBeat",component:{type:4,custom_id:"pair_code",style:1,min_length:12,max_length:12,required:true}}]}});
}

async function discord(req, env, now) {
  const input=await verifiedDiscord(req,env.DISCORD_PUBLIC_KEY,now);
  if (!input || (input.application_id && input.application_id!==env.DISCORD_APP_ID)) return json({error:"invalid_signature"},401);
  if (input.type===1) return json({type:1});
  if (input.application_id!==env.DISCORD_APP_ID) return json({error:"invalid_application"},401);
  if (!usable(env)) return onlyYou("WuffBeat Discord invites are not available yet.");
  if (!privateDm(input)) return onlyYou("Open a one-to-one DM with your friend to send a WuffBeat invite.");
  const who=input.user.id;
  if (input.type===5 && input.data?.custom_id===PAIR_MODAL) {
    if (!(await env.PAIR_LIMIT.limit({key:"discord:"+who})).success) return onlyYou("Too many pairing attempts. Wait a minute and try again.");
    const code=readPairCode(input.data);
    if (!CODE.test(code)) return onlyYou("That pairing code is invalid. Get a fresh code in your WuffBeat lobby.");
    const result=await snapshot(env,`UPDATE OR REPLACE links SET discord_user=?, code_hash=NULL, expires_at=?
      WHERE code_hash=? AND discord_user IS NULL AND expires_at>?`,who,now+LINK_TTL,await hash(code),now).run();
    if (result.meta?.changes!==1) return onlyYou("That pairing code expired or was already used. Get a new one in WuffBeat.");
    return onlyYou("WuffBeat is linked. Right-click your friend in this DM and select Apps → Invite to WuffBeat again to send the invite.");
  }
  if (input.type!==2 || input.data?.type!==2 || ![COMMAND,"Inviter sur WuffBeat"].includes(input.data?.name)) return onlyYou("That WuffBeat action isn’t supported here.");
  const target=input.data?.target_id, friend=input.data?.resolved?.users?.[target];
  if (!DISCORD_ID.test(target??"") || target===who || friend?.id!==target || friend.bot===true ||
      (input.channel?.recipients?.length > 0 && !input.channel.recipients.some(x=>x.id===target))) {
    return onlyYou("Right-click your friend’s name in your DM with them, then choose Apps → Invite to WuffBeat.");
  }
  const link=await snapshot(env,`SELECT lobby_code,lobby_until FROM links WHERE discord_user=? AND expires_at>?`,who,now).first();
  if (!link) return linkModal();
  if (link.lobby_until<=now || !ROOM.test(link.lobby_code??"")) return onlyYou("No open WuffBeat lobby found. Host a lobby with a free seat in WuffBeat, then try again.");
  const url=SITE+"/invite/#group="+encodeURIComponent(link.lobby_code);
  return json({type:4,data:{content:"You’re invited to a WuffBeat lobby.",allowed_mentions:{parse:[]},
    components:[{type:1,components:[{type:2,style:5,label:"Join WuffBeat lobby",url}]}]}});
}

async function browser(req, env, path, now) {
  const origin=req.headers.get("Origin");
  if ((origin&&origin!==SITE) || (!["GET","HEAD"].includes(req.method)&&origin!==SITE)) return json({error:"origin"},403);
  if (!usable(env)) return json({error:"unavailable"},503);
  if (path==="/capabilities" && req.method==="GET") return json({available:true});
  if (path==="/pair/start" && req.method==="POST") {
    const ip=req.headers.get("CF-Connecting-IP") ?? "local";
    if (!(await env.PAIR_LIMIT.limit({key:"browser:"+ip})).success) return json({error:"rate_limit"},429);
    const code=random(6).toUpperCase(),token=random(32);
    await snapshot(env,`INSERT INTO links(token_hash,code_hash,expires_at) VALUES(?,?,?)`,
      await hash(token),await hash(code),now+PAIR_TTL).run();
    return json({code,token,expiresIn:PAIR_TTL},201);
  }
  const rawToken=tokenFor(req);
  if (!rawToken) return json({error:"invalid_session"},401);
  const token=await hash(rawToken);
  if (path==="/pair/status" && req.method==="GET") {
    const row=await snapshot(env,`SELECT discord_user FROM links WHERE token_hash=? AND expires_at>?`,token,now).first();
    return row?json({status:row.discord_user?"linked":"pending"}):json({error:"expired"},404);
  }
  if (path==="/lobby" && req.method==="POST") {
    if (req.headers.get("content-type")?.split(";")[0]!=="application/json") return json({error:"invalid_room"},400);
    let data;
    try{data=JSON.parse(decoder.decode(await readBody(req,256)));}catch{return json({error:"invalid_room"},400);}
    if (Object.keys(data??{}).length!==1 || !(data.code===null || typeof data.code==="string"&&ROOM.test(data.code))) return json({error:"invalid_room"},400);
    const update=await snapshot(env,`UPDATE links SET lobby_code=?,lobby_until=?,expires_at=?
      WHERE token_hash=? AND discord_user IS NOT NULL AND expires_at>?`,data.code,data.code===null?0:now+LEASE,now+LINK_TTL,token,now).run();
    return update.meta?.changes===1?none():json({error:"invalid_session"},401);
  }
  if (path==="/unlink" && req.method==="POST") {
    const result=await snapshot(env,`DELETE FROM links WHERE token_hash=? AND expires_at>?`,token,now).run();
    return result.meta?.changes===1?none():json({error:"invalid_session"},401);
  }
  return json({error:"not_found"},404);
}

export function createWorker({clock=epoch}={}) {
  return {
    async fetch(req,env) {
      const path=new URL(req.url).pathname;
      if (!path.startsWith(PREFIX+"/")) return json({error:"not_found"},404);
      try {
        if (path===PREFIX+"/interactions" && req.method==="POST") {
          if (!/^[0-9a-f]{64}$/i.test(env.DISCORD_PUBLIC_KEY??"")) return json({error:"unavailable"},503);
          return await discord(req,env,clock());
        }
        return await browser(req,env,path.slice(PREFIX.length),clock());
      } catch {
        // Do not log request content, tokens, Discord IDs or invite codes.
        return json({error:"unavailable"},503);
      }
    },
    scheduled(_controller,env,ctx) {
      ctx.waitUntil(snapshot(env,`DELETE FROM links WHERE expires_at<=?`,clock()).run());
    }
  };
}

export default createWorker();
