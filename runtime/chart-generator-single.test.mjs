import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const src = readFileSync(new URL("./game-exp6-81.js",import.meta.url),"utf8");
const policy = src.slice(src.indexOf('var DEFAULT_CHART_MODE = "layered";'),src.indexOf("// src/local-library.js"));
const generator = src.slice(src.indexOf("async function generateCharts("),src.indexOf("function selectGenerated("))
  .replace("import.meta.url",JSON.stringify(import.meta.url));
test("only the production layered worker is reachable, including old requests",async()=>{
  const DIFF=["easy","normal","hard","expert"], calls=[];
  class Worker {
    constructor(url,{type}) {
      assert.equal(url.pathname.split("/").at(-1),"chart-layered-855.js");
      assert.equal(type,"module");
    }
    postMessage(input) {
      calls.push(input);
      this.onmessage({data:{charts:Object.fromEntries(DIFF.map(d=>[d,{version:"pulse-four-layered-holds-855",notes:[{t:1,lane:1}]}]))}});
    }
    terminate(){}
  }
  const api = new Function("DIFF","resample","Worker","message",policy+generator+"\nreturn {generateCharts,chartMode,chartTitle};")(
    DIFF,async()=>new Float32Array(2),Worker,()=>{});
  assert.equal(api.chartMode("exp3"),"layered");
  assert.equal(api.chartTitle("A saved chart","pulse-four-transient-851"),"A saved chart · Tap only");
  await api.generateCharts({duration:12},"exp3",{duration:12});
  await api.generateCharts({duration:12});
  assert.ok(calls.every(call=>call.engine==="layered"));
  assert.ok(calls[0].guide instanceof ArrayBuffer);
});
