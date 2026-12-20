// SPDX-License-Identifier: GPL-3.0-only
import { PublicClientApplication, InteractionRequiredAuthError } from '@azure/msal-browser';

const config = JSON.parse(document.getElementById('entra').textContent);
const button = document.getElementById('identity');
const status = document.getElementById('access-state');
const client = new PublicClientApplication({
  auth: {
    clientId: config.clientId,
    authority: 'https://login.microsoftonline.com/' + config.tenantId,
    redirectUri: location.origin + '/redirect.html',
    postLogoutRedirectUri: location.origin + '/'
  },
  cache: {cacheLocation: 'sessionStorage'}
});
const scopes = ['https://storage.azure.com/user_impersonation'];
const signInText = 'Sign in with Microsoft';
let allowed = false;
let notice = 'Sign in with a designated archive reader account to download files.';

function update(message, canRead = false) {
  allowed = canRead;
  notice = message;
  status.textContent = message;
  button.textContent = client.getActiveAccount() ? 'Sign out' : signInText;
  button.disabled = false;
  document.dispatchEvent(new Event('accesschange'));
}

async function request(file, method) {
  if (!/^archive\/[a-z0-9-]+\/[\d.]+-\d+\/[\w.-]+\.x?apk$/.test(file.path)) {
    throw new Error('Unexpected path');
  }
  const account = client.getActiveAccount();
  if (!account || account.tenantId !== config.tenantId) throw new Error('Wrong tenant');
  const result = await client.acquireTokenSilent({account, scopes});
  const response = await fetch(config.container + '/' + file.path, {
    method, redirect: 'error', credentials: 'omit', cache: 'no-store',
    headers: {Authorization: 'Bearer ' + result.accessToken, 'x-ms-version': '2023-11-03'}
  });
  if (response.status === 403) {
    update('Signed in without download access. Ask the archive administrator for reader access.');
    throw new Error('Forbidden');
  }
  if (response.status === 401) throw new Error('Expired');
  if (!response.ok || Number(response.headers.get('content-length')) !== file.size) {
    throw new Error('Unexpected response');
  }
  return response;
}

async function checkReader() {
  const first = JSON.parse(document.getElementById('records').textContent).files[0];
  await request(first, 'HEAD');
  update('Signed in · Archive downloads enabled', true);
}

function report(error) {
  if (error.message === 'Forbidden') return;
  if (error instanceof InteractionRequiredAuthError || error.message === 'Expired') {
    update('Your session needs refreshing. Sign out and sign back in.');
  } else if (error.errorCode === 'user_cancelled') {
    update('Sign-in canceled. The research catalog is available to everyone.');
  } else {
    const code = /^[a-z_]{3,70}$/.test(error.errorCode) ? ' (' + error.errorCode + ')' : '';
    update('Access check failed' + code + '. Allow Microsoft sign-in popups and try again. The catalog remains available.');
  }
}

async function signIn() {
  if (button.disabled) return;
  button.disabled = true;
  try {
    let result;
    try {
      result = await client.loginPopup({scopes, prompt: 'select_account'});
    } catch (error) {
      // A reload can strand an old popup. The disabled button prevents a second
      // concurrent login in this document. Only replace a stale interaction.
      if (error.errorCode !== 'interaction_in_progress') throw error;
      result = await client.loginPopup({scopes, overrideInteractionInProgress: true});
    }
    client.setActiveAccount(result.account);
    await checkReader();
  } catch (error) { report(error); }
}

async function signOut() {
  button.disabled = true;
  try {
    await client.clearCache();
    client.setActiveAccount(null);
    update('Signed out of the archive.');
  } catch {
    update('Close this tab to end your archive session.');
  }
}

async function download(file, control) {
  control.disabled = true;
  const filename = file.path.split('/').pop();
  try {
    const handle = window.showSaveFilePicker
      ? await window.showSaveFilePicker({suggestedName: filename}) : null;
    control.textContent = 'Downloading…';
    const response = await request(file, 'GET');
    if (handle) {
      const stream = await handle.createWritable();
      await response.body.pipeTo(stream);
      control.textContent = 'Saved · Download again';
    } else {
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      control.textContent = 'Download again';
    }
  } catch (error) {
    if (error instanceof InteractionRequiredAuthError || error.message === 'Expired') report(error);
    control.textContent = error.name === 'AbortError' ? 'Download ↓' : 'Download failed · Retry';
  } finally {
    control.disabled = false;
  }
}

async function start() {
  await client.initialize();
  button.onclick = () => client.getActiveAccount() ? signOut() : signIn();
  window.archiveAccess = {
    get allowed() {return allowed;},
    get notice() {return notice;},
    get signedIn() {return !!client.getActiveAccount();},
    signIn, signOut, download
  };
  if (client.getActiveAccount()) await checkReader();
  else update(notice);
}
start().catch(report);
