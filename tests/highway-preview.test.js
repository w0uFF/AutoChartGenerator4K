import test from 'node:test';
import assert from 'node:assert/strict';
import {paintHighwayPreview} from '../src/highway-preview.js';

const makePreview=()=>{
 const images=[],attributes={};
 const ctx={setTransform(){},fillRect(){},strokeRect(){},drawImage(...args){images.push(args);}};
 return {images,attributes,canvas:{ownerDocument:{defaultView:{devicePixelRatio:3}},dataset:{},getContext:()=>ctx,setAttribute(k,v){attributes[k]=v;}}};
};
test('highway preview draws the selected skin’s four taps and receptors in their own lanes',()=>{
 const {images,attributes,canvas}=makePreview();
 const tap=[0,1,2,3].map(i=>'tap-'+i),idle=[0,1,2,3].map(i=>'idle-'+i);
 const sprites=Object.fromEntries([...tap,...idle].map(id=>[id,{id}]));
 const skin={id:'osu-sample',name:'Custom Sample',noteScale:.8,noteAspect:2,tap,idle,sprites};
 paintHighwayPreview(canvas,'midnight-slate',skin);
 assert.deepEqual(images.map(([image])=>image.id),['idle-0','tap-0','idle-1','tap-1','idle-2','tap-2','idle-3','tap-3']);
 assert.deepEqual(images.filter((_,i)=>i%2===1).map(([,x,,w])=>x+w/2),[40,120,200,280]);
 assert.equal(canvas.width,640);
 assert.equal(canvas.dataset.previewNoteSkin,'osu-sample');
 assert.match(attributes['aria-label'],/Midnight Slate highway preview with Custom Sample/);
});
test('native note skin uses its geometric notes instead of stale sprite art',()=>{
 const {images,canvas}=makePreview();
 paintHighwayPreview(canvas,'classic-copper',{id:'original',name:'Minimal',native:true});
 assert.deepEqual(images,[]);
 assert.equal(canvas.dataset.previewNoteSkin,'original');
});
