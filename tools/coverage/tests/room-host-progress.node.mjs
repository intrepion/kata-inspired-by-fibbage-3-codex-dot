import assert from 'node:assert/strict';
import { test } from 'node:test';
test('shared host guides the lounge through write, vote, reveal and final standings', async () => {
 const token='test-player';
 const app={innerHTML:''}, error={}, connection={}, sound={}, timer={};
 const writes=[], controls=new Map(), timeouts=[];
 const base={phase:'vote',question:5,multiplier:3,epoch:15,role:'player',serverNow:1000,deadline:18000,
  prompt:{category:'Test facts',text:'____ then ____',blanks:2},players:[],me:{id:'1',name:'Ada',votes:null,liked:false},
  options:[[{id:'a',text:'Apples'},{id:'b',text:'Blueberries'}],[{id:'c',text:'Cherries'},{id:'d',text:'Dates'}]]};
 const players=[
  {id:'1',name:'Ada',connected:true,submitted:true,voted:true,score:2000,likes:2},
  {id:'2',name:'Sam',connected:false,submitted:false,voted:false,score:1500,likes:0},
  {id:'3',name:'Ivy',bot:true,connected:true,submitted:true,voted:true,score:500,likes:0},
 ];
 const revealed={
  rows:[[
   {text:'Actual answer',truth:true,authors:[],voters:['Ada'],likes:0},
   {text:'Cloud cheese & jam',truth:false,authors:['Sam'],voters:['Ivy'],likes:2},
   {text:'House fiction',truth:false,authors:[],voters:[],likes:0},
  ]],deltas:[{name:'Ada',points:1000}],note:'Source note',source:'https://example.invalid',
 };
 let view={...base,phase:'lobby',role:'host',code:'ABCD',players:[],question:1,me:null};
 const quick={checked:true};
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
  document:{querySelector:s=>({'#sound':sound,'#app':app,'#error':error,'#connection':connection,'#timer':timer,'#quick':quick}[s]??null),querySelectorAll:findButtons},
  location:{pathname:'/host',origin:'http://127.0.0.1',search:''},
  sessionStorage:{getItem:()=>token},
  Date:class extends Date {static now(){return 1000;}},
  setTimeout:(f)=>{timeouts.push(f); return 1;}, setInterval:()=>1,
  fetch:async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer '+token);
   if(url==='/api/state')return {ok:true,json:async()=>view};
   assert.equal(url,'/api/action');
   const data=JSON.parse(options.body); writes.push(data);
   if(data.action==='start')view={...view,phase:'write',players,epoch:16,prompt:{...base.prompt,blanks:1}};
   if(data.action==='next'){
    view=view.question===5?{...view,phase:'finished',epoch:21}:{...view,phase:'category',chooser:'2',categories:[{id:'odd',label:'Odd facts'}],question:2,epoch:20};
   }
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
  assert.match(app.innerHTML,/Your table is waiting/);
  await click('start');
  assert.deepEqual(writes,[{action:'start',epoch:15,quick:true}]);
  assert.match(app.innerHTML,/Invent something believable on your private controller/);
  assert.match(app.innerHTML,/IN THE LOUNGE · LOCKED/);
  assert.match(app.innerHTML,/RECONNECTING/);
  assert.match(app.innerHTML,/TEST BOT · LOCKED/);
  assert.doesNotMatch(app.innerHTML,/<form id="bluff"/);
  view={...view,phase:'vote',epoch:17,options:[base.options[0]]};
  await intervals[0]();
  assert.match(app.innerHTML,/THE SUSPECTS/);
  assert.match(app.innerHTML,/Find the real answer/);
  assert.match(app.innerHTML,/Apples/);
  assert.doesNotMatch(app.innerHTML,/data-action="select"/);
  view={...view,phase:'likes',epoch:18};
  await intervals[0]();
  assert.match(app.innerHTML,/Give one answer a little applause/);
  view={...view,phase:'likes',question:5,options:base.options};
  await intervals[0]();
  assert.match(app.innerHTML,/BLANK 1/);
  assert.match(app.innerHTML,/BLANK 2/);
  view={...view,question:1};
  assert.doesNotMatch(app.innerHTML,/data-action="favorite"/);
  view={...view,phase:'reveal',epoch:19,reveal:revealed};
  await intervals[0]();
  assert.match(app.innerHTML,/THE TRUTH & THE TALL TALES/);
  assert.match(app.innerHTML,/THE TRUTH.*Ada found it/);
  assert.match(app.innerHTML,/Sam<\/span>Cloud cheese &amp; jam<p>Ivy fell for it · 2 applause/);
  assert.match(app.innerHTML,/HOUSE DECOY.*No votes/);
  assert.match(app.innerHTML,/Ada \+1000/);
  assert.match(app.innerHTML,/Next question/);
  await click('next');
  assert.deepEqual(writes.at(-1),{action:'next',epoch:19});
  assert.match(app.innerHTML,/Sam is choosing a category/);
  view={...view,phase:'reveal',question:5,epoch:20,reveal:{...revealed,rows:[...revealed.rows,...revealed.rows]}};
  await intervals[0]();
  assert.match(app.innerHTML,/BLANK 1/);
  assert.match(app.innerHTML,/BLANK 2/);
  assert.match(app.innerHTML,/Final standings/);
  await click('next');
  assert.deepEqual(writes.at(-1),{action:'next',epoch:20});
  assert.match(app.innerHTML,/Ada<br><em>takes the crown/);
  assert.match(app.innerHTML,/Ada · 2 likes/);
 } finally {
  for(const [k,d] of Object.entries(old)) if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }
});
