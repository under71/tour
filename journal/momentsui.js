// 게시물 초안 화면(아빠만): 시간·장소 묶음 → 추천 사진 + 내 사진 2~3장 → 글쓰기 화면의 임시저장으로 넘긴다.
// 게시(가족에게 공개)는 하지 않는다. 글쓰기 화면에서 아빠가 [올리기]→[이대로 올리기]를 눌러야 올라간다.
// 서버(/moments)가 아빠 계정인지 다시 확인하고, 위치는 장소 이름만 준다(좌표 없음).
import { splitThemes, groupMoments, recommend, recommendCount, momentLabel, draftFor, dayChecklist, isPosted, routeOf, PICK_MAX, INFER_MIN, pickable } from './moments.js?v=20261217g33';
import { store } from './draft.js?v=20261217g33';

const MAX = 10; // 글쓰기 화면 사진 상한과 같다
let dlg = null, urls = [], deps = null, moments = [], entries = [];
const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

export async function openMoments(d) {
  deps = d;
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'pview pmom';
    // 폰 뒤로 가기(스와이프·안드로이드 버튼)는 초안 화면만 닫는다: 열 때 기록 한 칸을 넣고, 뒤로 가면 닫는다.
    dlg.addEventListener('close', () => { free(); if (history.state?.pmom) history.back(); });
    addEventListener('popstate', () => { if (dlg.open) dlg.close(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
  }
  if (!dlg.open) { dlg.showModal(); if (!history.state?.pmom) history.pushState({ pmom: 1 }, ''); }
  frame('사진 정보를 읽는 중… 처음에는 조금 걸립니다.');
  let photos;
  try { photos = (await (await deps.authFetch(`${deps.PHOTO_API}/moments`)).json()).photos || []; }
  catch (e) { dlg.querySelector('.pvst').textContent = e.message; return; }
  moments = groupMoments(photos).flatMap(splitThemes); // 장소마다 실외·실내·음식·기타 주제별 초안
  try { entries = await deps.listEntries(); } catch { entries = []; } // 이미 올린 글 표시용(못 읽으면 표시만 빠진다)
  showList();
}

function thumb(el, path) {
  deps.cachedBlob('thumb', path).then(b => { const u = URL.createObjectURL(b); urls.push(u); const img = document.createElement('img'); img.alt = ''; img.src = u; el.replaceWith(img); }).catch(() => {});
}

const KIND = { spot: '관광지', city: '시내', move: '이동 중' };
// 하루씩(최근 날 먼저), 그날은 이동 동선(시간) 순서. 날마다 대표 관광지 체크리스트: 사진·초안·게시 여부.
function frame(msg) {
  dlg.innerHTML = '<div class="pvbar"><button type="button" class="pbtn pclose">닫기</button><b>게시물 초안</b><span class="pnote">아빠 계정에만 보입니다</span></div><p class="pvst" aria-live="polite"></p><ul class="pmlist"></ul>';
  dlg.querySelector('.pvst').textContent = msg || '';
  dlg.querySelector('.pclose').onclick = () => dlg.close();
}
let showPosted = false;
// 열면 묶음마다 초안(제목·글·추천 사진)을 미리 만들어 보여 준다. 이미 게시한 관광지 묶음은 기본으로 숨긴다.
function showList() {
  free(); frame();
  const st = dlg.querySelector('.pvst'), ul = dlg.querySelector('.pmlist');
  const posted = moments.filter(m => isPosted(m, entries)).length, shown = moments.filter(m => showPosted || !isPosted(m, entries));
  st.innerHTML = moments.length ? `촬영 시각·위치로 초안 ${shown.length}개를 미리 만들었습니다. 날마다 이동한 순서대로 보여 줍니다. 아직 아무것도 게시되지 않았습니다.` +
    (moments.some(m => m.photos.some(p => p.theme == null && m.kind !== 'move')) ? ' 주제(실외·실내·음식)를 확인 중인 사진은 기타에 두었습니다. 잠시 뒤 다시 열면 나뉩니다.' : '') +
    (posted ? ` <button type="button" class="pbtn ghost" data-posted>${showPosted ? '게시된 묶음 숨기기' : `이미 게시된 묶음 ${posted}개도 보기`}</button>` : '') : '묶을 사진이 없습니다.';
  dlg.querySelector('[data-posted]')?.addEventListener('click', () => { showPosted = !showPosted; showList(); });
  const { esc } = deps;
  const dates = [...new Set(moments.map(m => m.date))];
  ul.innerHTML = dates.map(date => {
    const ms = shown.filter(m => m.date === date).reverse(), day = moments.find(m => m.date === date).day, [, mo, d] = date.split('-');
    const check = day ? dayChecklist(day, moments, entries) : [];
    const route = routeOf(date);
    return `<li class="pmday"><div><h4>${day ? day + '일차 · ' : ''}${+mo}/${+d}${route.length ? ' · ' + esc(route.join(' → ')) : ''}</h4>` +
      (check.length ? `<p class="pmcheck">대표 관광지 ${check.map(c => `<span data-state="${c.posted ? 'posted' : c.photos ? 'ready' : 'none'}">${esc(c.name)} ${c.posted ? '✓ 게시됨' : c.photos ? '· 초안 있음' : '· 사진 없음'}</span>`).join(' ')}</p>` : '') + '</div></li>' +
      ms.map(m => {
        const i = moments.indexOf(m), d = draftFor(m, globalThis.TOUR_PLACES), rec = recommend(m.photos, recommendCount(m));
        return `<li class="pmdraft"><div><p><span class="pmkind" data-kind="${m.kind}">${KIND[m.kind]}</span>${m.theme ? ` <span class="pmkind" data-kind="theme">${esc(m.theme)}</span>` : ''}${isPosted(m, entries) ? ' <span class="pmkind" data-kind="posted">게시됨</span>' : ''} <small>${esc(momentLabel(m))}</small></p>` +
          `<p class="pmtitle"><b>${esc(d.title)}</b></p><p class="pmbody">${esc(d.body)}</p><p class="pnote">${esc(d.tags)}</p>` +
          `<div class="pmstrip">${rec.length ? rec.map(p => `<span class="pph" data-path="${esc(p.path)}"></span>`).join('') : '<span class="pnote">추천할 사람 없는 사진이 없습니다. 직접 골라 주세요.</span>'}</div>` +
          `${m.uploadTimed ? `<p class="pnote">${m.uploadTimed}장은 촬영 정보가 없어 올린 시각 기준입니다.</p>` : ''}${m.inferred ? `<p class="pnote">${m.inferred}장은 위치 정보가 없어 가까운 시각(${INFER_MIN}분 안) 가족 사진 위치로 추정했습니다.</p>` : ''}` +
          `<p><button type="button" class="pbtn" data-i="${i}">인물 사진 고르고 다듬기</button></p></div></li>`;
      }).join('');
  }).join('');
  ul.querySelectorAll('.pmstrip .pph').forEach(el => thumb(el, el.dataset.path));
  ul.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => compose(moments[+b.dataset.i]); });
}

function compose(m) {
  free();
  const { esc } = deps, d = draftFor(m, globalThis.TOUR_PLACES);
  const rec = recommend(m.photos, recommendCount(m)), mine = pickable(m.photos, rec);
  const withPeople = m.photos.filter(p => p.scene === false).length, checking = m.photos.filter(p => p.scene == null).length;
  const chosen = new Set(rec.map(p => p.path));
  const cell = p => `<button type="button" class="pmpick" data-path="${esc(p.path)}" aria-pressed="${chosen.has(p.path)}" aria-label="${esc(`${p.taken_at.slice(11, 16)} ${p.by} 사진`)}"><span class="pph"></span><i>${esc(p.taken_at.slice(11, 16))}${p.taken_source === 'exif' ? '' : ' 올린 시각'}${p.inferred ? ' 위치 추정' : ''}</i></button>`;
  dlg.innerHTML = `<div class="pvbar"><button type="button" class="pbtn pclose">닫기</button><button type="button" class="pbtn pback">목록으로</button><b>게시물 초안</b></div>
<p class="pvst">${esc(momentLabel(m))}</p>
<h4>추천 사진 <small>사람이 나오지 않은 사진 중 가족 별·하트가 많은 사진, 비슷한 시각은 한 장씩. 눌러서 빼거나 넣기</small></h4>${rec.length ? `<div class="pmgrid" data-g="rec">${rec.map(cell).join('')}</div>` : '<p class="pnote">이 묶음에는 추천할 사람 없는 사진이 없습니다.</p>'}
<p class="pnote">${withPeople ? `사람(얼굴·뒷모습·손)이나 바코드가 보이는 사진 ${withPeople}장은 추천하지 않았습니다. 아래에서 직접 고르세요.` : ''}${checking ? ` 사람이 있는지 확인 중인 사진 ${checking}장은 추천에서 뺐습니다. 잠시 뒤 다시 열면 채워집니다.` : ''}</p>
<h4>직접 고르기(인물 사진·내 사진) 2~3장</h4>${mine.length ? `<div class="pmgrid" data-g="mine">${mine.map(cell).join('')}</div>` : '<p class="pnote">이 묶음에는 고를 인물 사진·내 사진이 없습니다.</p>'}
<label class="pmf">제목<input type="text" data-f="title" maxlength="80"></label>
<label class="pmf">글<textarea data-f="body" rows="3"></textarea></label>
<label class="pmf">태그<input type="text" data-f="tags"></label>
<p class="pmcount pnote" aria-live="polite"></p>
<p><button type="button" class="pbtn" data-go>글쓰기 화면에서 확인하기</button></p>
<p class="pnote">아직 게시되지 않습니다. 글쓰기 화면에서 [올리기] → [이대로 올리기]를 눌러야 가족에게 공개됩니다.</p>`;
  const f = k => dlg.querySelector(`[data-f="${k}"]`);
  f('title').value = d.title; f('body').value = d.body; f('tags').value = d.tags;
  dlg.querySelector('.pback').onclick = showList;
  dlg.querySelector('.pclose').onclick = () => dlg.close();
  const count = () => {
    const nm = mine.filter(p => chosen.has(p.path)).length;
    dlg.querySelector('.pmcount').textContent = `고른 사진 ${chosen.size}장(직접 고른 사진 ${nm}장)${mine.length && nm < 2 ? ' · 인물 사진·내 사진을 2~3장 골라 주세요' : ''}`;
    dlg.querySelector('[data-go]').disabled = !chosen.size;
  };
  dlg.querySelectorAll('.pmpick').forEach(b => {
    thumb(b.querySelector('.pph'), b.dataset.path);
    b.onclick = () => {
      const p = b.dataset.path, on = !chosen.has(p);
      if (on && b.closest('[data-g="mine"]') && mine.filter(x => chosen.has(x.path)).length >= PICK_MAX) return void (dlg.querySelector('.pmcount').textContent = `직접 고르는 사진은 ${PICK_MAX}장까지입니다.`);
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
  history.replaceState(null, ''); location.href = '/write.html';
}
