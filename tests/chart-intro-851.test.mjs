import test from "node:test";
import assert from "node:assert/strict";

const rate = 22050;
let randomState = 31897;
const noise = () => {
  randomState = (Math.imul(randomState,1664525) + 1013904223) >>> 0;
  return (randomState/2**32)*2-1;
};
const signal = (fill, duration = 6) => Float32Array.from({ length: Math.floor(duration*rate) }, (_,i) => fill(i/rate));
const piano = (t, start, strength = 1) => {
  const d=t-start;
  return d>=0 && d<0.5 ? strength*0.49*Math.min(d/0.004,1)*Math.exp(-11*d)*(Math.sin(2*Math.PI*261.63*d)+0.34*Math.sin(2*Math.PI*523.26*d)+0.12*Math.sin(2*Math.PI*784.89*d)):0;
};
const kick = (t,start) => {
  const d=t-start;
  return d>=0 && d<0.19 ? 0.79*Math.min(1,d/0.002)*Math.exp(-23*d)*Math.sin(2*Math.PI*(54*d+1.55*(1-Math.exp(-45*d)))):0;
};
const snare = (t,start) => {
  const d=t-start;
  return d>=0 && d<0.095 ? 0.7*Math.exp(-42*d)*(noise()+0.18*Math.sin(2*Math.PI*177*d)):0;
};
const late = [2.4,2.9,3.4,3.9,4.4,4.9,5.4];
const song = t => late.reduce((sum,start)=>sum+piano(t,start),0);
const capture = async url => {
  const self = {};
  globalThis.self = self;
  await import(url);
  return (pcm, engine, guide) => {
    let output;
    globalThis.self = self;
    self.postMessage = data => { output = data; };
    self.onmessage({data:{pcm:pcm.buffer,rate,engine,guide:guide?.buffer}});
    assert.ok(!output.error,output.error);
    return output.charts;
  };
};
const modes = [
  ["Stable Full","../runtime/chart-layered-851.js","layered"],
  ["Tap Only","../runtime/chart-taps-851.js","exp3"],
];
const workers = [];
for (const [label,url,engine] of modes) workers.push([label,await capture(url),engine]);
for (const [label,run,engine] of workers) {
  test(label+" rejects silent and noisy opening artifacts without shifting following music", () => {
    const silent = run(signal(song),engine);
    const noisy = run(signal(t=>song(t) + (t<1.6 ? 0.013*noise()*(0.78+0.22*Math.sin(37*t)) : 0) +
      (Math.abs(t-0.177)<0.001 ? .25 : 0) + (Math.abs(t-0.762)<0.0012 ? -.43 : 0) +
      (Math.abs(t-1.11)<0.0013 ? .6*noise() : 0)),engine);
    for(const mode of ["easy","normal","hard","expert"]) {
      assert.equal(noisy[mode].duration,6);
      assert.ok(noisy[mode].notes.every(n=>n.t>2.3), JSON.stringify(noisy[mode].notes.filter(n=>n.t<2)));
      assert.ok(silent[mode].notes.every(n=>n.t>2.3));
      const times = chart=>[...new Set(chart.notes.map(n=>n.t))];
      assert.deepEqual(times(noisy[mode]), times(silent[mode]));
    }
  });
  for (const [name,attack] of [["piano",piano],["kick",kick],["snare",snare]]) {
    test(label+" keeps a genuine "+name+" attack before two seconds without shifting later music", () => {
      for (const at of [0,0.241,1.33]) {
        const charts=run(signal(t=>song(t) + attack(t,at)),engine);
        assert.ok(charts.normal.notes.some(n=>Math.abs(n.t-at)<0.05), JSON.stringify(charts.normal.notes));
        assert.ok(late.every(start=>charts.normal.notes.some(n=>Math.abs(n.t-start)<0.05)));
      }
    });
  }
}

test("both generators retain a fast phrase of short damped tones", () => {
  const starts = Array.from({length:8},(_,n)=>0.85+n*0.16);
  const pcm = signal(t=>song(t)+starts.reduce((total,start,n)=>{
    const d=t-start;
    return total+(d>=0&&d<0.042?0.72*Math.sin(2*Math.PI*(n%2?1100:125)*d)*Math.min(1,d*rate/70)*Math.exp(-5*d/0.042):0);
  },0));
  for (const [label,run,engine] of workers) {
    const notes=run(pcm,engine).expert.notes;
    assert.ok(starts.every(at=>notes.some(n=>Math.abs(n.t-at)<0.035)),label+" "+JSON.stringify(notes.filter(n=>n.t<2)));
  }
});
