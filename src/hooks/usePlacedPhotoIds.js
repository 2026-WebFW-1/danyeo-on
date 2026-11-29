import { useMemo } from 'react';

import { useCorrections } from '@/hooks/useCorrections';
import { useMyPhotos } from '@/hooks/useMyPhotos';
import { selectPlacedIds, selectPlacements } from '@/utils/photoSort';

const NO_IDS = [];

/**
 * 사용자가 지점에 직접 넣은(place 보정) 사진 ID를 주는 훅이에요(#299). 글 편집기가 "직접 넣은 사진"을 가려내는 데 써요.
 * 02와 03의 글 편집기(PostEditView · StopPostEditor)가 열릴 때 불러요.
 *
 * const placedIds = usePlacedPhotoIds(post?.photoIds);
 *
 * 의도:
 *  - 보정 목록은 my_data를 한 번 더 읽어서, 페이지가 아니라 편집기가 열릴 때 불러요(useCorrections가 한 번만 읽고 나눠 써요).
 *    글만 보는 사람에게는 요청이 늘지 않아요.
 *  - 보정을 아직 못 받았거나 실패했으면 넣은 사진을 몰라서 빈 값이에요. 편집기는 직접 넣은 사진 없이 열려요.
 *  - 이미 글에 붙은 사진(attachedIds)은 넣은 사진으로 쳐요. 보정을 받는 동안(또는 실패했을 때) 붙은 사진이 사진 목록에서
 *    빠져, 저장하면 말없이 떨어지는 걸 막아요. 날짜가 있는 사진은 어차피 그날 사진이라 영향이 없어요.
 *
 * @param {string[]} [attachedIds] 지금 글에 붙은 사진 ID
 * @returns {Set<string>}
 */
export function usePlacedPhotoIds(attachedIds = NO_IDS) {
  const { corrections, status } = useCorrections();
  const { photos } = useMyPhotos();
  const attachedKey = JSON.stringify(attachedIds);

  return useMemo(() => {
    const placed =
      status === 'ready' ? selectPlacedIds(selectPlacements(corrections, photos)) : new Set();
    return new Set([...placed, ...JSON.parse(attachedKey)]);
  }, [status, corrections, photos, attachedKey]);
}
