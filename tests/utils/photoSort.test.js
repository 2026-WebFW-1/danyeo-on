import { describe, expect, test } from 'vitest';

import edge from '@/data/fixtures/edge.journey.json';
import seojin from '@/data/fixtures/seojin.journey.json';
import edgeSeed from '@/data/seed/edge.json';
import seojinSeed from '@/data/seed/seojin.json';
import {
  buildPlaceInput,
  buildTripExcludeInputs,
  buildTripMergeInput,
  buildTripRenameInput,
  cascadeDeletedPhoto,
  selectExcludedIds,
  selectExcludedPhotos,
  selectPhotoSummary,
  selectPlacedGroups,
  selectPlacedIds,
  selectPlacements,
  selectSortCounts,
  selectSortTrips,
  selectStopOptions,
  selectTransitPhotoIds,
  selectUnlocatedGroups,
  sortStopOptions,
} from '@/utils/photoSort';
import { selectTripStats } from '@/utils/trips';

const tripByName = (name) => seojin.trips.find((trip) => trip.name === name);
const stopOf = (id) => seojin.stops.find((stop) => stop.id === id);
const photoIdsOf = (trip) => trip.stopIds.flatMap((id) => stopOf(id).photoIds);
const rename = (anchorPhotoId, name) => ({ id: `c_${name}`, type: 'rename', anchorPhotoId, name });
const exclude = (photoId, id = `c_${photoId}`) => ({ id, type: 'exclude', photoId });
const split = (beforePhotoId, id = `c_split_${beforePhotoId}`) => ({
  id,
  type: 'split',
  beforePhotoId,
});
const NONE = new Set();

describe('selectSortTrips', () => {
  test('여행마다 번호 · 이름 · 기간 · 도시 칩 · 장수를 시간 순서대로 줘요', () => {
    const rows = selectSortTrips(seojin, [], seojinSeed.photos, NONE);
    const trip = tripByName('방콕 · 다낭');
    const row = rows.find((item) => item.id === trip.id);

    expect(rows).toHaveLength(seojin.trips.length);
    expect(rows[0].no).toBe('01');
    expect(row.name).toBe('방콕 · 다낭');
    expect(row.dateRange).toMatch(/^\d{4}\.\d{2}\.\d{2} — /);
    expect(row.cities.map((city) => city.city)).toEqual(['방콕', '다낭']);
    expect(row.cities[0].days).toBe(stopOf(trip.stopIds[0]).days);
    expect(row.photoCount).toBe(selectTripStats(seojin, trip.id).photos);
  });

  test('경유 지점은 도시 칩에 경유로 남기고, 썸네일과 장수에서 빼요', () => {
    const trip = tripByName('방콕 · 다낭');
    const [first, second] = trip.stopIds;
    const journey = {
      ...seojin,
      stops: seojin.stops.map((stop) => (stop.id === second ? { ...stop, transit: true } : stop)),
    };

    const row = selectSortTrips(journey, [], [], NONE).find((item) => item.id === trip.id);

    expect(row.cities.map((city) => [city.id, city.isTransit])).toEqual([
      [first, false],
      [second, true],
    ]);
    expect(row.thumbs.every((photo) => stopOf(first).photoIds.includes(photo.id))).toBe(true);
    expect(row.photoCount).toBe(stopOf(first).photoCount);
  });

  test('썸네일은 앞에서부터 3장이고, 사진을 못 받았으면 fileKey가 null이에요', () => {
    const trip = tripByName('방콕 · 다낭');
    const expectedIds = photoIdsOf(trip).slice(0, 3);
    const fileKeyOf = (id) => seojinSeed.photos.find((photo) => photo.id === id).fileKey;

    const withPhotos = selectSortTrips(seojin, [], seojinSeed.photos, NONE).find(
      (item) => item.id === trip.id,
    );
    const withoutPhotos = selectSortTrips(seojin, [], [], NONE).find((item) => item.id === trip.id);

    expect(withPhotos.thumbs).toEqual(expectedIds.map((id) => ({ id, fileKey: fileKeyOf(id) })));
    expect(withoutPhotos.thumbs).toEqual(expectedIds.map((id) => ({ id, fileKey: null })));
  });

  test('그 여행 사진에 걸린 마지막 rename으로 이름을 덮어요. 다른 여행의 rename은 상관없어요', () => {
    const bangkok = tripByName('방콕 · 다낭');
    const gangneung = tripByName('강릉');
    const corrections = [
      rename(photoIdsOf(bangkok).at(-1), '동남아'),
      rename(bangkok.id, '졸업 전 여행'),
      rename(gangneung.id, '바다'),
    ];

    const rows = selectSortTrips(seojin, corrections, [], NONE);

    expect(rows.find((item) => item.id === bangkok.id).name).toBe('졸업 전 여행');
    expect(rows.find((item) => item.id === gangneung.id).name).toBe('바다');
    expect(rows.find((item) => item.id === tripByName('도쿄').id).name).toBe('도쿄');
  });

  test('journey가 없으면 빈 배열이에요', () => {
    expect(selectSortTrips(null, [], [], NONE)).toEqual([]);
  });
});

describe('selectSortCounts', () => {
  test('여행 · 위치 확인 필요 · 제외한 사진 수를 세요', () => {
    const trips = selectSortTrips(seojin, [], [], NONE);

    expect(selectSortCounts(seojin, trips, new Set(seojin.excluded))).toEqual({
      trips: seojin.trips.length,
      unlocated: seojin.unlocated.length,
      excluded: seojin.excluded.length,
    });
  });

  test('뺀 사진은 위치 확인 필요에서 빼요', () => {
    const journey = { ...seojin, unlocated: ['p_a', 'p_b'] };

    expect(selectSortCounts(journey, [], new Set(['p_a', 'p_y']))).toEqual({
      trips: 0,
      unlocated: 1,
      excluded: 2,
    });
  });

  test('journey가 없으면 모두 0이에요', () => {
    expect(selectSortCounts(null, [], NONE)).toEqual({ trips: 0, unlocated: 0, excluded: 0 });
  });
});

describe('selectExcludedIds', () => {
  test('보정을 다 불러왔으면 exclude 보정이 기준이라, 복구한 사진은 Journey에 남아 있어도 빠져요', () => {
    const journey = { ...seojin, excluded: ['p_restored', 'p_kept'] };

    expect(
      selectExcludedIds(journey, [exclude('p_kept'), exclude('p_new'), exclude('p_new', 'c_2')]),
    ).toEqual(new Set(['p_kept', 'p_new']));
  });

  test('불러오기 전(null)에는 Journey의 값이에요', () => {
    expect(selectExcludedIds({ ...seojin, excluded: ['p_x'] }, null)).toEqual(new Set(['p_x']));
    expect(selectExcludedIds(null, null)).toEqual(new Set());
  });

  test('사진이 지워진 exclude(photoId가 null)는 세지 않아요', () => {
    expect(selectExcludedIds(seojin, [exclude('p_kept'), exclude(null, 'c_gone')])).toEqual(
      new Set(['p_kept']),
    );
  });
});

describe('selectSortTrips 뺀 사진', () => {
  test('뺀 사진은 썸네일 · 장수 · 펼칠 사진에서 빠져요', () => {
    const trip = tripByName('방콕 · 다낭');
    const [firstPhoto, ...rest] = photoIdsOf(trip);

    const row = selectSortTrips(seojin, [], [], new Set([firstPhoto])).find(
      (item) => item.id === trip.id,
    );

    expect(row.thumbs[0].id).toBe(rest[0]);
    expect(row.photos.map((photo) => photo.id)).toEqual(rest);
    expect(row.photoCount).toBe(selectTripStats(seojin, trip.id).photos - 1);
  });

  test('사진을 모두 뺀 지점은 도시 칩에서, 모두 뺀 여행은 표에서 빠지고 번호를 다시 매겨요', () => {
    const bangkok = tripByName('방콕 · 다낭');
    const [bangkokStop, danangStop] = bangkok.stopIds.map(stopOf);
    const gangneung = tripByName('강릉');
    const excludedIds = new Set([...bangkokStop.photoIds, ...photoIdsOf(gangneung)]);

    const rows = selectSortTrips(seojin, [], [], excludedIds);

    expect(rows.find((row) => row.id === bangkok.id).cities.map((city) => city.id)).toEqual([
      danangStop.id,
    ]);
    expect(rows).toHaveLength(seojin.trips.length - 1);
    expect(rows.some((row) => row.id === gangneung.id)).toBe(false);
    expect(rows.map((row) => row.no).slice(0, 2)).toEqual(['01', '02']);
    expect(rows[1].id).toBe(seojin.trips[2].id);
  });
});

describe('selectSortTrips 나누기', () => {
  const photoOf = (id) => seojinSeed.photos.find((photo) => photo.id === id);

  test('다시 계산해 나뉜 여행은 떼어 낸 split 보정을 splitCorrectionIds로 줘요. 첫 여행은 앞 여행이 없어 비어 있어요', () => {
    const [firstTrip, secondTrip] = seojin.trips;
    const corrections = [split(photoIdsOf(firstTrip)[0]), split(photoIdsOf(secondTrip)[0])];

    const [firstRow, secondRow] = selectSortTrips(seojin, corrections, seojinSeed.photos, NONE);

    expect(firstRow.splitCorrectionIds).toEqual([]);
    expect(secondRow.splitCorrectionIds).toEqual([corrections[1].id]);
  });

  test('나눈 자리의 사진이 여행에 없어도 시각이 두 여행 사이면 splitCorrectionIds에 들어가요', () => {
    const secondTrip = seojin.trips[1];
    const { takenAt, offset } = photoOf(photoIdsOf(secondTrip)[0]);
    const removedPhoto = { id: 'p_removed', takenAt, offset, lat: null, lng: null, fileKey: null };
    const corrections = [split('p_removed')];

    const rows = selectSortTrips(seojin, corrections, [...seojinSeed.photos, removedPhoto], NONE);

    expect(rows[1].splitCorrectionIds).toEqual([corrections[0].id]);
  });

  test('저장했지만 아직 다시 계산하지 않은 나누기는 그 사진을 splittingPhotoIds로 줘요', () => {
    const trip = tripByName('방콕 · 다낭');
    const middlePhotoId = photoIdsOf(trip)[2];
    const corrections = [split(middlePhotoId)];

    const row = selectSortTrips(seojin, corrections, seojinSeed.photos, NONE).find(
      (item) => item.id === trip.id,
    );

    expect(row.splittingPhotoIds).toEqual([middlePhotoId]);
    expect(row.splitCorrectionIds).toEqual([]);
  });
});

describe('여행 합치기', () => {
  const [first, second] = seojin.trips;
  const firstIds = photoIdsOf(first);
  const secondIds = photoIdsOf(second);
  const merge = Object.freeze({
    id: 'm',
    type: 'merge',
    photoIds: Object.freeze([firstIds.at(-1), secondIds[0]]),
  });
  const select = (journey, corrections, excluded = NONE) =>
    selectSortTrips(journey, corrections, seojinSeed.photos, excluded);

  test('바로 이웃한 두 줄만 시간 순서로 저장하고 제외한 기준 사진은 건너뛰어요', () => {
    // given
    const excluded = new Set([firstIds.at(-1), secondIds[0]]);
    const [a, b, c] = select(seojin, [], excluded);
    // when, then
    expect(buildTripMergeInput(a, b)).toEqual({
      type: 'merge',
      photoIds: [firstIds.at(-2), secondIds[1]],
    });
    expect(buildTripMergeInput(a, c)).toBeNull();
    expect(buildTripMergeInput(b, a)).toBeNull();
    expect(buildTripMergeInput(undefined, b)).toBeNull();
  });

  test('재계산 전에는 같은 보정을 다시 저장하지 않고, 나누기 경계에서는 나누기 취소를 써요', () => {
    // when
    const [a, b] = select(seojin, [merge]);
    const [, cut] = select(seojin, [merge, split(secondIds[0])]);
    // then
    expect(b.isMergingWithPrevious).toBe(true);
    expect(b.mergeCorrectionIds).toEqual([]);
    expect(buildTripMergeInput(a, b)).toBeNull();
    expect(cut.isMergingWithPrevious).toBe(false);
    expect(cut.mergeWithPreviousId).toBeNull();
  });

  test('합친 줄에만 취소 ID가 붙고 같은 자리에 저장한 보정을 모두 줘요', () => {
    // given
    const joined = { ...first, to: second.to, stopIds: [...first.stopIds, ...second.stopIds] };
    const journey = { ...seojin, trips: [joined, ...seojin.trips.slice(2)] };
    const corrections = Object.freeze([merge, Object.freeze({ ...merge, id: 'duplicate' })]);
    const before = structuredClone({ journey, corrections, photos: seojinSeed.photos });
    // when
    const [row, ...others] = select(journey, corrections);
    // then
    expect(row.mergeCorrectionIds).toEqual(['m', 'duplicate']);
    expect(
      others.every((other) => !other.mergeCorrectionIds.length && !other.isMergingWithPrevious),
    ).toBe(true);
    expect({ journey, corrections, photos: seojinSeed.photos }).toEqual(before);
  });

  test('중간 여행이 사진 제외로 임시로 숨으면 그 줄을 건너뛰는 입력을 만들지 않아요', () => {
    // given
    const excluded = new Set(secondIds);
    // when
    const [a, c] = select(seojin, [], excluded);
    // then
    expect(c.id).toBe(seojin.trips[2].id);
    expect(buildTripMergeInput(a, c)).toBeNull();
  });
});

describe('selectExcludedPhotos', () => {
  test('최근에 뺀 사진이 앞이고, 같은 사진의 exclude는 하나로 묶어요', () => {
    const [a, b] = seojinSeed.photos;
    const corrections = [
      exclude(a.id, 'c_1'),
      rename(a.id, '이름'),
      exclude(b.id, 'c_2'),
      exclude(a.id, 'c_3'),
    ];

    expect(selectExcludedPhotos(corrections, seojinSeed.photos)).toEqual([
      { id: a.id, fileKey: a.fileKey, takenAt: a.takenAt, correctionIds: ['c_3', 'c_1'] },
      { id: b.id, fileKey: b.fileKey, takenAt: b.takenAt, correctionIds: ['c_2'] },
    ]);
  });

  test('사진을 못 받았으면 fileKey · takenAt이 null이에요', () => {
    expect(selectExcludedPhotos([exclude('p_gone')], [])).toEqual([
      { id: 'p_gone', fileKey: null, takenAt: null, correctionIds: ['c_p_gone'] },
    ]);
  });

  test('사진이 지워진 exclude(photoId가 null)는 목록에 넣지 않아요', () => {
    const [a] = seojinSeed.photos;
    const corrections = [exclude(a.id, 'c_1'), exclude(null, 'c_2')];

    expect(selectExcludedPhotos(corrections, seojinSeed.photos)).toEqual([
      { id: a.id, fileKey: a.fileKey, takenAt: a.takenAt, correctionIds: ['c_1'] },
    ]);
  });
});

describe('selectPhotoSummary', () => {
  test('좌표가 있는 사진과 없는 사진을 나눠 세요', () => {
    const photos = [
      { id: 'a', lat: 37.5, lng: 127 },
      { id: 'b', lat: 0, lng: 0 },
      { id: 'c', lat: null, lng: null },
    ];

    expect(selectPhotoSummary(photos)).toEqual({ total: 3, located: 2, unlocated: 1 });
    expect(selectPhotoSummary([])).toEqual({ total: 0, located: 0, unlocated: 0 });
  });
});

describe('selectUnlocatedGroups', () => {
  const photo = (id, takenAt) => ({ id, takenAt, fileKey: `public:/photos/${id}.webp` });
  const photos = [
    photo('p_b2', '2025-01-04T18:00:00'),
    photo('p_a', '2024-12-31T23:59:00'),
    photo('p_b1', '2025-01-04T09:00:00'),
    photo('p_none', null),
  ];
  const journey = (unlocated) => ({ ...seojin, unlocated });

  test('찍은 날짜 순서로 묶고, 묶음 안은 찍은 순서예요. 날짜 없는 사진은 맨 뒤예요', () => {
    const groups = selectUnlocatedGroups(journey(['p_none', 'p_b2', 'p_a', 'p_b1']), photos, NONE);

    expect(groups.map((group) => [group.key, group.date])).toEqual([
      ['2024-12-31', '2024.12.31'],
      ['2025-01-04', '2025.01.04'],
      ['none', null],
    ]);
    expect(groups[1].photos).toEqual([
      { id: 'p_b1', fileKey: 'public:/photos/p_b1.webp' },
      { id: 'p_b2', fileKey: 'public:/photos/p_b2.webp' },
    ]);
  });

  test('뺀 사진은 빠지고, 다 빠진 묶음은 없어요. 못 받은 사진은 날짜 없음이에요', () => {
    const groups = selectUnlocatedGroups(
      journey(['p_a', 'p_b1', 'p_unknown']),
      photos,
      new Set(['p_a']),
    );

    expect(groups.map((group) => group.key)).toEqual(['2025-01-04', 'none']);
    expect(groups[1].photos).toEqual([{ id: 'p_unknown', fileKey: null }]);
  });

  test('journey가 없으면 빈 배열이에요', () => {
    expect(selectUnlocatedGroups(null, photos, NONE)).toEqual([]);
  });
});

describe('buildTripExcludeInputs', () => {
  const bangkok = tripByName('방콕 · 다낭');
  const [anchor, second, third] = photoIdsOf(bangkok);
  const rowWith = (corrections, excludedIds = NONE) =>
    selectSortTrips(seojin, corrections, [], excludedIds).find((row) => row.id === bangkok.id);

  test('자동 이름이거나 기준 사진이 아니면 빼기만 해요', () => {
    expect(buildTripExcludeInputs(rowWith([]), anchor)).toEqual([
      { type: 'exclude', photoId: anchor },
    ]);
    expect(buildTripExcludeInputs(rowWith([rename(anchor, '졸업 전 여행')]), second)).toEqual([
      { type: 'exclude', photoId: second },
    ]);
  });

  test('이름을 정한 기준 사진을 빼면, 남은 첫 사진으로 같은 이름을 먼저 걸어요', () => {
    expect(buildTripExcludeInputs(rowWith([rename(anchor, '졸업 전 여행')]), anchor)).toEqual([
      { type: 'rename', anchorPhotoId: second, name: '졸업 전 여행' },
      { type: 'exclude', photoId: anchor },
    ]);
  });

  test('이미 뺀 사진으로는 옮기지 않아요', () => {
    const row = rowWith([rename(anchor, '졸업 전 여행')], new Set([second]));

    expect(buildTripExcludeInputs(row, anchor)[0]).toEqual({
      type: 'rename',
      anchorPhotoId: third,
      name: '졸업 전 여행',
    });
  });

  test('남은 사진이 없으면 빼기만 해요', () => {
    const lastOnly = {
      ...rowWith([]),
      renameAnchorId: anchor,
      photos: [{ id: anchor, fileKey: null }],
    };

    expect(buildTripExcludeInputs(lastOnly, anchor)).toEqual([
      { type: 'exclude', photoId: anchor },
    ]);
  });
});

describe('buildTripRenameInput', () => {
  const bangkok = tripByName('방콕 · 다낭');
  const [first, second] = photoIdsOf(bangkok);
  const rowWith = (excludedIds = NONE) =>
    selectSortTrips(seojin, [], [], excludedIds).find((row) => row.id === bangkok.id);

  test('그 여행 첫 사진에 이름을 걸어요', () => {
    expect(buildTripRenameInput(rowWith(), '졸업 전 여행')).toEqual({
      type: 'rename',
      anchorPhotoId: first,
      name: '졸업 전 여행',
    });
  });

  test('첫 사진을 뺐으면 다시 계산하기 전에도 남은 첫 사진에 걸어요', () => {
    const row = rowWith(new Set([first]));

    expect(row.id).toBe(first);
    expect(buildTripRenameInput(row, '졸업 전 여행').anchorPhotoId).toBe(second);
  });
});

describe('경유 지점', () => {
  const doha = edge.stops.find((stop) => stop.transit);
  const dohaTrip = edge.trips.find((trip) => trip.stopIds.includes(doha.id));
  const transit = (photoIds, id = 'c_transit') => ({ id, type: 'transit', photoIds });
  const excludedIds = selectExcludedIds(edge, edgeSeed.corrections);
  const rowsOf = (corrections) =>
    selectSortTrips(
      edge,
      corrections,
      edgeSeed.photos,
      excludedIds,
      selectTransitPhotoIds(edge, corrections),
    );
  const chipOf = (rows, stopId) =>
    rows.flatMap((row) => row.cities).find((city) => city.id === stopId);

  test('보정을 불러오기 전에는 Journey의 경유 지점을, 불러온 뒤에는 보정 목록을 봐요', () => {
    expect([...selectTransitPhotoIds(edge, null)]).toEqual(doha.photoIds);
    expect([...selectTransitPhotoIds(edge, [])]).toEqual([]);
    expect([...selectTransitPhotoIds(edge, [transit(['p_a', 'p_b']), transit([])])]).toEqual([
      'p_a',
      'p_b',
    ]);
    expect([...selectTransitPhotoIds(null, null)]).toEqual([]);
  });

  test('경유 칩은 그 지점의 사진이 든 transit 보정을 모두 알려 줘서 되돌릴 수 있어요', () => {
    const corrections = [...edgeSeed.corrections, transit(doha.photoIds, 'c_again')];
    const chip = chipOf(rowsOf(corrections), doha.id);

    expect(chip).toMatchObject({ isTransit: true, isTransitCandidate: false });
    expect(chip.transitCorrectionIds).toEqual(['c_edge_1', 'c_again']);
  });

  test('transit 보정을 지우면 다시 계산하기 전에도 도시로 돌아오고 장수에 들어가요', () => {
    const withTransit = rowsOf(edgeSeed.corrections).find((row) => row.id === dohaTrip.id);
    const reverted = rowsOf(edgeSeed.corrections.filter((item) => item.type !== 'transit')).find(
      (row) => row.id === dohaTrip.id,
    );

    const chip = chipOf([reverted], doha.id);
    expect(chip).toMatchObject({ isTransit: false, from: doha.from, to: doha.to });
    expect(chip.photos.map((photo) => photo.id)).toEqual(doha.photoIds);
    expect(reverted.photoCount).toBe(withTransit.photoCount + doha.photoCount);
  });

  test('경유 후보(selectTransitCandidateIds)는 아직 경유가 아닌 지점에만 알려요', () => {
    const candidateIds = new Set([doha.id]);
    const noTransit = edgeSeed.corrections.filter((item) => item.type !== 'transit');
    const rowsWith = (corrections) =>
      selectSortTrips(
        edge,
        corrections,
        edgeSeed.photos,
        excludedIds,
        selectTransitPhotoIds(edge, corrections),
        candidateIds,
      );

    expect(chipOf(rowsWith(noTransit), doha.id).isTransitCandidate).toBe(true);
    expect(chipOf(rowsWith(edgeSeed.corrections), doha.id).isTransitCandidate).toBe(false);
    expect(
      rowsWith(noTransit)
        .flatMap((row) => row.cities)
        .filter((city) => city.isTransitCandidate),
    ).toHaveLength(1);
  });

  test('하나뿐인 도시는 경유 후보로 알리지 않아요', () => {
    const others = dohaTrip.stopIds.filter((id) => id !== doha.id);
    const otherPhotoIds = edge.stops
      .filter((stop) => others.includes(stop.id))
      .flatMap((stop) => stop.photoIds);
    const rows = selectSortTrips(
      edge,
      [],
      edgeSeed.photos,
      new Set(otherPhotoIds),
      new Set(),
      new Set([doha.id]),
    );

    expect(chipOf(rows, doha.id)).toMatchObject({ isTransit: false, isTransitCandidate: false });
  });
});

describe('cascadeDeletedPhoto', () => {
  test('지운 사진을 집으로 지정한 home 보정은 photoIds에서 그 사진이 빠져요', () => {
    // given: 지정한 사진을 영구 삭제하면 서버는 연결을 지워 빈 배열로 돌려줘요(자동 판단으로 돌아가요)
    const corrections = [{ id: 'c_h', type: 'home', photoIds: ['p_a'] }];

    // when
    const [home] = cascadeDeletedPhoto(corrections, 'p_a');

    // then
    expect(home).toEqual({ id: 'c_h', type: 'home', photoIds: [] });
  });

  test('다른 사진을 지우면 home 보정은 그대로예요', () => {
    const corrections = [{ id: 'c_h', type: 'home', photoIds: ['p_a'] }];

    expect(cascadeDeletedPhoto(corrections, 'p_b')).toEqual(corrections);
  });

  test('지운 사진이 든 place 보정은 photoIds에서 그 사진만 빠져요', () => {
    // given: 마지막(p_a)이 기준 사진이에요. 기준 사진을 지우면 넣은 사진만 남아 지정이 풀려요(collectPlacements)
    const corrections = [{ id: 'c_p', type: 'place', photoIds: ['p_x', 'p_y', 'p_a'] }];

    // when, then
    expect(cascadeDeletedPhoto(corrections, 'p_a')[0].photoIds).toEqual(['p_x', 'p_y']);
    expect(cascadeDeletedPhoto(corrections, 'p_x')[0].photoIds).toEqual(['p_y', 'p_a']);
  });

  test('받은 보정은 바꾸지 않아요', () => {
    const corrections = Object.freeze([
      Object.freeze({ id: 'c_h', type: 'home', photoIds: Object.freeze(['p_a']) }),
    ]);

    expect(() => cascadeDeletedPhoto(corrections, 'p_a')).not.toThrow();
  });
});

describe('위치 없는 사진을 지점에 넣기', () => {
  // edge의 시드니(2026.01.10 — 01.14)에서 위치가 꺼져 있던 1/11 사진 3장이 위치 확인 필요에 있어요.
  const SYDNEY = 'p_0b4ad7';
  const LOST = ['p_6a6b8f', 'p_f0656b', 'p_1b0115'];
  const EXCLUDED = new Set(edge.excluded);
  const place = (id, photoIds) => ({ id, type: 'place', photoIds });
  const placedIdsOf = (corrections) =>
    selectPlacedIds(selectPlacements(corrections, edgeSeed.photos));
  /** 다시 계산한 뒤의 Journey예요. 넣은 사진이 시드니 지점에 들어가고 위치 확인 필요에서 빠져요. */
  const placedJourney = {
    ...edge,
    unlocated: [],
    stops: edge.stops.map((stop) =>
      stop.id === SYDNEY
        ? { ...stop, photoIds: stop.photoIds.toSpliced(1, 0, ...LOST), photoCount: 6 }
        : stop,
    ),
  };

  describe('selectStopOptions', () => {
    test('내 지점을 여행한 순서로, 도시 · 머문 기간 · 기준 사진과 함께 줘요', () => {
      const options = selectStopOptions(edge, edgeSeed.photos, EXCLUDED);
      const sydney = options.find((option) => option.id === SYDNEY);

      expect(options.map((option) => option.city)).toEqual(
        edge.stops.filter((stop) => !stop.transit).map((stop) => stop.city),
      );
      expect(sydney).toMatchObject({
        city: '시드니',
        from: '2026-01-10',
        to: '2026-01-14',
        dateRange: '2026.01.10 — 01.14',
        photoCount: 3,
        anchorPhotoId: SYDNEY,
      });
    });

    test('같은 도시를 두 번 들렀으면 머문 기간이 다른 두 줄이에요', () => {
      const toronto = selectStopOptions(edge, edgeSeed.photos, EXCLUDED).filter(
        (option) => option.city === '토론토',
      );

      expect(toronto.map((option) => option.dateRange)).toEqual([
        '2026.04.18',
        '2026.04.20 — 04.21',
      ]);
    });

    test('경유 지점과 사진을 모두 뺀 지점은 없어요', () => {
      const sydneyIds = edge.stops.find((stop) => stop.id === SYDNEY).photoIds;

      const options = selectStopOptions(edge, edgeSeed.photos, new Set(sydneyIds));

      expect(options.some((option) => option.city === '도하')).toBe(false);
      expect(options.some((option) => option.id === SYDNEY)).toBe(false);
    });

    test('기준 사진은 빠지지 않은 위치 있는 사진이에요', () => {
      const [, second] = edge.stops.find((stop) => stop.id === SYDNEY).photoIds;

      const options = selectStopOptions(edge, edgeSeed.photos, new Set([SYDNEY]));

      expect(options.find((option) => option.id === SYDNEY)).toMatchObject({
        anchorPhotoId: second,
        photoCount: 2,
      });
    });

    test('사진을 못 받았으면 기준 사진을 몰라요', () => {
      const options = selectStopOptions(edge, [], EXCLUDED);

      expect(options.every((option) => option.anchorPhotoId === null)).toBe(true);
    });

    test('journey가 없으면 빈 배열이에요', () => {
      expect(selectStopOptions(null, edgeSeed.photos, NONE)).toEqual([]);
    });
  });

  describe('sortStopOptions', () => {
    const options = selectStopOptions(edge, edgeSeed.photos, EXCLUDED);

    test('그날 머문 지점이 맨 앞이고, 나머지는 날짜가 가까운 순서예요', () => {
      const sorted = sortStopOptions(options, '2026-01-11');

      expect(sorted[0]).toMatchObject({ id: SYDNEY, isOnDate: true });
      expect(sorted.slice(1).every((option) => !option.isOnDate)).toBe(true);
      // 바르셀로나(2025.10.13까지)가 90일, 토론토(2026.04.18부터)가 97일 떨어져 있어요.
      expect(sorted.slice(1, 3).map((option) => option.city)).toEqual(['바르셀로나', '토론토']);
    });

    test('날짜가 없는 묶음은 최근에 간 지점이 먼저예요', () => {
      const sorted = sortStopOptions(options, null);

      expect(sorted.map((option) => option.id)).toEqual(
        options.map((option) => option.id).reverse(),
      );
      expect(sorted.some((option) => option.isOnDate)).toBe(false);
    });

    test('받은 목록은 바꾸지 않아요', () => {
      const before = options.map((option) => option.id);

      sortStopOptions(options, '2026-01-11');
      sortStopOptions(options, null);

      expect(options.map((option) => option.id)).toEqual(before);
    });
  });

  test('buildPlaceInput은 넣을 사진 뒤에 그 지점의 기준 사진을 붙여요', () => {
    expect(buildPlaceInput(LOST, { anchorPhotoId: SYDNEY })).toEqual({
      type: 'place',
      photoIds: [...LOST, SYDNEY],
    });
  });

  test('넣은 사진은 다시 계산하기 전에도 위치 확인 필요와 탭 개수에서 바로 빠져요', () => {
    const placedIds = placedIdsOf([place('c_p', [LOST[0], LOST[1], SYDNEY])]);

    const groups = selectUnlocatedGroups(edge, edgeSeed.photos, EXCLUDED, placedIds);
    const counts = selectSortCounts(edge, [], EXCLUDED, placedIds);

    expect(groups.flatMap((group) => group.photos.map((photo) => photo.id))).toEqual([LOST[2]]);
    expect(counts.unlocated).toBe(1);
  });

  test('기준 사진이 지워진 보정의 사진은 위치 확인 필요에 그대로 있어요', () => {
    // given: 기준 사진을 영구 삭제하면 넣을 사진만 남아요
    const placedIds = placedIdsOf([place('c_p', LOST)]);

    // when, then
    expect(placedIds.size).toBe(0);
    expect(selectSortCounts(edge, [], EXCLUDED, placedIds).unlocated).toBe(3);
  });

  describe('selectPlacedGroups', () => {
    const groupsOf = (journey, corrections, excludedIds = EXCLUDED) =>
      selectPlacedGroups(
        journey,
        selectPlacements(corrections, edgeSeed.photos),
        edgeSeed.photos,
        excludedIds,
      );

    test('넣은 묶음마다 지점의 도시 · 머문 기간 · 사진과 지울 보정을 줘요', () => {
      const [group] = groupsOf(edge, [place('c_p', [...LOST, SYDNEY])]);

      expect(group).toMatchObject({
        key: 'c_p',
        correctionIds: ['c_p'],
        city: '시드니',
        dateRange: '2026.01.10 — 01.14',
      });
      expect(group.photos.map((photo) => photo.id)).toEqual(LOST);
      expect(group.photos[0].fileKey).toBe(
        edgeSeed.photos.find((photo) => photo.id === LOST[0]).fileKey,
      );
    });

    test('최근에 넣은 묶음이 앞이에요', () => {
      const corrections = [place('c_1', [LOST[0], SYDNEY]), place('c_2', [LOST[1], 'p_318e77'])];

      const groups = groupsOf(edge, corrections);

      expect(groups.map((group) => [group.key, group.city])).toEqual([
        ['c_2', '뉴욕'],
        ['c_1', '시드니'],
      ]);
    });

    test('뺀 사진은 줄에서 빠지고, 다 뺀 묶음은 없어요', () => {
      const corrections = [
        place('c_1', [LOST[0], LOST[1], SYDNEY]),
        place('c_2', [LOST[2], SYDNEY]),
      ];

      const groups = groupsOf(edge, corrections, new Set([LOST[1], LOST[2]]));

      expect(groups).toHaveLength(1);
      expect(groups[0].photos.map((photo) => photo.id)).toEqual([LOST[0]]);
    });

    test('기준 사진을 빼서 지점 ID가 바뀌어도 넣은 사진이 든 지점을 찾아요', () => {
      // given: 시드니의 첫 사진(기준 사진)을 빼고 다시 계산해, 지점이 둘째 사진부터예요
      const [, second, third] = edge.stops.find((stop) => stop.id === SYDNEY).photoIds;
      const journey = {
        ...placedJourney,
        stops: placedJourney.stops.map((stop) =>
          stop.id === SYDNEY ? { ...stop, id: second, photoIds: [second, ...LOST, third] } : stop,
        ),
      };

      // when
      const [group] = groupsOf(journey, [place('c_p', [...LOST, SYDNEY])], new Set([SYDNEY]));

      // then
      expect(group.city).toBe('시드니');
    });

    test('넣은 지점이 사라졌으면 지점 없이 남겨 되돌릴 수 있게 해요', () => {
      const journey = { ...edge, stops: edge.stops.filter((stop) => stop.id !== SYDNEY) };

      const [group] = groupsOf(journey, [place('c_p', [...LOST, SYDNEY])]);

      expect(group).toMatchObject({ city: null, dateRange: null, correctionIds: ['c_p'] });
      expect(group.photos).toHaveLength(3);
    });

    test('같은 사진을 같은 지점에 두 번 넣어 보정이 겹쳐도 줄은 하나고, 지울 보정은 모두 들어요', () => {
      // given: 같은 순간에 두 번 눌러 place 보정이 둘 저장됐어요(#300)
      const corrections = [place('c_1', [...LOST, SYDNEY]), place('c_2', [...LOST, SYDNEY])];

      // when
      const groups = groupsOf(edge, corrections);

      // then
      expect(groups).toHaveLength(1);
      expect(groups[0].photos.map((photo) => photo.id)).toEqual(LOST);
      expect([...groups[0].correctionIds].sort()).toEqual(['c_1', 'c_2']);
    });

    test('똑같은 보정이 연달아 셋이면 셋 모두 지울 보정에 들어요', () => {
      const corrections = ['c_1', 'c_2', 'c_3'].map((id) => place(id, [...LOST, SYDNEY]));

      const groups = groupsOf(edge, corrections);

      expect(groups).toHaveLength(1);
      expect(groups[0].key).toBe('c_3');
      expect([...groups[0].correctionIds].sort()).toEqual(['c_1', 'c_2', 'c_3']);
    });

    test('일부 사진만 겹친 앞선 보정은 지울 보정에 넣지 않아요', () => {
      // given: c_1이 둘을 넣었고, c_2가 그중 하나만 다시 넣었어요
      const corrections = [
        place('c_1', [LOST[0], LOST[1], SYDNEY]),
        place('c_2', [LOST[0], SYDNEY]),
      ];

      // when
      const groups = groupsOf(edge, corrections);

      // then: 첫 사진의 줄을 되돌려도 c_1이 지워지지 않아서 둘째 사진은 그대로예요
      expect(groups.map((group) => [group.key, group.correctionIds]).toSorted()).toEqual([
        ['c_1', ['c_1']],
        ['c_2', ['c_2']],
      ]);
    });

    test('같은 지점이어도 기준 사진이 다르면 겹친 보정이 아니에요', () => {
      const otherAnchor = edge.stops.find((stop) => stop.id === SYDNEY).photoIds[1];
      const corrections = [place('c_1', [...LOST, SYDNEY]), place('c_2', [...LOST, otherAnchor])];

      const groups = groupsOf(edge, corrections);

      expect(groups).toHaveLength(1);
      expect(groups[0]).toMatchObject({ city: '시드니', correctionIds: ['c_2'] });
    });

    test('다른 지점에 넣은 보정이 사이에 끼면 그 앞의 같은 보정은 지울 보정에 넣지 않아요', () => {
      // given: 시드니 → 뉴욕 → 시드니(c_1과 똑같아요)
      const corrections = [
        place('c_1', [...LOST, SYDNEY]),
        place('c_2', [...LOST, 'p_318e77']),
        place('c_3', [...LOST, SYDNEY]),
      ];

      // when
      const groups = groupsOf(edge, corrections);

      // then
      expect(groups).toHaveLength(1);
      expect(groups[0]).toMatchObject({ key: 'c_3', correctionIds: ['c_3'] });
    });

    test('journey가 없으면 빈 배열이에요', () => {
      expect(selectStopOptions(null, edgeSeed.photos, NONE)).toEqual([]);
    });
  });

  describe('sortStopOptions', () => {
    const options = selectStopOptions(edge, edgeSeed.photos, EXCLUDED);

    test('그날 머문 지점이 맨 앞이고, 나머지는 날짜가 가까운 순서예요', () => {
      const sorted = sortStopOptions(options, '2026-01-11');

      expect(sorted[0]).toMatchObject({ id: SYDNEY, isOnDate: true });
      expect(sorted.slice(1).every((option) => !option.isOnDate)).toBe(true);
      // 바르셀로나(2025.10.13까지)가 90일, 토론토(2026.04.18부터)가 97일 떨어져 있어요.
      expect(sorted.slice(1, 3).map((option) => option.city)).toEqual(['바르셀로나', '토론토']);
    });

    test('날짜가 없는 묶음은 최근에 간 지점이 먼저예요', () => {
      const sorted = sortStopOptions(options, null);

      expect(sorted.map((option) => option.id)).toEqual(
        options.map((option) => option.id).reverse(),
      );
      expect(sorted.some((option) => option.isOnDate)).toBe(false);
    });

    test('받은 목록은 바꾸지 않아요', () => {
      const before = options.map((option) => option.id);

      sortStopOptions(options, '2026-01-11');
      sortStopOptions(options, null);

      expect(options.map((option) => option.id)).toEqual(before);
    });
  });

  test('buildPlaceInput은 넣을 사진 뒤에 그 지점의 기준 사진을 붙여요', () => {
    expect(buildPlaceInput(LOST, { anchorPhotoId: SYDNEY })).toEqual({
      type: 'place',
      photoIds: [...LOST, SYDNEY],
    });
  });

  test('넣은 사진은 다시 계산하기 전에도 위치 확인 필요와 탭 개수에서 바로 빠져요', () => {
    const placedIds = placedIdsOf([place('c_p', [LOST[0], LOST[1], SYDNEY])]);

    const groups = selectUnlocatedGroups(edge, edgeSeed.photos, EXCLUDED, placedIds);
    const counts = selectSortCounts(edge, [], EXCLUDED, placedIds);

    expect(groups.flatMap((group) => group.photos.map((photo) => photo.id))).toEqual([LOST[2]]);
    expect(counts.unlocated).toBe(1);
  });

  test('기준 사진이 지워진 보정의 사진은 위치 확인 필요에 그대로 있어요', () => {
    // given: 기준 사진을 영구 삭제하면 넣을 사진만 남아요
    const placedIds = placedIdsOf([place('c_p', LOST)]);

    // when, then
    expect(placedIds.size).toBe(0);
    expect(selectSortCounts(edge, [], EXCLUDED, placedIds).unlocated).toBe(3);
  });

  describe('selectPlacedGroups', () => {
    const groupsOf = (journey, corrections, excludedIds = EXCLUDED) =>
      selectPlacedGroups(
        journey,
        selectPlacements(corrections, edgeSeed.photos),
        edgeSeed.photos,
        excludedIds,
      );

    test('넣은 묶음마다 지점의 도시 · 머문 기간 · 사진과 지울 보정을 줘요', () => {
      const [group] = groupsOf(edge, [place('c_p', [...LOST, SYDNEY])]);

      expect(group).toMatchObject({
        key: 'c_p',
        correctionIds: ['c_p'],
        city: '시드니',
        dateRange: '2026.01.10 — 01.14',
      });
      expect(group.photos.map((photo) => photo.id)).toEqual(LOST);
      expect(group.photos[0].fileKey).toBe(
        edgeSeed.photos.find((photo) => photo.id === LOST[0]).fileKey,
      );
    });

    test('최근에 넣은 묶음이 앞이에요', () => {
      const corrections = [place('c_1', [LOST[0], SYDNEY]), place('c_2', [LOST[1], 'p_318e77'])];

      const groups = groupsOf(edge, corrections);

      expect(groups.map((group) => [group.key, group.city])).toEqual([
        ['c_2', '뉴욕'],
        ['c_1', '시드니'],
      ]);
    });

    test('뺀 사진은 줄에서 빠지고, 다 뺀 묶음은 없어요', () => {
      const corrections = [
        place('c_1', [LOST[0], LOST[1], SYDNEY]),
        place('c_2', [LOST[2], SYDNEY]),
      ];

      const groups = groupsOf(edge, corrections, new Set([LOST[1], LOST[2]]));

      expect(groups).toHaveLength(1);
      expect(groups[0].photos.map((photo) => photo.id)).toEqual([LOST[0]]);
    });

    test('기준 사진을 빼서 지점 ID가 바뀌어도 넣은 사진이 든 지점을 찾아요', () => {
      // given: 시드니의 첫 사진(기준 사진)을 빼고 다시 계산해, 지점이 둘째 사진부터예요
      const [, second, third] = edge.stops.find((stop) => stop.id === SYDNEY).photoIds;
      const journey = {
        ...placedJourney,
        stops: placedJourney.stops.map((stop) =>
          stop.id === SYDNEY ? { ...stop, id: second, photoIds: [second, ...LOST, third] } : stop,
        ),
      };

      // when
      const [group] = groupsOf(journey, [place('c_p', [...LOST, SYDNEY])], new Set([SYDNEY]));

      // then
      expect(group.city).toBe('시드니');
    });

    test('넣은 지점이 사라졌으면 지점 없이 남겨 되돌릴 수 있게 해요', () => {
      const journey = { ...edge, stops: edge.stops.filter((stop) => stop.id !== SYDNEY) };

      const [group] = groupsOf(journey, [place('c_p', [...LOST, SYDNEY])]);

      expect(group).toMatchObject({ city: null, dateRange: null, correctionIds: ['c_p'] });
      expect(group.photos).toHaveLength(3);
    });

    test('같은 사진을 같은 지점에 두 번 넣어 보정이 겹쳐도 줄은 하나고, 지울 보정은 모두 들어요', () => {
      // given: 같은 순간에 두 번 눌러 place 보정이 둘 저장됐어요(#300)
      const corrections = [place('c_1', [...LOST, SYDNEY]), place('c_2', [...LOST, SYDNEY])];

      // when
      const groups = groupsOf(edge, corrections);

      // then
      expect(groups).toHaveLength(1);
      expect(groups[0].photos.map((photo) => photo.id)).toEqual(LOST);
      expect([...groups[0].correctionIds].sort()).toEqual(['c_1', 'c_2']);
    });

    test('다른 지점에 다시 넣었으면 밀린 보정은 지울 보정에 넣지 않아요', () => {
      const corrections = [place('c_1', [...LOST, SYDNEY]), place('c_2', [...LOST, 'p_318e77'])];

      const groups = groupsOf(edge, corrections);

      expect(groups).toHaveLength(1);
      expect(groups[0]).toMatchObject({ city: '뉴욕', correctionIds: ['c_2'] });
    });

    test('journey가 없으면 빈 배열이에요', () => {
      expect(groupsOf(null, [place('c_p', [...LOST, SYDNEY])])).toEqual([]);
    });
  });

  describe('07a 여행 표', () => {
    const corrections = [...edgeSeed.corrections, place('c_p', [...LOST, SYDNEY])];
    const rowsOf = (journey, list = corrections) =>
      selectSortTrips(journey, list, edgeSeed.photos, selectExcludedIds(journey, list));

    test('직접 넣은 사진을 여행 줄에서 알려 줘요', () => {
      const row = rowsOf(placedJourney).find((item) => item.id === SYDNEY);

      expect(row.placedPhotoIds).toEqual(LOST);
      expect(row.photoCount).toBe(6);
    });

    test('넣은 사진이 없는 여행은 placedPhotoIds가 비어 있어요', () => {
      const rows = rowsOf(edge, edgeSeed.corrections);

      expect(rows.every((row) => row.placedPhotoIds.length === 0)).toBe(true);
    });

    test('이름을 바꾸거나 옮길 때 기준 사진은 직접 넣지 않은 사진이에요', () => {
      // given: 시드니 줄은 [첫 사진, 넣은 3장, 나머지 2장] 순서예요
      const row = rowsOf(placedJourney).find((item) => item.id === SYDNEY);
      const named = { ...row, name: '호주', renameAnchorId: SYDNEY };

      // when: 이름의 기준인 첫 사진을 빼요
      const [moved] = buildTripExcludeInputs(named, SYDNEY);
      const renamed = buildTripRenameInput({ ...row, photos: row.photos.slice(1) }, '호주');

      // then: 바로 다음 사진(넣은 사진)이 아니라 그 뒤의 위치 있는 사진에 걸어요
      expect(row.photos[1].id).toBe(LOST[0]);
      expect(moved).toEqual({ type: 'rename', anchorPhotoId: row.photos[4].id, name: '호주' });
      expect(renamed.anchorPhotoId).toBe(row.photos[4].id);
    });

    test('합칠 때 기준 사진은 직접 넣은 사진을 건너뛴 끝 사진이에요', () => {
      // given: 넣은 사진이 시드니 줄의 맨 끝에 놓인 Journey(지점에 사진이 한 장뿐일 때 이렇게 놓여요)
      const sydney = edge.stops.find((stop) => stop.id === SYDNEY);
      const journey = {
        ...placedJourney,
        stops: placedJourney.stops.map((stop) =>
          stop.id === SYDNEY ? { ...stop, photoIds: [...sydney.photoIds, ...LOST] } : stop,
        ),
      };
      const rows = rowsOf(journey);
      const index = rows.findIndex((row) => row.id === SYDNEY);

      // when
      const input = buildTripMergeInput(rows[index], rows[index + 1]);

      // then
      expect(rows[index].photos.at(-1).id).toBe(LOST.at(-1));
      expect(rows[index + 1].mergeWithPreviousId).toBe(SYDNEY);
      expect(input).toEqual({
        type: 'merge',
        photoIds: [sydney.photoIds.at(-1), rows[index + 1].photos[0].id],
      });
    });
  });
});
