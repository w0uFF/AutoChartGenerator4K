import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("./game-exp6-81.js",import.meta.url), "utf8");
const hooks = source.slice(source.indexOf("var importedMaps ="), source.indexOf("function renderDifficultyRatings("));
const levels = ["easy","normal","hard","expert"];
const notes = { notes:[{ t:1, lane:0 }] };
const full = Object.fromEntries(levels.map(level => [level, notes]));
function render(track) {
  const classes = new Set(["difficulty"]);
  const group = {
    contains:()=>false, children:[], setAttribute(){},
    replaceChildren(...buttons){this.children=buttons;},
    classList:{add:key=>classes.add(key), remove:key=>classes.delete(key)}
  };
  let list = null;
  const environment = {
    DIFF:levels, title:s=>s[0].toUpperCase()+s.slice(1), tab:"free", diff:"hard", busy:false, $:()=>group,
    document:{activeElement:null,createElement:()=>({dataset:{},setAttribute(key,value){this[key]=value;}})},
    renderMapDifficultyList:(host,args)=>{list=args;},
    renderDifficultyRatings(){}
  };
  const funcs = new Function(...Object.keys(environment),hooks+"\nreturn {renderDifficulties,namedMapDifficulties};")(...Object.values(environment));
  funcs.renderDifficulties(track);
  return {classes, group, list, named:funcs.namedMapDifficulties(track)};
}

test("native map with standard labels uses the same compact buttons as built-in charts",() => {
  const native = render({source:"native",chartNames:{easy:"Easy",normal:"Normal",hard:"Hard",expert:"Expert"},charts:full});
  const builtin = render({source:"built-in",charts:full});
  assert.equal(native.named,false);
  assert.equal(native.list,null);
  assert.ok(native.classes.has("difficulty"));
  assert.deepEqual(native.group.children.map(b=>b.innerHTML),builtin.group.children.map(b=>b.innerHTML));
  assert.equal(native.group.children[2]["aria-pressed"],"true");
});

test("compact imports cannot select a difficulty with no playable chart",() => {
  const native = render({source:"native",chartNames:{hard:"Hard"},charts:{ hard:notes }});
  assert.deepEqual(native.group.children.map(b=>b.disabled),[true,true,false,true]);
});

test("real chart labels survive osu! and native import",() => {
  for (const [source, field] of [["osu","osuDifficulties"],["native","chartNames"]]) {
    const labels={hard:"Starlight [Another]"};
    const view=render({source,[field]:labels,charts:{hard:notes}});
    assert.equal(view.named,true);
    assert.deepEqual(view.list.labels,labels);
    assert.equal(view.list.selectedSlot,"hard");
  }
});
