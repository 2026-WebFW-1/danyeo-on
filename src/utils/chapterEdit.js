import { calcDaysBetween, toLocalDate } from '@/utils/localDate';

// 촬영 시각은 '2025-07-12T13:10:15'처럼 현지 시각이고 시간대가 없어요. 앞부분을 그대로 잘라 써요.
const TIME_START = 'YYYY-MM-DDT'.length;
const TIME_END = 'YYYY-MM-DDTHH:mm'.length;

function compareTakenAt(a, b) {
  if (a.takenAt < b.takenAt) return -1;
  return a.takenAt > b.takenAt ? 1 : 0;
}

/**
 * 그날(현지 날짜) 찍은 사진만 촬영 순서로 골라요. 촬영 시각이 없는 사진은 어느 날인지 몰라서 빼요.
 *
 * @param {import('@/types').Photo[]} photos
 * @param {string} date 현지 날짜 YYYY-MM-DD
 * @returns {import('@/types').Photo[]}
 */
export function selectPhotosOfDate(photos, date) {
  return photos
    .filter((photo) => photo.takenAt && toLocalDate(photo.takenAt) === date)
    .toSorted(compareTakenAt);
}

/**
 * 글에 붙일 수 있는 사진을 "그날 사진"과 "직접 넣은 사진"으로 나눠요(#299).
 * 그날 사진은 selectPhotosOfDate의 결과이고, 직접 넣은 사진은 사용자가 지점에 넣은(place 보정, placedIds) 사진 중
 * 어느 글 날짜에도 속하지 않는 사진이에요. 촬영 시각이 없거나, 찍은 날이 글 쓸 날짜(dates) 밖인 사진이에요.
 * 그런 사진은 그날 사진으로는 어느 글에도 붙일 수 없어서, 지점의 모든 날짜에서 그날 사진 뒤에 따로 보여 줘요.
 * 글 쓸 날짜 안에서 찍은 사진은 넣은 사진이어도 그 날짜에만 나와서 겹치지 않아요.
 * 넣지 않은 사진은 날짜가 밖이어도 내놓지 않아요(예: 앞 지점과 겹치는 날에 찍은 사진). 그 사진에 "직접 넣은" 표시가 붙으면 거짓이라서요.
 *
 * @param {import('@/types').Photo[]} photos 지점의 사진(지점의 순서)
 * @param {string} date 현지 날짜 YYYY-MM-DD
 * @param {string[]} dates 이 지점에서 글을 쓸 수 있는 날(selectStopDates의 결과)
 * @param {Set<string>} [placedIds] 사용자가 지점에 넣은 사진 ID(usePlacedPhotoIds). 없으면 직접 넣은 사진도 없어요
 * @returns {{ dayPhotos: import('@/types').Photo[], extraPhotos: import('@/types').Photo[] }}
 */
export function selectAttachablePhotos(photos, date, dates, placedIds = new Set()) {
  const homeDates = new Set([...dates, date]);
  return {
    dayPhotos: selectPhotosOfDate(photos, date),
    extraPhotos: photos.filter(
      (photo) =>
        placedIds.has(photo.id) && (!photo.takenAt || !homeDates.has(toLocalDate(photo.takenAt))),
    ),
  };
}

/**
 * 지점의 첫날을 Day 1로 센 날짜 번호예요. 지점이 시작하기 전 날짜면 null이에요.
 * 지점의 from은 현지 시간대가 붙은 시각이라, 날짜 부분을 잘라서 현지 날짜끼리 세요.
 *
 * @param {Pick<import('@/types').Stop, 'from'>} stop
 * @param {string} date 현지 날짜 YYYY-MM-DD
 * @returns {number | null}
 */
export function getDayNumber(stop, date) {
  const dayNumber = calcDaysBetween(stop.from, date) + 1;
  return dayNumber >= 1 ? dayNumber : null;
}

/**
 * [+ 글 쓰기] 날짜 목록의 줄들이에요. 고를 수 있는 날마다 Day N과 그날 글이 있는지를 붙여요.
 * 02 챕터(#203)와 03 도시 블록(#216)이 같은 목록을 써요.
 *
 * @param {Pick<import('@/types').Stop, 'from'>} stop
 * @param {string[]} dates 고를 수 있는 날(selectStopDates의 결과, 시간 순서)
 * @param {Pick<import('@/types').Post, 'date'>[]} posts 그 지점의 글
 * @returns {{ date: string, dayNumber: number | null, hasPost: boolean }[]}
 */
export function buildWriteDays(stop, dates, posts) {
  const postDates = new Set(posts.map((post) => post.date));
  return dates.map((date) => ({
    date,
    dayNumber: getDayNumber(stop, date),
    hasPost: postDates.has(date),
  }));
}

/**
 * 글을 고칠 때 왼쪽에 보여 줄 사진을 골라요.
 * 글에 붙은 사진(photoIds) 중 이 지점에 있는 첫 장이고, 없으면 그날 찍은 사진의 첫 장이에요.
 * 둘 다 없으면 null이라서 회색 칸으로 그려요.
 *
 * @param {Pick<import('@/types').Post, 'photoIds'> | null | undefined} post 고치는 글. 아직 없는 글이면 비워 둬요
 * @param {import('@/types').Photo[]} photos 지점의 사진
 * @param {string} date 현지 날짜 YYYY-MM-DD
 * @returns {import('@/types').Photo | null}
 */
export function pickEditPhoto(post, photos, date) {
  const attached = (post?.photoIds ?? [])
    .map((id) => photos.find((photo) => photo.id === id))
    .find((photo) => photo !== undefined);

  return attached ?? selectPhotosOfDate(photos, date)[0] ?? null;
}

/**
 * 사진 아래에 붙는 한 줄 설명이에요. 파일 이름 · 촬영 날짜와 시각 · 도시 이름 순서이고, 없는 것은 빼요.
 * 피그마 14a의 "IMG_0176.JPG · 2025.07.12 13:10 · 카필라노"에서 세부 장소(카필라노)는 데이터에 없어서 도시 이름을 써요.
 *
 * @param {Pick<import('@/types').Photo, 'fileName' | 'takenAt'>} photo
 * @param {string} city 지점의 도시 이름
 * @returns {string} 예: 'IMG_0188.JPG · 2025.07.12 13:10 · 밴쿠버'
 */
export function formatPhotoCaption(photo, city) {
  const takenAt = photo.takenAt
    ? `${toLocalDate(photo.takenAt).replaceAll('-', '.')} ${photo.takenAt.slice(TIME_START, TIME_END)}`
    : null;

  return [photo.fileName, takenAt, city].filter(Boolean).join(' · ');
}
