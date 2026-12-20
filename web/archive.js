// SPDX-License-Identifier: GPL-3.0-only
'use strict';
const $ = id => document.getElementById(id);
const { files, events, downloads, exports: reports } = JSON.parse($('records').textContent);
const releases = events.filter(e => e.evidence === 'Archived');
const packages = new Set(releases.map(r => r.package));
const bytes = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' :
  n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1000) + ' KB';
const initials = {Blustone:'BL','White Island':'WI','White Island KR':'KR',
  'MON BLAST!':'MB',AntHolic:'AH','Beyond the Bounds':'BB'};
let view = 'Archived', newest = true;

function el(parent, tag, text = '', cls = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  parent.append(node);
  return node;
}

function source(parent, url) {
  if (!url.startsWith('https://')) return;
  const link = el(parent, 'a', 'View source ↗');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noreferrer';
}

function members(row) {
  return files.filter(file => file.package === row.package && file.code === row.code)
    .sort((a,b) => b.size - a.size);
}

function describe(row) {
  const group = members(row);
  if (group.some(f => f.format.startsWith('XAPK'))) return 'XAPK';
  if (group.length > 1) return 'Split APKs';
  return group[0]?.format || 'APK';
}

let selectedRow;
document.addEventListener('accesschange', () => {
  if ($('detail').open) showDetails(selectedRow);
});

function showDetails(row) {
  selectedRow = row;
  const body = $('content');
  body.replaceChildren();
  el(body,'span',row.evidence,'tag');
  el(body,'h2',[row.title,row.version].filter(Boolean).join(' · ')).id = 'dt';
  el(body,'small',[row.package,row.code && 'Code ' + row.code].filter(Boolean).join('  /  '));
  el(body,'p',[row.date,row.note].filter(Boolean).join(' · '));
  if (row.evidence === 'Archived') {
    const group = members(row);
    if (describe(row) === 'XAPK') el(body,'p','Keep the full XAPK for its resources and configuration splits. The extracted base is for inspection.');
    if (describe(row) === 'Split APKs') el(body,'p','Preserve all six files together. This backup includes ARMv7, mdpi, English, Spanish and game resources.');
    const access = window.archiveAccess;
    if (access) {
      el(body,'p',access.notice);
      if (!access.allowed) {
        const sign = el(body,'button',access.signedIn ? 'Sign out' : 'Sign in with Microsoft','open');
        sign.onclick = access.signedIn ? access.signOut : access.signIn;
      }
    } else if (!downloads) {
      el(body,'p',$('entra') ? 'Microsoft sign-in is loading. If it remains unavailable, reload the page.' :
        'This public catalog contains metadata only. Archive binaries are stored separately.');
    }
    for (const file of group) {
      const asset = el(body,'div','','asset');
      const line = el(asset,'div','','action');
      el(line,'b',file.format + ' · ' + bytes(file.size));
      if (access?.allowed) {
        const control = el(line,'button','Download ↓','open');
        control.onclick = () => access.download(file,control);
      } else if (downloads) {
        const link = el(line,'a','Download ↓');
        link.href = file.path;
        link.download = file.path.split('/').pop();
      }
      el(asset,'small',file.path.split('/').pop());
      el(asset,'small','SHA-256  ' + file.hash);
      if (file.signer) el(asset,'small','Certificate SHA-256  ' + file.signer);
    }
  }
  source(body,row.source);
  $('detail').showModal();
}

function options(id, label, values) {
  const select = $(id);
  select.replaceChildren(new Option(label,''));
  for (const value of new Set(values)) select.add(new Option(value,value));
}

function switchView(name) {
  view = name;
  for (const b of document.querySelectorAll('[data-view]'))
    b.setAttribute('aria-pressed',String(b.dataset.view === name));
  $('catalog').hidden = name === 'research';
  $('research').hidden = name !== 'research';
  if (name === 'research') return;
  const rows = name === 'Archived' ? releases : events;
  $('evidence').hidden = name === 'Archived';
  options('app','All titles',rows.map(r => r.title).sort());
  options('year','All years',rows.map(r => r.date.slice(0,4) || 'Undated').sort().reverse());
  options('kind','All sources',rows.map(r => r.evidence).sort());
  $('format').textContent = name === 'Archived' ? 'Format' : 'Evidence';
  $('size').textContent = name === 'Archived' ? 'Size' : 'Reference';
  $('q').value = '';
  render();
}

function render() {
  const query = $('q').value.trim().toLowerCase();
  const archive = view === 'Archived';
  const rows = (archive ? releases : events).filter(r =>
    (!$('app').value || r.title === $('app').value) &&
    (!$('year').value || (r.date.slice(0,4) || 'Undated') === $('year').value) &&
    (archive || !$('kind').value || r.evidence === $('kind').value) &&
    [r.title,r.package,r.version,r.code,r.note].join(' ').toLowerCase().includes(query));
  rows.sort((a,b) => (Number(!a.date)-Number(!b.date)) ||
    (newest ? -1 : 1) * (a.date.localeCompare(b.date) || Number(a.code)-Number(b.code)));
  const noun = archive ? 'release' : 'record';
  $('summary').textContent = rows.length + ' ' + noun + (rows.length === 1 ? '' : 's');
  $('sort').textContent = newest ? 'Newest first ↓' : 'Oldest first ↑';
  $('empty').hidden = rows.length > 0;
  const list = $('list');
  list.replaceChildren();
  for (const row of rows) {
    const tr = el(list,'tr');
    const entry = el(el(tr,'td'),'div','','entry');
    el(entry,'span',initials[row.title] || 'VS','mark').dataset.p = row.package.split('.').pop();
    const title = el(entry,'div');
    el(title,'b',row.title);
    el(title,'small',row.package);
    const ver = el(tr,'td',row.version || '—');
    if (row.code) el(ver,'small','Code ' + row.code);
    el(tr,'td',row.date || 'Undated');
    el(el(tr,'td'),'span',archive ? describe(row) : row.evidence,'tag').dataset.type = row.evidence;
    const cell = el(tr,'td');
    if (archive) {
      const group = members(row).filter(f => f.format !== 'Extracted base');
      cell.textContent = bytes(group.reduce((s,f) => s + f.size,0));
    } else source(cell,row.source);
    const btn = el(el(tr,'td'),'button',archive && downloads ? 'Files →' : 'Details →','open');
    btn.setAttribute('aria-label',btn.textContent + ' ' + row.title + ' ' + (row.version || row.code || row.date));
    btn.onclick = () => showDetails(row);
  }
}

$('scope').textContent = downloads ? 'Private collection  /  Android' : 'Research catalog  /  Android';
$('stats').textContent = releases.length + ' releases  ·  ' + packages.size + ' packages  ·  ' +
  bytes(files.reduce((s,f) => s + f.size,0)) + ' preserved';
for (const [name,path] of reports) {
  const a = el($('exports'),'a',name);
  a.href = path;
  a.download = path.split('/').pop();
  el(a,'span','CSV ↓');
}
for (const btn of document.querySelectorAll('[data-view]'))
  btn.onclick = () => switchView(btn.dataset.view);
$('filters').oninput = render;
$('filters').onsubmit = e => e.preventDefault();
$('filters').onreset = () => setTimeout(render);
$('sort').onclick = () => {newest = !newest; render();};
switchView('Archived');
