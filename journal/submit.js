// 글 올리기 흐름(화면과 분리해 테스트한다).
// 사진을 하나씩 올리며 임시 저장에 기록하고, 끊긴 뒤 다시 부르면 이미 올린 사진은 건너뛴다.
export async function submitEntry(form, api, draftStore, decode) {
  let draft = await draftStore.load();
  if (!draft) draft = { id: crypto.randomUUID(), uploaded: {} };
  let skipped = 0;
  for (let i = 0; i < form.files.length; i++) {
    if (draft.uploaded[i]) continue;
    let blob;
    try { blob = await decode(form.files[i]); } catch { skipped++; continue; }
    draft.uploaded[i] = await api.uploadPhoto(draft.id, i, blob);
    await draftStore.save(draft);
  }
  const photos = Object.keys(draft.uploaded).map(Number).sort((a, b) => a - b).map(i => draft.uploaded[i]);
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
