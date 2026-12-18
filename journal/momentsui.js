// 게시물 초안 화면(아빠만): 시간·장소 묶음 → 추천 사진 + 내 사진 2~3장 → 글쓰기 화면의 임시저장으로 넘긴다.
// 게시(가족에게 공개)는 하지 않는다. 글쓰기 화면에서 아빠가 [올리기]→[이대로 올리기]를 눌러야 올라간다.
// 서버(/moments)가 아빠 계정인지 다시 확인하고, 위치는 장소 이름만 준다(좌표 없음).
import { groupMoments, recommend, momentLabel, draftFor, PICK_MAX } from './moments.js?v=20261217g27';
import { store } from './draft.js?v=20261217g27';

const MAX = 10; // 글쓰기 화면 사진 상한과 같다
let dlg = null, urls = [], deps = null, moments = [];
const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

export async function openMoments(d) {
  deps = d;
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'pview pmom';
    dlg.addEventListener('close', free);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
  }
  if (!dlg.open) dlg.showModal();
  dlg.innerHTML = '<div class="pvbar"><button type="button" class="pbtn pclose">닫기</button><b>게시물 초안</b><span class="pnote">아빠 계정에만 보입니다</span></div><p class="pvst" aria-live="polite">사진 정보를 읽는 중… 처음에는 조금 걸립니다.</p><ul class="pmlist"></ul>';
  dlg.querySelector('.pclose').onclick = () => dlg.close();
  let photos;
  try { photos = (await (await deps.authFetch(`${deps.PHOTO_API}/moments`)).json()).photos || []; }
  catch (e) { dlg.querySelector('.pvst').textContent = e.message; return; }
  moments = groupMoments(photos);
  showList();
}

function thumb(el, path) {
  deps.cachedBlob('thumb', path).then(b => { const u = URL.createObjectURL(b); urls.push(u); const img = document.createElement('img'); img.alt = ''; img.src = u; el.replaceWith(img); }).catch(() => {});
}

function showList() {
  free();
  const st = dlg.querySelector('.pvst'), ul = dlg.querySelector('.pmlist');
  st.textContent = moments.length ? `촬영 시각·위치로 ${moments.length}개 묶음을 만들었습니다. 최근 것이 위에 있습니다.` : '묶을 사진이 없습니다.';
  const { esc } = deps;
  ul.innerHTML = moments.map((m, i) => `<li><span class="pph"></span><div><p><b>${esc(momentLabel(m))}</b></p>${m.uploadTimed ? `<p class="pnote">${m.uploadTimed}장은 촬영 정보가 없어 올린 시각 기준입니다.</p>` : ''}<button type="button" class="pbtn ghost" data-i="${i}">이 묶음으로 초안 만들기</button></div></li>`).join('');
  ul.querySelectorAll('li').forEach((li, i) => thumb(li.querySelector('.pph'), recommend(moments[i].photos, 1)[0].path));
  ul.querySelectorAll('[data-i]').forEach(b => b.onclick = () => compose(moments[+b.dataset.i]));
}

function compose(m) {
  free();
  const { esc } = deps, d = draftFor(m);
  const rec = recommend(m.photos), mine = m.photos.filter(p => p.mine && !rec.includes(p));
  const chosen = new Set(rec.map(p => p.path));
  const cell = p => `<button type="button" class="pmpick" data-path="${esc(p.path)}" aria-pressed="${chosen.has(p.path)}" aria-label="${esc(`${p.taken_at.slice(11, 16)} ${p.by} 사진`)}"><span class="pph"></span><i>${esc(p.taken_at.slice(11, 16))}${p.taken_source === 'exif' ? '' : ' 올린 시각'}</i></button>`;
  dlg.innerHTML = `<div class="pvbar"><button type="button" class="pbtn pback">목록으로</button><b>게시물 초안</b><span class="pnote">아빠 계정에만 보입니다</span></div>
<p class="pvst">${esc(momentLabel(m))}</p>
<h4>추천 사진 <small>가족 별·하트가 많은 사진, 비슷한 시각은 한 장씩. 눌러서 빼거나 넣기</small></h4><div class="pmgrid" data-g="rec">${rec.map(cell).join('')}</div>
<h4>내 사진에서 2~3장 고르기</h4>${mine.length ? `<div class="pmgrid" data-g="mine">${mine.map(cell).join('')}</div>` : '<p class="pnote">이 묶음에는 내가 올린 다른 사진이 없습니다.</p>'}
<label class="pmf">제목<input type="text" data-f="title" maxlength="80"></label>
<label class="pmf">글<textarea data-f="body" rows="3"></textarea></label>
<label class="pmf">태그<input type="text" data-f="tags"></label>
<p class="pmcount pnote" aria-live="polite"></p>
<p><button type="button" class="pbtn" data-go>글쓰기 화면에서 확인하기</button></p>
<p class="pnote">아직 게시되지 않습니다. 글쓰기 화면에서 [올리기] → [이대로 올리기]를 눌러야 가족에게 공개됩니다.</p>`;
  const f = k => dlg.querySelector(`[data-f="${k}"]`);
  f('title').value = d.title; f('body').value = d.body; f('tags').value = d.tags;
  dlg.querySelector('.pback').onclick = showList;
  const count = () => {
    const nm = mine.filter(p => chosen.has(p.path)).length;
    dlg.querySelector('.pmcount').textContent = `고른 사진 ${chosen.size}장(내 사진 ${nm}장)${mine.length && nm < 2 ? ' · 내 사진을 2~3장 골라 주세요' : ''}`;
    dlg.querySelector('[data-go]').disabled = !chosen.size;
  };
  dlg.querySelectorAll('.pmpick').forEach(b => {
    thumb(b.querySelector('.pph'), b.dataset.path);
    b.onclick = () => {
      const p = b.dataset.path, on = !chosen.has(p);
      if (on && b.closest('[data-g="mine"]') && mine.filter(x => chosen.has(x.path)).length >= PICK_MAX) return void (dlg.querySelector('.pmcount').textContent = `내 사진은 ${PICK_MAX}장까지 고릅니다.`);
      if (on && chosen.size >= MAX) return void (dlg.querySelector('.pmcount').textContent = `한 글에 사진은 ${MAX}장까지입니다.`);
      on ? chosen.add(p) : chosen.delete(p); b.setAttribute('aria-pressed', String(on)); count();
    };
  });
  count();
  dlg.querySelector('[data-go]').onclick = e => toWrite(m, d, [...m.photos].filter(p => chosen.has(p.path)), { title: f('title').value.trim(), body: f('body').value.trim(), tags: f('tags').value.trim() }, e.currentTarget);
}

// 원본을 받아 글쓰기 화면의 임시저장(IndexedDB)에 넣고 글쓰기 화면을 연다. 게시는 하지 않는다.
async function toWrite(m, d, picked, text, btn) {
  const form = store('form'), cnt = dlg.querySelector('.pmcount');
  const old = await form.load().catch(() => null);
  if (old && (old.title || old.body || old.files?.length) && !confirm('글쓰기 화면에 아직 올리지 않은 글이 있습니다. 이 초안으로 바꿀까요?')) return;
  btn.disabled = true;
  try {
    const files = [];
    for (const p of picked) {
      cnt.textContent = `원본 ${files.length + 1}/${picked.length} 받는 중…`;
      const blob = await deps.cachedBlob('photo', p.path);
      files.push(new File([blob], p.path.split('/').pop(), { type: blob.type || 'image/jpeg', lastModified: Date.parse(p.taken_at + 'Z') || Date.now() }));
    }
    await form.save({ day: d.day, place: d.place, ...text, threads: false, files, autoAdded: [], dismissed: [], dayTouched: true, placeTouched: true, source: 'moments' });
  } catch (e) { cnt.textContent = `초안을 넘기지 못했습니다: ${e.message || e}`; btn.disabled = false; return; }
  location.href = '/write.html';
}
