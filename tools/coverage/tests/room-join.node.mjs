import assert from 'node:assert/strict';
import { test } from 'node:test';

test('the guest controller joins the advertised room and remembers a new seat', async () => {
  const err = {}, connection = {}, sound = {}, app = { innerHTML: '' };
  const fields = new Map();
  const get = id => {
    if (!app.innerHTML.includes('id="' + id + '"')) return null;
    if (!fields.has(id)) fields.set(id, { id, value: '', checked: false, focus() {} });
    return fields.get(id);
  };
  const saved = new Map();
  const writes = [];
  const player = { id:'ada', name:"Ada & Jo", score:0, likes:0, connected:true };
  const room = {
    phase:'lobby', question:1, multiplier:1, epoch:1, code:'LAKE',
    players:[], me:null, role:'spectator', serverNow:1000, deadline:0,
  };
  const intervals = [], notes = [];
  let activeRoom = room;
  const previous = {};
  const globals = {
    document:{
      querySelector:s=>({'#error':err,'#connection':connection,'#app':app,'#sound':sound}[s]??get(s.slice(1))),
      querySelectorAll:s=>s==='input'?['code','name'].map(get).filter(Boolean):[],
      getElementById:get,
    },
    location:{pathname:'/play',search:'?room=LAKE',origin:'http://127.0.0.1'},
    sessionStorage:{
      getItem:k=>saved.get(k)??null,
      setItem:(k,v)=>saved.set(k,v),
      removeItem:k=>saved.delete(k),
    },
    setInterval:f=>{intervals.push(f); return intervals.length;},
    setTimeout:()=>1,
    AudioContext:class {
      currentTime=1;
      destination={};
      createOscillator(){return {connect(){}, frequency:{setValueAtTime:f=>notes.push(f),exponentialRampToValueAtTime:f=>notes.push(f)},start(){},stop(){}};}
      createGain(){return {connect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}};}
    },
    fetch:async (url, request)=>{
      if(url==='/api/state') {
        const connected=request.headers.Authorization==='Bearer test-seat';
        return {ok:true,json:async()=>connected?{...activeRoom,players:[player],me:player,role:'player'}:room};
      }
      assert.equal(url,'/api/action');
      const req=JSON.parse(request.body);
      writes.push(req);
      return {ok:true,json:async()=>({token:'test-seat'})};
    },
  };
  for (const [k,v] of Object.entries(globals)) {
    previous[k]=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
  }
  try {
    await import('../../../public/app.js');
    assert.match(app.innerHTML,/name="code"[^>]+value="LAKE"/);
    let prevented=0;
    get('code').value=' lake ';
    get('name').value=player.name;
    get('join').onsubmit({preventDefault(){prevented++;}});
    await new Promise(setImmediate);
    assert.equal(prevented,1);
    assert.deepEqual(writes,[{action:'join',epoch:1,code:'LAKE',name:'Ada & Jo'}]);
    assert.equal(saved.get('vb-player'),'test-seat');
    assert.match(app.innerHTML,/YOU’RE IN, Ada &amp; Jo/);
    assert.match(app.innerHTML,/Waiting for the host to start/);
    assert.equal(connection.textContent,'● LOCAL LOUNGE');
    await intervals[0]();
    assert.equal(saved.get('vb-player'),'test-seat');
    assert.equal(writes.length,1);
    sound.onclick();
    assert.equal(sound.textContent,'Sound on');
    assert.deepEqual(notes,[330,660]);
    activeRoom={...room,phase:'category',question:3,multiplier:2,epoch:2,deadline:3000,chooser:player.id,categories:[]};
    await intervals[0]();
    assert.match(app.innerHTML,/ROUND 02 · QUESTION 1/);
    assert.deepEqual(notes,[330,660,330,660],'new round chimes while sound is enabled');
    sound.onclick();
    assert.equal(sound.textContent,'Sound off');
    activeRoom={...activeRoom,epoch:3};
    await intervals[0]();
    assert.equal(notes.length,4,'muted round change plays no chime');
  } finally {
    for (const [k,d] of Object.entries(previous)) {
      if(d) Object.defineProperty(globalThis,k,d); else delete globalThis[k];
    }
  }
});
