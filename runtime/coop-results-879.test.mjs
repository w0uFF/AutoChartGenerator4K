import { test } from "node:test";
import assert from "node:assert/strict";
import { coopHumanAwards, appendCoopResultPlayer, renderCoopRivalResults } from "./coop-results-879.mjs";
import { roundScoreboard } from "../beta/group/match/group-match.mjs";

const player=(seat,score,extra={})=>({seat,name:"Player "+seat,state:"finished",result:{score,accuracy:score/10000,maxCombo:100},...extra});
const rows=[player(1,900000),player(0,900000),player(2,740000),player(3,999999,{bot:true}),player(4,999999,{ally:true})];

function fakeDocument() {
  const d={createElement(tag){
    return {tag,ownerDocument:d,dataset:{},attrs:{},children:[],classList:{add(){}},isConnected:true,
      setAttribute(key,value){this.attrs[key]=value;},append(...nodes){this.children.push(...nodes);},
      replaceChildren(...nodes){this.children=nodes;}};
  }};
  return d;
}

test("only humans contend for MVP, with one stable award even when tied",()=>{
  const board=coopHumanAwards(rows,roundScoreboard,true);
  assert.deepEqual(board.players.map(row=>row.seat),[0,1,2]);
  assert.deepEqual(board.players.filter(row=>row.titles.includes("MVP")).map(row=>row.seat),[0]);
  assert.equal(board.players.some(row=>row.svp),false);
  assert.ok(board.players.some(row=>row.titles.includes("Combo Master")));
});

test("in defeat the best finished human earns SVP without an MVP title",()=>{
  const board=coopHumanAwards([...rows,player(5,0,{state:"disconnected",result:null})],roundScoreboard,false);
  assert.deepEqual(board.players.filter(row=>row.svp).map(row=>row.seat),[0]);
  assert.equal(board.players.some(row=>row.titles.includes("MVP")),false);
  assert.equal(board.players.find(row=>row.seat===5).state,"disconnected");
});

test("reuse the scoreboard card, retain playful titles without a miss pose, and label SVP on defeats",()=>{
  const badge={classList:{add:()=>{}},setAttribute:()=>{}};
  const list={lastElementChild:{querySelector:()=>badge}};
  const row=coopHumanAwards(rows,roundScoreboard,false).players[0];
  appendCoopResultPlayer(list,row,0,{},{},"brahtan","animated",false,(_list,shown,...args)=>{
    assert.equal(shown.playful,false);
    assert.equal(args.at(-1),true);
  });
  assert.equal(badge.textContent,"SVP");
  appendCoopResultPlayer(list,{...row,playful:true,svp:false},0,{},{},"brahtan","animated",true,(_list,shown,...args)=>{
    assert.equal(shown.playful,false);
    assert.equal(shown.titles[0],"Emotional Support Rhythm");
    assert.equal(args.at(-1),false);
  });
});

test("rival line contains only portrait and name, with poses inverse to human outcome",()=>{
  const doc=fakeDocument(), list=doc.createElement("ul");
  for(const won of [true,false]){
    const requested=[];
    renderCoopRivalResults(list,[{id:"biscuit",score:500000},{id:"cat-boss",score:300000}],{
      passed:won,rivalTitle:id=>id,bossId:"cat-boss",frameFor:(id,defeated)=>{requested.push([id,defeated]);return null;}
    });
    assert.equal(list.hidden,false);
    assert.deepEqual(requested,[["biscuit",won]]);
    assert.equal(list.children.length,2);
    for(const card of list.children){
      assert.deepEqual(card.children.map(node=>node.tag),["span","strong"]);
      assert.equal(card.dataset.outcome,won?"defeated":"standing");
    }
  }
});
