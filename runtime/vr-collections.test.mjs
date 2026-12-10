import test from 'node:test';
import assert from 'node:assert/strict';
import {createVrCollectionGate,readVrCollections,recordVrCollection,resetVrCollections,vrStageResult} from './vr-collections.mjs';

test('collection wins require 75% hits and reject invalid results',()=>{
 assert.deepEqual(vrStageResult(3,4),{accuracy:.75,won:true});
 assert.equal(vrStageResult(749,1000).won,false);
 for(const args of [[0,0],[5,4],[.6,1],[-1,4],[1,1e9]])assert.equal(vrStageResult(...args),null);
});
test('only the exact active child and stage may report once',()=>{
 const source={}, config={frame:{contentWindow:source},origin:'https://wuffbeat.org',stage:'one',difficulty:'hard',token:'nonce'};
 const results=[], gate=createVrCollectionGate({...config,onResult:r=>results.push(r)});
 const data={type:'wuffbeat-vr-collection-result',stage:'one',difficulty:'hard',token:'nonce',attempt:'11111111-2222-4333-8444-555555555555',hit:3,notes:4};
 const event={source,origin:config.origin,data};
 for(const m of [{...event,source:{}},{...event,origin:'https://example.net'},{...event,data:{...data,token:'stale'}},{...event,data:{...data,stage:'two'}}])assert.equal(gate(m),false);
 assert.equal(gate(event),false);
 const start={...event,data:{...data,type:'wuffbeat-vr-collection-start'}};
 assert.equal(gate(start),true);assert.equal(gate(start),false);
 assert.equal(gate(event),true);assert.equal(gate(event),false);
 const attempt='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 assert.equal(gate({...start,data:{...start.data,attempt}}),true);
 assert.equal(gate({...event,data:{...data,attempt,hit:2}}),true);
 assert.deepEqual(results,[{accuracy:.75,won:true},{accuracy:.5,won:false}]);
});
test('reloading keeps clears separate by profile and reset clears only that profile',()=>{
 const map=new Map(), storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const a={id:'campaign-1',createdAt:'first'}, b={id:'campaign-1',createdAt:'second'};
 assert.equal(recordVrCollection(storage,a,'one',vrStageResult(2,4)),false);
 assert.equal(recordVrCollection(storage,a,'one',vrStageResult(3,4)),true);
 assert.equal(recordVrCollection(storage,a,'one',vrStageResult(3,4)),true);
 assert.deepEqual(readVrCollections(storage,a),['one']);
 assert.deepEqual(readVrCollections(storage,b),[]);
 assert.equal(recordVrCollection(storage,b,'two',vrStageResult(3,4)),true);
 resetVrCollections(storage,a);
 assert.deepEqual(readVrCollections(storage,a),[]);
 assert.deepEqual(readVrCollections(storage,b),['two']);
});
