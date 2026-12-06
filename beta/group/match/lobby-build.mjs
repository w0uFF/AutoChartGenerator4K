export const cleanBuild=value=>typeof value==="string"&&/^\d{1,3}(?:\.\d{1,4}){1,2}$/.test(value)?value:null;
export function compareBuild(a,b){
  const parts=v=>(cleanBuild(v)??"0").split(".").map(Number);
  const x=parts(a),y=parts(b);
  for(let i=0;i<Math.max(x.length,y.length);i++){
    const d=(x[i]??0)-(y[i]??0);
    if(d)return Math.sign(d);
  }
  return 0;
}
export function readLobbyBuild(doc){
  const value=doc.querySelector(".pf-release")?.textContent?.trim().match(/^v(\d{1,3}(?:\.\d{1,4}){1,2})\s+Beta$/)?.[1];
  return cleanBuild(value);
}
export function lobbyBuildStatus(members,published=null){
  const connected=members.filter(member=>member.connected);
  let latest=cleanBuild(published);
  for(const person of connected){
    const value=cleanBuild(person.build);
    if(value&&(!latest||compareBuild(value,latest)>0))latest=value;
  }
  return {latest,older:connected.filter(person=>cleanBuild(person.build)&&compareBuild(person.build,latest)<0),
    unknown:connected.filter(person=>!cleanBuild(person.build))};
}
export async function publishedLobbyBuild(url,{request=fetch,parse=html=>new DOMParser().parseFromString(html,"text/html"),wait=1800}={}){
  const target=new URL("/",url);
  target.searchParams.set("wbLobbyCheck",String(Date.now()));
  try{
    const response=await request(target,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(wait)});
    if(!response.ok)return null;
    return readLobbyBuild(parse(await response.text()));
  }catch{return null;}
}
