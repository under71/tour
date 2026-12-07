// 글 지우기 순서: (원하면) 스레드 글 → 글 행 → 사진. 스레드 삭제가 실패하면 아무것도 지우지 않는다.
export async function removeEntry(entry, alsoThreads, ops) {
  if (alsoThreads && entry.threads_media_id) {
    const r = await ops.threads(entry.id);
    if (r?.status !== 'off') throw new Error('스레드 글을 지우지 못해 멈췄습니다: ' + (r?.error || '알 수 없는 오류'));
  }
  await ops.deleteRow(entry.id);
  if (entry.photos?.length) await ops.removePhotos(entry.photos);
}
