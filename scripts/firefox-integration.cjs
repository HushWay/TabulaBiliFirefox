// Controlled HTTPS fixture: synthetic cookies, isolated Firefox profile, real extension.
const {Builder,By,until}=require('selenium-webdriver');
const firefox=require('selenium-webdriver/firefox');
const https=require('node:https');
const net=require('node:net');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');

(async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tabulabili-firefox-'));
  fs.writeFileSync(path.join(temp,'openssl.cnf'),'[req]\ndistinguished_name = dn\n[dn]\n');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',path.join(temp,'key.pem'),'-out',path.join(temp,'cert.pem'),'-days','2','-subj','/CN=www.bilibili.com','-config',path.join(temp,'openssl.cnf'),'-addext','subjectAltName=DNS:www.bilibili.com,DNS:api.bilibili.com'],{stdio:'ignore'});
  const requests=[];let spiFailure=false;let pageLoads=0;
  const fixture=https.createServer({key:fs.readFileSync(path.join(temp,'key.pem')),cert:fs.readFileSync(path.join(temp,'cert.pem'))},(req,res)=>{
    if(req.url.startsWith('/x/')){
      requests.push({url:req.url,cookie:req.headers.cookie??''});
      res.setHeader('Access-Control-Allow-Origin','https://www.bilibili.com');
      res.setHeader('Access-Control-Allow-Credentials','true');
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify(req.url.includes('/finger/spi')?(spiFailure?{code:-1}:{code:0,data:{b_3:'VIRTUAL3',b_4:'VIRTUAL4'}}):{code:0}));
      return;
    }
    pageLoads++;
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.end(`<!doctype html><html><body><button class="roll-btn" onclick="feed()">换一换</button><script>
      window.rolls=0;window.feed=async()=>{window.rolls++;await fetch('https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?t='+Date.now(),{credentials:'include'});};
      </script></body></html>`);
  });
  await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
  const sockets=new Set();
  const proxy=net.createServer(socket=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));
    socket.once('data',()=>{
      const target=net.connect(fixture.address().port,'127.0.0.1',()=>{
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        socket.pipe(target);target.pipe(socket);
      });
      sockets.add(target);target.on('error',()=>socket.destroy());socket.on('error',()=>target.destroy());
    });
  });
  await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
  let d;
  const results=[];
  try{
    const binary=process.env.FIREFOX_BINARY??path.join(os.homedir(),'scoop/apps/firefox-developer/current/firefox.exe');
    const uuid='a7777777-1111-4222-8333-123456789abc';
    const opts=new firefox.Options().setBinary(binary).addArguments('-headless')
      .setPreference('extensions.webextensions.uuids',JSON.stringify({'tabulabili-plus-firefox@hushway.github.io':uuid}))
      .setAcceptInsecureCerts(true).setPreference('network.proxy.type',1)
      .setPreference('network.proxy.ssl','127.0.0.1').setPreference('network.proxy.ssl_port',proxy.address().port)
      .setPreference('network.proxy.no_proxies_on','localhost, 127.0.0.1')
      .setPreference('extensions.webextensions.backgroundIdleTimeout',300000);
    d=await new Builder().forBrowser('firefox').setFirefoxOptions(opts)
      .setFirefoxService(new firefox.ServiceBuilder().addArguments('--allow-system-access')).build();
    const version=(await d.getCapabilities()).get('browserVersion');
    const addonDir=path.join(temp,'addon.xpi');
    fs.copyFileSync('web-ext-artifacts/tabulabili-plus_-1.2.0.zip',addonDir);
    await d.setContext('chrome');
    await d.executeAsyncScript(`const done=arguments[arguments.length-1];const {AddonManager}=ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');const f=Cc['@mozilla.org/file/local;1'].createInstance(Ci.nsIFile);f.initWithPath(arguments[0]);AddonManager.installTemporaryAddon(f).then(a=>done(a.id),e=>done(String(e)));`,addonDir);
    await d.setContext('content');
    await d.setContext('chrome');
    console.log('Installed extension',await d.executeScript(`const {ExtensionParent}=ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs'); const e=ExtensionParent.GlobalManager.extensionMap.get('tabulabili-plus-firefox@hushway.github.io');return {base:e.baseURI.spec,errors:e.errors};`));
    await d.setContext('content');
    const popup=`moz-extension://${uuid}/popup.html`;
    const select=async mode=>{await d.get(popup);await d.wait(until.elementLocated(By.css('input:checked')),5000);await d.executeScript('document.querySelector(arguments[0]).click()',`input[value="${mode}"]`);await d.wait(async()=>await d.executeScript('return browser.storage.local.get("bili_mode").then(s=>s.bili_mode)')===mode,5000);};
    await d.get(popup);await d.wait(until.elementLocated(By.css('input:checked')),5000);
    assert.equal(await d.executeScript('return document.querySelector("input:checked").value'),'explore');results.push('new install defaults to explore');
    await d.get('https://www.bilibili.com/');
    for(const [name,value] of [['SESSDATA','SYNTHETIC_SESSION'],['buvid3','REAL3'],['buvid4','REAL4']])await d.manage().addCookie({name,value,domain:'.bilibili.com',path:'/',secure:true,sameSite:'None'});
    for(const [mode,expected] of [['explore','buvid3=REAL3; buvid4=REAL4'],['pure',''],['native','SESSDATA=SYNTHETIC_SESSION; buvid3=REAL3; buvid4=REAL4']]){
      await select(mode);await d.get('https://www.bilibili.com/');
      if(mode==='pure'){
        await d.wait(async()=>requests.some(x=>x.url.includes('/rcmd')&&x.cookie===''),5000).catch(async error=>{
          await d.setContext('chrome');
          console.error('Firefox errors',await d.executeScript(`return Services.console.getMessageArray().map(x=>x.message).filter(x=>/Tabula|content.js|core.js|SyntaxError/.test(x));`));
          await d.setContext('content');
          throw error;
        });
      }
      const start=requests.length;await d.executeAsyncScript('window.feed().then(arguments[0])');
      assert.equal(requests.slice(start).find(x=>x.url.includes('/rcmd')).cookie,expected);results.push(`${mode}: actual wire cookie correct`);
    }
    await select('mixed');await d.get('https://www.bilibili.com/');
    let start=requests.length;await d.executeAsyncScript('window.feed().then(()=>window.feed()).then(arguments[0])');
    let feed=requests.slice(start).filter(x=>x.url.includes('/rcmd'));
    assert.equal(feed[0].cookie,'buvid3=REAL3; buvid4=REAL4');assert.match(feed[1].cookie,/SESSDATA=SYNTHETIC_SESSION/);results.push('mixed alternates on wire');
    const first=await d.getWindowHandle();await d.switchTo().newWindow('tab');await d.get('https://www.bilibili.com/');
    start=requests.length;await d.executeAsyncScript('window.feed().then(arguments[0])');assert.equal(requests.slice(start).find(x=>x.url.includes('/rcmd')).cookie,'buvid3=REAL3; buvid4=REAL4');
    await d.navigate().refresh();start=requests.length;await d.executeAsyncScript('window.feed().then(arguments[0])');assert.equal(requests.slice(start).find(x=>x.url.includes('/rcmd')).cookie,'buvid3=REAL3; buvid4=REAL4');results.push('mixed tabs independent and reload resets');
    await d.close();await d.switchTo().window(first);
    await d.setContext('chrome');
    console.log('Background lifecycle',await d.executeAsyncScript(`const done=arguments[0];const {ExtensionParent}=ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs');const e=ExtensionParent.GlobalManager.extensionMap.get('tabulabili-plus-firefox@hushway.github.io'); if(typeof e.terminateBackground==='function'){e.terminateBackground().then(()=>done(e.backgroundState),err=>done(String(err)));}else done({state:e.backgroundState,terminate:typeof e.terminateBackground});`));
    await d.setContext('content');
    start=requests.length;await d.executeAsyncScript('window.feed().then(()=>window.feed()).then(arguments[0])');
    feed=requests.slice(start).filter(x=>x.url.includes('/rcmd'));
    assert.equal(feed[0].cookie,'buvid3=REAL3; buvid4=REAL4');assert.match(feed[1].cookie,/SESSDATA/);
    results.push('stopped event page wakes, reinitializes and alternates again');
    await select('explore');await d.get(popup);await d.wait(until.elementLocated(By.id('resetFingerprintBtn')),5000);
    await d.findElement(By.id('resetFingerprintBtn')).click();await d.wait(async()=>(await d.findElement(By.id('statusText')).getText()).includes('设备指纹已刷新'),8000);
    assert.equal(requests.find(x=>x.url.includes('/finger/spi')).cookie,'');
    await d.get('https://www.bilibili.com/');start=requests.length;await d.executeAsyncScript('window.feed().then(arguments[0])');
    assert.equal(requests.slice(start).find(x=>x.url.includes('/rcmd')).cookie,'buvid3=VIRTUAL3; buvid4=VIRTUAL4');
    assert.equal((await d.manage().getCookie('buvid3')).value,'REAL3');results.push('SPI anonymous, virtual fingerprint used, real cookie preserved');
    const homeHandle=await d.getWindowHandle();
    const homeTab=await d.switchTo().newWindow('tab').then(()=>d.getWindowHandle());await d.get(popup);
    const activeHome=()=>d.executeScript('return browser.tabs.query({}).then(t=>browser.tabs.update(t.find(x=>x.url==="https://www.bilibili.com/").id,{active:true}))');
    await activeHome();await d.executeScript('document.querySelector("input[value=mixed]").click()');
    await d.wait(async()=>(await d.executeScript('return document.getElementById("statusText").textContent')).includes('已切换'),5000);
    await d.switchTo().window(homeHandle);assert.equal(await d.executeScript('return window.rolls'),2);results.push('homepage mode switch triggers actual roll button');
    await d.executeScript('document.querySelector(".roll-btn").remove()');
    const previousLoads=pageLoads;await d.switchTo().window(homeTab);await activeHome();
    await d.executeScript('document.querySelector("input[value=explore]").click()');
    await d.wait(()=>pageLoads>previousLoads,5000);results.push('missing roll button reloads homepage');
    await d.close();await d.switchTo().window(homeHandle);
    await d.get('https://www.bilibili.com/video/BVtest/');start=requests.length;await d.executeAsyncScript('window.feed().then(arguments[0])');
    assert.match(requests.slice(start).find(x=>x.url.includes('/rcmd')).cookie,/SESSDATA/);results.push('video-page feed request passes through');
    // Run the real popup against a different active video tab.
    const video=await d.getWindowHandle();await d.switchTo().newWindow('tab');await d.get(popup);
    await d.executeScript('return browser.tabs.query({}).then(t=>browser.tabs.update(t.find(x=>x.url.includes("/video/")).id,{active:true}))');
    await d.executeScript('document.querySelector("input[value=pure]").click()');
    await d.wait(async()=>(await d.executeScript('return document.getElementById("statusText").textContent')).includes('已切换'),5000);
    await d.switchTo().window(video);assert.equal(await d.executeScript('return window.rolls'),1);results.push('switching mode leaves video tab loaded');
    await d.get(popup);spiFailure=true;await d.executeScript('return browser.storage.local.set({bili_mode:"explore"})');await d.navigate().refresh();
    await d.findElement(By.id('resetFingerprintBtn')).click();await d.wait(async()=>(await d.findElement(By.id('statusText')).getText()).includes('首页重试'),8000);results.push('SPI failure displayed off-home');
    await d.setContext('chrome');
    await d.executeScript(`Services.prefs.setIntPref('network.proxy.type',0);`);
    await d.setContext('content');
    const live=await d.executeAsyncScript(`const done=arguments[arguments.length-1];Promise.all(['https://api.bilibili.com/x/frontend/finger/spi','https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?ps=1&fresh_type=3'].map(async url=>{try{const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(15000)});const p=await r.json();return {url,status:r.status,code:p.code,hasFingerprint:!!p.data?.b_3,hasFeed:!!p.data?.item};}catch(e){return {url,error:e.message}}})).then(done);`);
    const report={browser:`Firefox ${version}`,fixture:'HTTPS proxy, synthetic cookies, isolated profile',passed:results,live};
    fs.mkdirSync('web-ext-artifacts',{recursive:true});fs.writeFileSync('web-ext-artifacts/firefox-results.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
  }catch(error){
    if(d)console.error('Browser state:',await d.executeScript('return {url:location.href,text:document.body.innerText,rolls:window.rolls}').catch(()=>null),'Requests:',requests);
    throw error;
  }finally{
    if(d)await d.quit();for(const s of sockets)s.destroy();proxy.close();fixture.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});


