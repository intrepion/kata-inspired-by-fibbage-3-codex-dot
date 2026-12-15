import assert from 'node:assert/strict';
import { test } from 'node:test';
test('category turn and rejected draft preserve player focus and editable text', async () => {
 const token='test-player';
 const app={innerHTML:''}, error={}, connection={}, sound={}, timer={};
 const writes=[], controls=new Map(), timeouts=[];
 const base={phase:'vote',question:5,multiplier:3,epoch:15,role:'player',serverNow:1000,deadline:18000,
  prompt:{category:'Test facts',text:'____ then ____',blanks:2},players:[],me:{id:'1',name:'Ada',votes:null,liked:false},
  options:[[{id:'a',text:'Apples'},{id:'b',text:'Blueberries'}],[{id:'c',text:'Cherries'},{id:'d',text:'Dates'}]]};
 let view={...base,phase:'category',question:1,chooser:'2',players:[{id:'1',name:'Ada'},{id:'2',name:'Sam'}],categories:[{id:'odd',label:'Odd facts'}]};
 const fields=new Map();
 let focused=0;
 const get=id=>{
  if(!app.innerHTML.includes('id="'+id+'"'))return null;
  if(!fields.has(id))fields.set(id,{id,value:'',focus(){focused++;}});
  return fields.get(id);
 };
 function findButtons(selector) {
  const act=selector.match(/^\[data-action="([^"]+)"\]$/)?.[1];
  if(!act)return [];
  const buttons=[];
  for(const match of app.innerHTML.matchAll(/<button\b([^>]+)>(.*?)<\/button>/gs)){
   const attrs=Object.fromEntries([...match[1].matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([,k,v])=>[k,v]));
   if(attrs.action!==act)continue;
   const key=act+':'+(attrs.row??'')+':'+(attrs.id??'');
   let btn=controls.get(key);
   if(!btn)controls.set(key,btn={dataset:attrs,disabled:/\sdisabled(?:\s|$)/.test(match[1])});
   btn.disabled=/\sdisabled(?:\s|$)/.test(match[1]);
   buttons.push(btn);
  }
  return buttons;
 }
 const mock={
  document:{
   querySelector:s=>({'#sound':sound,'#app':app,'#error':error,'#connection':connection,'#timer':timer}[s]??get(s.slice(1))),
   querySelectorAll:s=>s==='input'||s==='#bluff input'?['blank0','blank1'].map(get).filter(Boolean):findButtons(s),
   getElementById:get,get activeElement(){return get('blank0');}
  },
  location:{pathname:'/play',origin:'http://127.0.0.1',search:''},
  sessionStorage:{getItem:()=>token},
  Date:class extends Date {static now(){return 1000;}},
  setTimeout:(f)=>{timeouts.push(f); return 1;}, setInterval:()=>1,
  fetch:async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer '+token);
   if(url==='/api/state')return {ok:true,json:async()=>view};
   assert.equal(url,'/api/action');
   const data=JSON.parse(options.body); writes.push(data);
   if(data.action==='choose')view={...view,phase:'write',epoch:17,prompt:{...base.prompt,blanks:1,text:'Name the ____'},me:{...base.me,answers:null}};
   if(data.action==='submit'){
    if(data.answers[0]==='Truth')return {ok:false,json:async()=>({error:'Try another bluff'})};
    view={...view,me:{...view.me,answers:data.answers}};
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
  assert.match(app.innerHTML,/Sam is choosing a category/);
  assert.equal(findButtons('[data-action="choose"]')[0].disabled,true);
  view={...view,chooser:'1',epoch:16};
  await intervals[0]();
  assert.equal(findButtons('[data-action="choose"]')[0].disabled,false);
  await click('choose','odd');
  assert.deepEqual(writes,[{action:'choose',epoch:16,id:'odd'}]);
  assert.match(app.innerHTML,/YOUR BELIEVABLE LIE<\/label>/);
  let prevented=0;
  get('blank0').value='Truth';
  get('bluff').onsubmit({preventDefault(){prevented++;}});
  await new Promise(setImmediate);
  assert.equal(error.textContent,'Try another bluff');
  assert.equal(get('blank0').value,'Truth');
  assert.equal(writes.length,2);
  get('blank0').value='Cloud cheese & jam';
  view={...view,players:[...view.players,{id:'3',name:'Lin'}]};
  await intervals[0]();
  assert.equal(get('blank0').value,'Cloud cheese & jam');
  assert.ok(focused>0);
  get('bluff').onsubmit({preventDefault(){prevented++;}});
  await new Promise(setImmediate);
  assert.equal(prevented,2);
  assert.deepEqual(writes.at(-1),{action:'submit',epoch:17,answers:['Cloud cheese & jam']});
  assert.match(app.innerHTML,/Your bluff is locked/);
  assert.match(app.innerHTML,/Cloud cheese &amp; jam/);
  assert.equal(get('bluff'),null);
  view={...view,phase:'write',epoch:18,question:5,prompt:base.prompt,me:{...base.me,answers:null}};
  await intervals[0]();
  assert.match(app.innerHTML,/YOUR BELIEVABLE LIE · BLANK 2/);
  get('blank0').value='Last round draft';
  view={...view,phase:'vote',epoch:19,prompt:base.prompt,options:base.options,me:{...base.me,votes:null},
    players:[{id:'1',name:'Ada',connected:true,submitted:true,voted:false}]};
  await intervals[0]();
  assert.match(app.innerHTML,/BLANK 2 · WHICH ONE IS TRUE/);
  view={...view,phase:'write',epoch:20,prompt:base.prompt,me:{...base.me,answers:null}};
  await intervals[0]();
  assert.equal(get('blank0').value,'','an old draft is cleared at a phase change');
 } finally {
  for(const [k,d] of Object.entries(old)) if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }
});
