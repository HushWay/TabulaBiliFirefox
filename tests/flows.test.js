const test = require('node:test');
const assert = require('node:assert/strict');
const {harness,settle} = require('./helpers/browser.cjs');
const url='https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd';
const headers=[{name:'Cookie',value:'SESSDATA=TEST_SESSION; buvid3=REAL3; buvid4=REAL4'}];
const request=(h,extra={})=>h.events.headers[0]({url,tabId:1,originUrl:'https://www.bilibili.com/',requestHeaders:headers,...extra});

test('new and upgrading users see the persisted mode in the popup',async t=>{
  for(const [stored,mode] of [[{},'explore'],[{isTabulaBiliEnabled:true},'pure'],[{isTabulaBiliEnabled:false},'native'],[{bili_mode:'mixed',isTabulaBiliEnabled:true},'mixed']]) {
    const h=harness(stored); t.after(()=>h.close()); h.background();
    const w=h.page('popup'); await settle();
    assert.equal(w.document.querySelector('input:checked').value,mode);
    assert.equal(h.store.bili_mode,mode);
  }
});

test('choosing every mode in the popup controls the subsequent feed request',async t=>{
  const h=harness({bili_mode:'native'});t.after(()=>h.close());h.background();
  const w=h.page('popup');await settle();
  for(const [mode,cookie] of [['pure',null],['explore','buvid3=REAL3; buvid4=REAL4'],['mixed','buvid3=REAL3; buvid4=REAL4'],['native',undefined]]) {
    w.document.querySelector(`input[value="${mode}"]`).click();await settle();
    const decision=await request(h);
    assert.equal(decision.requestHeaders?.find(x=>x.name==='Cookie')?.value,cookie===null?undefined:cookie);
    if(mode==='native')assert.equal(decision.requestHeaders,undefined);
    assert.equal(h.store.bili_mode,mode);
  }
});

test('a saved mode survives a tab query failure without UI rollback',async t=>{
  const h=harness({bili_mode:'explore'});t.after(()=>h.close());
  h.browser.tabs.query=async()=>{throw Error('Tab disappeared');};
  const w=h.page('popup');await settle();
  w.document.querySelector('input[value="pure"]').click();await settle();
  assert.equal(h.store.bili_mode,'pure');
  assert.equal(w.document.querySelector('input:checked').value,'pure');
  assert.match(w.document.getElementById('statusText').textContent,/已切换/);
});

test('a mode selected while cold-start storage is pending wins over legacy migration',async()=>{
  let release; let first=true;
  const h=harness({isTabulaBiliEnabled:true},{readGate:()=>{
    if(!first)return; first=false; return new Promise(r=>{release=r;});
  }});
  h.background();
  await h.browser.storage.local.set({bili_mode:'native'});
  release();await settle();
  assert.equal(h.store.bili_mode,'native');
  assert.equal((await request(h)).requestHeaders,undefined);
});

test('storage failure retains the selected mode and permits retry',async t=>{
  let fail=true;
  const h=harness({bili_mode:'explore'},{failSet:()=>fail});t.after(()=>h.close());
  const w=h.page('popup');await settle();
  w.document.querySelector('input[value="pure"]').click();await settle();
  assert.equal(h.store.bili_mode,'explore');
  assert.equal(w.document.querySelector('input:checked').value,'explore');
  assert.match(w.document.getElementById('statusText').textContent,/失败/);
  fail=false;w.document.querySelector('input[value="pure"]').click();await settle();
  assert.equal(h.store.bili_mode,'pure');
});

test('video-page requests to the same feed endpoint pass through unchanged',async()=>{
  const h=harness({bili_mode:'pure'});h.background();await settle();
  assert.equal((await request(h,{originUrl:'https://www.bilibili.com/video/BVtest/'})).requestHeaders,undefined);
});

test('switching away from pure mode cancels delayed first-screen replacement',async t=>{
  const h=harness({bili_mode:'pure'});t.after(()=>h.close());
  const w=h.page('content');await settle();
  await h.browser.storage.local.set({bili_mode:'native'});
  let clicks=0;const b=w.document.createElement('button');b.className='roll-btn';b.onclick=()=>clicks++;
  w.document.body.append(b);await settle();
  assert.equal(clicks,0);
});

test('legacy migration to pure mode preserves pending first-screen replacement',async t=>{
  const h=harness({isTabulaBiliEnabled:true});t.after(()=>h.close());const w=h.page('content');await settle();
  await h.browser.storage.local.set({bili_mode:'pure'});
  let clicks=0;const b=w.document.createElement('button');b.className='roll-btn';b.onclick=()=>clicks++;
  w.document.body.append(b);await settle();assert.equal(clicks,1);
});

test('pure first-screen replacement clicks once, respects scrolling and expires after eight seconds',async t=>{
  for(const [scroll,expire,expected] of [[0,false,1],[150,false,0],[0,true,0]]) {
    const h=harness({bili_mode:'pure'});t.after(()=>h.close());const w=h.page('content');await settle();
    w.scrollY=scroll;
    if(expire)h.timers.find(x=>x.ms===8000).fn();
    let clicks=0;const b=w.document.createElement('button');b.className='roll-btn';b.onclick=()=>clicks++;
    w.document.body.append(b);await settle();w.document.body.append(w.document.createElement('div'));await settle();
    assert.equal(clicks,expected);
  }
});

test('explore, mixed and native preserve the initial screen',async t=>{
  for(const mode of ['explore','mixed','native']) {
    const h=harness({bili_mode:mode});t.after(()=>h.close());const w=h.page('content');await settle();
    let clicks=0;const b=w.document.createElement('button');b.className='roll-btn';b.onclick=()=>clicks++;
    w.document.body.append(b);await settle();assert.equal(clicks,0);
  }
});

test('mixed requests alternate per tab and reset after mode changes and tab removal',async()=>{
  const h=harness({bili_mode:'mixed'});h.background();await settle();
  assert.ok((await request(h)).requestHeaders);
  assert.equal((await request(h)).requestHeaders,undefined);
  assert.ok((await request(h,{tabId:2})).requestHeaders);
  h.emit('removed',2);assert.ok((await request(h,{tabId:2})).requestHeaders);
  await h.browser.storage.local.set({bili_mode:'native'});
  await h.browser.storage.local.set({bili_mode:'mixed'});
  assert.ok((await request(h)).requestHeaders);
  assert.equal((await request(h,{url:'https://api.bilibili.com/x/web-interface/nav'})).requestHeaders,undefined);
});

test('mode switches refresh only the homepage and gracefully handle a missing content script',async t=>{
  for(const [url,sendError,count] of [['https://www.bilibili.com/',false,1],['https://www.bilibili.com/',true,1],['https://www.bilibili.com/video/BVtest/',false,0],['https://example.org/',false,0]]) {
    const h=harness({bili_mode:'explore'},{activeTab:{id:9,url},sendError});t.after(()=>h.close());
    const w=h.page('popup');await settle();w.document.querySelector('input[value="mixed"]').click();await settle();
    assert.equal(h.messages.length,count);assert.equal(h.store.bili_mode,'mixed');
    assert.match(w.document.getElementById('statusText').textContent,/已切换/);
  }
});

test('SPI cannot inject extra account cookies through a malformed fingerprint',async()=>{
  const h=harness({bili_mode:'explore'},{fetch:async()=>({ok:true,json:async()=>({code:0,data:{b_3:'bad; SESSDATA=INJECTED',b_4:'B4'}})})});
  h.background();await settle();const response=await h.browser.runtime.sendMessage({type:'TABULABILI_RESET_FINGERPRINT'});
  assert.equal(response.ok,false);
  assert.equal(h.store.bili_virtual_fingerprint,undefined);
});

test('fingerprint refresh works off-home and applies only to generalized mixed requests',async t=>{
  const h=harness({bili_mode:'mixed'},{activeTab:{id:3,url:'https://example.org/'},fetch:async()=>({ok:true,json:async()=>({code:0,data:{b_3:'NEW3',b_4:'NEW4=='}})})});
  t.after(()=>h.close());h.background();const w=h.page('popup');await settle();
  w.document.getElementById('resetFingerprintBtn').click();await settle();
  assert.equal(h.messages.length,0);assert.match(w.document.getElementById('statusText').textContent,/设备指纹已刷新/);
  assert.equal((await request(h)).requestHeaders.find(x=>x.name==='Cookie').value,'buvid3=NEW3; buvid4=NEW4==');
  assert.equal((await request(h)).requestHeaders,undefined);
  h.timers.find(x=>x.ms===1000).fn();assert.equal(w.document.getElementById('resetFingerprintBtn').disabled,false);
});

test('SPI HTTP, payload, timeout and storage failures signal a recoverable failure',async()=>{
  for(const options of [
    {fetch:async()=>({ok:false,status:503})},
    {fetch:async()=>({ok:true,json:async()=>({code:0,data:{}})})},
    {fetch:async(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Timed out')))),setTimeout:fn=>setTimeout(fn,0)},
    {fetch:async()=>({ok:true,json:async()=>({code:0,data:{b_3:'NEW'}})}),failSet:()=>true}
  ]) {
    const h=harness({bili_mode:'explore',bili_virtual_fingerprint:'buvid3=OLD'},options);h.background();await settle();
    const result=await h.browser.runtime.sendMessage({type:'TABULABILI_RESET_FINGERPRINT'});
    assert.equal(result.ok,false);assert.equal(result.fallbackCookieClear,true);
    assert.equal(h.store.bili_virtual_fingerprint,undefined);
  }
});

test('SPI fallback clears only homepage device cookies; off-home popup offers retry',async t=>{
  for(const home of [true,false]) {
    const h=harness({bili_mode:'explore'},{activeTab:{id:1,url:home?'https://www.bilibili.com/':'https://example.org/'},response:()=>({ok:false,fallbackCookieClear:true})});
    t.after(()=>h.close());const w=h.page('popup');await settle();w.document.getElementById('resetFingerprintBtn').click();await settle();
    assert.equal(h.messages.length,home?1:0);
    if(home)assert.equal(h.messages[0].type,'TABULABILI_CLEAR_DOCUMENT_FINGERPRINT');
    else assert.match(w.document.getElementById('statusText').textContent,/首页重试/);
  }
  const h=harness({bili_mode:'explore'});t.after(()=>h.close());const w=h.page('content');await settle();
  w.document.cookie='SESSDATA=KEEP; path=/';w.document.cookie='buvid3=OLD; domain=.bilibili.com; path=/';
  await h.browser.runtime.sendMessage({type:'TABULABILI_CLEAR_DOCUMENT_FINGERPRINT'});
  assert.equal(w.document.cookie,'SESSDATA=KEEP');assert.ok(h.timers.some(x=>x.ms===50));
});

test('legacy pure policy still strips cookies if migration persistence fails',async()=>{
  const h=harness({isTabulaBiliEnabled:true},{failSet:()=>true});h.background();await settle();
  const decision=await request(h);
  assert.ok(decision.requestHeaders);
  assert.equal(decision.requestHeaders.some(x=>x.name.toLowerCase()==='cookie'),false);
});

test('fingerprint refresh preserves other tabs mixed alternation on success and failure',async()=>{
  for(const success of [true,false]){
    const h=harness({bili_mode:'mixed'},{fetch:async()=>({ok:success,status:503,json:async()=>({code:0,data:{b_3:'NEW'}})})});
    h.background();await settle();await request(h,{tabId:2});
    await h.browser.runtime.sendMessage({type:'TABULABILI_RESET_FINGERPRINT'});
    assert.equal((await request(h,{tabId:2})).requestHeaders,undefined);
  }
});

test('failed fingerprint deletion uses persistent empty value before allowing homepage fallback',async()=>{
  const h=harness({bili_mode:'explore',bili_virtual_fingerprint:'buvid3=OLD'},{failRemove:true});
  h.background();await settle();
  const result=await h.browser.runtime.sendMessage({type:'TABULABILI_RESET_FINGERPRINT'});
  assert.equal(result.fallbackCookieClear,true);
  assert.equal(h.store.bili_virtual_fingerprint,'');
  assert.equal((await request(h)).requestHeaders.find(x=>x.name==='Cookie').value,'buvid3=REAL3; buvid4=REAL4');
});

test('total fingerprint storage failure reports failure without pretending fallback succeeded',async()=>{
  const h=harness({bili_mode:'explore',bili_virtual_fingerprint:'buvid3=OLD'},{failRemove:true,failSet:()=>true});
  h.background();await settle();
  const result=await h.browser.runtime.sendMessage({type:'TABULABILI_RESET_FINGERPRINT'});
  assert.equal(result.ok,false);assert.equal(result.fallbackCookieClear,false);
  assert.equal(h.store.bili_virtual_fingerprint,'buvid3=OLD');
});
