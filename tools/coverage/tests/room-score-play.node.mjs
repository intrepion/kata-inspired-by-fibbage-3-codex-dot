import assert from 'node:assert/strict';
import {test} from 'node:test';

for (const mode of ['play']) test(`room ${mode} sees ranked standings and role-appropriate replay`, async () => {
  const initial = {
    phase:'finished', epoch:9, role:mode==='host'?'host':'player',
    players:mode==='host'
      ? [{name:'Lower',score:250,likes:5},{name:'Ada',score:1200,likes:0},{name:'Ivy',score:1200,likes:5,bot:true}]
      : [{name:'Ivy',score:250,likes:0},{name:'Ada',score:1200,likes:0}],
    me:{name:'Ada'},
  };
  let view=initial, poll, offline=false;
  const app={innerHTML:'',className:''}, connection={}, sound={}, error={};
  const restart={}; const calls=[]; const original={}; const removed=[];
  const fake={
    document:{
      querySelector:(sel)=>({'#app':app,'#sound':sound,'#connection':connection,'#error':error}[sel]??null),
      querySelectorAll:(sel)=>sel==='[data-action="restart"]' && app.innerHTML.includes('data-action="restart"')?[restart]:[],
    },
    location:{pathname:'/'+mode,origin:'http://127.0.0.1',search:''},
    sessionStorage:{getItem:()=>`fixture-${mode}`,removeItem:key=>removed.push(key)},
    setInterval:(fn,ms)=>{if(ms===650)poll=fn;return 1;},
    fetch:async(url,options)=>{
      calls.push({url,options});
      if (url==='/api/state') return offline?{ok:false}:{ok:true,json:async()=>view};
      assert.equal(url,'/api/action');
      assert.deepEqual(JSON.parse(options.body),{action:'restart',epoch:9});
      view={...initial,phase:'lobby',epoch:10,code:'ABCD'};
      return {ok:true,json:async()=>({})};
    },
  };
  for(const [key,value] of Object.entries(fake)){
    original[key]=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  try {
    await import(`../../../public/app.js`);
    const table=app.innerHTML.match(/<table[^>]+>.*?<\/table>/)?.[0];
    assert.ok(table);
    assert.ok(table.indexOf('Ada') < table.indexOf(mode==='host'?'Lower':'Ivy'));
    if(mode==='host'){
      assert.match(app.innerHTML,/Ada &amp; Ivy<br><em>share the crown/);
      assert.match(table,/Ivy · BOT/);
      assert.match(app.innerHTML,/Lower &amp; Ivy · 5 likes/);
      await restart.onclick();
      assert.deepEqual(calls.map(c=>c.url),['/api/state','/api/action','/api/state']);
      assert.match(app.innerHTML,/JOIN THE LOUNGE/);
    } else {
      assert.match(app.innerHTML,/Ada<br><em>takes the crown/);
      assert.match(app.innerHTML,/No applause this time/);
      assert.match(app.innerHTML,/Your seat stays reserved/);
      assert.doesNotMatch(app.innerHTML,/data-action="restart"/);
      assert.equal(calls.length,1);
    }
    assert.equal(connection.textContent,'● LOCAL LOUNGE');
    offline=true;
    await poll();
    assert.equal(connection.textContent,'RECONNECTING…');
    assert.match(app.innerHTML,/Your seat stays reserved/);
    offline=false;
    await poll();
    assert.equal(connection.textContent,'● LOCAL LOUNGE');
    assert.deepEqual(calls.map(c=>[c.url,c.options.headers.Authorization]),Array(3).fill(['/api/state','Bearer fixture-play']));
    view={phase:'idle',epoch:10,role:'spectator',players:[]};
    await poll();
    assert.deepEqual(removed,['vb-player']);
    assert.match(app.innerHTML,/id="join"/);
    await poll();
    assert.equal(calls.at(-1).options.headers.Authorization,'Bearer ');
    assert.deepEqual(removed,['vb-player']);
  } finally {
    for(const [key,desc] of Object.entries(original)) if(desc) Object.defineProperty(globalThis,key,desc); else delete globalThis[key];
  }
});
