import {inputCap,guitarInputs,controllerFamily} from "./device-labels.mjs?v=1";
import {actions,assignBinding,keyLabel,keyboardDefaults,readControls,sharedKeyboard,sharedPad,writeControls} from "./bindings.mjs?v=990";
import {active,findControl,padSnapshot,sameControl} from "./controller.mjs?v=990";

const labels=actions(5);
const colors=["#73dc80","#f3716e","#f8d466","#7bbffe","#ffa15e"];
const readPads=()=>{try{return Array.from(navigator.getGamepads?.()??[]).filter(p=>p&&p.connected!==false);}catch{return [];}};

export function mountGuitarBindingEditor(root,{pads=readPads}={}){
  const doc=root.ownerDocument,win=doc.defaultView;
  root.innerHTML=`<label class="hero-binding-device">Guitar controller <select data-native-select aria-label="Guitar controller"></select></label>
    <div class="hero-binding-actions"><button class="secondary" type="button" data-map>Map guitar</button><button class="secondary" type="button" data-reset>Restore keyboard defaults</button><button class="secondary" type="button" data-cancel hidden>Cancel mapping</button></div>
    <p class="settings-note" data-status role="status">Select an action, then press a key or move a guitar control. Changes save immediately.</p>
    <div class="hero-binding-grid"><div class="hero-binding-head" aria-hidden="true"><span>Action</span><span>Keyboard</span><span data-device-heading>Guitar / Controller</span></div><div data-rows></div></div>`;
  const el=sel=>root.querySelector(sel), select=el("select"), map=el("[data-map]"), cancel=el("[data-cancel]"), rows=el("[data-rows]");
  const controller=new AbortController();
  let selected=null,devices="",saved=readControls(),mapping=null,enabled=false,frame=0;
  let pad=null;
  const say=message=>{el("[data-status]").textContent=message;};
  const padBindings=()=>pad?sharedPad(saved,pad.id,sameControl):Array(labels.length).fill(null);
  const keyboard=()=>sharedKeyboard(saved);
  const labelKey=()=>"pad-labels:"+pad.id;
  const cap=entry=>inputCap(entry,pad,pad?saved[labelKey()]:[]);
  function paint(focus){
    const keys=keyboard(), bindings=padBindings();
    el("[data-device-heading]").textContent=({guitar:"Guitar",xbox:"Xbox",playstation:"PlayStation"})[controllerFamily(pad)]??"Guitar / Controller";
    rows.replaceChildren(...labels.map((label,i)=>{
      const row=doc.createElement("button"),title=doc.createElement("strong"),key=doc.createElement("span"),guitar=doc.createElement("span");
      row.type="button";row.className="secondary hero-binding-row";row.dataset.binding=i;
      title.textContent=label;if(colors[i])title.style.color=colors[i];
      key.textContent=keys[i].label;guitar.textContent=cap(bindings[i]);
      row.setAttribute("aria-label",`Rebind ${label} (Keyboard: ${key.textContent}; Guitar: ${guitar.textContent})`);
      row.append(title,key,guitar);
      return row;
    }));
    if(focus!=null)rows.children[focus]?.focus({preventScroll:true});
  }
  function finish(message,focus=false){
    const i=mapping?.index;mapping=null;cancel.hidden=true;
    map.disabled=!pad;
    if(message)say(message);
    paint(focus?i:null);
  }
  function save(key,value,message,extra={}){
    const next={...readControls(),[key]:value,...extra};
    if(writeControls(next)){saved=next;finish(message,true);}
    else finish("Could not save bindings in this browser.",true);
  }
  function sync(){
    const list=pads(), signature=JSON.stringify(list.map(p=>[p.index,p.id]));
    if(signature!==devices){
      devices=signature;
      select.replaceChildren(...(list.length?list.map(p=>new Option(p.id||"Controller "+(p.index+1),p.index)):[new Option("Press a button on your guitar","")]));
    }
    const next=list.find(p=>p.index===selected)??list[0]??null;
    const changed=next?.index!==pad?.index||next?.id!==pad?.id;
    pad=next;selected=next?.index??null;
    select.value=selected??"";select.disabled=!list.length;map.disabled=!pad||mapping?.index===null;
    if(changed){
      if(mapping?.index!=null&&!mapping.padId&&pad){mapping.rest=padSnapshot(pad);mapping.padId=pad.id;}
      else if(mapping)finish("Controller changed. Choose an input again.");
      else paint();
    }
  }
  function highlight(index){for(const row of rows.children)row.toggleAttribute("data-capture",Number(row.dataset.binding)===index);}
  function showDetected(index,label){
    const badge=rows.children[index].lastElementChild;
    badge.textContent=label;badge.dataset.detected="";
  }
  function begin(index){
    sync();
    if(index===null&&!pad)return;
    mapping={index,entries:[],rest:pad?padSnapshot(pad):null,padId:pad?.id,release:null};
    highlight(index??0);
    cancel.hidden=false;map.disabled=index===null||!pad;
    say(index===null?`Guitar: use ${labels[0]}.`:`${labels[index]}: press a key or use your guitar.`);
  }
  function tick(){
    if(!enabled)return;
    sync();
    if(mapping?.rest&&pad){
      const sample=padSnapshot(pad), candidate=findControl(mapping.rest,sample);
      if(mapping.release){
        if(!active(mapping.release,sample)&&!candidate){
          if(mapping.index!==null){
            const {next,duplicate}=assignBinding(padBindings(),mapping.index,mapping.release,sameControl);
            save("pad:"+pad.id,next,cap(mapping.release)+ (duplicate<0?" saved.":" saved; duplicate binding updated."));
          }else{
            mapping.release=null;
            if(mapping.entries.length===8){
              const extras=padBindings().slice(8).map(x=>x&&!mapping.entries.some(y=>sameControl(x,y))?x:null);
              const physical=mapping.entries.map((input,i)=>({input,label:guitarInputs[i]}));
              save("pad:"+pad.id,[...mapping.entries,...extras],"Guitar mapped for Strum 4K and 5K.",{[labelKey()]:physical});
            }else{highlight(mapping.entries.length);say(`Guitar: use ${labels[mapping.entries.length]}.`);}
          }
        }
      }else if(candidate){
        mapping.release=candidate;
        if(mapping.index===null){
          if(mapping.entries.some(x=>sameControl(x,candidate)))say("That input is already used. Release and try again.");
          else{showDetected(mapping.entries.length,cap(candidate));mapping.entries.push(candidate);say(cap(candidate)+" detected. Release it to map.");}
        }else{
          const label=cap(candidate);
          showDetected(mapping.index,label);
          say(label+" detected. Release it to save.");
        }
      }
    }
    frame=win.requestAnimationFrame(tick);
  }
  rows.addEventListener("click",event=>{const row=event.target.closest("[data-binding]");if(row&&enabled)begin(Number(row.dataset.binding));});
  map.onclick=()=>begin(null);
  cancel.onclick=()=>finish("Mapping cancelled.",true);
  select.onchange=()=>{selected=Number(select.value);sync();};
  el("[data-reset]").onclick=()=>save("keys",keyboardDefaults(5),"Keyboard defaults restored.");
  win.addEventListener("keydown",event=>{
    if(!enabled||!mapping||event.isComposing)return;
    if(event.key!=="Escape"&&(mapping.index===null||event.ctrlKey||event.metaKey||event.altKey||!event.code||event.code==="Tab"))return;
    if(event.target===cancel&&["Enter","Space"].includes(event.code))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(event.key==="Escape"){finish("Mapping cancelled.",true);return;}
    const {next,duplicate}=assignBinding(keyboard(),mapping.index,{code:event.code,label:keyLabel(event.code,event.key)},(a,b)=>a.code===b.code);
    save("keys",next,keyLabel(event.code,event.key)+(duplicate<0?" saved.":" saved; keyboard bindings swapped."));
  },{capture:true,signal:controller.signal});
  function setActive(next){
    if(enabled===next)return;
    enabled=next;
    if(next){saved=readControls();paint();tick();}
    else{win.cancelAnimationFrame(frame);if(mapping)finish("Mapping cancelled.");}
  }
  return {setActive,destroy(){setActive(false);controller.abort();}};
}
