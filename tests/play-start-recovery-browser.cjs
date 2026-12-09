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
   window.calls=[];window.confirmed=[];window.loads=0;window.events={timers:0};
   window.makeHandoff=(slug)=>createFixture({
    get localStorage(){if(window.denied)throw new DOMException('fixture denies storage','SecurityError');return window.localStorage;},
    indexedDB,crypto,navigator:{locks:window.navigator.locks,get onLine(){return !window.offline;}},document,
    addEventListener:window.addEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window),
    clearTimeout(){},setTimeout(){window.events.timers++;return 1;},
   },slug,{enabled:true,now:()=>window.clock,
      load:async()=>{
       window.loads++;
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
         const committed=await new Promise(resolve=>window.finishSharedSave=resolve);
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
  assert.deepEqual(unexpected,[]);
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': original play receipt survives offline/denied tab close, sends once after durable handoff is possible, no external traffic.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
