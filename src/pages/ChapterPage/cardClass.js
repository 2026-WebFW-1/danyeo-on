// 02 콜라주의 조각들이 같이 쓰는 모양이에요. 피그마 02의 글 카드·메모 카드·사진·스티커가 같은 값을 써요.
// 그림자는 Foundations에 토큰이 없어서 피그마 값을 그대로 적어요(01의 PANEL_STYLE과 같은 값이에요).
const SHADOW_CLASS = 'shadow-[0px_8px_24px_0px_rgba(0,0,0,0.07)]';

// 흰 바탕에 테두리가 있는 조각(글 카드 · 메모 카드 · 스티커)이에요.
export const CARD_CLASS = `rounded-xs border border-line bg-white ${SHADOW_CLASS}`;

// 사진 칸이에요. 피그마의 사진 틀도 테두리(1px)와 그림자가 있고, 그림이 그 안쪽을 채워요.
// 흰 바탕은 그림에 가려져서 두지 않아요. 그림이 안 열릴 때는 CollagePhoto의 회색 칸이 보여야 해요.
export const PHOTO_CLASS = `rounded-xs border border-line ${SHADOW_CLASS}`;

// 콜라주에서 조각에 마우스를 올리거나 초점이 가면(CollageItem의 group/piece) 줄 수 제한을 풀어 글 전체를 보여 줘요(#318).
// 줄바꿈도 이때는 쓴 그대로 보여요. 글이 아주 길면 카드가 화면을 넘지 않게 본문 칸 안에서 스크롤해요.
export const EXPAND_TEXT_CLASS =
  'group-hover/piece:line-clamp-none group-focus-within/piece:line-clamp-none group-hover/piece:whitespace-pre-line group-focus-within/piece:whitespace-pre-line';
export const EXPAND_SCROLL_CLASS =
  'group-hover/piece:max-h-90 group-focus-within/piece:max-h-90 group-hover/piece:overflow-y-auto group-focus-within/piece:overflow-y-auto';
