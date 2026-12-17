// 작성자 선택: 가족 구성원 + 직접 입력. 선택 결과는 author_name 그대로 저장한다(스키마 변경 없음).
export const FAMILY = ['아빠', '희은', '예은', '지영'];
export const CUSTOM = '__custom';

// 저장된 이름 → 셀렉트 값과 직접 입력칸 값
export function pickFromSaved(name) {
  const n = String(name || '').trim();
  if (!n) return { who: '', custom: '' };
  return FAMILY.includes(n) ? { who: n, custom: '' } : { who: CUSTOM, custom: n };
}
// 셀렉트 값 + 직접 입력칸 → 저장할 이름(없으면 '')
export function nameFromPick(who, custom) {
  if (who === CUSTOM) return String(custom || '').trim().slice(0, 20);
  return FAMILY.includes(who) ? who : '';
}
