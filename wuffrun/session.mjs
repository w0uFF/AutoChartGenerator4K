import {ACTIONS,DIFFICULTIES,assertRunChart} from "./chart.mjs?v=musical-phrases";

const MISS_DAMAGE={easy:8,normal:10,hard:12,expert:14};
export class RunSession{
  constructor(chart,{onJudge=()=>{}}={}){
    this.chart=assertRunChart(chart);
    this.cfg=DIFFICULTIES[chart.difficulty];
    this.notes=chart.obstacles;
    this.onJudge=onJudge;
    this.cursor=0;
    this.combo=0;
    this.maxCombo=0;
    this.score=0;
    this.counts={perfect:0,good:0,miss:0};
    this.feedback=new Map();
    this.activeHold=null;
    this.health=100;
    this.failed=false;
  }
  judge(note,kind,at,delta=null){
    this.cursor++;
    this.counts[kind]++;
    this.health=Math.max(0,Math.min(100,this.health+(kind==="miss"?-MISS_DAMAGE[this.chart.difficulty]:kind==="perfect"?2:1)));
    this.failed=this.health===0;
    this.combo=kind==="miss"?0:this.combo+1;
    this.maxCombo=Math.max(this.combo,this.maxCombo);
    this.score+=kind==="perfect"?1000:kind==="good"?650:0;
    this.feedback.set(note,{kind,at,delta});
    this.onJudge(note,kind,at,delta);
    return kind;
  }
  advance(t){
    if(this.failed||!Number.isFinite(t))return;
    if(this.activeHold){
      const held=this.activeHold;
      if(t<held.end)return;
      this.activeHold=null;
      this.judge(held.note,held.kind,held.end,held.delta);
    }
    while(!this.failed&&this.cursor<this.notes.length&&t-this.notes[this.cursor].t>this.cfg.window+1e-7)
      this.judge(this.notes[this.cursor],"miss",t);
  }
  input(action,t){
    if(this.failed||!Object.hasOwn(ACTIONS,action)||!Number.isFinite(t)||t<0||t>=this.chart.duration)return null;
    this.advance(t);
    if(this.failed||this.activeHold)return null;
    const next=this.notes[this.cursor];
    if(!next||Math.abs(t-next.t)>this.cfg.window+1e-7)return null;
    const delta=t-next.t;
    if(next.action!==action)return this.judge(next,"miss",t,delta);
    const kind=Math.abs(delta)<=this.cfg.perfect+1e-7?"perfect":"good";
    if(next.hold){
      this.activeHold={note:next,kind,delta,end:next.t+next.hold};
      return "holding";
    }
    return this.judge(next,kind,t,delta);
  }
  release(action,t){
    const held=this.activeHold;
    if(!held||held.note.action!==action)return null;
    this.activeHold=null;
    return this.judge(held.note,t>=held.end-.045?held.kind:"miss",t,held.delta);
  }
  result(){
    return {accuracy:100*this.score/(this.notes.length*1000),score:Math.round(1000*this.score/this.notes.length),
      maxCombo:this.maxCombo,total:this.notes.length,...this.counts};
  }
}
