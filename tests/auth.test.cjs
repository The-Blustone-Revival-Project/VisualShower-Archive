// SPDX-License-Identifier: GPL-3.0-only
// Exercise the browser controller against an in-memory identity and Blob service.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = readFileSync(path.join(__dirname,'../web/auth.js'),'utf8')
  .replace(/^import .*$/m, '');
const file = {path:'archive/demo/1.0-10/demo.apk',size:123};
const config = {container:'https://example.blob.core.windows.net/archive',tenantId:'tenant',clientId:'app'};
const tick = () => new Promise(resolve => setImmediate(resolve));

async function browser(tenantId = 'tenant', status = 200) {
  const state = {status,requests:[],saved:0};
  const fields = {
    entra: {textContent:JSON.stringify(config)},
    identity: {}, 'access-state': {},
    records:{textContent:JSON.stringify({files:[file]})}
  };
  class Client {
    async initialize() {}
    async loginPopup(options) {
      if (state.interrupted && !options.overrideInteractionInProgress) {
        throw {errorCode:'interaction_in_progress'};
      }
      return {account:{tenantId}};
    }
    setActiveAccount(account) {this.account=account;}
    getActiveAccount() {return this.account;}
    async acquireTokenSilent() {return {accessToken:'mock-token'};}
    async clearCache() {this.account=null;}
  }
  const window = {showSaveFilePicker:async () => ({createWritable:async () => ({})})};
  const document = {getElementById:id => fields[id],dispatchEvent() {}};
  async function fetch(url,options) {
    state.requests.push({url,options});
    return {status:state.status,ok:state.status===200,headers:{get:()=>String(file.size)},
      body:{pipeTo:async () => {state.saved++;}}};
  }
  vm.runInNewContext(source,{PublicClientApplication:Client, InteractionRequiredAuthError:class extends Error {},
    window,document,location:{origin:'https://example.org'},Event,fetch});
  await tick();
  return {state,access:window.archiveAccess};
}

test('public browsing makes no Blob requests, readers can save, logout clears access',async () => {
  const {state,access} = await browser();
  assert.equal(state.requests.length,0);
  assert.equal(access.allowed,false);
  await access.signIn();
  assert.equal(access.allowed,true);
  await access.download(file,{});
  assert.equal(state.saved,1);
  assert.deepEqual(state.requests.map(r => r.options.method),['HEAD','GET']);
  for (const req of state.requests) {
    assert.equal(req.url,config.container + '/' + file.path);
    assert.equal(req.options.headers.Authorization,'Bearer mock-token');
    assert.equal(req.options.redirect,'error');
  }
  await access.signOut();
  assert.equal(access.allowed,false);
  assert.equal(access.signedIn,false);
});

test('a reader can retry after a reload stranded a popup',async () => {
  const {state,access} = await browser();
  state.interrupted = true;
  await access.signIn();
  assert.equal(access.allowed,true);
  assert.equal(state.requests.length,1);
});

test('foreign tenant and missing data role cannot unlock downloads',async () => {
  const foreign = await browser('another');
  await foreign.access.signIn();
  assert.equal(foreign.access.allowed,false);
  assert.equal(foreign.state.requests.length,0);
  const denied = await browser('tenant',403);
  await denied.access.signIn();
  assert.equal(denied.access.allowed,false);
  assert.match(denied.access.notice,/without download access/);
});

test('unauthorized paths are rejected and revoked access stops a transfer',async () => {
  const {access,state} = await browser();
  await access.signIn();
  await access.download({path:'../elsewhere.apk'},{});
  assert.equal(state.requests.length,1);
  state.status=403;
  await access.download(file,{});
  assert.equal(state.saved,0);
  assert.equal(access.allowed,false);
});
