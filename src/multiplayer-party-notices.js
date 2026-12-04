export const PARTY_NOTICE_LIMIT=3;
const clean=(value,max)=>typeof value==='string'?Array.from(value.trim()).slice(0,max).join(''):'';
const category=value=>typeof value==='string'&&/^[a-z][a-z-]{0,31}$/.test(value)?value:'info';

export function mountPartyNotices(root){
 const notices=new Map(),doc=root.ownerDocument;
 root.classList.add('party-notices');
 if(!root.hasAttribute('aria-live'))root.setAttribute('aria-live','polite');
 if(!root.hasAttribute('aria-relevant'))root.setAttribute('aria-relevant','additions text');
 const refresh=()=>{root.hidden=notices.size===0;};
 const remove=(id,focus=false)=>{
  const item=notices.get(id);
  if(!item)return false;
  const wasFocused=focus&&item.row.contains(doc.activeElement);
  notices.delete(id);item.row.remove();refresh();
  if(wasFocused){
   const next=[...notices.values()].at(-1);
   if(next)(next.actionButton.hidden||next.pending?next.dismiss:next.actionButton).focus({preventScroll:true});
  }
  return true;
 };
 function build(id){
  const row=doc.createElement('article'),copy=doc.createElement('div'),title=doc.createElement('strong'),body=doc.createElement('p');
  const actions=doc.createElement('div'),actionButton=doc.createElement('button'),dismiss=doc.createElement('button');
  row.className='party-notice';copy.className='party-notice-copy';actions.className='party-notice-actions';
  actionButton.type='button';actionButton.className='secondary party-notice-action';
  dismiss.type='button';dismiss.className='secondary party-notice-dismiss';dismiss.textContent='Dismiss';
  copy.append(title,body);actions.append(actionButton,dismiss);row.append(copy,actions);
  const item={row,title,body,actionButton,dismiss,pending:false,action:null,revision:0};
  dismiss.addEventListener('click',()=>remove(id,true));
  actionButton.addEventListener('click',async()=>{
   if(item.pending||typeof item.action!=='function')return;
   const revision=item.revision;
   item.pending=true;actionButton.setAttribute('aria-disabled','true');actionButton.setAttribute('aria-busy','true');
   try{
    const result=await item.action();
    if(result!==false&&notices.get(id)===item&&item.revision===revision)remove(id,true);
   }catch{
    // Keep the action available when its destination cannot open yet.
   }finally{
    item.pending=false;actionButton.removeAttribute('aria-disabled');actionButton.removeAttribute('aria-busy');
   }
  });
  notices.set(id,item);root.append(row);return item;
 }
 function push({id,kind,title,body,actionLabel,action}={}){
  if(typeof id!=='string'||!id||id.length>120)return false;
  const label=clean(title,100);
  if(!label)return false;
  let item=notices.get(id);
  if(!item){
   if(notices.size>=PARTY_NOTICE_LIMIT){
    const stale=[...notices].find(([,candidate])=>!candidate.row.contains(doc.activeElement));
    remove(stale?.[0]??notices.keys().next().value);
   }
   item=build(id);
  }
  item.revision++;item.row.dataset.noticeKind=category(kind);
  item.title.textContent=label;
  item.body.textContent=clean(body,240);item.body.hidden=!item.body.textContent;
  item.action=typeof action==='function'?action:null;
  item.actionButton.textContent=clean(actionLabel,48);
  item.actionButton.hidden=!(item.action&&item.actionButton.textContent);
  item.dismiss.setAttribute('aria-label','Dismiss '+label);
  refresh();return true;
 }
 function clear(){notices.clear();root.replaceChildren();refresh();}
 refresh();
 return {push,remove,clear};
}
