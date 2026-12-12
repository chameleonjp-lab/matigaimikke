const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const origin='https://chameleonjp-lab.github.io';
const begin=Date.parse('2026-12-06T14:59:59Z');
const id='93f1e99b-1546-4a6f-8870-001123456789';
const modernId='93f1e99b-1546-4a6f-8870-001123456790';
const root=resolve(__dirname,'..');
const dbName='chameleonjp-lab:pre-client-start-backup:v1:matigaimikke:machigai_mikke_easy';
async function main(){
 const engine=process.env.BROWSER_ENGINE==='webkit'?webkit:chromium;
 const browser=await (engine===webkit?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
 const context=await browser.newContext({serviceWorkers:'block'});
 const unexpected=[];
 try{
  const source=await readFile(resolve(root,'site/index.html'),'utf8');
  const start=source.indexOf('  const keyBase = "matigaimikke:play-start-handoff:v1:";');
  const finish=source.indexOf('  const startHandoffs = new Map(',start);
  assert.ok(start>=0 && finish>start);
  for(const slug of ['machigai_mikke_easy','machigai_mikke_hard','machigai_mikke_super_hard']) assert.ok(source.includes("rankingSlug: '"+slug+"'"),slug);
  const body=source.slice(start,finish);
  const html=`<script type="module">
   const createFixture=(() => {${body}
     return createPlayStartHandoff;
   })();
   window.calls=[];window.confirmed=[];window.loads=0;window.events={timers:0};window.storageRetryCallbacks=[];
   window.makeHandoff=(slug)=>createFixture({
    get localStorage(){if(window.denied)throw new DOMException('fixture denies storage','SecurityError');return window.localStorage;},
    get indexedDB(){if(window.blockFactory)throw new DOMException('fixture denies IndexedDB','SecurityError');return window.indexedDB;},crypto,navigator:{locks:window.navigator.locks,get onLine(){return !window.offline;}},document,
    addEventListener:window.addEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window),
    clearTimeout(){},setTimeout(fn,delay){window.events.timers++;if(delay<15000)window.storageRetryCallbacks.push({fn,ms:delay});window.retry=fn;window.retryDelay=delay;return 1;},
   },slug,{enabled:true,now:()=>window.clock,
      load:async()=>{
       window.loads++;
       if(window.pauseImport) await new Promise(resolve=>window.resumeImport=resolve);
       if(window.flaky && window.loads===1) throw new Error("Fixture first import stalled");
       const recordPlayStart=(slug,options)=>{
        const receipt={slug,options};window.calls.push(receipt);
        if(options.id===window.heldId){
         if(window.finishAck) return false;
         return new Promise(resolve=>window.finishAck=resolve);
        }
        if(options.id===window.deferId)throw Error('isolated receipt failure');
        if(!window.acknowledge)return false;
        window.confirmed.push(receipt);return true;
       };
       if(window.modern)recordPlayStart.durable=async (slug,options)=>{
         window.calls.push({slug,options});
         const committed=window.pauseImport || await new Promise(resolve=>window.finishSharedSave=resolve);
         if(committed)window.confirmed.push({slug,options});
         return committed;
       };
       return {PLAY_START_DURABLE_HANDOFF:1,recordPlayStart};
      }
   });
   const opts=new URLSearchParams(location.search);window.handoff=makeHandoff("machigai_mikke_"+(opts.has("super")?"super_hard":opts.has("hard")?"hard":"easy"));
   </script>`;
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin){
    if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:html});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
   }
   unexpected.push(u.href);return route.abort();
  });
  await context.addInitScript(({begin})=>{
   const p=new URLSearchParams(location.search);
   window.denied=p.has('denied');
   window.offline=p.has('offline');
   window.acknowledge=!p.has('later');
   window.modern=p.has('modern');
   window.flaky=p.has('flaky');
   window.pauseImport=p.has('pauseImport');
   window.blockFactory=p.has('blockFactory');
   window.blockEasyScan=p.has('blockEasyScan');
   if(window.blockEasyScan){
     const open=IDBFactory.prototype.open;
     IDBFactory.prototype.open=function(name,...args){
       if(window.blockEasyScan&&name==='chameleonjp-lab:pre-client-start-backup:v1:matigaimikke:machigai_mikke_easy')
         throw new DOMException('fixture blocks easy only','InvalidStateError');
       return open.call(this,name,...args);
     };
   }
   window.blockProbe=p.has('blockProbe');
   if(window.blockProbe){
     const get=IDBObjectStore.prototype.get;
     IDBObjectStore.prototype.get=function(...args){
       if(window.blockProbe&&this.name==='receipts'&&this.transaction.db.name==='chameleonjp-lab:pre-client-start-backup:v1:matigaimikke:machigai_mikke_easy')
         throw new DOMException('fixture blocks point read','InvalidStateError');
       return get.apply(this,args);
     };
   }
   window.clock=begin+(p.has('later')?120000:0);
  },{begin});
  async function open(query,settle=true){const page=await context.newPage();await page.goto(origin+'/fixture?'+query);await page.waitForFunction(()=>window.handoff);if(settle)await page.evaluate(()=>window.handoff.flush());return page;}
  const empty=await open('denied');
  assert.deepEqual(await empty.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await empty.close();

  const first=await open('denied&offline');
  await first.evaluate(async id=>{handoff.record(id);await handoff.flush();},id);
  assert.deepEqual(await first.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await first.close();

  const resumed=await open('denied&later');
  const stored=page=>page.evaluate(async name=>{
   const req=indexedDB.open(name);
   const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
   try{
    const q=db.transaction('receipts','readonly').objectStore('receipts').getAll();
    return await new Promise((r,j)=>{q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});
   }finally{db.close();}
  },dbName);
  assert.deepEqual((await stored(resumed)).map(JSON.parse),[{startedAt:begin,legacyAttempted:false}]);
  assert.deepEqual(await resumed.evaluate(()=>({calls,timers:events.timers})),{calls:[],timers:0});
  await resumed.evaluate(async()=>{
     window.denied=false;
     window.dispatchEvent(new Event('online'));
     await handoff.flush();
  });
  const receipt={slug:'machigai_mikke_easy',options:{id,mode:'default',startedAt:begin}};
  assert.deepEqual(await resumed.evaluate(()=>({calls,confirmed})),{calls:[receipt],confirmed:[]});
  assert.equal((await stored(resumed)).length,1,'no durable acknowledgment means backup stays');
  await resumed.evaluate(async()=>{
    window.acknowledge=true;
    await handoff.flush(); // immediate retry must respect backoff
  });
  assert.equal(await resumed.evaluate(()=>calls.length),1);
  await resumed.evaluate(async()=>{window.clock+=61_000;await handoff.flush();});
  assert.deepEqual(await resumed.evaluate(()=>({calls,confirmed})),{calls:[receipt,receipt],confirmed:[receipt]});
  assert.equal((await stored(resumed)).length,0);
  await resumed.close();
  const cleared=await open('later');
  assert.deepEqual(await cleared.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await cleared.close();
  const restricted=await open('denied&offline');
  await restricted.evaluate(async id=>{handoff.record(id);await handoff.flush();},modernId);
  await restricted.close();
  const modern=await open('denied&later&modern',false);
  await modern.waitForFunction(()=>typeof window.finishSharedSave==='function');
  assert.equal((await stored(modern)).length,1,'the sender must preserve its copy while the shared write is pending');
  const modernReceipt={slug:'machigai_mikke_easy',options:{id:modernId,mode:'default',startedAt:begin}};
  await modern.evaluate(async()=>{window.finishSharedSave(false);await handoff.flush();});
  assert.equal((await stored(modern)).length,1,'a shared write failure does not acknowledge or remove the original');
  await modern.waitForFunction(()=>events.timers>0,undefined,{timeout:5000});
  await modern.evaluate(()=>{window.clock+=61_000;void handoff.flush();});
  await modern.waitForFunction(()=>calls.length===2);
  await modern.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await modern.evaluate(()=>({calls,confirmed,denied})),{calls:[modernReceipt,modernReceipt],confirmed:[modernReceipt],denied:true});
  assert.equal((await stored(modern)).length,0,'a committed shared write permits removing only the old copy');
  await modern.close();
  {
  // Tab B has already read the backup, but A commits before B acquires
  // the per-ID lock. The old cached receipt must not be transferred again.
  const raceId='93f1e99b-1546-4a6f-8870-0011234567c5';
  const seedRace=await open('denied&offline');
  await seedRace.evaluate(async id=>{handoff.record(id);await handoff.flush();},raceId);
  await seedRace.close();
  const stale=await open('denied&later&modern&pauseImport',false);
  await stale.waitForFunction(()=>typeof window.resumeImport==='function');
  const owner=await open('denied&later&modern',false);
  await owner.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await owner.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await owner.evaluate(()=>confirmed),[{slug:'machigai_mikke_easy',options:{id:raceId,mode:'default',startedAt:begin}}]);
  assert.deepEqual(await stored(owner),[]);
  await stale.evaluate(async()=>{window.resumeImport();await handoff.flush();});
  assert.deepEqual(await stale.evaluate(()=>calls),[],'stale tab must not submit the receipt after a different tab commits it');
  await owner.close();
  await stale.close();
  // Each board difficulty owns an independent IndexedDB scope. Match the
  // same race in Hard and Super Hard, not just the default Easy route.
  for(const mode of ['hard','super']){
    const slug='machigai_mikke_'+(mode==='super'?'super_hard':mode);
    const seededMode=await open('denied&offline&'+mode);
    await seededMode.evaluate(async id=>{handoff.record(id);await handoff.flush();},raceId);
    await seededMode.close();
    const staleMode=await open('denied&later&modern&pauseImport&'+mode,false);
    await staleMode.waitForFunction(()=>typeof window.resumeImport==='function');
    const ownerMode=await open('denied&later&modern&'+mode,false);
    await ownerMode.waitForFunction(()=>typeof window.finishSharedSave==='function');
    await ownerMode.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
    assert.deepEqual(await ownerMode.evaluate(()=>confirmed),[{slug,options:{id:raceId,mode:'default',startedAt:begin}}]);
    await staleMode.evaluate(async()=>{window.resumeImport();await handoff.flush();});
    assert.deepEqual(await staleMode.evaluate(()=>calls),[],'stale tab must not repeat '+slug);
    await ownerMode.close();
    await staleMode.close();
  }
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': all three difficulties reject stale handoff snapshots.');
  // A different value under the same key cannot be assumed to be the
  // previously read start. Retain it untouched and let a fresh tab read it.
  const conflictId='93f1e99b-1546-4a6f-8870-0011234567c6';
  const seedConflict=await open('denied&offline');
  await seedConflict.evaluate(async id=>{handoff.record(id);await handoff.flush();},conflictId);
  const conflicted=await open('denied&later&modern&pauseImport',false);
  await conflicted.waitForFunction(()=>typeof window.resumeImport==='function');
  const updated={startedAt:begin+1000,legacyAttempted:false};
  await seedConflict.evaluate(async ({name,id,value})=>{
    const req=indexedDB.open(name);
    const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
    try {
      await new Promise((r,j)=>{
        const tx=db.transaction('receipts','readwrite');
        tx.oncomplete=r;tx.onabort=()=>j(tx.error);
        tx.objectStore('receipts').put(JSON.stringify(value),id);
      });
    } finally {db.close();}
  },{name:dbName,id:conflictId,value:updated});
  await conflicted.evaluate(async()=>{window.resumeImport();await handoff.flush();});
  assert.deepEqual(await conflicted.evaluate(()=>calls),[],'a changed on-disk identity must not use a stale snapshot');
  assert.deepEqual((await stored(seedConflict)).map(JSON.parse),[updated]);
  await conflicted.close();
  await seedConflict.close();
  const fresh=await open('denied&later&modern',false);
  await fresh.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await fresh.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await fresh.evaluate(()=>confirmed),[{slug:'machigai_mikke_easy',options:{id:conflictId,mode:'default',startedAt:begin+1000}}]);
  assert.deepEqual(await stored(fresh),[]);
  await fresh.close();
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': stale-tab commit not reissued; changed receipt kept and handed off by a fresh tab.');
  const unreadId='93f1e99b-1546-4a6f-8870-0011234567c7';
  const seedUnread=await open('denied&offline');
  await seedUnread.evaluate(async id=>{handoff.record(id);await handoff.flush();},unreadId);
  await seedUnread.close();
  const unread=await open('denied&later&modern&blockProbe');
  assert.deepEqual(await unread.evaluate(()=>calls),[],'a read failure is not a proof of absence');
  assert.deepEqual((await stored(unread)).map(JSON.parse),[{startedAt:begin,legacyAttempted:false}]);
  await unread.evaluate(()=>{window.blockProbe=false;window.clock+=61_000;void handoff.flush();});
  await unread.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await unread.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await unread.evaluate(()=>confirmed),[{slug:'machigai_mikke_easy',options:{id:unreadId,mode:'default',startedAt:begin}}]);
  assert.deepEqual(await stored(unread),[]);
  await unread.close();
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': locked point-read failure retains the receipt until the next successful handoff.');
  }
  const flakyId='93f1e99b-1546-4a6f-8870-001123456791';
  const seeded=await open('denied&offline');
  await seeded.evaluate(async id=>{handoff.record(id);await handoff.flush();},flakyId);
  await seeded.close();
  const flaky=await open('denied&later&modern&flaky');
  assert.deepEqual(await flaky.evaluate(()=>({loads,calls})),{loads:1,calls:[]});
  await flaky.waitForFunction(()=>events.timers>0,undefined,{timeout:5000});
  assert.equal((await stored(flaky)).length,1);
  await flaky.evaluate(async()=>{await handoff.flush();});
  assert.equal(await flaky.evaluate(()=>loads),1,'retry backoff stays in effect');
  await flaky.evaluate(()=>{window.clock+=61_000;void handoff.flush();});
  await flaky.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await flaky.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await flaky.evaluate(()=>confirmed),[{slug:'machigai_mikke_easy',options:{id:flakyId,mode:'default',startedAt:begin}}]);
  assert.equal((await stored(flaky)).length,0);
  // The game backup is now empty. The next home must still wake the
  // shared sender using its own pending outbox marker, not a new play.
  await flaky.evaluate(async()=>{
    async function seed(name,store,entry,keyPath){
      const req=indexedDB.open(name,1);
      req.onupgradeneeded=()=>req.result.createObjectStore(store,{keyPath});
      const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
      try{
        const tx=db.transaction(store,'readwrite');
        const done=new Promise((r,j)=>{tx.oncomplete=r;tx.onabort=()=>j(tx.error);});
        tx.objectStore(store).put(entry);await done;
      }finally{db.close();}
    }
    await seed('chameleonjp-lab-play-start-fallback-v1','receipts',{id:'batch-used',used:true},'id');
    await seed('chameleonjp-lab-play-start-batch-v2','buckets',{key:'fixture-pending',total:1,ack:0},'key');
  });
  await flaky.close();
  const markerOnly=await open('denied&later&modern');
  assert.deepEqual(await markerOnly.evaluate(()=>({loads,calls,denied})),{loads:1,calls:[],denied:true});
  const handoffModes=await open('offline&denied');
  await handoffModes.evaluate(async id=>{
    window.other=[makeHandoff('machigai_mikke_hard'),makeHandoff('machigai_mikke_super_hard')];
    for(const h of other) h.record(id);
    await Promise.all(other.map(h=>h.flush()));
  },id);
  await handoffModes.close();
  const hard=await open('later&denied&modern');
  await hard.waitForFunction(()=>loads===1);
  await hard.evaluate(()=>{window.hard=makeHandoff('machigai_mikke_hard');void hard.flush();});
  await hard.waitForFunction(()=>calls.some(x=>x.slug==='machigai_mikke_hard'));
  await hard.evaluate(async()=>{finishSharedSave(true);await hard.flush();});
  await hard.evaluate(()=>{window.superHard=makeHandoff('machigai_mikke_super_hard');void superHard.flush();});
  await hard.waitForFunction(()=>calls.some(x=>x.slug==='machigai_mikke_super_hard'));
  await hard.evaluate(async()=>{finishSharedSave(true);await superHard.flush();});
  assert.deepEqual(await hard.evaluate(()=>confirmed.map(x=>[x.slug,x.options.id,x.options.startedAt])),
    [['machigai_mikke_hard',id,begin],['machigai_mikke_super_hard',id,begin]]);
  await markerOnly.close();
  const stalled=await open('offline');
  const older='93f1e99b-1546-4a6f-8870-001123456792';
  const later='93f1e99b-1546-4a6f-8870-001123456793';
  const prefix='matigaimikke:play-start-handoff:v1:machigai_mikke_easy:';
  await stalled.evaluate(async ({older,later})=>{
   window.deferId=older;
   handoff.record(older);
   window.clock+=1000;
   handoff.record(later);
   window.offline=false;
   await handoff.flush();
  },{older,later});
  const read=await stalled.evaluate(({older,later,prefix})=>({confirmed,old:JSON.parse(localStorage.getItem(prefix+older))?.startedAt,next:localStorage.getItem(prefix+later)}),{older,later,prefix});
  assert.deepEqual(read,{confirmed:[{slug:'machigai_mikke_easy',options:{id:later,mode:'default',startedAt:begin+1000}}],old:begin,next:null});
  await stalled.close();
  const a=await open('offline');
  const tab=await open('offline');
  const held='93f1e99b-1546-4a6f-8870-001123456794';
  await a.evaluate(held=>{
   window.heldId=held;handoff.record(held);
   window.offline=false;void handoff.flush();
  },held);
  await a.waitForFunction(()=>typeof window.finishAck==='function');
  await tab.evaluate(({prefix,held,begin})=>{
   localStorage.setItem(prefix+held,JSON.stringify({startedAt:begin,legacyAttempted:true}));
  },{prefix,held,begin});
  // The other tab's write must be visible to the tab processing the ACK.
  // WebKit may apply a cross-process storage update on a later event-loop turn.
  await a.waitForFunction(({prefix,held,begin})=>{
   const raw=localStorage.getItem(prefix+held);
   return raw===JSON.stringify({startedAt:begin,legacyAttempted:true});
  },{prefix,held,begin},{polling:50,timeout:5000});
  await a.evaluate(async()=>{finishAck(true);await handoff.flush();});
  const changed=await tab.evaluate(({prefix,held})=>JSON.parse(localStorage.getItem(prefix+held)),{prefix,held});
  assert.deepEqual(changed,{startedAt:begin,legacyAttempted:true});
  await a.close();await tab.close();
  {
  const stalled=await open('offline&hard');
  const older='93f1e99b-1546-4a6f-8870-001123456792';
  const later='93f1e99b-1546-4a6f-8870-001123456793';
  const prefix='matigaimikke:play-start-handoff:v1:machigai_mikke_hard:';
  await stalled.evaluate(async ({older,later})=>{
   window.deferId=older;
   handoff.record(older);
   window.clock+=1000;
   handoff.record(later);
   window.offline=false;
   await handoff.flush();
  },{older,later});
  const read=await stalled.evaluate(({older,later,prefix})=>({confirmed,old:JSON.parse(localStorage.getItem(prefix+older))?.startedAt,next:localStorage.getItem(prefix+later)}),{older,later,prefix});
  assert.deepEqual(read,{confirmed:[{slug:'machigai_mikke_hard',options:{id:later,mode:'default',startedAt:begin+1000}}],old:begin,next:null});
  await stalled.close();
  const a=await open('offline&hard');
  const tab=await open('offline&hard');
  const held='93f1e99b-1546-4a6f-8870-001123456794';
  await a.evaluate(held=>{
   window.heldId=held;handoff.record(held);
   window.offline=false;void handoff.flush();
  },held);
  await a.waitForFunction(()=>typeof window.finishAck==='function');
  await tab.evaluate(({prefix,held,begin})=>{
   localStorage.setItem(prefix+held,JSON.stringify({startedAt:begin,legacyAttempted:true}));
  },{prefix,held,begin});
  // The other tab's write must be visible to the tab processing the ACK.
  // WebKit may apply a cross-process storage update on a later event-loop turn.
  await a.waitForFunction(({prefix,held,begin})=>{
   const raw=localStorage.getItem(prefix+held);
   return raw===JSON.stringify({startedAt:begin,legacyAttempted:true});
  },{prefix,held,begin},{polling:50,timeout:5000});
  await a.evaluate(async()=>{finishAck(true);await handoff.flush();});
  const changed=await tab.evaluate(({prefix,held})=>JSON.parse(localStorage.getItem(prefix+held)),{prefix,held});
  assert.deepEqual(changed,{startedAt:begin,legacyAttempted:true});
  await a.close();await tab.close();
  }
  {
  const stalled=await open('offline&super');
  const older='93f1e99b-1546-4a6f-8870-001123456792';
  const later='93f1e99b-1546-4a6f-8870-001123456793';
  const prefix='matigaimikke:play-start-handoff:v1:machigai_mikke_super_hard:';
  await stalled.evaluate(async ({older,later})=>{
   window.deferId=older;
   handoff.record(older);
   window.clock+=1000;
   handoff.record(later);
   window.offline=false;
   await handoff.flush();
  },{older,later});
  const read=await stalled.evaluate(({older,later,prefix})=>({confirmed,old:JSON.parse(localStorage.getItem(prefix+older))?.startedAt,next:localStorage.getItem(prefix+later)}),{older,later,prefix});
  assert.deepEqual(read,{confirmed:[{slug:'machigai_mikke_super_hard',options:{id:later,mode:'default',startedAt:begin+1000}}],old:begin,next:null});
  await stalled.close();
  const a=await open('offline&super');
  const tab=await open('offline&super');
  const held='93f1e99b-1546-4a6f-8870-001123456794';
  await a.evaluate(held=>{
   window.heldId=held;handoff.record(held);
   window.offline=false;void handoff.flush();
  },held);
  await a.waitForFunction(()=>typeof window.finishAck==='function');
  await tab.evaluate(({prefix,held,begin})=>{
   localStorage.setItem(prefix+held,JSON.stringify({startedAt:begin,legacyAttempted:true}));
  },{prefix,held,begin});
  // The other tab's write must be visible to the tab processing the ACK.
  // WebKit may apply a cross-process storage update on a later event-loop turn.
  await a.waitForFunction(({prefix,held,begin})=>{
   const raw=localStorage.getItem(prefix+held);
   return raw===JSON.stringify({startedAt:begin,legacyAttempted:true});
  },{prefix,held,begin},{polling:50,timeout:5000});
  await a.evaluate(async()=>{finishAck(true);await handoff.flush();});
  const changed=await tab.evaluate(({prefix,held})=>JSON.parse(localStorage.getItem(prefix+held)),{prefix,held});
  assert.deepEqual(changed,{startedAt:begin,legacyAttempted:true});
  await a.close();await tab.close();
  }
  // Even a shared receipt UUID must stay scoped to its original difficulty.
  const coldId='93f1e99b-1546-4a6f-8870-0011234567cd';
  const scopes=[['','machigai_mikke_easy'],['hard','machigai_mikke_hard'],['super','machigai_mikke_super_hard']];
  for(const [i,[query]] of scopes.entries()){
    const seed=await open('denied&offline&'+query);
    await seed.evaluate(async ({coldId,i})=>{window.clock-=i*1000;handoff.record(coldId);await handoff.flush();},{coldId,i});
    await seed.close();
  }
  const recovering=[];
  for(const [query] of scopes){
    const cold=await open('denied&later&modern&blockFactory&'+query);
    assert.deepEqual(await cold.evaluate(()=>({loads,calls,delay:window.retryDelay??null})),{loads:0,calls:[],delay:15000},
      'cold boot cannot treat an inaccessible difficulty-specific backup as empty');
    await cold.evaluate(async()=>{
      const armed=events.timers;
      window.clock+=14999;
      window.dispatchEvent(new Event('pageshow'));
      await handoff.flush();
      if(events.timers!==armed)throw Error('lifecycle events must not move the initial retry');
    });
    recovering.push(cold);
  }
  for(const i of [1,2,0]){
    const cold=recovering[i];
    await cold.evaluate(()=>{window.blockFactory=false;window.clock++;void window.retry();});
    await cold.waitForFunction(()=>typeof window.finishSharedSave==='function');
    await cold.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
    assert.deepEqual(await cold.evaluate(()=>confirmed),[{slug:scopes[i][1],options:{id:coldId,mode:'default',startedAt:begin-i*1000}}]);
    await cold.close();
    recovering[i]=null;
    for(let j=recovering.length-1;j>=0;j--){if(!recovering[j])continue;assert.deepEqual(await recovering[j].evaluate(()=>calls),[]);}
  }
  const easyId='93f1e99b-1546-4a6f-8870-0011234567ce';
  const hardId='93f1e99b-1546-4a6f-8870-0011234567cf';
  for(const [query,chosen] of [['',easyId],['hard',hardId]]){
    const seed=await open('denied&offline&'+query);
    await seed.evaluate(async id=>{handoff.record(id);await handoff.flush();},chosen);
    await seed.close();
  }
  const mixed=await open('denied&later&modern&blockEasyScan');
  assert.deepEqual(await mixed.evaluate(()=>({loads,calls,delay:window.retryDelay})),{loads:0,calls:[],delay:15000});
  await mixed.evaluate(()=>{window.hard=makeHandoff('machigai_mikke_hard');});
  await mixed.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await mixed.evaluate(async()=>{window.finishSharedSave(true);await window.hard.flush();});
  const hardReceipt={slug:'machigai_mikke_hard',options:{id:hardId,mode:'default',startedAt:begin}};
  assert.deepEqual(await mixed.evaluate(()=>confirmed),[hardReceipt],'a failed easy scan cannot pause hard on the same page');
  await mixed.evaluate(()=>{window.finishSharedSave=null;window.blockEasyScan=false;window.clock+=15000;void window.retry();});
  await mixed.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await mixed.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await mixed.evaluate(()=>confirmed),[hardReceipt,{slug:'machigai_mikke_easy',options:{id:easyId,mode:'default',startedAt:begin}}]);
  await mixed.close();
  console.log('PASS: independent difficulty recovery on one page, not only across tabs');

  for(const [query,suffix] of [['','easy'],['hard','hard'],['super','super_hard']]){
   const slug='machigai_mikke_'+suffix;
   const name='chameleonjp-lab:pre-client-start-backup:v1:matigaimikke:'+slug;
   for(const side of ['local','backup']){
    const id=side==='local'?'b5ad8f8b-29ed-4a97-958d-78bd3be42f6d':'e70d4afe-0d4a-43a3-a0a7-a830e879f89d';
    const key='matigaimikke:play-start-handoff:v1:'+slug+':'+id;
    const tab=await open('offline&denied&blockFactory&'+query);
    await tab.evaluate(async id=>{handoff.record(id);await handoff.flush();},id);
    await tab.waitForFunction(()=>storageRetryCallbacks.length===1,null,{timeout:5000});
    await tab.evaluate(side=>{
      if(side==='local')window.denied=false;
      else window.blockFactory=false;
      window.clock+=30000;
      storageRetryCallbacks.shift().fn();
    },side);
    const read=async ({id,key,name,side})=>{
     if(side==='local')return JSON.parse(localStorage.getItem(key));
     const req=indexedDB.open(name);
     const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
     try {
      if(!db.objectStoreNames.contains('receipts'))return null;
      const request=db.transaction('receipts').objectStore('receipts').get(id);
      const raw=await new Promise((r,j)=>{request.onsuccess=()=>r(request.result);request.onerror=()=>j(request.error);});
      return typeof raw==='string'?JSON.parse(raw):null;
     } finally{db.close();}
    };
    const args={id,key,name,side};
    if(side==='backup')await tab.waitForFunction(read,args,{polling:50,timeout:5000});
    assert.equal(await tab.evaluate(()=>loads),0);
    await tab.close();
    const reopened=await open('offline&'+query);
    assert.deepEqual(await reopened.evaluate(read,args),{startedAt:begin,legacyAttempted:false},slug+' '+side);
    assert.equal(await reopened.evaluate(()=>loads),0);
    await reopened.close();
   }
  }

  const pair=await open('denied&offline&blockFactory');
  const pairId='af61c356-92f0-4420-b7bd-061bd17540fe';
  const independent=await pair.evaluate(async ({id,begin})=>{
   const easy=makeHandoff('machigai_mikke_easy');
   const hard=makeHandoff('machigai_mikke_hard');
   const key=mode=>'matigaimikke:play-start-handoff:v1:machigai_mikke_'+mode+':'+id;
   easy.record(id);hard.record(id);
   await Promise.all([easy.flush(),hard.flush()]);
   for(let spin=0;spin<12;spin++)await Promise.resolve();
   window.denied=false;window.clock+=30000;
   const prior=JSON.stringify({startedAt:begin-1000,legacyAttempted:true});
   localStorage.setItem(key('easy'),prior);
   for(const timer of storageRetryCallbacks.splice(0))timer.fn();
   return {easy:localStorage.getItem(key('easy')),hard:JSON.parse(localStorage.getItem(key('hard'))),prior,loads};
  },{id:pairId,begin});
  assert.equal(independent.easy,independent.prior);
  assert.deepEqual(independent.hard,{startedAt:begin,legacyAttempted:false});
  assert.equal(independent.loads,0);
  await pair.close();
  assert.deepEqual(unexpected,[]);
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': original play receipt survives offline/denied tab close, sends once after durable handoff is possible, no external traffic.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
