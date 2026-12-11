import {ACTIONS,DIFFICULTIES,assertRunChart} from "./chart.mjs";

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
  }
  judge(note,kind,at,delta=null){
    this.cursor++;
    this.counts[kind]++;
    this.combo=kind==="miss"?0:this.combo+1;
    this.maxCombo=Math.max(this.combo,this.maxCombo);
    this.score+=kind==="perfect"?1000:kind==="good"?650:0;
    this.feedback.set(note,{kind,at,delta});
    this.onJudge(note,kind,at,delta);
    return kind;
  }
  advance(t){
    if(!Number.isFinite(t))return;
    while(this.cursor<this.notes.length&&t-this.notes[this.cursor].t>this.cfg.window+1e-7)
      this.judge(this.notes[this.cursor],"miss",t);
  }
  input(action,t){
    if(!Object.hasOwn(ACTIONS,action)||!Number.isFinite(t)||t<0||t>=this.chart.duration)return null;
    this.advance(t);
    const next=this.notes[this.cursor];
    if(!next||Math.abs(t-next.t)>this.cfg.window+1e-7)return null;
    const delta=t-next.t;
    if(next.action!==action)return this.judge(next,"miss",t,delta);
    return this.judge(next,Math.abs(delta)<=this.cfg.perfect+1e-7?"perfect":"good",t,delta);
  }
  result(){
    return {accuracy:100*this.score/(this.notes.length*1000),score:Math.round(1000*this.score/this.notes.length),
      maxCombo:this.maxCombo,total:this.notes.length,...this.counts};
  }
}
