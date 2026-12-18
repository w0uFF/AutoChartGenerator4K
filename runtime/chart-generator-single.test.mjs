import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const src = readFileSync(new URL("./game-exp6-81.js",import.meta.url),"utf8");
const policy = src.slice(src.indexOf('var DEFAULT_CHART_MODE = "layered";'),src.indexOf("// src/local-library.js"));
const generator = src.slice(src.indexOf("async function generateCharts("),src.indexOf("function selectGenerated("))
  .replace("import.meta.url",JSON.stringify(import.meta.url));
test("stable stays the default; only the explicit opt-in selects the experimental worker",async()=>{
  const DIFF=["easy","normal","hard","expert"], calls=[];
  class Worker {
    constructor(url,{type}) {
      this.workerName=url.pathname.split("/").at(-1);
      assert.equal(type,"module");
    }
    postMessage(input) {
      calls.push({...input,workerName:this.workerName});
      const version=this.workerName==="chart-layered-855.js"?"pulse-four-layered-holds-855":"pulse-four-attack-lab-1";
      this.onmessage({data:{charts:Object.fromEntries(DIFF.map(d=>[d,{version,notes:[{t:1,lane:1}]}]))}});
    }
    terminate(){}
  }
  const api = new Function("DIFF","resample","Worker","message",policy+generator+"\nreturn {generateCharts,chartMode,chartTitle,engineForTarget,chartGeneratorChoice};")(
    DIFF,async()=>new Float32Array(2),Worker,()=>{});
  assert.equal(api.chartMode("exp3"),"layered");
  assert.equal(api.chartTitle("A saved chart","pulse-four-transient-851"),"A saved chart · Tap only");
  await api.generateCharts({duration:12},"exp3",{duration:12});
  await api.generateCharts({duration:12});
  await api.generateCharts({duration:12},"attack-lab");
  assert.deepEqual(calls.map(c=>[c.engine,c.workerName]),[
    ["layered","chart-layered-855.js"],["layered","chart-layered-855.js"],["attack-lab","chart-attack-lab.worker.mjs"]
  ]);
  assert.equal(api.engineForTarget("attack-lab","pulsefour"),"attack-lab");
  for(const mode of ["wuffhero","wuffrun","kibble-run"]) assert.equal(api.engineForTarget("attack-lab",mode),"layered");
  assert.equal(api.chartTitle("A saved chart","pulse-four-attack-lab-1"),"A saved chart · Experimental");
  assert.match(api.chartGeneratorChoice("test"),/value="layered" selected/);
  assert.ok(calls[0].guide instanceof ArrayBuffer);
});
