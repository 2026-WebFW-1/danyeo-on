import { describe, expect, test } from 'vitest';

import edgeGroup from '@/data/fixtures/edge.group.json';
import emptyGroup from '@/data/fixtures/empty.group.json';
import seojinGroup from '@/data/fixtures/seojin.group.json';
import edgeSeed from '@/data/seed/edge.json';
import emptySeed from '@/data/seed/empty.json';
import seojinSeed from '@/data/seed/seojin.json';
import { calcDistanceKm } from '@/utils/distance';
import { group } from '@/utils/journey/group';

/** 이름 붙이기(place·autoName)는 buildJourney 몫이고, personaId 등은 설명용이라 비교에서 빼요. */
function toExpected(fixture) {
  const omit = (item, key) => {
    const { [key]: _omitted, ...rest } = item;
    return rest;
  };
  return {
    home: fixture.home,
    stops: fixture.stops.map((stop) => omit(stop, 'place')),
    trips: fixture.trips.map((trip) => omit(trip, 'autoName')),
    unlocated: fixture.unlocated,
  };
}

/** 사진이 들어 있는 지점을 찾아요. */
function findStopOf(result, photoId) {
  return result.stops.find((stop) => stop.photoIds.includes(photoId));
}

/** 지점이 들어 있는 여행을 찾아요. */
function findTripOf(result, stopId) {
  return result.trips.find((trip) => trip.stopIds.includes(stopId));
}

/** 같은 곳(서울)에서 찍은 사진 한 장을 만들어요. 시각만 바꿔 가며 써요. */
function makePhoto(id, takenAt, offset) {
  return { id, takenAt, offset, lat: 37.5, lng: 127 };
}

describe('group', () => {
  test.each([
    ['seojin', seojinSeed, seojinGroup],
    ['edge', edgeSeed, edgeGroup],
    ['empty', emptySeed, emptyGroup],
  ])('%s의 seed 사진을 묶으면 group.json과 같아요', (_, seed, fixture) => {
    // given
    const photos = seed.photos;

    // when
    const result = group(photos);

    // then
    expect(result).toEqual(toExpected(fixture));
  });

  test('빈 배열이면 아무것도 없어요', () => {
    // given
    const photos = [];

    // when
    const result = group(photos);

    // then
    expect(result).toEqual({ home: null, stops: [], trips: [], unlocated: [] });
  });

  test('받은 사진 배열을 바꾸지 않아요', () => {
    // given: 시각 순이 아닌 사진 배열
    const photos = [...edgeSeed.photos];

    // when
    group(photos);

    // then: 안에서 정렬해도 원본 순서는 그대로
    expect(photos).toEqual(edgeSeed.photos);
  });

  test('시간대가 없는 사진은 +09:00으로 봐요', () => {
    // given: 10:00(시간대 없음)과 02:00 +00:00
    // 10:00을 +09:00으로 보면 UTC 01:00이라 앞이고, UTC로 보면 뒤로 가요.
    const photos = [
      makePhoto('later', '2025-01-01T02:00:00', '+00:00'),
      makePhoto('earlier', '2025-01-01T10:00:00', null),
    ];

    // when
    const result = group(photos);

    // then
    expect(result.stops[0].photoIds).toEqual(['earlier', 'later']);
  });

  test('날짜변경선 양쪽에서 찍은 가까운 사진은 한 지점이고, 중심도 그 근처예요', () => {
    // given: 피지 근처(위도 -16.5) 경도 179.9 · -179.9 · 179.9, 서로 약 21km
    const photo = (id, takenAt, lng) => ({ id, takenAt, offset: '+12:00', lat: -16.5, lng });
    const photos = [
      photo('a', '2025-01-01T10:00:00', 179.9),
      photo('b', '2025-01-01T11:00:00', -179.9),
      photo('c', '2025-01-01T12:00:00', 179.9),
    ];

    // when
    const result = group(photos);

    // then: 경도를 그냥 평균 내면 0(지구 반대편)이 돼서 c가 떨어져 나가요.
    expect(result.stops).toHaveLength(1);
    expect(Math.abs(result.stops[0].lng)).toBeGreaterThan(179);
  });

  test('자정 무렵 시간대를 넘어 현지 날짜가 거꾸로 가도 머문 날은 1일 이상이에요', () => {
    // given: 00:10 +01:00(= UTC 23:10)을 찍고 10분 뒤 23:20 +00:00을 찍음
    // 실제 순서로는 01-02 → 01-01이라 끝 날짜가 시작 날짜보다 앞서요.
    const photo = (id, takenAt, offset) => ({ id, takenAt, offset, lat: 51.5, lng: 0 });
    const photos = [
      photo('first', '2025-01-02T00:10:00', '+01:00'),
      photo('second', '2025-01-01T23:20:00', '+00:00'),
    ];

    // when
    const result = group(photos);

    // then: 현지 날짜 1일과 2일에 걸쳐 있으니 2일
    expect(result.stops).toHaveLength(1);
    expect(result.stops[0].days).toBe(2);
  });

  describe('edge의 경계 케이스', () => {
    test('시계가 초기화된 2000년 사진도 시각 순서대로 맨 앞 지점이 돼요', () => {
      // given: 배터리가 나가 2000-01-01로 찍힌 사진(p_3e527e)이 섞인 사진
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then
      expect(result.stops[0].photoIds).toEqual(['p_3e527e']);
    });

    test('18일 비고 집 사진이 없어도 14일을 넘었으니 여행이 둘로 끊겨요', () => {
      // given: 방콕 마지막 사진(p_3e3110 지점) 뒤 18일 동안 사진이 없다가 다른 곳(p_6e3edd)
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then
      const before = findTripOf(result, findStopOf(result, 'p_3e3110').id);
      const after = findTripOf(result, findStopOf(result, 'p_6e3edd').id);
      expect(after).not.toBe(before);
    });

    test('18일 비었지만 21일 미만이면 같은 지점이고, 25일 머물러 챕터예요', () => {
      // given: 런던 8/1·8/3·8/21·8/25, 8/3과 8/21 사이가 18일
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then
      const stop = findStopOf(result, 'p_6936a2');
      expect(stop.days).toBe(25);
      expect(stop.chapter).toBe(true);
    });

    test('14일째면 챕터, 13일째면 챕터가 아니에요', () => {
      // given: 정확히 14일 머문 곳(p_7d74cb)과 13일 머문 곳(p_5c38af)
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then
      expect(findStopOf(result, 'p_7d74cb')).toMatchObject({ days: 14, chapter: true });
      expect(findStopOf(result, 'p_5c38af')).toMatchObject({ days: 13, chapter: false });
    });

    test('나라가 달라도 60km 안이면 같은 지점이에요', () => {
      // given: 싱가포르 지점에서 60km 안이지만 나라가 다른 사진(p_a85ab2)
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then: 혼자 떨어지지 않고 다른 사진과 같은 지점
      expect(findStopOf(result, 'p_a85ab2').photoIds.length).toBeGreaterThan(1);
    });

    test('같은 도시에 다시 오면 새 지점이에요', () => {
      // given: 토론토 → 나이아가라 → 토론토(p_02d3c9)
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then: 처음 토론토 지점에 붙지 않고 p_02d3c9부터 새 지점
      expect(findStopOf(result, 'p_02d3c9').photoIds[0]).toBe('p_02d3c9');
    });

    test('위치가 없는 사진은 unlocated예요', () => {
      // given: GPS가 없는 날 찍은 사진(p_6a6b8f)
      const photos = edgeSeed.photos;

      // when
      const result = group(photos);

      // then
      expect(result.unlocated).toContain('p_6a6b8f');
      expect(findStopOf(result, 'p_6a6b8f')).toBeUndefined();
    });
  });

  describe('위치 없는 사진을 앞뒤 사진의 시간으로 채우기', () => {
    /** 시각만 있고 위치(GPS)가 없는 사진이에요. */
    const makeNoGpsPhoto = (id, takenAt) => ({
      id,
      takenAt,
      offset: '+09:00',
      lat: null,
      lng: null,
    });
    /** 서울에서 약 325km 떨어진 부산에서 찍은 사진이에요. */
    const makeBusanPhoto = (id, takenAt) => ({
      id,
      takenAt,
      offset: '+09:00',
      lat: 35.1,
      lng: 129,
    });

    test('앞뒤 사진이 같은 지점이면 그 지점에 시각 순으로 들어가고, 지점의 중심·기간은 그대로예요', () => {
      // given: 서울 10:00 · 위치 없음 12:00 · 서울 14:00
      const located = [
        makePhoto('a', '2025-01-01T10:00:00', '+09:00'),
        makePhoto('c', '2025-01-01T14:00:00', '+09:00'),
      ];
      const photos = [...located, makeNoGpsPhoto('b', '2025-01-01T12:00:00')];

      // when
      const result = group(photos);

      // then
      const withoutFill = group(located);
      expect(result.stops).toEqual([{ ...withoutFill.stops[0], photoIds: ['a', 'b', 'c'] }]);
      expect(result.trips).toEqual(withoutFill.trips);
      expect(result.unlocated).toEqual([]);
    });

    test('앞뒤 사진이 다른 지점이면 unlocated에 남아요', () => {
      // given: 서울 10:00 · 위치 없음 11:00 · 부산 12:00
      const photos = [
        makePhoto('seoul', '2025-01-01T10:00:00', '+09:00'),
        makeNoGpsPhoto('moving', '2025-01-01T11:00:00'),
        makeBusanPhoto('busan', '2025-01-01T12:00:00'),
      ];

      // when
      const result = group(photos);

      // then
      expect(result.unlocated).toEqual(['moving']);
      expect(findStopOf(result, 'moving')).toBeUndefined();
    });

    test('위치 있는 사진과 같은 시각이면 그 사진의 지점에 들어가고, 지점의 첫 사진은 위치 있는 사진이에요', () => {
      // given: 서울 지점은 10:00에 끝나고 부산 지점은 11:00에 시작. 위치 없는 사진도 11:00
      const photos = [
        makePhoto('seoul', '2025-01-01T10:00:00', '+09:00'),
        makeNoGpsPhoto('sameTime', '2025-01-01T11:00:00'),
        makeBusanPhoto('busan', '2025-01-01T11:00:00'),
        makeBusanPhoto('busanLater', '2025-01-01T12:00:00'),
      ];

      // when
      const result = group(photos);

      // then
      const busanStop = findStopOf(result, 'busan');
      expect(busanStop.id).toBe('busan');
      expect(busanStop.photoIds).toEqual(['busan', 'sameTime', 'busanLater']);
      expect(result.unlocated).toEqual([]);
    });

    test('여러 지점에 여러 장을 뒤섞어 받아도 각 지점에 시각 순으로 들어가요', () => {
      // given: 서울 01-01 10:00~14:00, 부산 01-02 10:00~14:00. 위치 없는 사진은 지점마다 2장씩 섞어서 받음
      const photos = [
        makeNoGpsPhoto('busanLate', '2025-01-02T13:00:00'),
        makePhoto('seoulStart', '2025-01-01T10:00:00', '+09:00'),
        makeNoGpsPhoto('seoulLate', '2025-01-01T13:00:00'),
        makeBusanPhoto('busanStart', '2025-01-02T10:00:00'),
        makeNoGpsPhoto('seoulEarly', '2025-01-01T11:00:00'),
        makePhoto('seoulEnd', '2025-01-01T14:00:00', '+09:00'),
        makeNoGpsPhoto('busanEarly', '2025-01-02T11:00:00'),
        makeBusanPhoto('busanEnd', '2025-01-02T14:00:00'),
      ];

      // when
      const result = group(photos);

      // then
      expect(result.stops.map((stop) => stop.photoIds)).toEqual([
        ['seoulStart', 'seoulEarly', 'seoulLate', 'seoulEnd'],
        ['busanStart', 'busanEarly', 'busanLate', 'busanEnd'],
      ]);
      expect(result.unlocated).toEqual([]);
    });

    test.each([
      ['앞뒤 사진과 딱 12시간이면 들어가요', '2025-01-01T12:00:00', []],
      ['앞 사진과 12시간 넘게 떨어지면 unlocated예요', '2025-01-01T12:00:01', ['b']],
      ['뒤 사진과 12시간 넘게 떨어지면 unlocated예요', '2025-01-01T11:59:59', ['b']],
    ])('%s', (_, takenAt, expectedUnlocated) => {
      // given: 서울 01-01 00:00 · 위치 없음 · 서울 01-02 00:00 (24시간 사이라 같은 지점)
      const photos = [
        makePhoto('a', '2025-01-01T00:00:00', '+09:00'),
        makeNoGpsPhoto('b', takenAt),
        makePhoto('c', '2025-01-02T00:00:00', '+09:00'),
      ];

      // when
      const result = group(photos);

      // then
      expect(result.stops).toHaveLength(1);
      expect(result.unlocated).toEqual(expectedUnlocated);
    });

    test('맨 앞·맨 뒤 사진과 시각 없는 사진은 받은 순서대로 unlocated에 남아요', () => {
      // given: 서울 10:00 · 11:00 사이에는 없고, 그 앞(09:00)과 뒤(12:00), 시각 없는 사진
      const photos = [
        makeNoGpsPhoto('last', '2025-01-01T12:00:00'),
        makePhoto('a', '2025-01-01T10:00:00', '+09:00'),
        { id: 'noTime', takenAt: null, offset: null, lat: null, lng: null },
        makePhoto('c', '2025-01-01T11:00:00', '+09:00'),
        makeNoGpsPhoto('first', '2025-01-01T09:00:00'),
      ];

      // when
      const result = group(photos);

      // then
      expect(result.unlocated).toEqual(['last', 'noTime', 'first']);
      expect(result.stops[0].photoIds).toEqual(['a', 'c']);
    });
  });

  describe('나누는 시각(split)으로 여행 나누기', () => {
    /** 사진의 실제 시각(밀리초)이에요. buildJourney가 split 보정의 사진으로 이 값을 넘겨요. */
    const toMs = (takenAt) => Date.parse(`${takenAt}+09:00`);
    const makeNoGpsPhoto = (id, takenAt) => ({
      id,
      takenAt,
      offset: '+09:00',
      lat: null,
      lng: null,
    });
    const makeBusanPhoto = (id, takenAt) => ({
      id,
      takenAt,
      offset: '+09:00',
      lat: 35.1,
      lng: 129,
    });

    test('같은 지점 안의 사진 앞에서 나누면 지점과 여행이 둘로 나뉘고, 머문 날도 따로 세요', () => {
      // given: 서울 01-01 · 01-02 · 01-03, 01-02 사진 앞에서 나누기
      const photos = [
        makePhoto('a', '2025-01-01T10:00:00', '+09:00'),
        makePhoto('b', '2025-01-02T10:00:00', '+09:00'),
        makePhoto('c', '2025-01-03T10:00:00', '+09:00'),
      ];
      const splitAts = [toMs('2025-01-02T10:00:00')];

      // when
      const result = group(photos, splitAts);

      // then
      expect(result.stops.map((stop) => [stop.id, stop.photoIds, stop.days])).toEqual([
        ['a', ['a'], 1],
        ['b', ['b', 'c'], 2],
      ]);
      expect(result.trips.map((trip) => trip.stopIds)).toEqual([['a'], ['b']]);
    });

    test('지점 사이에서 나누면 지점은 그대로이고 여행만 끊겨요', () => {
      // given: 집(제주, 사진이 가장 많음)을 떠나 서울 10:00 → 부산 12:00, 부산 사진 앞에서 나누기
      const homePhotos = ['h1', 'h2', 'h3'].map((id) => ({
        id,
        takenAt: '2024-12-20T10:00:00',
        offset: '+09:00',
        lat: 33.5,
        lng: 126.5,
      }));
      const photos = [
        ...homePhotos,
        makePhoto('seoul', '2025-01-01T10:00:00', '+09:00'),
        makeBusanPhoto('busan', '2025-01-01T12:00:00'),
      ];
      const splitAts = [toMs('2025-01-01T12:00:00')];

      // when
      const result = group(photos, splitAts);

      // then
      expect(result.stops).toEqual(group(photos).stops);
      expect(result.trips.map((trip) => trip.stopIds)).toEqual([['seoul'], ['busan']]);
      expect(result.trips.every((trip) => trip.legs.length === 0)).toBe(true);
    });

    test.each([
      [
        '위치 있는 사진 앞에서 나누면 그 사이 위치 없는 사진은 앞 지점에 남아요',
        'c',
        ['a', 'b'],
        ['c'],
      ],
      ['위치 없는 사진 앞에서 나누면 그 사진부터 뒤 지점이에요', 'b', ['a'], ['b', 'c']],
    ])('%s', (_, splitPhotoId, expectedBefore, expectedAfter) => {
      // given: 서울 10:00 · 위치 없음 11:00 · 서울 12:00
      const photos = [
        makePhoto('a', '2025-01-01T10:00:00', '+09:00'),
        makeNoGpsPhoto('b', '2025-01-01T11:00:00'),
        makePhoto('c', '2025-01-01T12:00:00', '+09:00'),
      ];
      const splitAts = [toMs(photos.find((photo) => photo.id === splitPhotoId).takenAt)];

      // when
      const result = group(photos, splitAts);

      // then
      expect(result.stops.map((stop) => stop.id)).toEqual(['a', 'c']);
      expect(result.stops.map((stop) => stop.photoIds)).toEqual([expectedBefore, expectedAfter]);
      expect(result.trips).toHaveLength(2);
      expect(result.unlocated).toEqual([]);
    });

    test('지점 사이에서 나누면 그 사이 위치 없는 사진은 지금처럼 unlocated예요', () => {
      // given: 서울 10:00 · 위치 없음 11:00 · 부산 12:00, 부산 사진 앞에서 나누기
      const photos = [
        makePhoto('seoul', '2025-01-01T10:00:00', '+09:00'),
        makeNoGpsPhoto('moving', '2025-01-01T11:00:00'),
        makeBusanPhoto('busan', '2025-01-01T12:00:00'),
      ];
      const splitAts = [toMs('2025-01-01T12:00:00')];

      // when
      const result = group(photos, splitAts);

      // then
      expect(result.unlocated).toEqual(['moving']);
    });

    test('같은 지점의 두 사진 사이를 두 번 나누면, 두 시각 사이의 위치 없는 사진은 unlocated예요', () => {
      // given: 서울 10:00 · 위치 없음 11:00 · 서울 12:00, 위치 없는 사진 앞과 12:00 사진 앞에서 나누기
      const photos = [
        makePhoto('a', '2025-01-01T10:00:00', '+09:00'),
        makeNoGpsPhoto('b', '2025-01-01T11:00:00'),
        makePhoto('c', '2025-01-01T12:00:00', '+09:00'),
      ];
      const splitAts = [toMs('2025-01-01T11:00:00'), toMs('2025-01-01T12:00:00')];

      // when
      const result = group(photos, splitAts);

      // then: 위치 없는 사진 하나로는 여행이 될 수 없어서 위치 확인 필요로 가요
      expect(result.stops.map((stop) => stop.photoIds)).toEqual([['a'], ['c']]);
      expect(result.trips).toHaveLength(2);
      expect(result.unlocated).toEqual(['b']);
    });

    test('나눈 지점과 여행의 머문 날에는 그 지점에 넣은 위치 없는 사진의 날짜도 세요', () => {
      // given: 서울 01-01 22:00 · 위치 없음 01-01 23:00 · 서울 01-02 01:00, 위치 없는 사진 앞에서 나누기
      const photos = [
        makePhoto('a', '2025-01-01T22:00:00', '+09:00'),
        makeNoGpsPhoto('b', '2025-01-01T23:00:00'),
        makePhoto('c', '2025-01-02T01:00:00', '+09:00'),
      ];
      const splitAts = [toMs('2025-01-01T23:00:00')];

      // when
      const result = group(photos, splitAts);

      // then
      expect(result.stops[1]).toMatchObject({ photoIds: ['b', 'c'], days: 2 });
      expect(result.trips[1].days).toBe(2);
    });

    test('나눠서 지점 중심이 옮겨도 집은 나누기 전 지점으로 정해요', () => {
      // given: 경도 129에서 위도 35 · 35.4 · 35.7로 하루씩 옮겨 찍은 사진(한 지점), 가운데 사진 앞에서 나누기
      const photos = [
        { id: 'a', takenAt: '2025-01-01T10:00:00', offset: '+09:00', lat: 35, lng: 129 },
        { id: 'b', takenAt: '2025-01-02T10:00:00', offset: '+09:00', lat: 35.4, lng: 129 },
        { id: 'c', takenAt: '2025-01-03T10:00:00', offset: '+09:00', lat: 35.7, lng: 129 },
      ];
      const splitAts = [toMs('2025-01-02T10:00:00')];

      // when
      const result = group(photos, splitAts);

      // then: 나누기 전에는 지역이 하나라 집이 없어요. 나눈 뒤에도 집이 생기지 않고 여행이 둘이에요
      expect(result.home).toBeNull();
      expect(result.trips.map((trip) => trip.stopIds)).toEqual([['a'], ['b']]);
    });

    test.each([
      ['첫 사진', '2025-01-01T10:00:00'],
      ['마지막 사진 뒤', '2025-01-05T10:00:00'],
    ])('나누는 시각이 %s이면 아무것도 바뀌지 않아요', (_, takenAt) => {
      // given: 서울 01-01 · 01-02
      const photos = [
        makePhoto('a', '2025-01-01T10:00:00', '+09:00'),
        makePhoto('b', '2025-01-02T10:00:00', '+09:00'),
      ];
      const splitAts = [toMs(takenAt)];

      // when
      const result = group(photos, splitAts);

      // then
      expect(result).toEqual(group(photos));
    });
  });

  describe('잇는 구간(merge)으로 여행 합치기', () => {
    /** 사진의 실제 시각(밀리초)이에요. buildJourney가 merge 보정의 두 사진으로 이 값을 넘겨요. */
    const toMs = (takenAt) => Date.parse(`${takenAt}+09:00`);
    const spanOf = (startTakenAt, endTakenAt) => ({
      startAt: toMs(startTakenAt),
      endAt: toMs(endTakenAt),
    });
    /** 집(제주)에서 찍은 사진이에요. 사진이 가장 많은 지역이 집이라 여러 장 넣어요. */
    const makeJejuPhoto = (id, takenAt) => ({
      id,
      takenAt,
      offset: '+09:00',
      lat: 33.5,
      lng: 126.5,
    });
    const makeBusanPhoto = (id, takenAt) => ({
      id,
      takenAt,
      offset: '+09:00',
      lat: 35.1,
      lng: 129,
    });
    const jejuPhotos = ['h1', 'h2', 'h3'].map((id) => makeJejuPhoto(id, '2024-12-20T10:00:00'));
    /** 집을 떠나 서울 01-01 → 부산 01-20(19일 뒤)이라, 집을 거치지 않아도 두 여행으로 끊겨요. */
    const longGapPhotos = [
      ...jejuPhotos,
      makePhoto('seoul', '2025-01-01T10:00:00', '+09:00'),
      makeBusanPhoto('busan', '2025-01-20T10:00:00'),
    ];

    test('집을 거쳐 끊긴 두 여행에 걸치면 한 여행이 되고, 집 지점은 집으로 남아요', () => {
      // given: 서울 01-01 → 집 01-05 → 부산 01-10 → 집 01-15 → 서울 01-20, 앞의 서울과 부산을 잇기
      const photos = [
        ...jejuPhotos,
        makePhoto('seoul', '2025-01-01T10:00:00', '+09:00'),
        makeJejuPhoto('h4', '2025-01-05T10:00:00'),
        makeBusanPhoto('busan', '2025-01-10T10:00:00'),
        makeJejuPhoto('h5', '2025-01-15T10:00:00'),
        makePhoto('seoul2', '2025-01-20T10:00:00', '+09:00'),
      ];
      const mergeSpans = [spanOf('2025-01-01T10:00:00', '2025-01-10T10:00:00')];

      // when
      const result = group(photos, [], mergeSpans);

      // then
      expect(result.stops).toEqual(group(photos).stops);
      expect(result.trips.map((trip) => [trip.stopIds, trip.days])).toEqual([
        [['seoul', 'busan'], 10],
        [['seoul2'], 1],
      ]);
    });

    test('집 없이 14일 넘게 비어 끊긴 두 여행에 걸쳐도 한 여행이 돼요', () => {
      // given
      const mergeSpans = [spanOf('2025-01-01T10:00:00', '2025-01-20T10:00:00')];

      // when
      const result = group(longGapPhotos, [], mergeSpans);

      // then
      expect(result.trips.map((trip) => trip.stopIds)).toEqual([['seoul', 'busan']]);
    });

    test('정확히 14일은 이어지고, 1초 더 비면 합치기 구간이 있어야 이어져요', () => {
      // given
      const start = '2025-01-01T10:00:00';
      const boundary = (end) => [
        ...jejuPhotos,
        makePhoto('a', start, '+09:00'),
        makeBusanPhoto('b', end),
      ];
      const exact = boundary('2025-01-15T10:00:00');
      const late = boundary('2025-01-15T10:00:01');
      const spans = Object.freeze([Object.freeze(spanOf(start, '2025-01-15T10:00:01'))]);
      const before = structuredClone(late);
      // when, then
      expect(group(exact).trips.map((t) => t.stopIds)).toEqual([['a', 'b']]);
      expect(group(late).trips.map((t) => t.stopIds)).toEqual([['a'], ['b']]);
      expect(group(late, [], spans).trips.map((t) => t.stopIds)).toEqual([['a', 'b']]);
      expect(late).toEqual(before);
    });

    test('같은 자리에 나누는 시각도 있으면 나누기가 이겨요', () => {
      // given: 서울과 부산을 잇고, 부산 사진 앞에서도 나누기
      const splitAts = [toMs('2025-01-20T10:00:00')];
      const mergeSpans = [spanOf('2025-01-01T10:00:00', '2025-01-20T10:00:00')];

      // when
      const result = group(longGapPhotos, splitAts, mergeSpans);

      // then
      expect(result.trips.map((trip) => trip.stopIds)).toEqual([['seoul'], ['busan']]);
    });
  });
});

describe('group 집 직접 지정', () => {
  const SEOUL = { lat: 37.5, lng: 127 };
  const BANGKOK = { lat: 13.75, lng: 100.5 };
  const photo = (id, takenAt, place) => ({ id, takenAt, offset: '+09:00', ...place });
  const pin = (photoId, place) => ({ photoId, ...place });
  // 서울 2장, 방콕 3장이라 자동 판단은 방콕이 집이에요.
  const photos = [
    photo('s1', '2025-01-01T10:00:00', SEOUL),
    photo('s2', '2025-01-02T10:00:00', SEOUL),
    photo('b1', '2025-02-01T10:00:00', BANGKOK),
    photo('b2', '2025-02-02T10:00:00', BANGKOK),
    photo('b3', '2025-02-03T10:00:00', BANGKOK),
  ];

  test('지정 좌표가 있으면 사진 수 1등 대신 그 지역이 집이에요', () => {
    // when
    const result = group(photos, [], [], pin('s1', SEOUL));

    // then
    expect(result.home).toEqual({ ...SEOUL, source: 'user' });
    expect(findStopOf(result, 's1').isHome).toBe(true);
    expect(findStopOf(result, 'b1').isHome).toBe(false);
  });

  test('지정 좌표 근처에 지점이 없어도(뺀 사진) 그 좌표가 집이고, 지역이 하나뿐이어도 집이 생겨요', () => {
    // given: 서울 사진은 group이 받는 사진에 없어요
    const onlyBangkok = photos.filter((p) => p.id.startsWith('b'));

    // when
    const result = group(onlyBangkok, [], [], pin('s1', SEOUL));

    // then
    expect(result.home).toEqual({ ...SEOUL, source: 'user' });
    expect(result.stops.every((stop) => !stop.isHome)).toBe(true);
    expect(group(onlyBangkok).home).toBeNull();
  });

  test('집 사진이 들어 있는 지역은 그 지역의 좌표를 집으로 써요', () => {
    // given: 지정한 사진이 지역 중심에서 조금 떨어져 있어요
    const nearBangkok = { lat: 13.8, lng: 100.55 };

    // when
    const result = group(photos, [], [], pin('b1', nearBangkok));

    // then
    expect(result.home).toEqual({ ...BANGKOK, source: 'user' });
  });

  test('자동 판단과 같은 지역을 지정하면 좌표가 같고 source만 붙어요', () => {
    // when
    const auto = group(photos);
    const pinned = group(photos, [], [], pin('b1', BANGKOK));

    // then
    expect(auto.home).toEqual(BANGKOK);
    expect(pinned.home).toEqual({ ...auto.home, source: 'user' });
    expect({ ...pinned, home: auto.home }).toEqual(auto);
  });

  test('지정하지 않으면 source 칸이 없어요', () => {
    // when
    const result = group(photos);

    // then
    expect('source' in result.home).toBe(false);
  });

  test('지점 중심이 지정한 사진에서 60km 넘게 떨어져도 그 사진이 든 지점이 집이에요', () => {
    // given: 사진마다 직전 중심에서 59km 떨어진 곳으로 이어 가면 이동 평균 중심이 첫 사진에서 멀어져요
    const kmPerDegree = calcDistanceKm({ lat: 0, lng: 127 }, { lat: 1, lng: 127 });
    const drift = [{ lat: 30, lng: 127 }];
    let center = drift[0].lat;
    for (let i = 1; i < 8; i += 1) {
      const next = { lat: center + 59 / kmPerDegree, lng: 127 };
      expect(calcDistanceKm({ lat: center, lng: 127 }, next)).toBeLessThanOrEqual(60);
      drift.push(next);
      center += (next.lat - center) / (i + 1);
    }
    const driftPhotos = drift.map((place, i) =>
      photo(`m${i}`, `2025-03-0${i + 1}T10:00:00`, place),
    );
    const first = driftPhotos[0];

    // when
    const result = group(driftPhotos, [], [], pin('m0', first));

    // then: 최종 중심은 첫 사진에서 60km 밖이지만 한 지점이에요
    expect(result.stops).toHaveLength(1);
    const [stop] = result.stops;
    expect(calcDistanceKm(stop, first)).toBeGreaterThan(60);
    expect(stop.isHome).toBe(true);
    expect(result.home).toEqual({ lat: stop.lat, lng: stop.lng, source: 'user' });
  });
});

describe('group 위치 없는 사진을 지점에 직접 넣기', () => {
  const SEOUL = { lat: 37.5, lng: 127 };
  const BUSAN = { lat: 35.1, lng: 129 };
  const photo = (id, takenAt, place) => ({ id, takenAt, offset: '+09:00', ...place });
  const noGps = (id, takenAt) => ({ id, takenAt, offset: '+09:00', lat: null, lng: null });
  const noDate = (id) => ({ id, takenAt: null, offset: null, lat: null, lng: null });
  /** collectPlacements가 돌려주는 모양이에요. 기준 사진의 시각과 좌표를 같이 들어요. */
  const placeAt = (photoId, anchor) => ({
    photoId,
    correctionId: 'c1',
    anchor: {
      photoId: anchor.id,
      at: Date.parse(`${anchor.takenAt}${anchor.offset}`),
      lat: anchor.lat,
      lng: anchor.lng,
    },
  });

  // 부산에 1/10 18시 · 1/12 11시. 사이의 1/11 사진은 앞뒤가 12시간 넘게 떨어져 자동으로는 못 넣어요.
  const first = photo('first', '2026-01-10T18:00:00', BUSAN);
  const last = photo('last', '2026-01-12T11:00:00', BUSAN);
  const home = [
    photo('h1', '2025-12-01T10:00:00', SEOUL),
    photo('h2', '2025-12-02T10:00:00', SEOUL),
    photo('h3', '2025-12-03T10:00:00', SEOUL),
  ];
  const middle = noGps('middle', '2026-01-11T13:00:00');

  test('넣지 않으면 위치 확인 필요에 남아요', () => {
    // when
    const result = group([...home, first, last, middle]);

    // then
    expect(result.unlocated).toEqual(['middle']);
    expect(findStopOf(result, 'middle')).toBeUndefined();
  });

  test('기준 사진이 든 지점에 시각 순서로 들어가고, 지점의 중심 · 기간과 여행은 그대로예요', () => {
    // given
    const photos = [...home, first, last, middle];
    const before = group(photos);

    // when
    const result = group(photos, [], [], null, [placeAt('middle', first)]);

    // then
    const stop = findStopOf(result, 'middle');
    expect(stop.photoIds).toEqual(['first', 'middle', 'last']);
    expect(result.unlocated).toEqual([]);
    const { photoIds: _photoIds, ...rest } = stop;
    const { photoIds: _beforeIds, ...beforeRest } = findStopOf(before, 'first');
    expect(rest).toEqual(beforeRest);
    expect(result.trips).toEqual(before.trips);
    expect(result.home).toEqual(before.home);
  });

  test('찍은 시각이 없는 사진은 마지막 사진 바로 앞에 놓여요', () => {
    // given
    const photos = [...home, first, last, middle, noDate('n1'), noDate('n2')];
    const placements = [placeAt('n1', first), placeAt('middle', first), placeAt('n2', last)];

    // when
    const result = group(photos, [], [], null, placements);

    // then: 지점의 첫 사진과 마지막 사진은 위치 있는 사진 그대로예요
    const stop = findStopOf(result, 'n1');
    expect(stop.photoIds).toEqual(['first', 'middle', 'n1', 'n2', 'last']);
    expect(stop.days).toBe(3);
    expect(result.unlocated).toEqual([]);
  });

  test('지점의 기간 밖에 찍은 사진을 넣어도 지점과 여행의 기간이 늘지 않아요', () => {
    // given: 한 해 전과 한 달 뒤에 찍은 사진
    const early = noGps('early', '2025-01-01T09:00:00');
    const late = noGps('late', '2026-02-20T09:00:00');
    const photos = [...home, first, last, early, late];
    const before = group(photos);

    // when
    const result = group(photos, [], [], null, [placeAt('late', first), placeAt('early', first)]);

    // then
    const stop = findStopOf(result, 'early');
    expect(stop.photoIds).toEqual(['first', 'early', 'late', 'last']);
    expect(stop.from).toBe('2026-01-10T18:00:00');
    expect(stop.to).toBe('2026-01-12T11:00:00');
    expect(stop.days).toBe(3);
    expect(result.trips).toEqual(before.trips);
  });

  test('지점에 사진이 한 장뿐이면 그 사진 뒤에 놓여요', () => {
    // given
    const photos = [...home, first, middle, noDate('n1')];

    // when
    const result = group(photos, [], [], null, [placeAt('n1', first), placeAt('middle', first)]);

    // then
    const stop = findStopOf(result, 'first');
    expect(stop.photoIds).toEqual(['first', 'middle', 'n1']);
    expect(stop.from).toBe('2026-01-10T18:00:00');
    expect(stop.to).toBe('2026-01-10T18:00:00');
    expect(stop.days).toBe(1);
  });

  test('자동으로 들어갈 사진도 직접 넣은 지점이 먼저예요', () => {
    // given: auto는 부산 사진 사이 1시간 뒤라 자동으로 부산에 들어가요
    const auto = noGps('auto', '2026-01-10T19:00:00');
    const near = photo('near', '2026-01-10T20:00:00', BUSAN);
    const photos = [...home, first, near, auto];
    expect(findStopOf(group(photos), 'auto').id).toBe('first');

    // when: 서울(집) 지점에 직접 넣어요
    const result = group(photos, [], [], null, [placeAt('auto', home[0])]);

    // then
    expect(findStopOf(result, 'auto').id).toBe('h1');
    expect(findStopOf(result, 'first').photoIds).toEqual(['first', 'near']);
  });

  test('위치가 있는 사진과 받지 않은 사진은 넣지 않아요', () => {
    // given: last는 위치가 있고, gone은 07에서 빼서 받은 사진에 없어요
    const photos = [...home, first, last];
    const before = group(photos);

    // when
    const result = group(photos, [], [], null, [placeAt('last', home[0]), placeAt('gone', first)]);

    // then
    expect(result).toEqual(before);
  });

  test('한 지점이 나누는 시각으로 갈라졌으면 기준 사진이 든 쪽으로 가요', () => {
    // given: 부산 1/10 · 1/12 사이를 1/11 00시에 나눠요
    const photos = [...home, first, last, noDate('n1'), noDate('n2')];
    const splitAt = Date.parse('2026-01-11T00:00:00+09:00');

    // when
    const result = group(photos, [splitAt], [], null, [placeAt('n1', first), placeAt('n2', last)]);

    // then
    expect(findStopOf(result, 'n1').id).toBe('first');
    expect(findStopOf(result, 'n2').id).toBe('last');
    expect(result.trips).toHaveLength(2);
  });

  describe('기준 사진을 07에서 뺐을 때', () => {
    const more = photo('more', '2026-01-11T09:00:00', BUSAN);

    test('기준 사진이 들어갔을 지점을 시각과 좌표로 찾아 넣어요', () => {
      // given: 기준 사진 first는 뺀 사진이라 받은 사진에 없어요
      const photos = [...home, more, last, noDate('n1')];

      // when
      const result = group(photos, [], [], null, [placeAt('n1', first)]);

      // then
      expect(findStopOf(result, 'n1').id).toBe('more');
      expect(result.unlocated).toEqual([]);
    });

    test('같은 곳을 두 번 들렀으면 시각이 가까운 지점에 넣어요', () => {
      // given: 부산 1/11 · 서울(집) 1/20 · 부산 3/1. 기준 사진은 1/10 부산이에요
      const again = photo('again', '2026-03-01T10:00:00', BUSAN);
      const between = photo('h4', '2026-01-20T10:00:00', SEOUL);
      const photos = [...home, more, between, again, noDate('n1')];

      // when
      const result = group(photos, [], [], null, [placeAt('n1', first)]);

      // then
      expect(findStopOf(result, 'n1').id).toBe('more');
    });

    test('기준 사진과 지점 사이에 나누는 시각이 있으면 그 지점에는 넣지 않아요', () => {
      // given: 기준 사진(1/10 18시) 뒤 1/11 00시에 나눠서, 1/11 부산 지점은 다른 여행이에요
      const photos = [...home, more, last, noDate('n1')];
      const splitAt = Date.parse('2026-01-11T00:00:00+09:00');

      // when
      const result = group(photos, [splitAt], [], null, [placeAt('n1', first)]);

      // then
      expect(result.unlocated).toEqual(['n1']);
    });

    test('가까운 지점이 없으면 위치 확인 필요로 돌아가요', () => {
      // given: 부산 사진이 하나도 남지 않았어요
      const photos = [...home, noDate('n1')];

      // when
      const result = group(photos, [], [], null, [placeAt('n1', first)]);

      // then
      expect(result.unlocated).toEqual(['n1']);
    });

    test('21일 넘게 떨어진 지점에는 넣지 않아요', () => {
      // given: 남은 부산 사진은 기준 사진보다 두 달 뒤예요
      const again = photo('again', '2026-03-10T10:00:00', BUSAN);
      const photos = [...home, again, noDate('n1')];

      // when
      const result = group(photos, [], [], null, [placeAt('n1', first)]);

      // then
      expect(result.unlocated).toEqual(['n1']);
    });
  });

  test.each([
    ['seojin', seojinSeed, seojinGroup],
    ['edge', edgeSeed, edgeGroup],
    ['empty', emptySeed, emptyGroup],
  ])('넣은 사진이 없으면 %s의 결과가 fixture 그대로예요', (_, seed, fixture) => {
    // when
    const result = group(seed.photos, [], [], null, []);

    // then
    expect(result).toEqual(toExpected(fixture));
  });

  test('edge의 시드니에서 위치가 꺼져 있던 하루 사진 3장을 시드니 지점에 넣어요', () => {
    // given: 2026-01-11의 10시 · 13시 · 16시 사진. 앞(1/10 18시) · 뒤(1/12 11시) 사진이 12시간 넘게 떨어져 자동으로는 남아요
    const byId = new Map(edgeSeed.photos.map((item) => [item.id, item]));
    const lostIds = ['p_6a6b8f', 'p_f0656b', 'p_1b0115'];
    const before = group(edgeSeed.photos);
    expect(before.unlocated).toEqual(expect.arrayContaining(lostIds));
    const sydney = findStopOf(before, 'p_0b4ad7');

    // when
    const result = group(
      edgeSeed.photos,
      [],
      [],
      null,
      lostIds.map((id) => placeAt(id, byId.get('p_0b4ad7'))),
    );

    // then
    const stop = findStopOf(result, 'p_0b4ad7');
    expect(stop.photoIds).toEqual(
      sydney.photoIds.toSpliced(sydney.photoIds.indexOf('p_0b4ad7') + 1, 0, ...lostIds),
    );
    expect({ ...stop, photoIds: sydney.photoIds }).toEqual(sydney);
    expect(result.unlocated).toEqual(before.unlocated.filter((id) => !lostIds.includes(id)));
    expect(result.trips).toEqual(before.trips);
  });
});
