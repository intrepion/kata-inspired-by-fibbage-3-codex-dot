import {test} from 'node:test';
import assert from 'node:assert/strict';

test('solo controller completes all rounds including both blanks of the finale and resets cleanly',async()=>{
 const buttons=new Map();
 const element=()=>({innerHTML:'',textContent:'',dataset:{},listeners:{},addEventListener(name,fn){this.listeners[name]=fn;}});
 const app=element(),error=element();
 app.querySelector=id=>{
   if(!app.innerHTML.includes('id="'+id.slice(1)+'"'))return null;
   if(!buttons.has(id))buttons.set(id,element());
   return buttons.get(id);
 };
 app.querySelectorAll=q=>{
   const name=q.slice(1,-1);
   return [...app.innerHTML.matchAll(new RegExp(name+'="([^"]+)"','g'))].map(([,value],i)=>{
      const id=name+':'+i;
      if(!buttons.has(id))buttons.set(id,element());
      const e=buttons.get(id);e.dataset[name.slice(5)]=value;return e;
   });
 };
 const old={document:globalThis.document,FormData, setInterval};
 let tick;
 Object.assign(globalThis,{document:{querySelector:id=>id==='#app'?app:error},FormData:class{constructor(form){this.entries=form.entries;}get(k){return this.entries[k]??null;}},setInterval:fn=>{tick=fn;return 1}});
 const submit=(id,entries)=>app.querySelector(id).listeners.submit({preventDefault(){},currentTarget:{entries}});
 try{
  await import('../../../solo/solo.js');
  tick();
  assert.match(app.innerHTML,/Start solo game/);
  app.querySelector('#start').listeners.click();
  for(let round=1;round<=5;round++){
   assert.match(app.innerHTML,round===5?/THE DOUBLE TAKE/:new RegExp('QUESTION '+round+' OF 5'));
   app.querySelectorAll('[data-category]')[0]?.listeners.click();
   assert.match(app.innerHTML,/Write a convincing bluff/);
   if(round===1){
    const before=app.innerHTML;
    tick();assert.equal(app.innerHTML,before);
    submit('#bluff',{answer0:''});
    assert.ok(error.textContent.length>0,'blank bluffs stay editable with an explanation');
    assert.equal(app.innerHTML,before);
   }
   const blanks=[...app.innerHTML.matchAll(/name="(answer\d+)"/g)].map(m=>m[1]);
   assert.equal(blanks.length,round===5?2:1);
   submit('#bluff',Object.fromEntries(blanks.map((k,i)=>[k,'Paper rabbits & hats '+i])));
   assert.match(app.innerHTML,/Find the truth/);
   const entries=new Map();
   for(const [,key,value] of app.innerHTML.matchAll(/name="(vote\d+)" value="([^"]+)"/g))if(!entries.has(key))entries.set(key,value);
   assert.equal(entries.size,blanks.length);
   submit('#vote',Object.fromEntries(entries));
   assert.match(app.innerHTML,/Give applause/);
   const likes=app.querySelectorAll('[data-like]');
   if(round%2===0&&likes.length)likes[0].listeners.click();
   else app.querySelector('#skip').listeners.click();
   assert.match(app.innerHTML,/THE TRUTH/);
   assert.equal(error.textContent,'');
   app.querySelector('#next').listeners.click();
  }
  assert.match(app.innerHTML,/Final standings/);
  app.querySelector('#again').listeners.click();
  assert.match(app.innerHTML,/QUESTION 1 OF 5/);
 }finally{
  globalThis.FormData=old.FormData;globalThis.setInterval=old.setInterval;
  if(old.document===undefined)delete globalThis.document;else globalThis.document=old.document;
 }
});
