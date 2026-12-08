const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const source = name => fs.readFileSync(path.join(root, name), 'utf8');
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };

function harness(initial = {}, options = {}) {
  const store = { ...initial };
  const events = {};
  const event = name => ({ addListener(fn) { (events[name] ??= []).push(fn); } });
  const emit = (name, ...args) => (events[name] ?? []).map(fn => fn(...args));
  const messages = [];
  const browser = {
    storage: { local: {
      async get(keys) {
        const snapshot = { ...store };
        if (options.readGate) await options.readGate();
        return Object.fromEntries(keys.filter(k => k in snapshot).map(k => [k, snapshot[k]]));
      },
      async set(values) {
        if (options.failSet?.(values)) throw new Error('Storage unavailable');
        const changes = {};
        for (const [k,v] of Object.entries(values)) {
          changes[k] = { oldValue: store[k], newValue: v }; store[k] = v;
        }
        emit('storage', changes, 'local');
      },
      async remove(key) {
        if (options.failRemove) throw new Error('Remove unavailable');
        const oldValue = store[key]; delete store[key];
        emit('storage', { [key]: {oldValue} }, 'local');
      }
    }, onChanged: event('storage') },
    runtime: {
      getManifest: () => ({version:'1.2.0'}), onMessage:event('message'),
      onInstalled:event('installed'), onStartup:event('startup'),
      async sendMessage(msg) {
        if (options.response) return options.response(msg);
        return Promise.all(emit('message',msg)).then(r => r.find(x => x !== undefined));
      }
    },
    tabs: {
      onUpdated:event('updated'), onRemoved:event('removed'),
      async query() { return [options.activeTab ?? {id:1,url:'https://www.bilibili.com/'}]; },
      async sendMessage(id,msg) {
        messages.push({id,...msg});
        if (options.sendError) throw new Error('No receiver');
        return options.pageResponse ?? {ok:true};
      }
    },
    webRequest: {onBeforeSendHeaders:event('headers')}
  };
  let dom;
  const timers = [];
  function page(kind, url = 'https://www.bilibili.com/') {
    dom = new JSDOM(kind === 'popup' ? source('popup.html') : '<!doctype html><body></body>',
      {url,runScripts:'outside-only',pretendToBeVisual:true});
    const win = dom.window;
    win.browser=browser;
    win.console={log(){},warn(){},error(){}};
    win.setTimeout=(fn,ms) => { const timer={fn,ms}; timers.push(timer); return timer; };
    win.clearTimeout=id => { const i=timers.indexOf(id); if(i>=0)timers.splice(i,1); };
    win.scrollTo=()=>{};
    win.eval(source('core.js'));
    win.eval(source(`${kind}.js`));
    return win;
  }
  function background() {
    const ctx=vm.createContext({browser,URL,AbortController,console:{warn(){},error(){}},
      setTimeout:options.setTimeout ?? setTimeout,clearTimeout,
      fetch:options.fetch ?? (async()=>{throw Error('Offline');})});
    vm.runInContext(source('core.js'),ctx); vm.runInContext(source('background.js'),ctx);
  }
  return {store,browser,events,emit,messages,page,background,timers,settle,close(){dom?.window.close();}};
}
module.exports={harness,settle};
