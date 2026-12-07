// 글 올리기 흐름(화면과 분리해 테스트한다).
// 사진을 하나씩 올리며 임시 저장에 기록하고, 끊긴 뒤 다시 부르면 이미 올린 사진은 건너뛴다.
// 사진은 위치가 아니라 파일 자체(이름·크기·수정 시각)로 기억해서, 중간에 사진을 빼도 엉뚱한 사진이 붙지 않는다.
const fileKey = f => typeof f === 'string' ? f : `${f.name}|${f.size}|${f.lastModified}`;
export async function submitEntry(form, api, draftStore, decode) {
  let draft = await draftStore.load();
  if (!draft) draft = { id: crypto.randomUUID(), uploaded: {}, next: 0 };
  let skipped = 0;
  for (const f of form.files) {
    const k = fileKey(f);
    if (draft.uploaded[k]) continue;
    let blob;
    try { blob = await decode(f); } catch { skipped++; continue; }
    const n = draft.next;
    draft.uploaded[k] = await api.uploadPhoto(draft.id, n, blob);
    draft.next = n + 1;
    await draftStore.save(draft);
  }
  const photos = form.files.map(fileKey).filter(k => draft.uploaded[k]).map(k => draft.uploaded[k]);
  const entry = { id: draft.id, day: form.day, place: form.place || null, title: form.title || '', body: form.body || '', photos,
    threads_status: form.threads ? 'pending' : 'off' };
  await api.saveEntry(entry);
  let threads = { status: 'off' };
  if (form.threads) {
    try { threads = await api.requestThreads(entry.id); }
    catch (e) { threads = { status: 'failed', error: String(e.message || e) }; }
  }
  await draftStore.clear();
  return { entry, skipped, threads };
}
