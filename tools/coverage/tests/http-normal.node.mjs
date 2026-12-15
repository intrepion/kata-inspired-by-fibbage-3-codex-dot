import assert from 'node:assert/strict';
import {once} from 'node:events';
import {test} from 'node:test';
import {Game} from '../../../src/game.js';
import {createServer} from '../../../src/server.js';

test('a lounge plays a complete match over its normal local HTTP interface', async t => {
 const game=new Game(()=>1000,()=>0);
 const server=createServer(game);
 t.after(()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve())));
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const page=await fetch(origin+'/host');
 assert.equal(page.status,200);
 assert.match(page.headers.get('content-type'),/^text\/html/);
 assert.match(await page.text(), /Velvet Bluff/);
 for (const [route, mediaType] of [['/app.js', 'text/javascript'], ['/style.css', 'text/css']]) {
  const asset=await fetch(origin+route);
  assert.equal(asset.status,200);
  assert.equal(asset.headers.get('content-type'),mediaType);
  assert.ok((await asset.text()).length>0);
 }
 async function request(path,token='',body) {
  const response=await fetch(origin+path,{
   method:body?'POST':'GET',
   headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{Origin:origin,'Content-Type':'application/json'}:{})},
   body:JSON.stringify(body),
  });
  const data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data));
  return data;
 }
 const state=(token)=>request('/api/state',token);
 const action=(action,token,data)=>request('/api/action',token,{action,...data});
 const guest=await state();
 assert.equal(guest.phase,'lobby');
 const host=(await action('host')).token;
 const a=await action('join','',{name:'Ada',code:guest.code});
 const b=await action('join','',{name:'Bo',code:guest.code});
 await action('start',host,{quick:true});
 for(let question=1;question<=5;question++){
  let s=await state(host);
  assert.equal(s.question,question);
  if(s.phase==='category'){
   const chooser=[a,b].find(p=>p.id===s.chooser);
   assert.ok(chooser);
   await action('choose',chooser.token,{id:s.categories[0].id,epoch:s.epoch});
   s=await state(host);
  }
  assert.equal(s.phase,'write');
  await action('help',a.token,{epoch:s.epoch});
  await action('submit',b.token,{epoch:s.epoch,answers:Array.from({length:s.prompt.blanks},(_,i)=>'A cloud-cheese banquet '+i)});
  for(const p of [a,b]){
   const s=await state(p.token);
   assert.equal(s.phase,'vote');
   await action('vote',p.token,{epoch:s.epoch,votes:s.options.map(list=>list[0].id)});
  }
  s=await state(host);
  assert.equal(s.phase,'likes');
  for(const p of [a,b])await action('like',p.token,{epoch:s.epoch,id:null});
  s=await state(host);
  assert.equal(s.phase,'reveal');
  assert.equal(s.reveal.rows.length,question===5?2:1);
  await action('next',host);
 }
 assert.equal((await state(host)).phase,'finished');
 await action('restart',host);
 await action('bot',host);
 const next=await state(host);
 assert.equal(next.phase,'lobby');
 assert.deepEqual(next.players.map(p=>[p.name,p.bot]),[['Ada',false],['Bo',false],['BOT 1',true]]);
});

test('command-line launch serves the lounge entrance and shows friendly navigation errors', { timeout: 12000 }, async () => {
 const {spawn}=await import('node:child_process');
 const {createServer:reserve}=await import('node:net');
 const {setTimeout:delay}=await import('node:timers/promises');
 const portProbe=reserve();
 portProbe.listen(0,'127.0.0.1');
 await once(portProbe,'listening');
 const {port}=portProbe.address();
 await new Promise((resolve,reject)=>portProbe.close(e=>e?reject(e):resolve()));
 const args=['--import','data:text/javascript,process.on("SIGTERM",()=>process.exit(0))','src/server.ts'];
 if(process.env.VELVET_COVERAGE_RUNNER)args.unshift('--import',process.env.VELVET_COVERAGE_RUNNER);
 const child=spawn(process.execPath,args,{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
 const closed=once(child,'close');
 let boot='';
 child.stdout.on('data',chunk=>boot+=chunk);
 child.stderr.on('data',chunk=>boot+=chunk);
 try {
  for(let i=0;i<150&&!boot.includes('Player controllers:');i++){
   assert.equal(child.exitCode,null,boot);
   await delay(20);
  }
  const origin='http://127.0.0.1:'+port;
  assert.ok(boot.includes('Velvet Bluff host: '+origin+'/host'),boot);
  for(const path of ['/','/play']){
   const page=await fetch(origin+path,{signal:AbortSignal.timeout(1500)});
   assert.equal(page.status,200);
   assert.match(await page.text(),/Velvet Bluff/);
  }
  const noPage=await fetch(origin+'/directions',{signal:AbortSignal.timeout(1500)});
  assert.equal(noPage.status,404);
  assert.equal((await noPage.json()).error,'Not found.');
  const state=await (await fetch(origin+'/api/state',{signal:AbortSignal.timeout(1500)})).json();
  const typo=state.code==='LAKE'?'FARM':'LAKE';
  const response=await fetch(origin+'/api/action',{
   method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
   body:JSON.stringify({action:'join',code:typo,name:'New player'}),signal:AbortSignal.timeout(1500),
  });
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Room code not found.');
 } finally {
  child.kill('SIGTERM');
  const kill=setTimeout(()=>child.kill('SIGKILL'),1500);
  try {assert.deepEqual(await closed,[0,null],boot);} finally {clearTimeout(kill);}
 }
});
