import { SORT_THUMB_COUNT } from '@/constants/photoSort';
import { formatDateRange } from '@/utils/formatDateRange';
import { formatNo } from '@/utils/formatNo';
import { collectMergeSpans } from '@/utils/journey/mergeSpans';
import { collectPlacements } from '@/utils/journey/placements';
import { toLocalDate } from '@/utils/localDate';

/**
 * 07a 여행 표의 도시 칩 하나예요.
 *
 * @typedef {object} SortCityChip
 * @property {string} id 지점 ID
 * @property {string} city 예: '방콕'
 * @property {number} days 머문 날 수
 * @property {boolean} isTransit 경유로 표시한 지점. 흐리게 그리고 되돌릴 수 있어요
 * @property {boolean} isTransitCandidate 경유로 보이는 지점(공항 근처에 잠깐 머묾). 경유로 표시할지 물어봐요
 * @property {string} from 이 지점 첫 사진의 시각(시간대 포함). 경유 감지 안내가 날짜와 머문 시간을 적어요
 * @property {string} to 이 지점 마지막 사진의 시각
 * @property {import('@/types').PhotoRef[]} photos 이 지점에 남아 있는 사진. 경유로 처리할 때 모두 transit 보정에 넣어요
 * @property {string[]} transitCorrectionIds 이 지점을 경유로 만든 transit 보정. 되돌리기가 지워요
 */

/**
 * 07a 여행 표의 줄 하나예요.
 *
 * @typedef {object} SortTripRow
 * @property {string} id 여행 ID(그 여행 첫 사진의 ID)
 * @property {string} no 예: '02'
 * @property {string} name 마지막 이름 보정이 있으면 그 이름, 없으면 Journey의 이름
 * @property {string} dateRange 예: '2024.11.08 — 11.16'
 * @property {SortCityChip[]} cities 사진을 모두 뺀 지점은 빼요. 경유 지점은 isTransit으로 들어 있어요
 * @property {import('@/types').PhotoRef[]} thumbs 앞에서부터 SORT_THUMB_COUNT장
 * @property {number} photoCount 경유 지점의 사진은 빼요(selectTripStats와 같은 기준)
 * @property {import('@/types').PhotoRef[]} photos ⋯로 펼쳐 뺄 수 있는 사진. 경유 지점의 사진도 들어 있어요
 * @property {string | null} renameAnchorId 지금 이름을 정한 rename의 기준 사진. 자동 이름이면 null
 * @property {string[]} splitCorrectionIds 이 여행을 앞 여행에서 떼어 낸 split 보정. [나누기 취소]가 지워요
 * @property {string | null} mergeWithPreviousId 지금 합칠 수 있는 바로 앞 여행 ID
 * @property {string[]} mergeCorrectionIds 이 줄 안의 지점을 이어 놓은 보정 ID
 * @property {boolean} isMergingWithPrevious 보정은 저장됐고 표에는 두 줄이 남아 있어요
 * @property {string[]} splittingPhotoIds 나누기를 저장했지만 다시 계산하기 전이라 아직 이 여행 안에 있는 사진
 * @property {string[]} placedPhotoIds 07b에서 지점에 직접 넣은 위치 없는 사진. 찍은 시각이 없거나 여행 기간 밖일 수 있어서
 *   나누기 · 합치기의 기준 사진으로 쓰지 않아요
 */

/**
 * 07 제외한 사진 탭의 사진 하나예요.
 *
 * @typedef {object} ExcludedPhoto
 * @property {string} id 사진 ID
 * @property {string | null} fileKey 사진을 못 받았거나 없는 사진이면 null(회색 칸)
 * @property {string | null} takenAt 현지 촬영 시각. 모르면 null
 * @property {string[]} correctionIds 이 사진을 뺀 exclude 보정. 서버가 사진마다 하나만 저장해서(BE #8) 보통 하나예요
 */

const isExclude = (correction) => correction.type === 'exclude';
const isSplit = (correction) => correction.type === 'split';
const isTransit = (correction) => correction.type === 'transit';

// group · buildJourney와 같게, 시간대가 없는 사진은 +09:00으로 봐요.
const DEFAULT_OFFSET = '+09:00';
const toTakenMs = (photo) => Date.parse(`${photo.takenAt}${photo.offset ?? DEFAULT_OFFSET}`);

// 날짜 없는 사진 묶음의 열쇠예요.
const NO_DATE_KEY = 'none';

/**
 * 지금 빠져 있는 사진 ID예요.
 *
 * 보정을 저장하면 Journey를 다시 계산하는 데 20초쯤 걸려서, 그동안 journey.excluded는 앞 값이에요.
 * 보정을 다 불러왔으면 보정 목록이 기준이에요. 뺀 사진은 바로 들어가고, 복구한 사진은 바로 빠져요.
 * 불러오기 전(null)에는 Journey의 값을 써요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {import('@/types').Correction[] | null} corrections 다 불러오기 전이면 null
 * @returns {Set<string>}
 */
export function selectExcludedIds(journey, corrections) {
  if (!corrections) return new Set(journey?.excluded ?? []);
  // 사진을 영구 삭제하면 exclude가 photoId 없이 남을 수 있어요. 개수에 세지 않게 걸러요.
  return new Set(
    corrections
      .filter(isExclude)
      .map((correction) => correction.photoId)
      .filter(Boolean),
  );
}

/**
 * 지금 경유로 표시된 사진 ID예요. 이 사진이 하나라도 든 지점이 경유 지점이에요(buildJourney와 같은 규칙).
 *
 * selectExcludedIds와 같은 이유로, 보정을 다 불러왔으면 보정 목록이 기준이에요. 경유로 표시하거나 되돌리면 바로 바뀌어요.
 * 불러오기 전(null)에는 Journey의 경유 지점을 써요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {import('@/types').Correction[] | null} corrections 다 불러오기 전이면 null
 * @returns {Set<string>}
 */
export function selectTransitPhotoIds(journey, corrections) {
  if (!corrections) {
    const transitStops = journey?.stops.filter((stop) => stop.transit) ?? [];
    return new Set(transitStops.flatMap((stop) => stop.photoIds));
  }
  // 사진이 지워진 보정은 photoIds가 비어 있을 수 있어요.
  return new Set(corrections.filter(isTransit).flatMap((correction) => correction.photoIds ?? []));
}

/**
 * split 보정마다 나누는 시각을 붙여요. buildJourney처럼 뺀 사진도 찾아서, 나눈 자리의 사진을 빼도 시각이 남아요.
 *
 * @param {import('@/types').Correction[]} corrections
 * @param {Map<string, import('@/types').Photo>} photoById
 * @returns {{ id: string, photoId: string, at: number }[]} 사진을 못 찾았거나 시각이 없는 보정은 빠져요
 */
function collectSplits(corrections, photoById) {
  return corrections.filter(isSplit).flatMap((correction) => {
    const photo = photoById.get(correction.beforePhotoId);
    if (!photo?.takenAt) return [];
    return [{ id: correction.id, photoId: photo.id, at: toTakenMs(photo) }];
  });
}

/**
 * 07a 여행 표의 줄을 만들어요. journey가 없으면 빈 배열이에요.
 *
 * 이름과 뺀 사진은 보정 목록으로 덮어 보여 줘요. buildJourney와 같은 규칙(그 여행 사진에 걸린 마지막 rename,
 * 뺀 사진은 지점에서 빠짐)이라 계산이 끝나 Journey가 바뀌어도 같은 값이에요.
 * 복구한 사진은 어느 지점에 들어갈지 계산해야 알 수 있어서, 계산이 끝난 뒤에 돌아와요.
 * 나누기도 계산이 끝나야 줄이 둘이 돼요. 그 전에는 나눌 사진을 splittingPhotoIds로 알려요.
 * 나눠진 뒤에는 나누는 시각이 앞 여행이 끝난 뒤 ~ 이 여행 첫 사진 사이인 split을 이 여행의 splitCorrectionIds로 봐요.
 * 경유도 보정 목록으로 덮어요(transitPhotoIds). 경유 지점은 도시 칩에 흐리게 남겨 되돌릴 수 있게 하고, 썸네일과 장수에서는 빼요.
 * 경유 후보는 그 여행에 다른 도시가 남을 때만 알려요. 하나뿐인 도시를 경유로 바꾸면 도시 없는 여행이 돼요.
 * 합칠 수 있는지는 직접 넣은 사진(placedPhotoIds)을 뺀 양쪽 끝 사진의 시각으로 봐요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {import('@/types').Correction[]} corrections
 * @param {import('@/types').Photo[]} photos 썸네일의 fileKey를 찾을 사진 전부. 못 받았으면 빈 배열(회색 칸)
 * @param {Set<string>} excludedIds selectExcludedIds의 값
 * @param {Set<string>} [transitPhotoIds] selectTransitPhotoIds의 값. 안 주면 Journey의 경유 지점이에요
 * @param {Set<string>} [transitCandidateIds] selectTransitCandidateIds의 값. 안 주면 후보가 없어요
 * @returns {SortTripRow[]}
 */
export function selectSortTrips(
  journey,
  corrections,
  photos,
  excludedIds,
  transitPhotoIds = selectTransitPhotoIds(journey, null),
  transitCandidateIds = new Set(),
) {
  if (!journey) return [];

  const stopById = new Map(journey.stops.map((stop) => [stop.id, stop]));
  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  const merges = collectMergeSpans(corrections, photoById, excludedIds);
  const renames = corrections.filter((correction) => correction.type === 'rename');
  const toRef = (id) => ({ id, fileKey: photoById.get(id)?.fileKey ?? null });
  const keptPhotoIds = (stop) => stop.photoIds.filter((id) => !excludedIds.has(id));
  const splits = collectSplits(corrections, photoById);
  const splitPhotoIds = new Set(splits.map((item) => item.photoId));
  const transits = corrections.filter(isTransit);
  const isTransitStop = (stop) => keptPhotoIds(stop).some((id) => transitPhotoIds.has(id));
  const placedIds = selectPlacedIds(collectPlacements(corrections, photoById));

  const trips = journey.trips.map((trip, index) => {
    const tripStops = trip.stopIds.map((id) => stopById.get(id)).filter(Boolean);
    // buildJourney의 nameTrip처럼 경유 지점의 사진도 이 여행의 사진으로 봐요.
    const tripPhotoIds = new Set(tripStops.flatMap((stop) => stop.photoIds));
    const rename = renames.findLast((correction) => tripPhotoIds.has(correction.anchorPhotoId));
    const shownStops = tripStops.filter((stop) => keptPhotoIds(stop).length > 0);
    const cityStops = shownStops.filter((stop) => !isTransitStop(stop));
    const cityPhotoIds = cityStops.flatMap(keptPhotoIds);
    const cities = shownStops.map((stop) => {
      const photoIds = keptPhotoIds(stop);
      const isTransitNow = isTransitStop(stop);
      return {
        id: stop.id,
        city: stop.city,
        days: stop.days,
        isTransit: isTransitNow,
        isTransitCandidate:
          !isTransitNow && cityStops.length > 1 && transitCandidateIds.has(stop.id),
        from: stop.from,
        to: stop.to,
        photos: photoIds.map(toRef),
        transitCorrectionIds: transits
          .filter((correction) => correction.photoIds?.some((id) => photoIds.includes(id)))
          .map((correction) => correction.id),
      };
    });
    const tripPhotos = tripStops.flatMap(keptPhotoIds).map(toRef);
    const prevTrip = journey.trips[index - 1];
    const splitCorrectionIds = prevTrip
      ? splits
          .filter(({ at }) => Date.parse(prevTrip.to) < at && at <= Date.parse(trip.from))
          .map((item) => item.id)
      : [];

    const isMergingWithPrevious =
      Boolean(prevTrip) &&
      splitCorrectionIds.length === 0 &&
      merges.some(
        ({ photoIds: [left, right] }) =>
          tripPhotoIds.has(right) &&
          prevTrip.stopIds.some((id) => stopById.get(id)?.photoIds.includes(left)),
      );
    // 나중에 올린 사진 때문에 두 기준 사진이 한 지점에 들어가도 취소할 수 있어요.
    const mergeCorrectionIds = merges
      .filter(({ photoIds }) => photoIds.every((id) => tripPhotoIds.has(id)))
      .map((merge) => merge.id);
    return {
      id: trip.id,
      name: rename?.name ?? trip.name,
      renameAnchorId: rename?.anchorPhotoId ?? null,
      dateRange: formatDateRange(trip.from, trip.to),
      cities,
      thumbs: cityPhotoIds.slice(0, SORT_THUMB_COUNT).map(toRef),
      photoCount: cityPhotoIds.length,
      photos: tripPhotos,
      isMergingWithPrevious,
      mergeCorrectionIds,
      splitCorrectionIds,
      placedPhotoIds: tripPhotos
        .filter((photo) => placedIds.has(photo.id))
        .map((photo) => photo.id),
      // 첫 사진 앞에서는 나눌 수 없어서, 첫 사진은 빼고 봐요.
      splittingPhotoIds: tripPhotos
        .slice(1)
        .filter((photo) => splitPhotoIds.has(photo.id))
        .map((photo) => photo.id),
    };
  });

  // 사진을 모두 뺀 여행은 다시 계산하면 사라져요. 번호도 그 여행을 빼고 다시 매겨요.
  return trips
    .flatMap((trip, index) => {
      if (trip.photos.length === 0) return [];
      const previous = trips[index - 1];
      const left = photoById.get(findMergeAnchor(previous, 'last')?.id);
      const right = photoById.get(findMergeAnchor(trip, 'first')?.id);
      const canMerge =
        left?.takenAt &&
        right?.takenAt &&
        toTakenMs(left) < toTakenMs(right) &&
        trip.splitCorrectionIds.length === 0 &&
        !trip.isMergingWithPrevious;
      return [{ ...trip, mergeWithPreviousId: canMerge ? previous.id : null }];
    })
    .map((trip, index) => ({ ...trip, no: formatNo(index + 1) }));
}

/**
 * 07a에서 사진 하나를 뺄 때 저장할 보정이에요.
 *
 * 빼는 사진이 지금 이름을 정한 rename의 기준 사진이면, 남은 사진을 기준으로 같은 이름을 먼저 다시 걸어요.
 * buildJourney는 뺀 사진을 먼저 지우고 남은 사진에서 rename의 기준 사진을 찾아서, 그대로 빼면 다시 계산할 때 이름이
 * 자동 이름으로 돌아가요. 이름을 먼저 저장해야 빼기가 실패해도 이름이 남아요(useCorrectionStore.addMany가 차례로 보내요).
 *
 * @param {SortTripRow} trip
 * @param {string} photoId
 * @returns {import('@/types').CorrectionInput[]}
 */
export function buildTripExcludeInputs(trip, photoId) {
  const exclude = { type: 'exclude', photoId };
  if (trip.renameAnchorId !== photoId) return [exclude];

  // 직접 넣은 사진은 되돌리면 이 여행에서 나가서, 남는 사진 중 직접 넣지 않은 사진에 먼저 걸어요.
  const rest = trip.photos.filter((photo) => photo.id !== photoId);
  const nextAnchor = rest.find((photo) => !trip.placedPhotoIds?.includes(photo.id)) ?? rest[0];
  // 마지막 사진이면 여행이 사라져서 이름을 옮길 곳이 없어요.
  if (!nextAnchor) return [exclude];
  return [{ type: 'rename', anchorPhotoId: nextAnchor.id, name: trip.name }, exclude];
}

/**
 * 07a에서 여행 이름을 바꿀 때 저장할 보정이에요. 기준 사진은 그 여행에 남아 있는 첫 사진이에요(직접 넣은 사진은 건너뛰어요).
 *
 * 여행 ID(첫 사진)는 그 사진을 뺀 뒤에도 다시 계산이 끝날 때까지 그대로라, 여행 ID에 걸면 buildJourney가 뺀 사진을
 * 먼저 지운 뒤 rename을 찾지 못해 이름이 자동 이름으로 돌아가요.
 *
 * @param {SortTripRow} trip
 * @param {string} name
 * @returns {import('@/types').CorrectionInput}
 */
export function buildTripRenameInput(trip, name) {
  // 사진이 하나도 없는 여행은 표에 없어서(selectSortTrips) photos[0]은 늘 있어요.
  // 직접 넣은 사진은 되돌리면 이 여행에서 나가서, 직접 넣지 않은 첫 사진에 걸어요.
  const anchor =
    trip.photos.find((photo) => !trip.placedPhotoIds?.includes(photo.id)) ?? trip.photos[0];
  return { type: 'rename', anchorPhotoId: anchor.id, name };
}

/**
 * @param {SortTripRow | undefined} previous 표에서 앞선 줄
 * @param {SortTripRow | undefined} next 표에서 뒤따르는 줄
 * @returns {import('@/types').CorrectionInput | null}
 */
export function buildTripMergeInput(previous, next) {
  if (!previous || next?.mergeWithPreviousId !== previous.id) return null;
  return {
    type: 'merge',
    photoIds: [findMergeAnchor(previous, 'last').id, findMergeAnchor(next, 'first').id],
  };
}

/**
 * 합칠 때 기준으로 쓸 그 여행의 끝 사진이에요. 직접 넣은 사진은 건너뛰어요.
 * 직접 넣은 사진은 지점의 첫 사진과 마지막 사진 사이에 놓이지만(group의 orderStopPhotos), 지점에 사진이 한 장뿐이거나
 * 끝 사진을 방금 뺐으면 줄의 끝에 올 수 있어요.
 *
 * @param {Pick<SortTripRow, 'photos' | 'placedPhotoIds'> | undefined} trip
 * @param {'first' | 'last'} end
 * @returns {import('@/types').PhotoRef | undefined}
 */
function findMergeAnchor(trip, end) {
  if (!trip) return undefined;
  const isAnchor = (photo) => !trip.placedPhotoIds.includes(photo.id);
  return end === 'first' ? trip.photos.find(isAnchor) : trip.photos.findLast(isAnchor);
}

/**
 * 07 탭마다 붙는 개수예요. journey가 없으면 모두 0이에요. 뺀 사진은 위치 확인 필요에서 빠져요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {SortTripRow[]} trips selectSortTrips의 값. 사진을 모두 뺀 여행은 이미 빠져 있어요
 * @param {Set<string>} excludedIds selectExcludedIds의 값
 * @param {Set<string>} [placedIds] selectPlacedIds의 값. 지점에 넣은 사진도 위치 확인 필요에서 빠져요
 * @returns {{ trips: number, unlocated: number, excluded: number }}
 */
export function selectSortCounts(journey, trips, excludedIds, placedIds = new Set()) {
  if (!journey) return { trips: 0, unlocated: 0, excluded: 0 };

  return {
    trips: trips.length,
    unlocated: journey.unlocated.filter((id) => !excludedIds.has(id) && !placedIds.has(id)).length,
    excluded: excludedIds.size,
  };
}

/**
 * 제외한 사진 탭의 목록이에요. 최근에 뺀 사진이 앞이에요.
 * 같은 사진의 exclude가 여럿이면 하나로 묶어, [복구]가 모두 지우게 해요. 서버가 사진마다 하나만 저장하지만(BE #8) 남아 있어도 복구되게 둬요.
 *
 * @param {import('@/types').Correction[]} corrections
 * @param {import('@/types').Photo[]} photos
 * @returns {ExcludedPhoto[]}
 */
export function selectExcludedPhotos(corrections, photos) {
  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  /** @type {Map<string, ExcludedPhoto>} */
  const byPhotoId = new Map();

  // 뒤에서부터 보면 마지막으로 뺀 순서가 돼요.
  for (const correction of corrections.toReversed()) {
    if (!isExclude(correction)) continue;
    // 사진을 영구 삭제하면 사진 연결만 같이 지워져서(cascade) photoId가 null인 exclude가 남아요. 보여 줄 사진이 없어 건너뛰어요.
    if (!correction.photoId) continue;
    const existing = byPhotoId.get(correction.photoId);
    if (existing) {
      existing.correctionIds.push(correction.id);
      continue;
    }
    const photo = photoById.get(correction.photoId);
    byPhotoId.set(correction.photoId, {
      id: correction.photoId,
      fileKey: photo?.fileKey ?? null,
      takenAt: photo?.takenAt ?? null,
      correctionIds: [correction.id],
    });
  }

  return [...byPhotoId.values()];
}

/**
 * 보정이 가리키는 사진 하나를 다른 사진으로 바꾸는 일이에요. 보정 id와 만든 시각은 그대로예요.
 *
 * @typedef {object} AnchorMove
 * @property {string} correctionId
 * @property {string} fromPhotoId 지금 가리키는 사진. 지울 사진이거나, merge에서는 이미 빠진 다른 기준 사진
 * @property {string} toPhotoId 대신 가리킬 사진
 */

/**
 * 뺀 사진을 영구 삭제하기 전에, 그 사진을 기준으로 건 split · merge를 옮길 사진을 찾아요.
 * 사진을 지우면 보정의 사진 연결이 같이 지워져서(cascade) split · merge가 사라지고, 나눈 여행이 다시 붙거나
 * 합친 여행이 다시 갈라져요. 지우기 전에 같은 결과가 나오는 사진으로 옮겨 두면 여행이 그대로예요.
 *
 * 의도:
 *  - split은 그 사진 바로 다음에 찍은 사진으로 옮겨요. 그 사진은 이미 빠져 있어서, 앞 여행의 마지막 사진과
 *    다음 여행의 첫 사진 사이라는 나누는 자리가 그대로예요(group의 findSplitsBetween). 다음 사진이 없으면
 *    나눌 뒤 여행이 없어서 옮기지 않아요.
 *  - merge는 collectMergeSpans가 지금 대신 쓰고 있는 사진(양쪽 여행에 남은 사진)으로 옮겨요. 지울 사진을 기준으로
 *    건 merge와, 지울 사진이 기준이 아니어도 지운 뒤 span이 달라지는 merge만 옮겨요. 기준이 빠진 merge는 합칠 때의
 *    사진 전부로 여행을 다시 묶어 대신 쓸 사진을 찾는데, 지울 사진이 그 묶음을 이어 주고 있었다면 지운 뒤에는
 *    못 찾아 합친 여행이 갈라져서예요(#232). 옮길 때는 그 merge에서 빠진 기준만 옮겨요.
 *    지운 뒤에도 span이 같은 merge는 옮기지 않아요. 옮긴 기준은 그 사진을 [복구]해도 돌아오지 않아서, 상관없는
 *    사진을 지울 때 옮겨 두면 나중에 원래 기준을 복구했을 때 여행이 다르게 묶여요.
 *    합치기가 지금 효과가 없으면(한쪽 여행이 다 빠짐) 옮기지 않아요.
 *  - rename은 빼기할 때 이미 남은 사진으로 옮겨서(buildTripExcludeInputs), mode는 뺀 사진이 지점에 없어
 *    지금도 효과가 없어서 옮기지 않아요.
 *
 * @param {string} photoId 지울 사진. 이미 빠져 있어야 해요
 * @param {import('@/types').Correction[]} corrections 만든 순서
 * @param {import('@/types').Photo[]} photos 사진 전부
 * @param {Set<string>} excludedIds selectExcludedIds의 값
 * @returns {AnchorMove[]}
 */
export function buildAnchorMoves(photoId, corrections, photos, excludedIds) {
  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  const nextPhoto = findNextPhoto(photoById.get(photoId), photos);
  const spanNow = mapSpans(collectMergeSpans(corrections, photoById, excludedIds));
  const keptPhotoById = new Map(photoById);
  keptPhotoById.delete(photoId);

  // 기준 사진이 빠진 쪽을 지금 대신 쓰는 사진으로 옮겨요. 빠지지 않은 기준은 span과 같아서 그대로예요.
  const toSpanMoves = (correction) => {
    const span = spanNow.get(correction.id);
    if (!span) return [];
    return correction.photoIds.flatMap((fromPhotoId, side) => {
      const toPhotoId = span.photoIds[side];
      return excludedIds.has(fromPhotoId) && toPhotoId !== fromPhotoId
        ? [{ correctionId: correction.id, fromPhotoId, toPhotoId }]
        : [];
    });
  };

  const moves = corrections.flatMap((correction) => {
    if (isSplit(correction) && correction.beforePhotoId === photoId) {
      const toPhotoId = nextPhoto?.id;
      return toPhotoId && toPhotoId !== photoId
        ? [{ correctionId: correction.id, fromPhotoId: photoId, toPhotoId }]
        : [];
    }
    if (correction.type === 'merge' && correction.photoIds?.includes(photoId)) {
      return toSpanMoves(correction);
    }
    return [];
  });

  // 지울 사진이 기준이 아니어도, 그 사진이 합칠 때의 여행을 이어 주던 merge는 지운 뒤 span이 달라져요(#232).
  // 지운 뒤를 미리 계산해 달라지는 merge만 옮겨요. 옮긴 merge는 다른 merge의 계산을 바꾸지 않지만, 혹시 몰라 더 없을 때까지 봐요.
  for (let round = 0; round < corrections.length; round += 1) {
    const moved = applyAnchorMoves(corrections, moves);
    const spanAfter = mapSpans(
      collectMergeSpans(cascadeDeletedPhoto(moved, photoId), keptPhotoById, excludedIds),
    );
    const added = moved
      .filter(
        (correction) =>
          correction.type === 'merge' &&
          Array.isArray(correction.photoIds) &&
          !isSameSpan(spanNow.get(correction.id), spanAfter.get(correction.id)),
      )
      .flatMap(toSpanMoves);
    if (added.length === 0) break;
    moves.push(...added);
  }
  return moves;
}

/** @param {{id: string, photoIds: string[]}[]} spans */
const mapSpans = (spans) => new Map(spans.map((span) => [span.id, span]));

/**
 * @param {{photoIds: string[]} | undefined} a
 * @param {{photoIds: string[]} | undefined} b
 */
const isSameSpan = (a, b) =>
  a === b || (!!a && !!b && a.photoIds[0] === b.photoIds[0] && a.photoIds[1] === b.photoIds[1]);

/**
 * move를 보정에 반영한 모양이에요. correctionStore가 옮긴 뒤 갖게 될 보정과 같아요.
 *
 * @param {import('@/types').Correction[]} corrections
 * @param {AnchorMove[]} moves
 * @returns {import('@/types').Correction[]}
 */
function applyAnchorMoves(corrections, moves) {
  return moves.reduce(
    (current, move) =>
      current.map((correction) => {
        if (correction.id !== move.correctionId) return correction;
        if (isSplit(correction)) return { ...correction, beforePhotoId: move.toPhotoId };
        return {
          ...correction,
          photoIds: correction.photoIds.map((id) =>
            id === move.fromPhotoId ? move.toPhotoId : id,
          ),
        };
      }),
    corrections,
  );
}

/**
 * 사진을 지운 뒤 my_data가 돌려줄 보정이에요. 지운 사진을 가리키던 연결이 같이 지워져요(cascade).
 *
 * @param {import('@/types').Correction[]} corrections
 * @param {string} photoId
 * @returns {import('@/types').Correction[]}
 */
export function cascadeDeletedPhoto(corrections, photoId) {
  return corrections.map((correction) => {
    if (correction.type === 'exclude' && correction.photoId === photoId) {
      return { ...correction, photoId: null };
    }
    if (isSplit(correction) && correction.beforePhotoId === photoId) {
      return { ...correction, beforePhotoId: null };
    }
    // home은 merge처럼 지운 사진만 빠져요. 빈 photoIds는 자동 판단으로 돌아가요(findPinnedHome).
    // place도 지운 사진만 빠져요. 기준 사진이 빠지면 넣은 사진이 위치 확인 필요로 돌아가요(collectPlacements).
    if (
      (correction.type === 'merge' || correction.type === 'home' || correction.type === 'place') &&
      Array.isArray(correction.photoIds)
    ) {
      return { ...correction, photoIds: correction.photoIds.filter((id) => id !== photoId) };
    }
    return correction;
  });
}

/**
 * 옮긴 것을 되돌리는 move예요. 사진을 지우지 못했을 때 기준을 원래 사진으로 돌려놓을 때 써요.
 *
 * @param {AnchorMove} move
 * @returns {AnchorMove}
 */
export const invertAnchorMove = ({ correctionId, fromPhotoId, toPhotoId }) => ({
  correctionId,
  fromPhotoId: toPhotoId,
  toPhotoId: fromPhotoId,
});

/**
 * 그 사진 다음에 찍은 사진이에요. 같은 시각이면 어느 것이든 나누는 자리가 같아요.
 *
 * @param {import('@/types').Photo | undefined} photo
 * @param {import('@/types').Photo[]} photos
 * @returns {import('@/types').Photo | null} 시각을 모르거나 뒤에 찍은 사진이 없으면 null
 */
function findNextPhoto(photo, photos) {
  if (!photo?.takenAt) return null;
  const at = toTakenMs(photo);
  let next = null;
  for (const candidate of photos) {
    if (candidate.id === photo.id || !candidate.takenAt) continue;
    const candidateAt = toTakenMs(candidate);
    if (candidateAt >= at && (!next || candidateAt < toTakenMs(next))) next = candidate;
  }
  return next;
}

/**
 * 07b 위치 확인 필요의 날짜 묶음 하나예요.
 *
 * @typedef {object} UnlocatedGroup
 * @property {string} key 'YYYY-MM-DD' 또는 날짜가 없으면 'none'
 * @property {string | null} date 예: '2025.01.04'. 날짜가 없으면 null
 * @property {import('@/types').PhotoRef[]} photos 찍은 순서
 */

/**
 * 위치가 없어 지점에 못 넣은 사진(journey.unlocated)을 찍은 날짜별로 묶어요.
 * 날짜 순서이고, 날짜가 없는 사진은 맨 뒤 "날짜 없음" 묶음이에요. 뺀 사진은 바로 빠져요(selectExcludedIds).
 * 지점에 넣은 사진도 바로 빠져요(selectPlacedIds). 되돌린 사진은 다시 계산이 끝난 뒤에 돌아와요.
 * 사진을 못 받았으면 날짜를 알 수 없어서 모두 날짜 없음 묶음에 들어가요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {import('@/types').Photo[]} photos
 * @param {Set<string>} excludedIds
 * @param {Set<string>} [placedIds]
 * @returns {UnlocatedGroup[]}
 */
export function selectUnlocatedGroups(journey, photos, excludedIds, placedIds = new Set()) {
  if (!journey) return [];

  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  /** @type {Map<string, { takenAt: string | null, ref: import('@/types').PhotoRef }[]>} */
  const byDate = new Map();

  for (const id of journey.unlocated) {
    if (excludedIds.has(id) || placedIds.has(id)) continue;
    const photo = photoById.get(id);
    const takenAt = photo?.takenAt ?? null;
    const key = takenAt ? toLocalDate(takenAt) : NO_DATE_KEY;
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push({ takenAt, ref: { id, fileKey: photo?.fileKey ?? null } });
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => {
      if (a === NO_DATE_KEY) return 1;
      if (b === NO_DATE_KEY) return -1;
      return a.localeCompare(b);
    })
    .map(([key, items]) => ({
      key,
      date: key === NO_DATE_KEY ? null : formatDateRange(key, key),
      // takenAt은 시간대 없는 현지 시각이라 글자 순서가 곧 시각 순서예요.
      photos: items
        .toSorted((a, b) => (a.takenAt ?? '').localeCompare(b.takenAt ?? ''))
        .map((item) => item.ref),
    }));
}

/**
 * 지점에 직접 넣은 위치 없는 사진이에요(place 보정). 보정을 저장하면 바로 들어가고, 되돌리면 바로 빠져요.
 * 사진을 못 받았으면 기준 사진을 확인할 수 없어서 빈 배열이에요.
 *
 * @param {import('@/types').Correction[]} corrections
 * @param {import('@/types').Photo[]} photos
 * @returns {import('@/utils/journey/placements').Placement[]}
 */
export function selectPlacements(corrections, photos) {
  return collectPlacements(corrections, new Map(photos.map((photo) => [photo.id, photo])));
}

/**
 * @param {import('@/utils/journey/placements').Placement[]} placements selectPlacements의 값
 * @returns {Set<string>} 지점에 넣은 사진 ID
 */
export function selectPlacedIds(placements) {
  return new Set(placements.map((placement) => placement.photoId));
}

/**
 * 07b에서 위치 없는 사진을 넣을 수 있는 내 지점 하나예요.
 *
 * @typedef {object} StopOption
 * @property {string} id 지점 ID
 * @property {string} city 예: '시드니'
 * @property {string} country 예: '호주'
 * @property {string} from 이 지점 첫 사진의 날짜. 예: '2026-01-10'
 * @property {string} to 이 지점 마지막 사진의 날짜
 * @property {string} dateRange 머문 기간. 예: '2026.01.10 — 01.14'. 같은 도시를 두 번 들렀을 때 이걸로 구분해요
 * @property {number} photoCount 남아 있는 사진 수
 * @property {string | null} coverFileKey
 * @property {string | null} anchorPhotoId place 보정의 기준 사진으로 쓸, 이 지점에 남은 위치 있는 사진.
 *   사진을 못 받아 모르면 null이고 고를 수 없어요
 */

/**
 * 07b에서 고를 수 있는 내 지점 목록이에요. 여행한 순서예요.
 * 경유 지점은 지도와 기록에서 건너뛰는 곳이라 빼고, 집 지점은 Journey의 지점에 없어서 없어요.
 * 기준 사진은 지금 빠져 있지 않은 사진에서 골라요. 뺀 사진이어도 계산은 지점을 찾지만(group의 findStopNear),
 * 남아 있는 사진이면 찾을 필요가 없어요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {import('@/types').Photo[]} photos
 * @param {Set<string>} excludedIds selectExcludedIds의 값
 * @returns {StopOption[]}
 */
export function selectStopOptions(journey, photos, excludedIds) {
  if (!journey) return [];

  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  const isAnchor = (id) => {
    const photo = photoById.get(id);
    return (
      !excludedIds.has(id) &&
      Boolean(photo?.takenAt) &&
      Number.isFinite(photo.lat) &&
      Number.isFinite(photo.lng)
    );
  };

  return journey.stops.flatMap((stop) => {
    const photoIds = stop.photoIds.filter((id) => !excludedIds.has(id));
    if (stop.transit || photoIds.length === 0) return [];
    return [
      {
        id: stop.id,
        city: stop.city,
        country: stop.country,
        from: toLocalDate(stop.from),
        to: toLocalDate(stop.to),
        dateRange: formatDateRange(stop.from, stop.to),
        photoCount: photoIds.length,
        coverFileKey: stop.coverFileKey,
        anchorPhotoId: photoIds.find(isAnchor) ?? null,
      },
    ];
  });
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * 묶음의 날짜에 가까운 지점이 먼저 오게 줄을 세워요. 그날 머문 지점이 맨 앞이고, 같은 거리면 여행한 순서예요.
 * 날짜가 없는 묶음은 가까운 지점을 알 수 없어서 최근에 간 지점이 먼저예요.
 *
 * @param {StopOption[]} options 여행한 순서
 * @param {string | null} date 묶음의 날짜 'YYYY-MM-DD'. 날짜 없는 묶음이면 null
 * @returns {(StopOption & { isOnDate: boolean })[]} isOnDate: 그날 머문 지점
 */
export function sortStopOptions(options, date) {
  if (!date) return options.map((option) => ({ ...option, isOnDate: false })).toReversed();

  const day = Date.parse(date);
  const daysAway = (option) =>
    Math.max(Date.parse(option.from) - day, day - Date.parse(option.to), 0) / MS_PER_DAY;
  return options
    .map((option) => ({ ...option, isOnDate: daysAway(option) === 0 }))
    .toSorted((a, b) => daysAway(a) - daysAway(b));
}

/**
 * 07b에서 묶음의 사진을 지점에 넣을 때 저장할 보정이에요. 마지막이 그 지점의 기준 사진이에요.
 *
 * @param {string[]} photoIds 넣을 사진
 * @param {Pick<StopOption, 'anchorPhotoId'>} option 고른 지점. anchorPhotoId가 있어야 해요
 * @returns {import('@/types').CorrectionInput}
 */
export function buildPlaceInput(photoIds, option) {
  return { type: 'place', photoIds: [...photoIds, option.anchorPhotoId] };
}

/**
 * 07b에서 지점에 넣은 사진 묶음 하나예요. 한 번에 넣은 사진(place 보정 하나)이 한 줄이에요.
 *
 * @typedef {object} PlacedGroup
 * @property {string} key 그 보정의 ID
 * @property {string[]} correctionIds [되돌리기]가 지울 보정. 같은 요청이 두 번 저장된 보정도 모두 들어요
 * @property {import('@/types').PhotoRef[]} photos 넣은 사진. 뺀 사진은 빠져 있어요
 * @property {string | null} city 넣은 지점의 도시. 지점을 못 찾으면 null
 * @property {string | null} dateRange 넣은 지점의 머문 기간
 */

/**
 * 두 place 보정의 photoIds가 순서까지 같은지 봐요. 한 요청이 두 번 저장되면 배열이 똑같아요.
 *
 * @param {string[]} a
 * @param {string[]} b
 * @returns {boolean}
 */
const isSamePhotoIds = (a, b) => a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * 지점에 넣은 사진을 넣은 묶음별로 보여 줘요. 되돌릴 수 있게 07b 아래에 그려요. 최근에 넣은 묶음이 앞이에요.
 * 지점은 기준 사진이 든 지점이에요. 기준 사진을 빼서 지점에 없으면 넣은 사진이 든 지점을 찾고,
 * 그것도 없으면(그곳 사진을 모두 뺌) 지점 없이 보여 줘서 되돌릴 수 있게 해요.
 * 같은 요청이 두 번 저장돼 place 보정이 겹쳤으면(같은 순간에 두 번 눌렀던 계정, #300) 줄은 하나로 보이고,
 * 겹친 보정을 모두 correctionIds에 담아 [되돌리기] 한 번에 사진이 돌아와요.
 * 겹친 보정은 저장된 photoIds(넣은 사진과 기준 사진, 순서까지)가 이긴 보정과 똑같고, 그 사진의 내력에서 이긴 보정 바로 앞부터
 * 끊기지 않고 이어진 것만이에요. 지금 줄에 보이는 사진과는 견주지 않아요. 일부 사진만 겹치거나 기준 사진이 다르거나
 * 사이에 다른 보정이 끼어 있으면 겹친 보정이 아니라서, 그 보정은 따로 남아요.
 *
 * @param {import('@/types').Journey | null | undefined} journey
 * @param {import('@/utils/journey/placements').Placement[]} placements selectPlacements의 값
 * @param {import('@/types').Photo[]} photos
 * @param {Set<string>} excludedIds selectExcludedIds의 값
 * @returns {PlacedGroup[]}
 */
export function selectPlacedGroups(journey, placements, photos, excludedIds) {
  if (!journey) return [];

  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  const stopByPhotoId = new Map(
    journey.stops.flatMap((stop) => stop.photoIds.map((id) => [id, stop])),
  );
  /** @type {Map<string, PlacedGroup>} */
  const byCorrectionId = new Map();

  for (const { photoId, correctionId, anchor, photoIds, earlier } of placements) {
    if (excludedIds.has(photoId)) continue;
    const stop = stopByPhotoId.get(anchor.photoId) ?? stopByPhotoId.get(photoId);
    if (!byCorrectionId.has(correctionId)) {
      byCorrectionId.set(correctionId, {
        key: correctionId,
        correctionIds: [correctionId],
        photos: [],
        city: stop?.city ?? null,
        dateRange: stop ? formatDateRange(stop.from, stop.to) : null,
      });
    }
    const group = byCorrectionId.get(correctionId);
    group.photos.push({ id: photoId, fileKey: photoById.get(photoId)?.fileKey ?? null });
    // 이긴 보정과 photoIds가 똑같은 보정만 겹친 보정이에요. 이긴 보정에서 거슬러 올라가다 다른 보정을 만나면 멈춰요.
    for (const earlierCorrection of earlier.toReversed()) {
      if (!isSamePhotoIds(earlierCorrection.photoIds, photoIds)) break;
      if (!group.correctionIds.includes(earlierCorrection.correctionId)) {
        group.correctionIds.push(earlierCorrection.correctionId);
      }
    }
  }

  return [...byCorrectionId.values()].toReversed();
}

/**
 * 07 요약 줄의 사진 수예요. 위치는 사진에 좌표가 있는지만 봐요.
 *
 * @param {import('@/types').Photo[]} photos
 * @returns {{ total: number, located: number, unlocated: number }}
 */
export function selectPhotoSummary(photos) {
  const located = photos.filter(
    (photo) => typeof photo.lat === 'number' && typeof photo.lng === 'number',
  ).length;
  return { total: photos.length, located, unlocated: photos.length - located };
}
