import { useMemo } from 'react';

import { useCorrections } from '@/hooks/useCorrections';
import { useMyPhotos } from '@/hooks/useMyPhotos';
import { useAuthStore } from '@/stores/authStore';
import { selectPlacedIds, selectPlacements } from '@/utils/photoSort';
import { readDraft } from '@/utils/postDraft';

const NO_IDS = [];

/**
 * 사용자가 지점에 직접 넣은(place 보정) 사진 ID를 주는 훅이에요(#299). 글 편집기가 "직접 넣은 사진"을 가려내는 데 써요.
 * 02와 03의 글 편집기(PostEditView · StopPostEditor)가 열릴 때 불러요.
 *
 * const placedIds = usePlacedPhotoIds(date, post?.photoIds);
 *
 * 의도:
 *  - 보정 목록은 my_data를 한 번 더 읽어서, 페이지가 아니라 편집기가 열릴 때 불러요(useCorrections가 한 번만 읽고 나눠 써요).
 *    글만 보는 사람에게는 요청이 늘지 않아요.
 *  - 보정을 아직 못 받았거나 실패했으면 넣은 사진을 몰라서 빈 값이에요. 편집기는 직접 넣은 사진 없이 열려요.
 *  - 이미 글에 붙은 사진(attachedIds)과 그 날짜의 임시본에 붙은 사진은 넣은 사진으로 쳐요. 보정을 받는 동안(또는 실패했을 때)
 *    붙은 사진이 사진 목록에서 빠져, 글을 저장하거나 [불러오기]로 임시본을 되살린 뒤 저장하면 말없이 떨어지는 걸 막아요.
 *    임시본은 PostEditor 안에서만 읽혀서(아래에서 그 지점의 사진을 고르는 이 훅보다 낮아서), 같은 임시본(readDraft)을
 *    여기서도 편집기가 열릴 때(날짜나 계정이 바뀔 때) 한 번 읽어요.
 *  - 이 ID들은 그 지점의 사진이면서 어느 글 날짜에도 속하지 않을 때만 의미가 있어요(selectAttachablePhotos).
 *    날짜가 있는 사진은 어차피 그날 사진이라 영향이 없고, 지점에서 빠졌거나 지워진 사진은 그냥 나오지 않아요(오류 없음).
 *    날짜 없는 사진을 붙일 수 있는 길은 넣은 사진뿐이라, 붙어 있었다면 넣은 사진이었던 거예요.
 *
 * @param {string} date 편집기의 현지 날짜 YYYY-MM-DD
 * @param {string[]} [attachedIds] 지금 글에 붙은 사진 ID
 * @returns {Set<string>}
 */
export function usePlacedPhotoIds(date, attachedIds = NO_IDS) {
  const userId = useAuthStore((state) => state.user?.id);
  const { corrections, status } = useCorrections();
  const { photos } = useMyPhotos();
  const attachedKey = JSON.stringify(attachedIds);
  const draftKey = useMemo(
    () => JSON.stringify((userId && readDraft(userId, date)?.photoIds) || NO_IDS),
    [userId, date],
  );

  return useMemo(() => {
    const placed =
      status === 'ready' ? selectPlacedIds(selectPlacements(corrections, photos)) : new Set();
    return new Set([...placed, ...JSON.parse(attachedKey), ...JSON.parse(draftKey)]);
  }, [status, corrections, photos, attachedKey, draftKey]);
}
