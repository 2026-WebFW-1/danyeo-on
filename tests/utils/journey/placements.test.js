import { describe, expect, test } from 'vitest';

import { collectPlacements } from '@/utils/journey/placements';

describe('위치 없는 사진을 넣을 지점 풀기', () => {
  const photos = [
    { id: 'seoul', takenAt: '2026-01-01T10:00:00', offset: '+09:00', lat: 37.5, lng: 127 },
    { id: 'tokyo', takenAt: '2026-01-05T10:00:00', offset: '+09:00', lat: 35.68, lng: 139.69 },
    { id: 'noGps1', takenAt: '2026-01-02T10:00:00', offset: '+09:00', lat: null, lng: null },
    { id: 'noGps2', takenAt: '2026-01-02T12:00:00', offset: '+09:00', lat: null, lng: null },
    { id: 'noDate', takenAt: null, offset: null, lat: null, lng: null },
    { id: 'gpsOnly', takenAt: null, offset: null, lat: 37.5, lng: 127 },
  ];
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const place = (id, photoIds) => ({ id, type: 'place', photoIds });
  const seoulAnchor = {
    photoId: 'seoul',
    at: Date.parse('2026-01-01T10:00:00+09:00'),
    lat: 37.5,
    lng: 127,
  };

  test('마지막 사진이 기준 사진이고, 앞의 사진마다 기준 사진을 붙여 돌려줘요', () => {
    // given
    const photoIds = ['noGps1', 'noDate', 'seoul'];
    const corrections = [place('c1', photoIds)];

    // when
    const result = collectPlacements(corrections, byId);

    // then
    expect(result).toEqual([
      { photoId: 'noGps1', correctionId: 'c1', anchor: seoulAnchor, photoIds, earlier: [] },
      { photoId: 'noDate', correctionId: 'c1', anchor: seoulAnchor, photoIds, earlier: [] },
    ]);
  });

  test('place 보정이 없으면 빈 배열이에요', () => {
    // given
    const corrections = [{ id: 't', type: 'transit', photoIds: ['noGps1', 'seoul'] }];

    // when, then
    expect(collectPlacements(corrections, byId)).toEqual([]);
    expect(collectPlacements([], byId)).toEqual([]);
  });

  test('같은 사진을 여러 번 정했으면 마지막 보정이 이겨요', () => {
    // given
    const corrections = [
      place('c1', ['noGps1', 'noGps2', 'seoul']),
      place('c2', ['noGps1', 'tokyo']),
    ];

    // when
    const result = collectPlacements(corrections, byId);

    // then: noGps1만 도쿄로 바뀌고 noGps2는 서울 그대로예요
    expect(
      result.map(({ photoId, correctionId, anchor }) => [photoId, correctionId, anchor.photoId]),
    ).toEqual([
      ['noGps1', 'c2', 'tokyo'],
      ['noGps2', 'c1', 'seoul'],
    ]);
  });

  test('마지막 보정에 밀린 보정은 저장된 photoIds 그대로 오래된 순서로 earlier에 남아요', () => {
    // given
    const corrections = [
      place('c1', ['noGps1', 'noGps2', 'seoul']),
      place('c2', ['noGps1', 'tokyo']),
      place('c3', ['noGps1', 'tokyo']),
    ];

    // when
    const [noGps1, noGps2] = collectPlacements(corrections, byId);

    // then
    expect(noGps1.earlier).toEqual([
      { correctionId: 'c1', photoIds: ['noGps1', 'noGps2', 'seoul'] },
      { correctionId: 'c2', photoIds: ['noGps1', 'tokyo'] },
    ]);
    expect(noGps1.photoIds).toEqual(['noGps1', 'tokyo']);
    expect(noGps2.earlier).toEqual([]);
  });

  test('기준 사진을 영구 삭제해 넣을 사진만 남았으면 지정이 풀려요', () => {
    // given: 서버가 지운 사진의 연결만 지워서 기준 사진 자리가 비었어요
    const corrections = [place('c1', ['noGps1', 'noGps2'])];

    // when, then
    expect(collectPlacements(corrections, byId)).toEqual([]);
  });

  test('마지막 보정의 기준 사진이 지워졌으면 앞선 보정으로 돌아가지 않아요', () => {
    // given
    const corrections = [place('c1', ['noGps1', 'seoul']), place('c2', ['noGps1'])];

    // when, then
    expect(collectPlacements(corrections, byId)).toEqual([]);
  });

  test.each([
    ['photoIds가 배열이 아니에요', undefined],
    ['photoIds가 비었어요', []],
    ['기준 사진만 남았어요', ['seoul']],
    ['기준 사진을 못 찾아요', ['noGps1', 'missing']],
    ['기준 사진에 찍은 시각이 없어요', ['noGps1', 'gpsOnly']],
  ])('%s면 넣을 사진이 없어요', (_, photoIds) => {
    // given
    const corrections = [place('c1', photoIds)];

    // when, then
    expect(collectPlacements(corrections, byId)).toEqual([]);
  });

  test('위치가 있는 사진과 없는 사진은 넣을 사진에서 빠져요', () => {
    // given: tokyo는 이미 자기 지점이 있고, missing은 지워진 사진이에요
    const corrections = [place('c1', ['tokyo', 'missing', 'noGps1', 'seoul'])];

    // when
    const result = collectPlacements(corrections, byId);

    // then
    expect(result.map((placement) => placement.photoId)).toEqual(['noGps1']);
  });
});
