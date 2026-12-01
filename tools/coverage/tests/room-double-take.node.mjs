import assert from 'node:assert/strict';
import { test } from 'node:test';
test('private player locks both finale votes and can send or skip applause', async () => {
 const token='test-player';
 const app={innerHTML:''}, error={}, connection={}, sound={}, timer={};
 const writes=[], controls=new Map(), timeouts=[];
 const base={phase:'vote',question:5,multiplier:3,epoch:15,role:'player',serverNow:1000,deadline:18000,
  prompt:{category:'Test facts',text:'____ then ____',blanks:2},players:[],me:{id:'1',name:'Ada',votes:null,liked:false},
  options:[[{id:'a',text:'Apples'},{id:'b',text:'Blueberries'}],[{id:'c',text:'Cherries'},{id:'d',text:'Dates'}]]};
 let view=base;
 function findButtons(selector) {
  const act=selector.match(/^\[data-action="([^"]+)"\]$/)?.[1];
  if(!act)return [];
  const buttons=[];
  for(const match of app.innerHTML.matchAll(/<button\b([^>]+)>(.*?)<\/button>/gs)){
   const attrs=Object.fromEntries([...match[1].matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([,k,v])=>[k,v]));
   if(attrs.action!==act)continue;
   const key=act+':'+(attrs.row??'')+':'+(attrs.id??'');
   let btn=controls.get(key);
   if(!btn)controls.set(key,btn={dataset:attrs});
   buttons.push(btn);
  }
  return buttons;
 }
 const mock={
  document:{querySelector:s=>({'#sound':sound,'#app':app,'#error':error,'#connection':connection,'#timer':timer}[s]??null),querySelectorAll:findButtons},
  location:{pathname:'/play',origin:'http://127.0.0.1',search:''},
  sessionStorage:{getItem:()=>token},
  Date:class extends Date {static now(){return 1000;}},
  setTimeout:(f)=>{timeouts.push(f); return 1;}, setInterval:()=>1,
  fetch:async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer '+token);
   if(url==='/api/state')return {ok:true,json:async()=>view};
   assert.equal(url,'/api/action');
   const data=JSON.parse(options.body); writes.push(data);
   if(data.action==='vote')view={...view,me:{...view.me,votes:data.votes}};
   if(data.action==='like')view={...view,me:{...view.me,liked:true}};
   return {ok:true,json:async()=>({})};
  },
 };
 const old=Object.fromEntries(Object.keys(mock).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(mock)) Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
 const click=(act,id)=> {
  const el=findButtons('[data-action="'+act+'"]').find(x=>id===undefined||x.dataset.id===id);
  assert.ok(el?.onclick,'expected active button '+act+':'+id);
  return el.onclick();
 };
 try{
  // Retain the polling callback that the production entry registers.
  const intervals=[];
  globalThis.setInterval=f=>{intervals.push(f);return 1;};
  await import('../../../public/app.js');
  assert.match(app.innerHTML,/BLANK 1 · WHICH ONE IS TRUE/);
  assert.match(app.innerHTML,/BLANK 2 · WHICH ONE IS TRUE/);
  assert.equal(timer.textContent,'17s');
  await click('select','b');
  await click('vote');
  assert.equal(error.textContent,'Select an answer for every blank.');
  assert.deepEqual(writes,[]);
  timeouts.shift()();
  assert.equal(error.textContent,'');
  await click('select','c');
  assert.match(app.innerHTML,/Blueberries ✓/);
  assert.match(app.innerHTML,/Cherries ✓/);
  await click('vote');
  assert.deepEqual(writes,[{action:'vote',epoch:15,votes:['b','c']}]);
  assert.match(app.innerHTML,/Vote locked/);
  view={...base,phase:'likes',epoch:16};
  await intervals[0]();
  await click('like');
  assert.equal(error.textContent,'Select a favorite, or skip.');
  assert.equal(writes.length,1);
  await click('favorite','d');
  assert.match(app.innerHTML,/answer selected[^>]*>♡ Dates/);
  await click('like');
  assert.deepEqual(writes.at(-1),{action:'like',epoch:16,id:'d'});
  assert.match(app.innerHTML,/Applause sent/);
  view={...base,phase:'likes',epoch:17};
  await intervals[0]();
  assert.doesNotMatch(app.innerHTML,/answer selected/);
  await click('skip');
  assert.deepEqual(writes.at(-1),{action:'like',epoch:17,id:null});
  assert.match(app.innerHTML,/Applause sent/);
 } finally {
  for(const [k,d] of Object.entries(old)) if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }
});
