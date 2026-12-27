// 블로그 글 가족 의견(/spain/review/). 이 공개 저장소에는 화면 틀만 있다.
// 글·의견·추가 사진은 모두 사진 서버(photos.lupa.kr/review/*)가 가족 로그인을 확인한 뒤에만 준다.
import * as api from './api.js?v=20261217g33';
import { photoMeta } from './exif.js?v=20261217g33';
import { PHOTO_API, checkFile, takenAtFor, errorText, shouldRetry, takePickedFiles } from './photoscore.js?v=20261217g33';

const $ = id => document.getElementById(id);
const app = $('app'), viewer = $('viewer');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = iso => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const PATH = '/spain/review/';
let post = null, seq = 0, thumbs = new Map(), clips = [];

async function call(route, { query, json, file } = {}) {
  const token = await api.accessToken(), q = new URLSearchParams(query);
  const fail = status => Object.assign(new Error(status === 404 ? '이미 지워졌거나 바뀐 의견입니다. 새로고침해 주세요.' : errorText(status)), { status });
  if (!token) throw fail(401);
  let r;
  try {
    r = await fetch(`${PHOTO_API}/review/${route}${q.size ? '?' + q : ''}`, { method: json || file ? 'POST' : 'GET', cache: 'no-store', body: file || (json && JSON.stringify(json)),
      headers: { Authorization: `Bearer ${token}`, ...((json || file) && { 'Content-Type': json ? 'application/json' : 'application/octet-stream' }) } });
  } catch { throw fail(0); }
  if (!r.ok) throw fail(r.status);
  return r;
}
const getJson = async (route, o) => (await call(route, o)).json();

// ── 로그인 ──
function gate(msg, login) {
  seq++; post = null; app.hidden = true; app.innerHTML = '';
  if (viewer.open) viewer.close();
  thumbs.forEach(u => u.then(URL.revokeObjectURL, () => {})); thumbs = new Map(); dropClips();
  $('gate').hidden = false; $('gateMsg').textContent = msg; $('login').hidden = !login; $('login').disabled = false;
}
$('login').onclick = async () => {
  $('login').disabled = true;
  try { await api.signInWithGoogle(PATH + (/^#[a-z0-9-]+$/.test(location.hash) ? location.hash : '')); } catch (e) { gate(e.message, true); }
};
async function start() {
  const { state } = await api.currentAccess();
  if (state === 'forbidden') { await api.signOut(); return gate('이 구글 계정은 볼 수 없습니다. 허용된 가족 계정으로 로그인해 주세요.', true); }
  if (state !== 'allowed') return gate(state === 'checking' ? '가족 계정인지 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.' : '가족만 볼 수 있습니다. 허용된 구글 계정으로 로그인해 주세요.', state === 'login-required');
  const back = api.takeReturnHash();
  if (back) history.replaceState(null, '', PATH + back);
  try { await open(location.hash.slice(1)); } catch (e) { gate(e.message, e.status === 401 || e.status === 403); }
}

// ── 글 목록 ── 주소에 글 이름(#slug)이 없으면 목록, 있으면 그 글
const whoBar = me => `<div class="who"><span>${esc(me)}(으)로 로그인함</span><button type="button" class="link" id="out">로그아웃</button></div>`;
const LIST = '#list';
const dayOf = p => p?.title.match(/^\[(.+?)\]/)?.[1]; // 제목 앞의 [2일차], [총정리]
function openList(me, posts) {
  post = null;
  $('gate').hidden = true; app.hidden = false;
  app.innerHTML = `<div class="top">${whoBar(me)}</div><h1 class="lt">글 목록</h1><p>여행 순서대로 ${posts.length}편입니다. 글을 누르면 읽고 의견을 남길 수 있습니다.</p>
<ol class="posts">${posts.map((p, i) => `${dayOf(p) && dayOf(p) !== dayOf(posts[i - 1]) ? `<li class="day"><h2>${esc(dayOf(p))}</h2></li>` : ''}<li><a href="#${esc(p.slug)}"><b>${esc(p.title)}</b><small>${p.published ? '공개된 글' : '비공개 초안'} · 사진 ${p.photos}장${p.videos ? ` · 동영상 ${p.videos}개` : ''} · 의견 ${p.count}개${p.open ? ` (반영 전 ${p.open}개)` : ''}</small>${p.people ? `<span class="flag">다른 사람이 나온 사진 ${p.people}장</span>` : ''}</a></li>`).join('')}</ol>`;
  $('out').onclick = () => api.signOut();
}

// ── 글 화면 ──
async function open(slug) {
  const my = ++seq, { me, posts } = await getJson('posts');
  if (!posts.length) throw new Error('아직 올라온 글이 없습니다.');
  const at = posts.findIndex(p => p.slug === slug), cur = posts[at];
  if (my !== seq) return;
  if (!cur) return openList(me, posts);
  const data = await getJson('post', { query: { post: cur.slug } });
  if (my !== seq) return;
  post = data; dropClips();
  $('gate').hidden = true; app.hidden = false;
  const near = (p, label) => p ? `<a href="#${esc(p.slug)}"><small>${label}</small>${esc(p.title)}</a>` : '';
  app.innerHTML = `<div class="top">${whoBar(me)}</div>
<div class="tabs"><a class="btn ghost" href="${LIST}">글 목록</a><button type="button" class="btn" id="tPost" aria-pressed="true">글 보기</button><button type="button" class="btn ghost" id="tAll" aria-pressed="false">의견 모아 보기</button></div>
<article class="post" id="article"><h1>${esc(post.title)}</h1><p class="date">${esc(post.date)}</p>${post.html}
<section class="end">${post.targets.map((t, i) => t.kind === 'section' ? `<h2>${esc(t.label)}</h2><div data-target="${i}"></div>` : '').join('')}</section>
<nav class="near" aria-label="앞뒤 글">${near(posts[at - 1], '이전 글')}${near(posts[at + 1], '다음 글')}</nav></article>
<section id="all" hidden></section>`;
  app.querySelectorAll('[data-target]').forEach(el => {
    const t = post.targets[el.dataset.target];
    if (t.people) el.previousElementSibling.insertAdjacentHTML('afterbegin', '<span class="flag">다른 사람이 나온 사진</span>');
    el.className = 'rc'; el.innerHTML = '<div class="list"></div>'; el.append(form(t));
  });
  app.querySelectorAll('figure[data-video]').forEach(clip);
  showLists();
  $('out').onclick = () => api.signOut();
  const tab = all => {
    $('all').hidden = !all; $('article').hidden = all;
    for (const [id, on] of [['tAll', all], ['tPost', !all]]) { $(id).setAttribute('aria-pressed', on); $(id).classList.toggle('ghost', !on); }
    if (all) showAll();
  };
  $('tPost').onclick = () => tab(false); $('tAll').onclick = () => tab(true);
}
const dirty = () => [...app.querySelectorAll('form')].some(f => f.changed?.());
// 목록·앞뒤 글 링크와 뒤로 가기는 모두 주소의 # 으로 움직인다
addEventListener('hashchange', async () => {
  if (app.hidden) return;
  if (dirty() && !confirm('저장하지 않은 의견이 있습니다. 다른 화면으로 갈까요?')) return history.replaceState(null, '', '#' + post.slug);
  try { await open(location.hash.slice(1)); scrollTo(0, 0); } catch (x) { gate(x.message, x.status === 401 || x.status === 403); }
});
addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });

const byTarget = key => post.comments.filter(c => c.target === key);
function showLists(key) {
  app.querySelectorAll('#article [data-target]').forEach(el => {
    const t = post.targets[el.dataset.target];
    if (!key || t.key === key) el.querySelector('.list').replaceChildren(...byTarget(t.key).map(c => card(c)));
  });
  if (!$('all').hidden) showAll();
}
// 모아 보기: 글 순서대로. 글이 고쳐져 자리가 없어진 의견도 맨 뒤에 남긴다.
function showAll() {
  const keys = new Set(post.targets.map(t => t.key));
  const lost = [...new Map(post.comments.filter(c => !keys.has(c.target)).map(c => [c.target, { key: c.target, label: c.label + ' (지금 글에는 없는 자리)' }])).values()];
  const left = post.comments.filter(c => !c.done_at).length, photos = post.comments.reduce((n, c) => n + c.photos.length, 0);
  $('all').innerHTML = `<p role="status">의견 ${post.comments.length}개, 추가 사진 ${photos}장, 반영 전 ${left}개</p>`;
  for (const t of [...post.targets, ...lost]) {
    const cs = byTarget(t.key); if (!cs.length) continue;
    const g = document.createElement('div'), i = post.targets.indexOf(t); g.className = 'g';
    const fig = i >= 0 && $('article').querySelector(`[data-target="${i}"]`)?.previousElementSibling;
    const src = t.kind === 'photo' ? fig?.querySelector('img')?.src : t.kind === 'video' && fig?.querySelector('video')?.poster;
    g.innerHTML = `<h2>${src ? `<img alt="" src="${esc(src)}">` : ''}${esc(t.label)}</h2>`;
    g.append(...cs.map(c => card(c, true))); $('all').append(g);
  }
}

// ── 의견 한 개 ──
function card(c, all = false) {
  const el = document.createElement('div'); el.className = 'c' + (c.done_at ? ' done' : '');
  el.innerHTML = `<b>${esc(c.by)}</b> <small>${when(c.created_at)}${c.updated_at ? ` · ${when(c.updated_at)} 고침` : ''}</small>${c.done_at ? ' <span class="ok">✓ 반영함</span>' : ''}${c.text ? `<p>${esc(c.text)}</p>` : ''}<div class="ph"></div><div class="row"></div><p class="msg err" role="alert"></p>`;
  el.querySelector('.ph').append(...c.photos.map(n => thumb(n)));
  const row = el.querySelector('.row'), msg = el.querySelector('.msg');
  const add = (label, fn) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: label });
    b.onclick = async () => { b.disabled = true; msg.textContent = ''; try { await fn(); } catch (e) { msg.textContent = e.message; } b.disabled = false; };
    row.append(b);
  };
  if (c.mine) {
    add('고치기', () => { const f = form({ label: c.label }, c); el.replaceWith(f); f.querySelector('textarea').focus(); });
    add('지우기', async () => {
      if (!confirm(c.photos.length ? '이 의견과 붙인 사진을 지울까요?' : '이 의견을 지울까요?')) return;
      await call('delete', { json: { post: post.slug, id: c.id } });
      post.comments = post.comments.filter(x => x.id !== c.id); showLists(c.target);
    });
  }
  if (all && post.owner) add(c.done_at ? '반영함 취소' : '반영함으로 표시', async () => put((await getJson('done', { json: { post: post.slug, id: c.id, on: !c.done_at } })).comment));
  if (!row.children.length) row.remove();
  return el;
}
function put(c) {
  const i = post.comments.findIndex(x => x.id === c.id);
  if (i < 0) post.comments.push(c); else post.comments[i] = c;
  showLists(c.target);
}

// ── 쓰기·고치기 칸 ── (c가 있으면 고치기)
function form(t, c = null) {
  const f = document.createElement('form'); f.className = 'rc' + (c ? ' open' : '');
  f.innerHTML = `<textarea rows="1" maxlength="3000" aria-label="${esc(t.label)}에 한마디" placeholder="한마디 적기"></textarea><div class="ph"></div>
<div class="row"${c ? '' : ' hidden'}><label class="btn ghost pick">사진 붙이기<input type="file" accept="image/*" multiple></label><button class="btn">저장</button><button type="button" class="link">취소</button></div><p class="msg" role="status"></p>`;
  const ta = f.querySelector('textarea'), ph = f.querySelector('.ph'), row = f.querySelector('.row'), msg = f.querySelector('.msg'), input = f.querySelector('input');
  let photos = []; // { name: 서버에 있는 사진 } 또는 { file, url: 아직 안 올린 사진 }
  const say = (s, err) => { msg.textContent = s; msg.classList.toggle('err', !!err); };
  const draw = () => ph.replaceChildren(...photos.map(p => {
    const s = p.name && !p.url ? thumb(p.name) : thumb(null, p.url);
    const x = Object.assign(document.createElement('button'), { type: 'button', className: 'x', textContent: '✕', ariaLabel: '이 사진 빼기' });
    x.onclick = () => { photos = photos.filter(q => q !== p); if (p.url) URL.revokeObjectURL(p.url); draw(); };
    s.append(x); return s;
  }));
  const reset = () => { photos.forEach(p => p.url && URL.revokeObjectURL(p.url)); photos = (c?.photos || []).map(name => ({ name })); ta.value = c?.text || ''; draw(); };
  const close = () => { reset(); say(''); if (c) showLists(c.target); else { f.classList.remove('open'); row.hidden = true; } };
  reset();
  f.changed = () => f.isConnected && (ta.value.trim() !== (c?.text || '') || photos.some(p => p.file) || photos.length !== (c?.photos.length || 0));
  ta.onfocus = () => { f.classList.add('open'); row.hidden = false; };
  row.querySelector('.link').onclick = close;
  input.onchange = () => {
    let bad = '';
    for (const file of takePickedFiles(input)) { const e = checkFile(file); if (e) bad = `${file.name}: ${e}`; else photos.push({ file, url: URL.createObjectURL(file) }); }
    if (photos.length > 20) { photos.splice(20).forEach(p => p.url && URL.revokeObjectURL(p.url)); bad = '한 의견에 사진은 20장까지 붙일 수 있습니다.'; }
    draw(); say(bad, true);
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const slug = post.slug, text = ta.value.trim();
    if (!text && !photos.length) return say('한마디를 적거나 사진을 붙여 주세요.', true);
    const lock = on => f.querySelectorAll('button,input,textarea').forEach(b => { b.disabled = on; });
    lock(true);
    try {
      const todo = photos.filter(p => !p.name);
      for (const [i, p] of todo.entries()) { say(`사진 ${i + 1}/${todo.length}장 올리는 중…`); p.name = await uploadPhoto(slug, p.file); }
      say('저장하는 중…');
      const saved = (await getJson('save', { json: { post: slug, id: c?.id, target: t.key, text, photos: photos.map(p => p.name) } })).comment;
      if (post?.slug !== slug) return;
      if (c) f.remove(); else { close(); ta.blur(); }
      put(saved);
      if (!c) say('저장했습니다.');
    } catch (x) { say(x.message, true); } // 적은 글과 고른 사진은 그대로 남아 다시 저장할 수 있다
    lock(false);
  };
  return f;
}
async function uploadPhoto(slug, file) {
  const query = { post: slug, filename: file.name, taken_at: takenAtFor(await photoMeta(file)) };
  for (let n = 1; ; n++) {
    try { return (await getJson('upload', { query, file })).path.split('/').pop(); }
    catch (e) { if (!shouldRetry(e.status, n)) throw e; await new Promise(r => setTimeout(r, 1500 * n)); }
  }
}

// ── 사진 ── 주소로는 열 수 없어 로그인 토큰으로 받아 보여 준다
const blobUrl = async (kind, name) => URL.createObjectURL(await (await call(kind, { query: { post: post.slug, name } })).blob());
function thumb(name, url) {
  const s = document.createElement('span');
  s.innerHTML = '<button type="button" class="im" aria-label="사진 크게 보기"><img alt=""></button>';
  const img = s.querySelector('img');
  img.onerror = () => { img.alt = '미리보기 없음'; };
  if (url) img.src = url;
  else {
    const k = post.slug + '/' + name;
    if (!thumbs.has(k)) thumbs.set(k, blobUrl('thumb', name));
    thumbs.get(k).then(u => { img.src = u; }, () => { thumbs.delete(k); img.alt = '사진을 불러오지 못했습니다'; });
  }
  s.firstChild.onclick = async () => {
    const big = viewer.querySelector('img'); big.src = img.src; viewer.showModal(); // 먼저 작은 사진, 받으면 원본
    if (url) return;
    let u; try { u = await blobUrl('photo', name); } catch { return; }
    const full = new Image(); full.onload = () => { if (viewer.open && big.src === img.src) big.src = u; }; full.src = u; // HEIC처럼 못 그리는 원본이면 작은 사진 그대로
    viewer.addEventListener('close', () => URL.revokeObjectURL(u), { once: true });
  };
  return s;
}
// ── 글에 넣은 동영상 ── 블로그용 태그 대신, 가까이 내려왔을 때 서버에서 받아 보여 준다
const watch = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { watch.unobserve(e.target); e.target.load1(); } }), { rootMargin: '600px' });
function dropClips() { watch.disconnect(); clips.forEach(URL.revokeObjectURL); clips = []; }
function clip(fig) {
  const v = Object.assign(document.createElement('video'), { controls: true, playsInline: true, muted: true, preload: 'metadata' }), name = fig.dataset.video, my = seq;
  const msg = Object.assign(document.createElement('p'), { className: 'msg err' }); msg.setAttribute('role', 'alert');
  v.setAttribute('aria-label', fig.querySelector('figcaption')?.textContent || '동영상');
  fig.querySelector('object')?.replaceWith(v, msg);
  const get = async n => { const u = await blobUrl('clip', n); if (my !== seq) { URL.revokeObjectURL(u); throw new Error('다른 글로 옮김'); } clips.push(u); return u; };
  fig.load1 = async () => {
    try { v.poster = await get(name.replace('.mp4', '.jpg')); v.src = await get(name); }
    catch { msg.textContent = '동영상을 불러오지 못했습니다. 새로고침해 주세요.'; }
  };
  watch.observe(fig);
}
viewer.querySelector('button').onclick = () => viewer.close();
viewer.onclick = e => { if (e.target === viewer) viewer.close(); };

start().catch(e => gate(e.message, false));
// 탭으로 돌아올 때마다 SIGNED_IN이 오므로, 이미 열려 있으면 다시 그리지 않는다(쓰던 글 보호)
api.onAuthChange(ev => { if (ev === 'SIGNED_OUT') { if (!app.hidden) gate('로그아웃했습니다.', true); } else if (ev === 'SIGNED_IN' && app.hidden && !$('login').hidden) start().catch(e => gate(e.message, false)); });
