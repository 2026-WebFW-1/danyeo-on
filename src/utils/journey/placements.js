// group · buildJourney와 같게, 시간대가 없는 사진은 +09:00으로 봐요.
const DEFAULT_OFFSET = '+09:00';

/**
 * 사용자가 위치 없는 사진을 넣은 지점 하나예요. 지점은 기준 사진으로 가리켜요.
 *
 * @typedef {object} Placement
 * @property {string} photoId 지점에 넣을 사진
 * @property {string} correctionId 이 사진의 지점을 정한 place 보정. 되돌리기가 지워요
 * @property {{ photoId: string, at: number, lat: number, lng: number }} anchor 기준 사진.
 *   기준 사진을 07에서 빼도 지점을 찾게 시각(밀리초)과 좌표도 같이 들어요
 * @property {string[]} photoIds 이 사진의 지점을 정한 보정의 photoIds 전체. 저장된 그대로예요
 * @property {{ correctionId: string, photoIds: string[] }[]} earlier 이 사진을 앞서 정했다가 마지막 보정에 밀린 place 보정. 오래된 것이 앞이에요.
 *   같은 요청이 두 번 저장된 계정에서, 되돌리기가 똑같은 보정을 함께 지우게 알려 줘요
 */

/**
 * 시각과 위치가 다 있는 사진만 지점에 들어가요(group의 isLocated와 같은 기준). 기준 사진은 이런 사진이어야 해요.
 *
 * @param {import('@/types').Photo | undefined} photo
 * @returns {boolean}
 */
const isLocated = (photo) =>
  Boolean(photo?.takenAt) && Number.isFinite(photo.lat) && Number.isFinite(photo.lng);

/**
 * place 보정({ type: 'place', photoIds: [넣을 사진…, 기준 사진] })을 사진마다 어느 지점에 넣을지로 풀어요.
 * "이 사진들은 기준 사진과 같은 지점"이라는 뜻이고, 마지막 사진이 기준 사진이에요.
 *
 * 의도:
 *  - 같은 사진을 여러 번 정했으면 마지막 보정이 이겨요. 그 보정이 효력을 잃었으면 앞선 보정으로 돌아가지 않고
 *    지정 없음이에요(findPinnedHome과 같은 규칙).
 *  - 마지막 보정에 밀린 보정은 보정의 photoIds와 함께 earlier에 남겨요. 앞선 보정으로 돌아가지는 않고,
 *    같은 요청이 두 번 저장된 보정을 한 번에 되돌리는 데만 써요(#300).
 *  - 기준 사진을 영구 삭제하면 서버가 그 연결만 지워서(cascade) 넣을 사진만 남아요. 넣을 사진은 위치가 없는 사진이라,
 *    마지막 사진에 위치가 없으면 기준 사진이 지워진 것으로 보고 그 보정의 사진을 모두 지정 없음으로 돌려요.
 *  - 기준 사진은 제외 전 전체 사진에서 찾아요. 07에서 뺀 사진이어도 지정이 남아요(split · home과 같은 방식).
 *  - 위치가 있는 사진은 넣을 사진이 될 수 없어요. 이미 자기 지점이 있어서예요.
 *
 * @param {import('@/types').Correction[]} corrections 만든 순서
 * @param {Map<string, import('@/types').Photo>} photoById 제외 전 전체 사진
 * @returns {Placement[]} 처음 정한 순서. 사진마다 하나예요
 */
export function collectPlacements(corrections, photoById) {
  /** @type {Map<string, Placement | null>} */
  const byPhotoId = new Map();

  for (const correction of corrections) {
    if (correction.type !== 'place' || !Array.isArray(correction.photoIds)) continue;

    const anchorPhoto = photoById.get(correction.photoIds.at(-1));
    const anchor = isLocated(anchorPhoto)
      ? {
          photoId: anchorPhoto.id,
          at: Date.parse(`${anchorPhoto.takenAt}${anchorPhoto.offset ?? DEFAULT_OFFSET}`),
          lat: anchorPhoto.lat,
          lng: anchorPhoto.lng,
        }
      : null;

    for (const photoId of correction.photoIds) {
      const photo = photoById.get(photoId);
      if (!photo || isLocated(photo)) continue;
      const previous = byPhotoId.get(photoId);
      const earlier = previous
        ? [
            ...previous.earlier,
            { correctionId: previous.correctionId, photoIds: previous.photoIds },
          ]
        : [];
      byPhotoId.set(
        photoId,
        anchor && {
          photoId,
          correctionId: correction.id,
          anchor,
          photoIds: correction.photoIds,
          earlier,
        },
      );
    }
  }

  return [...byPhotoId.values()].filter(Boolean);
}
