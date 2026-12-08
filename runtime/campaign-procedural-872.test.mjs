import test from 'node:test';
import assert from 'node:assert/strict';
import {BOSS_TRACK,describeCampaignChart,selectCampaignRoute} from './campaign-procedural-872.mjs';

const levels=['easy','normal','hard','expert'];
const tracks=[...Array.from({length:24},(_,i)=>'track-'+i),BOSS_TRACK];
const weights=Object.fromEntries(tracks.map((id,i)=>[id,i]));
const trackInfo=Object.fromEntries(tracks.map((id,i)=>[id,{chapter:'album-'+(i%4),levels:Object.fromEntries(levels.map((level,x)=>[level,{density:i/3+x,peak:i/2+x,bpm:95+i*2,holdsOutOf:.2}]))}]));
const run=(length,seed,previous=[])=>selectCampaignRoute({length,tracks,trackInfo,difficulty:'normal',seed,previous});
for(const size of ['3','5','7','all']) test('length '+size+' varies but keeps one boss at the end',()=>{
  const results=new Set();
  for(let i=0;i<200;i++){
    const order=run(size,'run-'+i);
    assert.deepEqual(order,run(size,'run-'+i));
    assert.equal(order.length,(size==='all'?24:Number(size))+1);
    assert.equal(new Set(order).size,order.length);
    assert.equal(order.at(-1),BOSS_TRACK);
    results.add(order.join(','));
  }
  assert.ok(results.size>(size==="3"?145:187),results.size);
});
test('opening is gentler than late tracks across seeded runs',()=>{
  for(const length of ['3','5','7','all']){
    const chartRanks=Array.from({length:100},(_,i)=>run(length,'seed-'+i));
    const avg=(at)=>chartRanks.reduce((sum,row)=>sum+weights[row.at(at)],0)/chartRanks.length;
    assert.ok(avg(-2)-avg(0)>9,JSON.stringify([length,avg(0),avg(-2)]));
  }
});
test('no campaign without real boss chart for the target difficulty',()=>{
 assert.deepEqual(selectCampaignRoute({length:'7',tracks,trackInfo:{...trackInfo,[BOSS_TRACK]:{levels:{normal:{}}}},difficulty:'normal',seed:'run'}),[]);
});
test('chart profiles measure burst density and sustained notes',()=>{
 const chart={duration:20,bpm:130,notes:[{t:0},{t:1,end:3},{t:2.9},{t:4},{t:18}]};
 assert.deepEqual(describeCampaignChart(chart),{density:.25,peak:.75,bpm:130,holdsOutOf:.2});
});
