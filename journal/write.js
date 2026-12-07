import * as api from './api.js';
import { store } from './draft.js';
import { submitEntry } from './submit.js';
import { tripDayFor, fitBox, formatMadrid } from './core.js';

// shortcut: index.html의 DAYS/PLACES와 같은 목록을 여기 한 번 더 둔다. 일정이 바뀌면 두 곳 모두 고친다.
const DAYS = ['12/16(수) 바르셀로나 도착', '12/17(목) 바르셀로나 → 발렌시아', '12/18(금) 그라나다', '12/19(토) 론다 · 세비야',
  '12/20(일) 콘수에그라 · 톨레도', '12/21(월) 마드리드 · 사라고사', '12/22(화) 몬세라트', '12/23(수) 바르셀로나 마지막 날', '12/24(목) 귀국'];
const PLACES = {
  1: ['바르셀로나', '기내'], 2: ['성 가족 성당', '구엘 공원', '발렌시아'], 3: ['알함브라 궁전', '알바이신 지구', '그라나다'],
  4: ['누에보 다리', '론다 투우장', '스페인 광장', '세비야 대성당', '플라멩코 공연'], 5: ['콘수에그라 풍차 언덕', '톨레도 대성당', '산토 토메 교회', '톨레도 파라도르'],
  6: ['프라도 미술관', '마요르 광장', '마드리드 왕궁', '필라르 대성당'], 7: ['몬세라트 수도원', '몬세라트 케이블카'],
  8: ['까사 밀라', '까사 바뜨요', '크리스마스 마켓', '람블라스 거리', '보께리아 시장', '고딕지구'], 9: ['공항', '기내']
};
const MAX = 10;
const $ = id => document.getElementById(id);
const formDraft = store('form'), upDraft = store('upload');
let files = [], editing = null;

async function resize(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { w, h } = fitBox(bmp.width, bmp.height);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close?.();
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', 0.82));
}

function fillDays() {
  $('day').innerHTML = DAYS.map((d, i) => `<option value="${i + 1}">${i + 1}일차 ${d}</option>`).join('');
  $('day').value = String(tripDayFor(new Date()));
  fillPlaces();
}
function fillPlaces() {
  const d = +$('day').value;
  $('place').innerHTML = '<option value="">고르지 않음</option>' + PLACES[d].map(p => `<option>${p}</option>`).join('');
}
function showFiles() {
  $('thumbs').innerHTML = '';
  files.forEach((f, i) => {
    const li = document.createElement('li');
    const img = document.createElement('img'); img.alt = `사진 ${i + 1}`; img.src = URL.createObjectURL(f);
    const x = document.createElement('button'); x.type = 'button'; x.className = 'rm'; x.textContent = '빼기';
    x.setAttribute('aria-label', `사진 ${i + 1} 빼기`); x.onclick = () => { files.splice(i, 1); showFiles(); saveForm(); };
    li.append(img, x); $('thumbs').append(li);
  });
  $('count').textContent = files.length ? `${files.length}/${MAX}장` : '';
}
function fields() {
  return { day: +$('day').value, place: $('place').value, title: $('title').value.trim(), body: $('body').value.trim(), threads: $('threads').checked };
}
async function saveForm() { if (!editing) await formDraft.save({ ...fields(), files }); }
function say(msg, kind = '') { $('status').textContent = msg; $('status').className = 'status ' + kind; }

async function onSubmit(e) {
  e.preventDefault();
  const f = fields();
  if (!f.body && !files.length && !editing) return say('소감이나 사진 중 하나는 있어야 합니다.', 'err');
  $('go').disabled = true;
  try {
    if (editing) {
      await api.saveEntry({ ...editing, day: f.day, place: f.place || null, title: f.title, body: f.body });
      say('고쳤습니다. 스레드에 이미 올라간 글은 그대로입니다.', 'ok'); editing = null; resetForm();
    } else {
      let done = 0;
      const tracked = { ...api, uploadPhoto: async (...a) => { const p = await api.uploadPhoto(...a); say(`사진 ${++done}/${files.length} 올리는 중`); return p; } };
      say(files.length ? `사진 0/${files.length} 올리는 중` : '올리는 중');
      const r = await submitEntry({ ...f, files }, tracked, upDraft, resize);
      await formDraft.clear(); resetForm();
      let msg = '올렸습니다.';
      if (r.skipped) msg += ` 사진 ${r.skipped}장은 형식을 읽지 못해 빠졌습니다(JPEG로 저장 후 다시 올려 주세요).`;
      if (r.threads.status === 'posted') msg += ' 스레드에도 올라갔습니다.';
      else if (r.threads.status === 'failed') msg += ' 스레드 게시는 실패했습니다. 아래 내 글에서 다시 올릴 수 있습니다.';
      say(msg, 'ok');
    }
    await listMine();
  } catch (err) {
    say(`${err.message || err} 연결이 돌아오면 [올리기]를 다시 누르세요. 쓰던 글과 이미 올린 사진은 남아 있습니다.`, 'err');
  } finally { $('go').disabled = false; }
}
function resetForm() { $('title').value = ''; $('body').value = ''; files = []; showFiles(); $('go').textContent = '올리기'; $('cancel').hidden = true; $('photosRow').hidden = false; }

async function listMine() {
  const u = await api.currentUser(); const all = await api.listEntries();
  const mine = all.filter(e => e.author_email === u.email).reverse();
  const ul = $('mine'); ul.innerHTML = mine.length ? '' : '<li class="empty">아직 올린 글이 없습니다.</li>';
  mine.forEach(e => {
    const li = document.createElement('li');
    const t = document.createElement('div'); t.className = 'mt';
    t.textContent = `${e.day}일차 · ${e.title || (e.body || '').slice(0, 24) || '사진'} · ${formatMadrid(e.created_at)}`;
    const st = document.createElement('div'); st.className = 'ms';
    st.textContent = { posted: '스레드에 올라감', failed: '스레드 게시 실패', pending: '스레드 올리는 중', off: '스레드에 안 올림' }[e.threads_status] || '';
    const row = document.createElement('div'); row.className = 'mrow';
    const b = (label, fn) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.onclick = fn; row.append(x); };
    b('고치기', () => { editing = e; $('day').value = e.day; fillPlaces(); $('place').value = e.place || ''; $('title').value = e.title; $('body').value = e.body;
      $('photosRow').hidden = true; $('go').textContent = '고친 내용 저장'; $('cancel').hidden = false; $('body').focus(); });
    if (e.threads_status !== 'posted') b('스레드에 올리기', async () => {
      say('스레드에 올리는 중'); try { const r = await api.requestThreads(e.id); say(r.status === 'posted' ? '스레드에 올라갔습니다.' : '스레드 게시 실패: ' + (r.error || ''), r.status === 'posted' ? 'ok' : 'err'); } catch (x) { say('스레드 게시 실패: ' + x.message, 'err'); } listMine(); });
    b('지우기', async () => {
      if (!confirm('이 글과 사진을 지울까요? 되돌릴 수 없습니다.')) return;
      const also = e.threads_media_id ? confirm('스레드에 올라간 글도 함께 지울까요?') : false;
      try { await api.deleteEntry(e, also); say('지웠습니다.', 'ok'); } catch (x) { say(x.message, 'err'); } listMine();
    });
    li.append(t, st, row); ul.append(li);
  });
}

async function showApp() {
  const u = await api.currentUser();
  $('login').hidden = !!u; $('app').hidden = !u;
  $('mineWrap').hidden = !(u && u.name);
  if (!u) return;
  if (!u.name) { $('app').hidden = true; $('login').hidden = false; say('이 계정은 가족 명단에 없어 글을 올릴 수 없습니다.', 'err'); return; }
  $('who').textContent = u.name;
  const d = await formDraft.load();
  if (d) { $('day').value = d.day; fillPlaces(); $('place').value = d.place || ''; $('title').value = d.title; $('body').value = d.body; $('threads').checked = d.threads; files = d.files || []; showFiles();
    say('올리다 멈춘 글이 있습니다. [올리기]를 누르면 이어서 올립니다.'); }
  listMine();
}

async function init() {
  if (!api.configured) { $('setup').hidden = false; $('mineWrap').hidden = true; return; }
  fillDays();
  $('day').onchange = () => { fillPlaces(); saveForm(); };
  ['place', 'title', 'body', 'threads'].forEach(id => $(id).addEventListener('change', saveForm));
  $('pick').onchange = e => {
    const add = [...e.target.files]; e.target.value = '';
    if (files.length + add.length > MAX) say(`사진은 한 번에 ${MAX}장까지입니다. 앞의 ${MAX - files.length}장만 넣었습니다.`, 'err');
    files = files.concat(add).slice(0, MAX); showFiles(); saveForm();
  };
  $('form').onsubmit = onSubmit;
  $('cancel').onclick = () => { editing = null; resetForm(); say(''); };
  $('loginForm').onsubmit = async e => {
    e.preventDefault(); say('');
    try { await api.signIn($('email').value.trim(), $('pw').value); $('pw').value = ''; showApp(); } catch (x) { say(x.message, 'err'); }
  };
  // 휴대폰을 같이 쓸 때 다음 사람이 앞사람의 쓰던 글을 이어 올리지 않게 로그아웃할 때 임시 저장을 지운다.
  $('out').onclick = async () => { await formDraft.clear(); await upDraft.clear(); files = []; showFiles(); await api.signOut(); showApp(); };
  showApp();
}
init();
