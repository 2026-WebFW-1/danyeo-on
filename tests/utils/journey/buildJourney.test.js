import { describe, expect, test, vi } from 'vitest';

import { JOURNEY_RULES_VERSION } from '@/constants/journey';
import edgeGroup from '@/data/fixtures/edge.group.json';
import edgeJourney from '@/data/fixtures/edge.journey.json';
import emptyGroup from '@/data/fixtures/empty.group.json';
import emptyJourney from '@/data/fixtures/empty.journey.json';
import seojinGroup from '@/data/fixtures/seojin.group.json';
import seojinJourney from '@/data/fixtures/seojin.journey.json';
import edgeSeed from '@/data/seed/edge.json';
import emptySeed from '@/data/seed/empty.json';
import seojinSeed from '@/data/seed/seojin.json';
import { calcDistanceKm } from '@/utils/distance';
import { calcTravelHours, canEditLegMode } from '@/utils/legMode';
import { buildJourney } from '@/utils/journey/buildJourney';
import { buildAnchorMoves, cascadeDeletedPhoto, selectSortTrips } from '@/utils/photoSort';
import { selectPassportCalendar } from '@/utils/passportCalendar';
import { selectPassportStats } from '@/utils/passportStats';
import { selectPassportStamps } from '@/utils/passportStamps';
import { selectPassportRecords } from '@/utils/passportRecords';
import pinnedHome from '../../fixtures/journey/pinned-home.json';

/**
 * personaId·generatedBy·about은 설명용이라 비교에서 빼요.
 * coverFileKey도 빼요. #95에서 seed 사진에 demo: 키가 붙었는데 journey.json은 그 전 값이라서요.
 * 대표 사진 규칙은 아래 테스트에서 따로 봐요.
 */
function withoutCover(journey) {
  const { personaId: _personaId, generatedBy: _generatedBy, about: _about, ...rest } = journey;
  return {
    ...rest,
    stops: rest.stops.map((stop) => {
      const { coverFileKey: _coverFileKey, ...other } = stop;
      return other;
    }),
  };
}

/**
 * reverseCity 대신 group.json의 place로 이름을 찾아요.
 * 사진을 빼면 지점 중심이 조금 옮겨서, 좌표가 딱 같은 곳 대신 가장 가까운 지점의 이름을 써요.
 */
function makeFindPlace(groupFixture) {
  return (lat, lng) =>
    groupFixture.stops.reduce((nearest, stop) =>
      calcDistanceKm({ lat, lng }, stop) < calcDistanceKm({ lat, lng }, nearest) ? stop : nearest,
    ).place;
}

describe('buildJourney', () => {
  test.each([
    ['seojin', seojinSeed, seojinGroup, seojinJourney],
    ['edge', edgeSeed, edgeGroup, edgeJourney],
    ['empty', emptySeed, emptyGroup, emptyJourney],
  ])(
    '%s의 seed 사진과 보정으로 만들면 journey.json과 같아요',
    async (_, seed, groupFixture, fixture) => {
      // given
      const findPlace = makeFindPlace(groupFixture);

      // when
      const journey = await buildJourney(seed.photos, seed.corrections, findPlace);

      // then
      expect(withoutCover(journey)).toEqual(withoutCover(fixture));
    },
  );

  test('대표 사진은 이미지가 있는 첫 사진이에요', async () => {
    // given: 첫 사진은 이미지가 없고 둘째 사진부터 있어요
    const photos = [
      {
        id: 'p_1',
        takenAt: '2024-01-01T10:00:00',
        offset: '+09:00',
        lat: 37.5,
        lng: 127,
        fileKey: null,
      },
      {
        id: 'p_2',
        takenAt: '2024-01-01T11:00:00',
        offset: '+09:00',
        lat: 37.5,
        lng: 127,
        fileKey: 'public:/a.webp',
      },
      {
        id: 'p_3',
        takenAt: '2024-01-01T12:00:00',
        offset: '+09:00',
        lat: 37.5,
        lng: 127,
        fileKey: 'public:/b.webp',
      },
    ];
    const findPlace = () => ({ city: '서울', country: '한국', cc: 'KR' });

    // when
    const journey = await buildJourney(photos, [], findPlace);

    // then: 지역이 하나뿐이라 집이 없어서, 이 지점이 여행 지점으로 남아요
    expect(journey.stops[0].coverFileKey).toBe('public:/a.webp');
  });

  test('경유로 고친 지점은 선에서 빠지고 사진은 남아요', async () => {
    // given
    const transitPhotoId = edgeSeed.corrections.find((c) => c.type === 'transit').photoIds[0];

    // when
    const journey = await buildJourney(
      edgeSeed.photos,
      edgeSeed.corrections,
      makeFindPlace(edgeGroup),
    );

    // then
    const transitStop = journey.stops.find((stop) => stop.photoIds.includes(transitPhotoId));
    expect(transitStop.transit).toBe(true);
    expect(
      journey.legs.some((leg) => leg.from === transitStop.id || leg.to === transitStop.id),
    ).toBe(false);
  });

  test('뺀 사진은 지점에 없고 excluded에 들어가요', async () => {
    // given
    const excludedId = edgeSeed.corrections.find((c) => c.type === 'exclude').photoId;

    // when
    const journey = await buildJourney(
      edgeSeed.photos,
      edgeSeed.corrections,
      makeFindPlace(edgeGroup),
    );

    // then
    expect(journey.excluded).toEqual([excludedId]);
    expect(journey.stops.some((stop) => stop.photoIds.includes(excludedId))).toBe(false);
  });

  test('같은 구간을 두 번 고치면 마지막 이동 수단을 써요', async () => {
    // given
    const modeCorrection = seojinSeed.corrections.find((c) => c.type === 'mode');
    const corrections = [
      ...seojinSeed.corrections,
      { ...modeCorrection, id: 'c_later', mode: 'train' },
    ];

    // when
    const journey = await buildJourney(seojinSeed.photos, corrections, makeFindPlace(seojinGroup));

    // then
    const userLegs = journey.legs.filter((leg) => leg.modeSource === 'user');
    expect(userLegs).toHaveLength(1);
    expect(userLegs[0].mode).toBe('train');
  });

  test('날짜변경선을 넘는 구간을 표시해요', async () => {
    // when
    const journey = await buildJourney(
      seojinSeed.photos,
      seojinSeed.corrections,
      makeFindPlace(seojinGroup),
    );

    // then
    const crossing = journey.legs.filter((leg) => leg.crossesAntimeridian);
    expect(crossing.length).toBeGreaterThan(0);
    crossing.forEach((leg) =>
      expect(Math.abs(leg.toLatLng[1] - leg.fromLatLng[1])).toBeGreaterThan(180),
    );
  });
});

/** 작은 데이터로 규칙 하나씩 보는 테스트에서 쓰는 도시예요. */
const CITIES = {
  seoul: { lat: 37.5, lng: 127, offset: '+09:00', city: '서울', country: '한국', cc: 'KR' },
  bangkok: { lat: 13.75, lng: 100.5, offset: '+07:00', city: '방콕', country: '태국', cc: 'TH' },
  danang: { lat: 16.05, lng: 108.2, offset: '+07:00', city: '다낭', country: '베트남', cc: 'VN' },
  tokyo: { lat: 35.68, lng: 139.69, offset: '+09:00', city: '도쿄', country: '일본', cc: 'JP' },
  fukuoka: {
    lat: 33.59,
    lng: 130.4,
    offset: '+09:00',
    city: '후쿠오카',
    country: '일본',
    cc: 'JP',
  },
  chiangmai: {
    lat: 18.79,
    lng: 98.98,
    offset: '+07:00',
    city: '치앙마이',
    country: '태국',
    cc: 'TH',
  },
};

/** 그 도시에서 찍은 사진 한 장을 만들어요. */
function makePhoto(id, cityKey, takenAt) {
  const { lat, lng, offset } = CITIES[cityKey];
  return { id, takenAt, offset, lat, lng, fileKey: null };
}

/** 좌표에서 가장 가까운 도시 이름을 돌려줘요. reverseCity 대신 써요. */
function findCity(lat, lng) {
  const nearest = Object.values(CITIES).reduce((best, city) =>
    calcDistanceKm({ lat, lng }, city) < calcDistanceKm({ lat, lng }, best) ? city : best,
  );
  const { city, country, cc } = nearest;
  return { city, country, cc };
}

// 서울(집)에서 사진을 많이 찍고, 방콕에 한 번 다녀와요. 사진이 가장 많은 서울이 집이에요.
const BANGKOK_TRIP = [
  makePhoto('p_s1', 'seoul', '2024-07-01T09:00:00'),
  makePhoto('p_s2', 'seoul', '2024-07-05T09:00:00'),
  makePhoto('p_b1', 'bangkok', '2024-07-11T20:10:00'),
  makePhoto('p_b2', 'bangkok', '2024-07-13T10:00:00'),
  makePhoto('p_s3', 'seoul', '2024-07-20T09:00:00'),
  makePhoto('p_s4', 'seoul', '2024-07-21T09:00:00'),
];

describe('buildJourney 규칙', () => {
  test('집에서 나가고 들어오는 시각은 거리로 추정하고, 지점 쪽 시각은 사진 그대로예요', async () => {
    // when
    const journey = await buildJourney(BANGKOK_TRIP, [], findCity);

    // then
    const [outbound, back] = journey.legs;
    expect(outbound).toMatchObject({ kind: 'outbound', from: 'home', timing: 'estimated' });
    expect(back).toMatchObject({ kind: 'return', to: 'home', timing: 'estimated' });
    // 방콕 도착과 출발은 사진 시각이에요.
    expect(outbound.arriveAt).toBe('2024-07-11T20:10:00+07:00');
    expect(back.departAt).toBe('2024-07-13T10:00:00+07:00');
    // 추정한 집 쪽 시각은 집 사진의 시간대로 적어요. 집 사진(7/5) 시각을 쓰면 6일이 넘게 걸린 걸로 나와요.
    expect(outbound.departAt.endsWith('+09:00')).toBe(true);
    expect(back.arriveAt.endsWith('+09:00')).toBe(true);
    const outboundHours = (Date.parse(outbound.arriveAt) - Date.parse(outbound.departAt)) / 3600000;
    expect(outboundHours).toBeCloseTo(outbound.hours, 0);
    expect(outbound.hours).toBeLessThan(10);
  });

  test('이름은 집이 아닌 지점과 집 좌표로만 찾아요', async () => {
    // given: 앱의 reverseCity처럼 Promise를 돌려줘요
    const findPlace = vi.fn(async (lat, lng) => findCity(lat, lng));

    // when
    const journey = await buildJourney(BANGKOK_TRIP, [], findPlace);

    // then: 방콕 지점 하나 + 집 하나. 서울 지점들(집)은 지점 목록에 안 나가서 찾지 않아요.
    expect(findPlace).toHaveBeenCalledTimes(2);
    expect(journey.stops.map((stop) => stop.city)).toEqual(['방콕']);
    expect(journey.home.city).toBe('서울');
  });

  test('집 좌표를 찾을 때만 { isHome: true }를 넘겨요', async () => {
    // given
    const findPlace = vi.fn(async (lat, lng) => findCity(lat, lng));

    // when
    const journey = await buildJourney(BANGKOK_TRIP, [], findPlace);

    // then: 방콕 지점은 옵션 없이, 집은 집 좌표와 { isHome: true }로 찾아요
    const [stopCall, homeCall] = findPlace.mock.calls;
    expect(stopCall).toHaveLength(2);
    expect(homeCall).toEqual([journey.home.lat, journey.home.lng, { isHome: true }]);
  });

  test('집 지점이 연달아 있으면 집 하나로 보고 집 → 집 구간을 만들지 않아요', async () => {
    // given: 서울 사진 사이가 21일 넘게 비어서 서울 지점이 둘로 나뉘어요
    const photos = [
      makePhoto('p_s1', 'seoul', '2024-01-01T09:00:00'),
      makePhoto('p_s2', 'seoul', '2024-03-01T09:00:00'),
      makePhoto('p_s3', 'seoul', '2024-03-02T09:00:00'),
      makePhoto('p_b1', 'bangkok', '2024-03-10T09:00:00'),
      makePhoto('p_s4', 'seoul', '2024-03-20T09:00:00'),
    ];

    // when
    const journey = await buildJourney(photos, [], findCity);

    // then
    expect(journey.legs.map((leg) => leg.kind)).toEqual(['outbound', 'return']);
  });

  test('집에 안 들르고 다음 여행으로 가는 구간은 어느 여행에도 속하지 않아요', async () => {
    // given: 방콕과 다낭 사이가 14일 넘게 비어서 여행이 둘로 끊기는데, 그사이 집 사진이 없어요
    const photos = [
      makePhoto('p_s1', 'seoul', '2024-06-01T09:00:00'),
      makePhoto('p_s2', 'seoul', '2024-06-02T09:00:00'),
      makePhoto('p_s3', 'seoul', '2024-06-03T09:00:00'),
      makePhoto('p_b1', 'bangkok', '2024-07-11T09:00:00'),
      makePhoto('p_d1', 'danang', '2024-08-01T09:00:00'),
      makePhoto('p_s4', 'seoul', '2024-08-10T09:00:00'),
    ];

    // when
    const journey = await buildJourney(photos, [], findCity);

    // then
    const [bangkokTrip, danangTrip] = journey.trips;
    expect(journey.legs.map((leg) => [leg.kind, leg.tripId])).toEqual([
      ['outbound', bangkokTrip.id],
      ['gap', null],
      ['return', danangTrip.id],
    ]);
    expect(bangkokTrip.legIds).toEqual(['leg_1']);
    expect(danangTrip.legIds).toEqual(['leg_3']);
  });

  test('같은 도시·연도의 챕터가 또 나오면 주소에 -2를 붙여요', async () => {
    // given: 2024년에 도쿄에 14일 넘게 두 번 머물러요
    const photos = [
      makePhoto('p_s1', 'seoul', '2023-12-20T09:00:00'),
      makePhoto('p_s2', 'seoul', '2023-12-21T09:00:00'),
      makePhoto('p_t1', 'tokyo', '2024-01-01T09:00:00'),
      makePhoto('p_t2', 'tokyo', '2024-01-20T09:00:00'),
      makePhoto('p_s3', 'seoul', '2024-02-01T09:00:00'),
      makePhoto('p_s4', 'seoul', '2024-02-02T09:00:00'),
      makePhoto('p_t3', 'tokyo', '2024-03-01T09:00:00'),
      makePhoto('p_t4', 'tokyo', '2024-03-20T09:00:00'),
      makePhoto('p_s5', 'seoul', '2024-04-01T09:00:00'),
    ];

    // when
    const journey = await buildJourney(photos, [], findCity);

    // then
    expect(journey.stops.map((stop) => stop.slug)).toEqual(['도쿄-2024', '도쿄-2024-2']);
  });

  test('도시 이름에 주소를 깨는 글자가 있으면 챕터 주소에서 -로 바꿔요', async () => {
    // given: 도쿄에 14일 넘게 머무는데, 이름을 찾았더니 'A/B'처럼 /가 들어 있어요
    const photos = [
      makePhoto('p_s1', 'seoul', '2023-12-20T09:00:00'),
      makePhoto('p_s2', 'seoul', '2023-12-21T09:00:00'),
      makePhoto('p_s3', 'seoul', '2023-12-22T09:00:00'),
      makePhoto('p_t1', 'tokyo', '2024-01-01T09:00:00'),
      makePhoto('p_t2', 'tokyo', '2024-01-20T09:00:00'),
      makePhoto('p_s4', 'seoul', '2024-02-01T09:00:00'),
    ];
    const findPlace = (lat, lng) => {
      const place = findCity(lat, lng);
      return place.city === '도쿄' ? { ...place, city: 'A/B' } : place;
    };

    // when
    const journey = await buildJourney(photos, [], findPlace);

    // then: /chapter/A/B-2024가 되면 chapter/:slug 라우트와 안 맞아요
    expect(journey.stops[0].slug).toBe('A-B-2024');
  });

  test('이름을 여러 번 바꾸면 마지막 이름을 써요', async () => {
    // given
    const corrections = [
      { id: 'c_1', type: 'rename', anchorPhotoId: 'p_b2', name: '첫 이름' },
      { id: 'c_2', type: 'rename', anchorPhotoId: 'p_b1', name: '바꾼 이름' },
    ];

    // when
    const journey = await buildJourney(BANGKOK_TRIP, corrections, findCity);

    // then
    expect(journey.trips[0]).toMatchObject({ name: '바꾼 이름', nameSource: 'user' });
  });

  test('경유 지점은 여행 이름에서 빠져요', async () => {
    // given: 방콕 → 다낭 여행에서 방콕을 경유로 고쳐요
    const photos = [
      ...BANGKOK_TRIP.slice(0, 4),
      makePhoto('p_d1', 'danang', '2024-07-15T09:00:00'),
      ...BANGKOK_TRIP.slice(4),
    ];
    const corrections = [{ id: 'c_1', type: 'transit', photoIds: ['p_b1'] }];

    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then
    expect(journey.trips[0].name).toBe('다낭');
    expect(journey.legs.map((leg) => [leg.from, leg.to])).toEqual([
      ['home', 'p_d1'],
      ['p_d1', 'home'],
    ]);
  });

  test('나누기 보정의 사진부터 새 여행이고, 사이 구간은 gap이며 이름은 기준 사진이 든 앞 여행에 남아요', async () => {
    // given: 방콕 여행을 p_b2 앞에서 나누고, 이름은 첫 사진(p_b1)에 걸어 둠
    const corrections = [
      { id: 'c_1', type: 'rename', anchorPhotoId: 'p_b1', name: '내 방콕' },
      { id: 'c_2', type: 'split', beforePhotoId: 'p_b2' },
    ];

    // when
    const journey = await buildJourney(BANGKOK_TRIP, corrections, findCity);

    // then
    expect(journey.trips.map((trip) => [trip.id, trip.name, trip.nameSource])).toEqual([
      ['p_b1', '내 방콕', 'user'],
      ['p_b2', '방콕', 'auto'],
    ]);
    expect(journey.legs.map((leg) => leg.kind)).toEqual(['outbound', 'gap', 'return']);
  });

  test('나눈 자리의 사진을 빼도 여행은 나뉜 채예요', async () => {
    // given: 방콕 p_b1 · p_b2 · p_b3 중 p_b2 앞에서 나눈 뒤 p_b2를 뺌
    const photos = [
      ...BANGKOK_TRIP.slice(0, 4),
      makePhoto('p_b3', 'bangkok', '2024-07-14T10:00:00'),
      ...BANGKOK_TRIP.slice(4),
    ];
    const corrections = [
      { id: 'c_1', type: 'split', beforePhotoId: 'p_b2' },
      { id: 'c_2', type: 'exclude', photoId: 'p_b2' },
    ];

    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then
    expect(journey.trips.map((trip) => trip.stopIds)).toEqual([['p_b1'], ['p_b3']]);
  });

  test('사진이 지워진 exclude(photoId가 null)는 excluded에 넣지 않아요', async () => {
    // given
    const corrections = [
      { id: 'c_1', type: 'exclude', photoId: 'p_b2' },
      { id: 'c_2', type: 'exclude', photoId: null },
    ];

    // when
    const journey = await buildJourney(BANGKOK_TRIP, corrections, findCity);

    // then
    expect(journey.excluded).toEqual(['p_b2']);
  });

  describe('여행 합치기 보정', () => {
    const photos = [...BANGKOK_TRIP, makePhoto('p_d1', 'danang', '2024-08-01T09:00:00')];
    const merge = { id: 'm', type: 'merge', photoIds: ['p_b2', 'p_d1'] };

    test('집에 돌아왔다 다시 떠난 구간을 합친 여행에 남겨요', async () => {
      // when
      const journey = await buildJourney(photos, [merge], findCity);
      // then
      expect(journey.trips.map((trip) => trip.stopIds)).toEqual([['p_b1', 'p_d1']]);
      expect(journey.legs.map(({ kind, tripId }) => [kind, tripId])).toEqual([
        ['outbound', 'p_b1'],
        ['return', 'p_b1'],
        ['outbound', 'p_b1'],
      ]);
    });

    test('양쪽 여행의 마지막 이름과 출발 사진에 걸린 이동 수단을 유지해요', async () => {
      // given
      const corrections = [
        { id: 'r1', type: 'rename', anchorPhotoId: 'p_b1', name: '첫 여행' },
        { id: 'mode', type: 'mode', fromPhotoId: 'p_b1', mode: 'train' },
        { id: 'r2', type: 'rename', anchorPhotoId: 'p_d1', name: '두 번째 여행' },
        merge,
      ];
      const before = structuredClone({ photos, corrections });
      // when
      const journey = await buildJourney(photos, corrections, findCity);
      // then
      expect(journey.trips.map((t) => t.name)).toEqual(['두 번째 여행']);
      expect(journey.legs.find((leg) => leg.from === 'p_b1')).toMatchObject({
        mode: 'train',
        tripId: 'p_b1',
      });
      expect({ photos, corrections }).toEqual(before);
    });

    test('기준 사진을 제외해도 합치기가 유지되고, 보정을 지우면 두 여행으로 돌아가요', async () => {
      // given
      const exclude = { id: 'x', type: 'exclude', photoId: 'p_b2' };
      // when
      const merged = await buildJourney(photos, [merge, exclude], findCity);
      const undone = await buildJourney(photos, [exclude], findCity);
      // then
      expect(merged.trips.map((t) => t.stopIds)).toEqual([['p_b1', 'p_d1']]);
      expect(undone.trips.map((t) => t.stopIds)).toEqual([['p_b1'], ['p_d1']]);
    });
  });

  test('기간 필터 기준일은 오늘이 아니라 마지막 여행이 끝난 날이에요', async () => {
    // when
    const journey = await buildJourney(BANGKOK_TRIP, [], findCity);

    // then
    expect(journey.periods).toEqual({
      anchor: '2024-07-13',
      '1y': { from: '2023-07-13', to: '2024-07-13' },
      '2y': { from: '2022-07-13', to: '2024-07-13' },
      all: { from: '2024-07-11', to: '2024-07-13' },
    });
  });
});

describe('buildJourney 집 직접 지정(#262)', () => {
  // BANGKOK_TRIP은 서울 사진이 가장 많아 서울이 집이에요.
  const pin = (id, photoIds) => ({ id, type: 'home', photoIds });

  test('home 보정으로 집이 바뀌고 source가 user예요', async () => {
    // when
    const journey = await buildJourney(BANGKOK_TRIP, [pin('h', ['p_b1'])], findCity);

    // then
    expect(journey.home).toMatchObject({ city: '방콕', cc: 'TH', source: 'user' });
    expect(journey.stops.map((stop) => stop.city)).toEqual(['서울', '서울']);
  });

  test('집을 지정하지 않으면 home에 source 칸이 없어요', async () => {
    // when
    const journey = await buildJourney(BANGKOK_TRIP, [], findCity);

    // then
    expect(journey.home.city).toBe('서울');
    expect('source' in journey.home).toBe(false);
  });

  test('지정한 사진을 exclude해도 집과 source가 유지돼요', async () => {
    // given: 집 사진 하나를 07에서 뺐어요
    const corrections = [pin('h', ['p_b1']), { id: 'x', type: 'exclude', photoId: 'p_b1' }];

    // when
    const journey = await buildJourney(BANGKOK_TRIP, corrections, findCity);

    // then
    expect(journey.home).toMatchObject({ city: '방콕', source: 'user' });
  });

  test('집 사진을 빼서 근처에 지점이 없고 지역이 하나뿐이어도 지정한 좌표가 집이에요', async () => {
    // given
    const photos = [
      makePhoto('p_s1', 'seoul', '2024-07-01T09:00:00'),
      makePhoto('p_b1', 'bangkok', '2024-07-11T20:10:00'),
      makePhoto('p_b2', 'bangkok', '2024-07-13T10:00:00'),
    ];
    const corrections = [pin('h', ['p_s1']), { id: 'x', type: 'exclude', photoId: 'p_s1' }];

    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then
    expect(journey.home).toMatchObject({ lat: 37.5, lng: 127, city: '서울', source: 'user' });
    expect(journey.stops.map((stop) => stop.city)).toEqual(['방콕']);
  });

  test('photoIds가 빈 배열이면(영구 삭제) 자동 판단과 완전히 같은 결과예요', async () => {
    // when
    const auto = await buildJourney(BANGKOK_TRIP, [], findCity);
    const journey = await buildJourney(BANGKOK_TRIP, [pin('h', [])], findCity);

    // then
    expect(journey).toEqual(auto);
  });

  test('여러 번 지정하면 마지막이 이겨요', async () => {
    // given
    const corrections = [pin('h1', ['p_b1']), pin('h2', ['p_s1'])];

    // when
    const journey = await buildJourney(BANGKOK_TRIP, corrections, findCity);

    // then
    expect(journey.home).toMatchObject({ city: '서울', source: 'user' });
  });

  test('마지막 home 보정의 photoIds가 비면 앞선 지정으로 돌아가지 않고 자동 판단이에요', async () => {
    // given
    const corrections = [pin('h1', ['p_b1']), pin('h2', [])];

    // when
    const auto = await buildJourney(BANGKOK_TRIP, [], findCity);
    const journey = await buildJourney(BANGKOK_TRIP, corrections, findCity);

    // then
    expect(journey).toEqual(auto);
  });

  test('위치 없는 사진을 지정하면 자동 판단이에요', async () => {
    // given
    const photos = [
      ...BANGKOK_TRIP,
      { id: 'p_none', takenAt: '2024-07-02T09:00:00', lat: null, lng: null },
    ];

    // when
    const auto = await buildJourney(photos, [], findCity);
    const journey = await buildJourney(photos, [pin('h', ['p_none'])], findCity);

    // then
    expect(journey).toEqual(auto);
  });
});

describe('buildJourney 집을 지정한 계정의 집 끼우기(#269)', () => {
  // pinned-home.json: 도쿄 → (집 없음) → 방콕, 방콕 → 다낭은 시간이 부족한 경계(split으로 끊음),
  // 다낭 → 서울 집 사진 → 후쿠오카. 서울이 사진 수 1등이라 집 보정을 빼면 서울이 자동으로 집이에요.
  const { photos, corrections } = pinnedHome;
  const withoutHome = corrections.filter((correction) => correction.type !== 'home');
  const summarize = (legs) => legs.map((leg) => [leg.kind, leg.from, leg.to]);
  const toMs = (at) => Date.parse(at);

  test('자동으로 잡힌 집이면 여행 사이에 집을 끼우지 않고 직행(gap)을 유지해요', async () => {
    // when
    const journey = await buildJourney(photos, withoutHome, findCity);

    // then
    expect(journey.home).toMatchObject({ city: '서울' });
    expect('source' in journey.home).toBe(false);
    expect(summarize(journey.legs)).toEqual([
      ['gap', 'p_t1', 'p_b1'],
      ['gap', 'p_b1', 'p_d1'],
      ['return', 'p_d1', 'home'],
      ['outbound', 'home', 'p_f1'],
    ]);
  });

  test('직접 지정하면 맨 앞과 여행 경계에 집을 끼우고 시간이 부족한 경계는 gap으로 남겨요', async () => {
    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then
    expect(journey.home).toMatchObject({ city: '서울', source: 'user' });
    expect(summarize(journey.legs)).toEqual([
      ['outbound', 'home', 'p_t1'], // 맨 앞(계정의 첫 사진이 여행지)
      ['return', 'p_t1', 'home'], // 집 사진 없이 끊긴 경계, 시간 충분
      ['outbound', 'home', 'p_b1'],
      ['gap', 'p_b1', 'p_d1'], // 시간이 부족한 경계
      ['return', 'p_d1', 'home'], // 실제 집 지점
      ['outbound', 'home', 'p_f1'], // 마지막 지점이 여행지라 뒤에 집이 없어요
    ]);
    expect(journey.legs.map((leg) => leg.id)).toEqual([
      'leg_1',
      'leg_2',
      'leg_3',
      'leg_4',
      'leg_5',
      'leg_6',
    ]);
    // 기존 규칙 그대로예요. 집 -> 지점은 그 지점의 여행, 지점 -> 집도 그 지점의 여행, gap은 여행이 없어요.
    expect(journey.legs.map((leg) => leg.tripId)).toEqual([
      'p_t1',
      'p_t1',
      'p_b1',
      null,
      'p_d1',
      'p_f1',
    ]);
    expect(journey.trips.map((trip) => trip.stopIds)).toEqual([
      ['p_t1'],
      ['p_b1'],
      ['p_d1'],
      ['p_f1'],
    ]);
  });

  test('지정 사진을 exclude해도 집과 끼우기가 유지돼요', async () => {
    // given
    const excluded = [...corrections, { id: 'x', type: 'exclude', photoId: 'p_s1' }];

    // when
    const pinned = await buildJourney(photos, corrections, findCity);
    const journey = await buildJourney(photos, excluded, findCity);

    // then
    expect(journey.home).toEqual(pinned.home);
    expect(journey.legs).toEqual(pinned.legs);
  });

  test('photoIds가 빈 배열이면(영구 삭제) 자동 판단과 완전히 같은 결과예요', async () => {
    // given
    const deleted = [...withoutHome, { id: 'c_home', type: 'home', photoIds: [] }];

    // when
    const auto = await buildJourney(photos, withoutHome, findCity);
    const journey = await buildJourney(photos, deleted, findCity);

    // then
    expect(journey).toEqual(auto);
  });

  test('끼운 집에서 나가는 구간에는 fromPhotoId가 없고 이동 수단을 고칠 수 없어요', async () => {
    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then: 끼운 집(leg_1, leg_3)은 없고, 실제 집 사진이 있는 출발(leg_6)은 있어요
    const [first, , second, , , real] = journey.legs;
    expect('fromPhotoId' in first).toBe(false);
    expect('fromPhotoId' in second).toBe(false);
    expect(canEditLegMode(first)).toBe(false);
    expect(canEditLegMode(second)).toBe(false);
    expect(real.fromPhotoId).toBe('p_s3');
    expect(canEditLegMode(real)).toBe(true);
  });

  test('지정한 사진 ID로 mode 보정을 걸어도 끼운 집의 구간은 바뀌지 않아요', async () => {
    // given: 지정한 사진을 07에서 빼서 실제 집 지점에도 들어 있지 않아요
    const excluded = [...corrections, { id: 'x', type: 'exclude', photoId: 'p_s1' }];
    const modeFix = { id: 'm', type: 'mode', fromPhotoId: 'p_s1', mode: 'car' };

    // when
    const before = await buildJourney(photos, excluded, findCity);
    const journey = await buildJourney(photos, [...excluded, modeFix], findCity);

    // then
    expect(journey.legs).toEqual(before.legs);
    expect(journey.legs.every((leg) => leg.modeSource === 'auto')).toBe(true);
  });

  test('맨 뒤에는 집을 끼우지 않고 마지막 지점이 여행지면 거기서 끝나요', async () => {
    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then
    expect(journey.legs.at(-1).to).toBe('p_f1');
    expect(journey.legs.some((leg) => leg.from === 'p_f1')).toBe(false);
  });

  test('실제 집 사진이 있는 경계는 그 지점을 쓰고 집을 더 끼우지 않아요', async () => {
    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then: 다낭 -> 집 -> 후쿠오카는 구간 둘뿐이에요
    const around = journey.legs.filter((leg) => leg.from === 'p_d1' || leg.to === 'p_f1');
    expect(around.map((leg) => leg.kind)).toEqual(['return', 'outbound']);
    expect(around[1].fromPhotoId).toBe('p_s3');
  });

  describe('시간이 부족한 경계', () => {
    // 지정한 집(서울)은 사진을 빼서 지점이 없고, 방콕 두 지점을 split으로 끊은 경계예요.
    const BASE = '2024-05-01T10:00:00';
    const makeAccount = (gapMs, city = 'bangkok') => {
      const second = new Date(toMs(`${BASE}Z`) + gapMs).toISOString().slice(0, 19);
      return {
        photos: [
          makePhoto('p_home', 'seoul', '2024-04-01T09:00:00'),
          makePhoto('p_a', city, BASE),
          makePhoto('p_b', city, second),
        ],
        corrections: [
          { id: 'h', type: 'home', photoIds: ['p_home'] },
          { id: 'x', type: 'exclude', photoId: 'p_home' },
          { id: 's', type: 'split', beforePhotoId: 'p_b' },
        ],
      };
    };
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    test('집을 거치면 도착이 출발보다 늦는 경계는 gap으로 남고, 충분하면 끼워요', async () => {
      // given: 방콕 <-> 서울은 한쪽이 5시간이 넘어서 두 시간 간격으로는 모자라요
      const short = makeAccount(2 * 60 * 60 * 1000);
      const long = makeAccount(10 * MS_PER_DAY);

      // when
      const shortJourney = await buildJourney(short.photos, short.corrections, findCity);
      const longJourney = await buildJourney(long.photos, long.corrections, findCity);

      // then
      expect(summarize(shortJourney.legs)).toEqual([
        ['outbound', 'home', 'p_a'],
        ['gap', 'p_a', 'p_b'],
      ]);
      expect(summarize(longJourney.legs)).toEqual([
        ['outbound', 'home', 'p_a'],
        ['return', 'p_a', 'home'],
        ['outbound', 'home', 'p_b'],
      ]);
    });

    test('집 도착과 집 출발이 딱 같은 시각이면 집을 끼우고, 1초라도 늦으면 gap이에요', async () => {
      // given: 방콕 <-> 서울을 비행으로 추정한 시간(초 단위로 맞춰요)의 두 배만큼 벌려요
      const km = calcDistanceKm(CITIES.seoul, CITIES.bangkok);
      const travelSec = Math.round((calcTravelHours(km, 'flight') * 3600 * 1000) / 1000);
      const tie = makeAccount(2 * travelSec * 1000);
      const late = makeAccount(2 * travelSec * 1000 - 2000);

      // when
      const tieJourney = await buildJourney(tie.photos, tie.corrections, findCity);
      const lateJourney = await buildJourney(late.photos, late.corrections, findCity);

      // then
      expect(summarize(tieJourney.legs).map(([kind]) => kind)).toEqual([
        'outbound',
        'return',
        'outbound',
      ]);
      expect(summarize(lateJourney.legs).map(([kind]) => kind)).toEqual(['outbound', 'gap']);
    });

    test('반올림하면 같은 초여도 적히는 시각(초 미만 절삭)이 도착이 늦으면 gap으로 남아요', async () => {
      // given: 후쿠오카 <-> 서울 추정 시간의 소수 초가 0.5초 미만이라, 반올림하면 도착 · 출발이 같은 초가 돼요
      const km = calcDistanceKm(CITIES.seoul, CITIES.fukuoka);
      const travelMs = calcTravelHours(km, 'flight') * 3600 * 1000;
      const wholeSec = Math.floor(travelMs / 1000);
      expect(travelMs % 1000).toBeGreaterThan(0);
      expect(travelMs % 1000).toBeLessThan(500);
      const account = makeAccount(2 * wholeSec * 1000, 'fukuoka');

      // when
      const journey = await buildJourney(account.photos, account.corrections, findCity);

      // then: 집 도착은 적힌 시각으로 wholeSec초, 집 출발은 그보다 1초 이른 wholeSec - 1초 뒤라 모자라요
      expect(summarize(journey.legs).map(([kind]) => kind)).toEqual(['outbound', 'gap']);
    });

    test('집을 끼운 모든 경계에서 적힌 도착 시각이 다음 출발 시각보다 늦지 않아요', async () => {
      // given: 후쿠오카 계정의 경계를 1초씩 벌려 가며, 끼우는 경우와 gap인 경우를 모두 만나요
      const km = calcDistanceKm(CITIES.seoul, CITIES.fukuoka);
      const wholeSec = Math.floor((calcTravelHours(km, 'flight') * 3600 * 1000) / 1000);
      const gaps = [-2, -1, 0, 1, 2, 3].map((extra) => (2 * wholeSec + extra) * 1000);

      // when
      const journeys = await Promise.all(
        gaps.map((gap) => {
          const account = makeAccount(gap, 'fukuoka');
          return buildJourney(account.photos, account.corrections, findCity);
        }),
      );

      // then
      const inserted = journeys.map((journey) =>
        journey.legs.flatMap((leg, i) =>
          leg.kind === 'return' && journey.legs[i + 1]?.kind === 'outbound'
            ? [[leg.arriveAt, journey.legs[i + 1].departAt]]
            : [],
        ),
      );
      expect(inserted.flat().length).toBeGreaterThan(0);
      expect(inserted.some((pairs) => pairs.length === 0)).toBe(true);
      for (const [arriveAt, departAt] of inserted.flat()) {
        expect(toMs(arriveAt)).toBeLessThanOrEqual(toMs(departAt));
      }
    });

    test('이동 수단 보정으로 고친 mode의 이동 시간으로 판단해요', async () => {
      // given: 이틀 간격은 비행(5시간대 둘)이면 충분하지만, 앞 점에서 돌아오는 쪽을 차(70km/h)로 고치면 모자라요
      const long = makeAccount(2 * MS_PER_DAY);
      const modeFix = { id: 'm', type: 'mode', fromPhotoId: 'p_a', mode: 'car' };

      // when
      const journey = await buildJourney(long.photos, [...long.corrections, modeFix], findCity);

      // then
      expect(summarize(journey.legs).map(([kind]) => kind)).toEqual(['outbound', 'gap']);
      expect(
        summarize((await buildJourney(long.photos, long.corrections, findCity)).legs),
      ).toHaveLength(3);
    });
  });

  describe('끼운 집 쪽 추정 시각의 시간대', () => {
    const withOffset = (photoId, offset) =>
      photos.map((photo) => (photo.id === photoId ? { ...photo, offset } : photo));

    test('지정한 사진의 시간대로 적어요', async () => {
      // given: 지정한 사진(p_s2)만 +08:00이에요
      const shifted = withOffset('p_s2', '+08:00');
      const pinned = [{ id: 'c_home', type: 'home', photoIds: ['p_s2'] }, corrections[1]];

      // when
      const journey = await buildJourney(shifted, pinned, findCity);

      // then: 끼운 집 쪽 시각은 +08:00, 방콕 · 도쿄 쪽은 사진 그대로예요
      const [out1, back, out2] = journey.legs;
      expect(out1.departAt.endsWith('+08:00')).toBe(true);
      expect(out1.arriveAt.endsWith('+09:00')).toBe(true);
      expect(back.arriveAt.endsWith('+08:00')).toBe(true);
      expect(out2.departAt.endsWith('+08:00')).toBe(true);
    });

    test('지정한 사진을 07에서 빼도 그 사진의 시간대를 써요', async () => {
      // given
      const shifted = withOffset('p_s1', '+08:00');
      const excluded = [...corrections, { id: 'x', type: 'exclude', photoId: 'p_s1' }];

      // when
      const journey = await buildJourney(shifted, excluded, findCity);

      // then
      const [out1, back, out2] = journey.legs;
      expect(out1.departAt.endsWith('+08:00')).toBe(true);
      expect(back.arriveAt.endsWith('+08:00')).toBe(true);
      expect(out2.departAt.endsWith('+08:00')).toBe(true);
    });

    test('지정한 사진에 시간대가 없으면 +09:00으로 적어요', async () => {
      // given
      const noOffset = withOffset('p_s1', undefined);
      const excluded = [...corrections, { id: 'x', type: 'exclude', photoId: 'p_s1' }];

      // when
      const journey = await buildJourney(noOffset, excluded, findCity);

      // then
      expect(journey.legs[0].departAt.endsWith('+09:00')).toBe(true);
    });
  });

  test('지점 하나와 뺀 집 사진 한 장뿐인 계정은 집 -> 지점 outbound 구간 하나가 생겨요', async () => {
    // given
    const account = [
      makePhoto('p_s1', 'seoul', '2024-07-01T09:00:00'),
      makePhoto('p_b1', 'bangkok', '2024-07-11T20:10:00'),
      makePhoto('p_b2', 'bangkok', '2024-07-13T10:00:00'),
    ];
    const pins = [
      { id: 'h', type: 'home', photoIds: ['p_s1'] },
      { id: 'x', type: 'exclude', photoId: 'p_s1' },
    ];

    // when
    const journey = await buildJourney(account, pins, findCity);

    // then
    expect(summarize(journey.legs)).toEqual([['outbound', 'home', 'p_b1']]);
    expect(journey.legs[0]).toMatchObject({ tripId: 'p_b1', timing: 'estimated' });
    expect('fromPhotoId' in journey.legs[0]).toBe(false);
  });
});

describe('합치기 뒤에 바뀐 여행 사진', () => {
  const photo = (id, city, day) => makePhoto(id, city, `2025-03-${day}T12:00:00`);
  const homes = ['01', '02', '08', '09', '19', '20'].map((day) =>
    photo('home' + day, 'seoul', day),
  );
  const a = photo('a', 'tokyo', '03');
  const b = photo('b', 'bangkok', '12');
  const c = photo('c', 'danang', '22');
  const merge = (left, right) => ({ id: 'merge', type: 'merge', photoIds: [left, right] });
  const exclude = (id) => ({ id: 'exclude' + id, type: 'exclude', photoId: id });
  const rows = (j, cs, photos) => selectSortTrips(j, cs, photos, new Set(j.excluded));

  test.each([
    ['b', 'a', 'c'],
    ['c', 'a', 'b'],
  ])(
    '한쪽 여행의 유일한 사진 %s를 제외하면 다른 여행에 보정이 옮겨가지 않아요',
    async (removed, first, last) => {
      // given
      const photos = [...homes, a, b, c, photo('d', 'tokyo', '30'), photo('h4', 'seoul', '27')];
      const cs = [merge('b', 'c'), exclude(removed)];
      // when
      const j = await buildJourney(photos, cs, findCity);
      // then
      expect(j.trips.map((t) => t.stopIds)).toEqual([[first], [last], ['d']]);
      expect(
        rows(j, cs, photos).every((r) => !r.isMergingWithPrevious && !r.mergeCorrectionIds.length),
      ).toBe(true);
    },
  );

  test('두 기준 사진을 제외해도 양쪽 여행에 남은 사진으로 합치고 취소해요', async () => {
    // given
    const photos = [...homes, a, b, c, photo('b0', 'bangkok', '11'), photo('c2', 'danang', '23')];
    const cs = [merge('b', 'c'), exclude('b'), exclude('c')];
    // when
    const j = await buildJourney(photos, cs, findCity);
    // then
    expect(j.trips.map((t) => t.stopIds)).toEqual([['a'], ['b0', 'c2']]);
    expect(rows(j, cs, photos).map((r) => r.mergeCorrectionIds)).toEqual([[], ['merge']]);
  });

  test('중간 사진을 추가해 양쪽이 한 지점이 되어도 보정을 취소할 수 있어요', async () => {
    // given
    const photos = [
      ...homes,
      photo('first', 'tokyo', '04'),
      makePhoto('last', 'tokyo', '2025-05-05T12:00:00'),
    ];
    // 두 방문 사이에 집을 거치지 않게 집 사진은 출발 전으로 옮겨요.
    const original = photos.map((p) =>
      p.id.startsWith('home') ? { ...p, takenAt: p.takenAt.replace('03-', '02-') } : p,
    );
    const cs = [merge('first', 'last')];
    const added = [
      makePhoto('middle1', 'tokyo', '2025-03-23T12:00:00'),
      makePhoto('middle2', 'tokyo', '2025-04-10T12:00:00'),
      makePhoto('middle3', 'tokyo', '2025-04-25T12:00:00'),
    ];
    // when
    const before = await buildJourney(original, [], findCity);
    const all = [...original, ...added];
    const j = await buildJourney(all, cs, findCity);
    // then
    expect(before.trips).toHaveLength(2);
    expect(j.stops).toHaveLength(1);
    expect(rows(j, cs, all)[0].mergeCorrectionIds).toEqual(['merge']);
    const undone = await buildJourney(
      all,
      added.map((p) => exclude(p.id)),
      findCity,
    );
    expect(undone.trips).toHaveLength(2);
  });

  test('여권은 여행을 합친 뒤에도 외박·달력·첫 체류·방문 횟수를 유지해요', async () => {
    // given
    const photos = [
      ...homes,
      ...['03', '04', '12', '13'].map((day) => photo('th' + day, 'bangkok', day)),
    ];
    const merged = await buildJourney(photos, [merge('th04', 'th12')], findCity);
    const before = await buildJourney(photos, [], findCity);
    const legacy = structuredClone(merged);
    delete legacy.trips[0].outingStartIds;
    // when, then
    expect(merged.trips).toHaveLength(1);
    for (const j of [before, merged, legacy]) {
      expect(selectPassportStats(j).nightsAway).toBe(2);
      const calendar = selectPassportCalendar(j, '2025-03-31');
      expect(calendar.tripDays).toBe(4);
      expect(calendar.weeks.flatMap((w) => w.days).find((c) => c.date === '2025-03-08').kind).toBe(
        'home',
      );
      expect(selectPassportStamps(j)[0].days).toBe(2);
      expect(selectPassportRecords(j).mostVisited.visits).toBe(2);
    }
  });
});

describe('영구 삭제 전에 split · merge 기준 옮기기', () => {
  const excludedOf = (corrections) =>
    new Set(corrections.filter((c) => c.type === 'exclude').map((c) => c.photoId));

  /**
   * 사진을 영구 삭제한 뒤 my_data가 돌려줄 사진과 보정을 만들어요.
   * moves를 먼저 반영하고, 지운 사진을 가리키던 연결은 cascade로 빠진 모양(null · 짧아진 배열)이 돼요.
   */
  function deletePhoto(photos, corrections, photoId, moves) {
    const moved = moves.reduce(
      (current, move) =>
        current.map((correction) => {
          if (correction.id !== move.correctionId) return correction;
          if (correction.type === 'split') return { ...correction, beforePhotoId: move.toPhotoId };
          return {
            ...correction,
            photoIds: correction.photoIds.map((id) =>
              id === move.fromPhotoId ? move.toPhotoId : id,
            ),
          };
        }),
      corrections,
    );
    const cascaded = moved.map((correction) => {
      if (correction.type === 'exclude' && correction.photoId === photoId)
        return { ...correction, photoId: null };
      if (correction.type === 'split' && correction.beforePhotoId === photoId)
        return { ...correction, beforePhotoId: null };
      if (correction.type === 'merge')
        return { ...correction, photoIds: correction.photoIds.filter((id) => id !== photoId) };
      return correction;
    });
    return [photos.filter((photo) => photo.id !== photoId), cascaded];
  }

  async function tripsAfterDelete(photos, corrections, photoId, { move }) {
    const moves = move
      ? buildAnchorMoves(photoId, corrections, photos, excludedOf(corrections))
      : [];
    const [left, cs] = deletePhoto(photos, corrections, photoId, moves);
    const journey = await buildJourney(left, cs, findCity);
    return journey.trips.map((trip) => trip.stopIds);
  }

  test('나눈 자리의 사진을 지워도, 다음 사진으로 옮기면 여행이 나뉜 채예요', async () => {
    // given: 방콕 p_b1 · p_b2 · p_b3 중 p_b2 앞에서 나눈 뒤 p_b2를 뺌
    const photos = [
      ...BANGKOK_TRIP.slice(0, 4),
      makePhoto('p_b3', 'bangkok', '2024-07-14T10:00:00'),
      ...BANGKOK_TRIP.slice(4),
    ];
    const corrections = [
      { id: 'c_1', type: 'split', beforePhotoId: 'p_b2' },
      { id: 'c_2', type: 'exclude', photoId: 'p_b2' },
    ];

    // when
    const moved = await tripsAfterDelete(photos, corrections, 'p_b2', { move: true });
    const notMoved = await tripsAfterDelete(photos, corrections, 'p_b2', { move: false });

    // then
    expect(buildAnchorMoves('p_b2', corrections, photos, excludedOf(corrections))).toEqual([
      { correctionId: 'c_1', fromPhotoId: 'p_b2', toPhotoId: 'p_b3' },
    ]);
    expect(moved).toEqual([['p_b1'], ['p_b3']]);
    // 옮기지 않으면 split이 사라져 한 여행 · 한 지점(방콕)으로 붙어요.
    expect(notMoved).toEqual([['p_b1']]);
  });

  test('합친 기준 사진을 지워도, 남은 사진으로 옮기면 여행이 합쳐진 채예요', async () => {
    // given
    const photos = [
      ...BANGKOK_TRIP.slice(0, 3),
      makePhoto('p_b0', 'bangkok', '2024-07-12T10:00:00'),
      ...BANGKOK_TRIP.slice(3),
      makePhoto('p_d1', 'danang', '2024-08-01T09:00:00'),
    ];
    const corrections = [
      { id: 'm', type: 'merge', photoIds: ['p_b2', 'p_d1'] },
      { id: 'x', type: 'exclude', photoId: 'p_b2' },
    ];

    // when
    const moved = await tripsAfterDelete(photos, corrections, 'p_b2', { move: true });
    const notMoved = await tripsAfterDelete(photos, corrections, 'p_b2', { move: false });

    // then
    expect(buildAnchorMoves('p_b2', corrections, photos, excludedOf(corrections))).toEqual([
      { correctionId: 'm', fromPhotoId: 'p_b2', toPhotoId: 'p_b0' },
    ]);
    expect(moved).toEqual([['p_b1', 'p_d1']]);
    expect(notMoved).toEqual([['p_b1'], ['p_d1']]);
  });

  test('합친 뒤 여행의 기준 사진을 지워도 합쳐진 채예요', async () => {
    // given
    const photos = [
      ...BANGKOK_TRIP,
      makePhoto('p_d1', 'danang', '2024-08-01T09:00:00'),
      makePhoto('p_d2', 'danang', '2024-08-02T09:00:00'),
    ];
    const corrections = [
      { id: 'm', type: 'merge', photoIds: ['p_b2', 'p_d1'] },
      { id: 'x', type: 'exclude', photoId: 'p_d1' },
    ];

    // when
    const moved = await tripsAfterDelete(photos, corrections, 'p_d1', { move: true });

    // then
    expect(moved).toEqual([['p_b1', 'p_d2']]);
  });

  // #232: 방콕 a · p · b와 다낭 d를 합친 뒤(b → d) b와 p를 뺐어요. 지금은 p가 a와 b를 한 여행으로 이어 줘서
  // merge가 b 대신 a를 써요. p가 없어지면 a와 b가 다른 여행이 되어 대신 쓸 사진을 못 찾아요.
  const bridged = () => {
    const homes = [
      ['h1', '2024-06-25'],
      ['h2', '2024-06-26'],
      ['h3', '2024-08-01'],
      ['h4', '2024-08-02'],
      ['h5', '2024-08-28'],
      ['h6', '2024-08-29'],
    ].map(([id, day]) => makePhoto(id, 'seoul', `${day}T09:00:00`));
    return [
      ...homes.slice(0, 2),
      makePhoto('a', 'bangkok', '2024-07-01T10:00:00'),
      makePhoto('p', 'bangkok', '2024-07-12T10:00:00'),
      makePhoto('b', 'bangkok', '2024-07-24T10:00:00'),
      ...homes.slice(2, 4),
      makePhoto('d', 'danang', '2024-08-20T10:00:00'),
      ...homes.slice(4),
    ];
  };

  test('기준이 아닌 뺀 사진을 지워도, 합친 여행이 합쳐진 채예요 (#232)', async () => {
    // given
    const photos = bridged();
    const corrections = [
      { id: 'm', type: 'merge', photoIds: ['b', 'd'] },
      { id: 'xb', type: 'exclude', photoId: 'b' },
      { id: 'xp', type: 'exclude', photoId: 'p' },
    ];

    // when
    const before = await buildJourney(photos, corrections, findCity);
    const moved = await tripsAfterDelete(photos, corrections, 'p', { move: true });
    const notMoved = await tripsAfterDelete(photos, corrections, 'p', { move: false });

    // then
    expect(before.trips.map((trip) => trip.stopIds)).toEqual([['a', 'd']]);
    expect(buildAnchorMoves('p', corrections, photos, excludedOf(corrections))).toEqual([
      { correctionId: 'm', fromPhotoId: 'b', toPhotoId: 'a' },
    ]);
    expect(moved).toEqual([['a', 'd']]);
    expect(notMoved).toEqual([['a'], ['d']]);
  });

  test('합치기가 여러 번 겹쳐도, 기준이 아닌 뺀 사진을 지운 뒤 여행이 그대로예요', async () => {
    // given: 방콕(a · p · b)과 다낭(d)을 합치고, 그 여행과 도쿄(t)를 다시 합친 뒤 b · d · p를 뺐어요
    const photos = [
      ...bridged(),
      makePhoto('h7', 'seoul', '2024-09-05T09:00:00'),
      makePhoto('t', 'tokyo', '2024-09-20T10:00:00'),
      makePhoto('t2', 'tokyo', '2024-09-21T10:00:00'),
      makePhoto('h8', 'seoul', '2024-09-28T09:00:00'),
    ];
    const corrections = [
      { id: 'm1', type: 'merge', photoIds: ['b', 'd'] },
      { id: 'm2', type: 'merge', photoIds: ['d', 't'] },
      { id: 'xb', type: 'exclude', photoId: 'b' },
      { id: 'xd', type: 'exclude', photoId: 'd' },
      { id: 'xp', type: 'exclude', photoId: 'p' },
    ];

    // when
    const before = await buildJourney(photos, corrections, findCity);
    const moved = await tripsAfterDelete(photos, corrections, 'p', { move: true });

    // then
    expect(moved).toEqual(before.trips.map((trip) => trip.stopIds));
  });

  test('지운 뒤에도 그대로인 합치기는 옮기지 않아서, 나중에 기준 사진을 복구해도 여행이 같아요', async () => {
    // given: 합친 뒤(b → d) b와 p를 빼고, 상관없는 사진 x도 뺐어요
    const photos = [...bridged(), makePhoto('x', 'tokyo', '2024-09-15T10:00:00')];
    const corrections = [
      { id: 'm', type: 'merge', photoIds: ['b', 'd'] },
      { id: 'xb', type: 'exclude', photoId: 'b' },
      { id: 'xp', type: 'exclude', photoId: 'p' },
      { id: 'xx', type: 'exclude', photoId: 'x' },
    ];
    const moves = buildAnchorMoves('x', corrections, photos, excludedOf(corrections));
    const restoreB = (cs) => cs.filter((c) => c.id !== 'xb');

    // when: x를 지운 뒤 b만 복구해요
    const [left, cs] = deletePhoto(photos, corrections, 'x', moves);
    const restored = await buildJourney(left, restoreB(cs), findCity);
    const notDeleted = await buildJourney(photos, restoreB(corrections), findCity);

    // then
    expect(moves).toEqual([]);
    expect(restored.trips.map((trip) => trip.stopIds)).toEqual(
      notDeleted.trips.map((trip) => trip.stopIds),
    );
  });

  test('나눈 자리 뒤에 찍은 사진이 없거나 합치기가 효과가 없으면 옮기지 않아요', () => {
    // given
    const photos = [...BANGKOK_TRIP, makePhoto('p_d1', 'danang', '2024-08-01T09:00:00')];
    const corrections = [
      { id: 's', type: 'split', beforePhotoId: 'p_d1' },
      { id: 'm', type: 'merge', photoIds: ['p_b2', 'p_d1'] },
      { id: 'x', type: 'exclude', photoId: 'p_d1' },
    ];

    // when
    const moves = buildAnchorMoves('p_d1', corrections, photos, excludedOf(corrections));

    // then
    expect(moves).toEqual([]);
  });
});

describe('buildJourney 집에서 나가는 구간의 이동 수단 보정(#249)', () => {
  // 서울(집) → 후쿠오카 → 서울(집) → 도쿄 → 서울(집). 두 여행 모두 자동으로는 비행이에요.
  const TWO_TRIPS = [
    makePhoto('p_s1', 'seoul', '2024-07-01T09:00:00'),
    makePhoto('p_s2', 'seoul', '2024-07-05T09:00:00'),
    makePhoto('p_s3', 'seoul', '2024-07-06T09:00:00'),
    makePhoto('p_f1', 'fukuoka', '2024-07-11T13:00:00'),
    makePhoto('p_s4', 'seoul', '2024-07-20T09:00:00'),
    makePhoto('p_s5', 'seoul', '2024-07-21T09:00:00'),
    makePhoto('p_t1', 'tokyo', '2024-08-01T13:00:00'),
    makePhoto('p_s6', 'seoul', '2024-08-10T09:00:00'),
  ];
  const modesOf = (journey) => journey.legs.map((leg) => [leg.kind, leg.mode, leg.modeSource]);

  test('집에서 나가는 구간에만 집을 떠나기 직전 사진 ID를 실어요', async () => {
    // when
    const journey = await buildJourney(TWO_TRIPS, [], findCity);

    // then
    expect(journey.legs.map((leg) => [leg.kind, leg.fromPhotoId])).toEqual([
      ['outbound', 'p_s3'],
      ['return', undefined],
      ['outbound', 'p_s5'],
      ['return', undefined],
    ]);
    expect(Object.hasOwn(journey.legs[1], 'fromPhotoId')).toBe(false);
  });

  test('집을 떠난 사진을 가리키는 보정은 그 집에서 나가는 구간만 바꾸고, 집 쪽 시각도 그 수단으로 추정해요', async () => {
    // given: 두 번째 여행 앞의 집 사진
    const corrections = [{ id: 'c_1', type: 'mode', fromPhotoId: 'p_s5', mode: 'train' }];

    // when
    const journey = await buildJourney(TWO_TRIPS, corrections, findCity);

    // then
    expect(modesOf(journey)).toEqual([
      ['outbound', 'flight', 'auto'],
      ['return', 'flight', 'auto'],
      ['outbound', 'train', 'user'],
      ['return', 'flight', 'auto'],
    ]);
    // 도쿄 도착은 사진 시각 그대로이고, 집을 나선 시각만 기차 속도(120km/h)로 다시 추정해요.
    const [, , outbound, back] = journey.legs;
    expect(outbound.km).toBe(back.km);
    expect(outbound.hours).toBeCloseTo(outbound.km / 120, 0);
    expect(outbound.hours).toBeGreaterThan(back.hours);
    expect(outbound.arriveAt).toBe('2024-08-01T13:00:00+09:00');
  });

  test('집을 떠난 사진이 아니어도 그 집에 머문 동안의 사진이면 찾아요. 집 사진을 더 올려도 보정이 남게요', async () => {
    // given: 보정을 저장한 뒤 더 늦게 찍은 집 사진(p_s3b)을 올려서, 집을 떠난 사진이 바뀌어요
    const photos = [...TWO_TRIPS, makePhoto('p_s3b', 'seoul', '2024-07-07T09:00:00')];
    const corrections = [{ id: 'c_1', type: 'mode', fromPhotoId: 'p_s3', mode: 'train' }];

    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then
    expect(journey.legs[0]).toMatchObject({
      fromPhotoId: 'p_s3b',
      mode: 'train',
      modeSource: 'user',
    });
    expect(journey.legs[2]).toMatchObject({ mode: 'flight', modeSource: 'auto' });
  });

  test.each([
    ['화면이 보내는 뒤쪽 지점의 마지막 사진', 'p_s3'],
    ['앞쪽 지점의 사진', 'p_s1'],
  ])('집 지점이 연달아 있어 하나로 합쳐도 보정을 찾아요: %s', async (_, fromPhotoId) => {
    // given: 서울 사진 사이가 21일 넘게 비어서 서울 지점이 둘로 나뉘어요
    const photos = [
      makePhoto('p_s1', 'seoul', '2024-01-01T09:00:00'),
      makePhoto('p_s2', 'seoul', '2024-03-01T09:00:00'),
      makePhoto('p_s3', 'seoul', '2024-03-02T09:00:00'),
      makePhoto('p_f1', 'fukuoka', '2024-03-10T09:00:00'),
      makePhoto('p_s4', 'seoul', '2024-03-20T09:00:00'),
    ];
    const corrections = [{ id: 'c_1', type: 'mode', fromPhotoId, mode: 'car' }];

    // when
    const journey = await buildJourney(photos, corrections, findCity);

    // then: 실어 보내는 사진은 뒤쪽 지점의 마지막 사진이에요
    expect(journey.legs.map((leg) => [leg.kind, leg.mode, leg.fromPhotoId])).toEqual([
      ['outbound', 'car', 'p_s3'],
      ['return', 'flight', undefined],
    ]);
  });

  test('보정이 가리키는 집 사진을 빼면 자동 추정으로 돌아가요', async () => {
    // given
    const corrections = [
      { id: 'c_1', type: 'mode', fromPhotoId: 'p_s5', mode: 'train' },
      { id: 'c_2', type: 'exclude', photoId: 'p_s5' },
    ];

    // when
    const journey = await buildJourney(TWO_TRIPS, corrections, findCity);

    // then
    expect(journey.legs[2]).toMatchObject({
      fromPhotoId: 'p_s4',
      mode: 'flight',
      modeSource: 'auto',
    });
  });
});

describe('buildJourney 이동 수단 추정(#247)', () => {
  // 서울(집)에서 사진을 많이 찍고, 한 번 다녀와요.
  const tripTo = (...awayPhotos) => [
    makePhoto('p_s1', 'seoul', '2024-07-01T09:00:00'),
    makePhoto('p_s2', 'seoul', '2024-07-05T09:00:00'),
    makePhoto('p_s3', 'seoul', '2024-07-06T09:00:00'),
    ...awayPhotos,
    makePhoto('p_s4', 'seoul', '2024-07-20T09:00:00'),
    makePhoto('p_s5', 'seoul', '2024-07-21T09:00:00'),
  ];
  const modesOf = (journey) => journey.legs.map((leg) => [leg.kind, leg.mode]);

  test('계산한 규칙의 판을 적어요', async () => {
    const journey = await buildJourney(BANGKOK_TRIP, [], findCity);

    expect(journey.rulesVersion).toBe(JOURNEY_RULES_VERSION);
  });

  test('서울 ↔ 후쿠오카는 700km가 안 돼도 바다를 건너서 비행이에요. 집 쪽 시각도 비행 속도로 추정해요', async () => {
    // given
    const photos = tripTo(
      makePhoto('p_f1', 'fukuoka', '2024-07-11T13:00:00'),
      makePhoto('p_f2', 'fukuoka', '2024-07-13T11:00:00'),
    );

    // when
    const journey = await buildJourney(photos, [], findCity);

    // then
    expect(modesOf(journey)).toEqual([
      ['outbound', 'flight'],
      ['return', 'flight'],
    ]);
    expect(journey.legs.map((leg) => leg.km)).toEqual([532, 532]);
    expect(journey.legs.map((leg) => leg.hours)).toEqual([1.2, 1.2]);
  });

  test.each([
    [
      '사진 사이가 30시간이면 속도를 알 수 없어 거리로 정해요',
      '2024-07-12T16:00:00',
      '+07:00',
      'train',
    ],
    [
      '사진 사이가 2시간이면 150km/h를 넘어서 비행이에요',
      '2024-07-11T12:00:00',
      '+07:00',
      'flight',
    ],
    [
      '시간대가 없는 사진은 간격을 믿을 수 없어서 속도를 재지 않아요',
      '2024-07-11T12:00:00',
      null,
      'train',
    ],
  ])('방콕 → 치앙마이(583km): %s', async (_, arriveAt, arriveOffset, mode) => {
    // given
    const photos = tripTo(makePhoto('p_b1', 'bangkok', '2024-07-11T10:00:00'), {
      ...makePhoto('p_c1', 'chiangmai', arriveAt),
      offset: arriveOffset,
    });

    // when
    const journey = await buildJourney(photos, [], findCity);

    // then
    const between = journey.legs.find((leg) => leg.kind === 'between');
    expect(between.km).toBe(583);
    expect(between.mode).toBe(mode);
  });
});

describe('buildJourney 위치 없는 사진을 지점에 직접 넣기', () => {
  const SEOUL = { lat: 37.5, lng: 127 };
  const BUSAN = { lat: 35.1, lng: 129 };
  const JEJU = { lat: 33.5, lng: 126.5 };
  const photo = (id, takenAt, place) => ({
    id,
    takenAt,
    offset: '+09:00',
    fileKey: `public:/${id}.webp`,
    ...place,
  });
  const noGps = (id, takenAt) => photo(id, takenAt, { lat: null, lng: null });
  const noDate = (id) => ({ ...photo(id, null, { lat: null, lng: null }), offset: null });
  const place = (id, photoIds) => ({ id, type: 'place', photoIds });
  const exclude = (id, photoId) => ({ id, type: 'exclude', photoId });
  const findPlace = (lat) => {
    if (lat > 37) return { city: '서울', country: '한국', cc: 'KR' };
    if (lat > 34) return { city: '부산', country: '한국', cc: 'KR' };
    return { city: '제주', country: '한국', cc: 'KR' };
  };

  // 집(서울) → 부산(1/10 · 1/12) → 제주(1/13 한 장) → 집
  const photos = [
    photo('h1', '2025-12-01T10:00:00', SEOUL),
    photo('h2', '2025-12-02T10:00:00', SEOUL),
    photo('h3', '2025-12-03T10:00:00', SEOUL),
    photo('b1', '2026-01-10T18:00:00', BUSAN),
    photo('b2', '2026-01-12T11:00:00', BUSAN),
    photo('j1', '2026-01-13T15:00:00', JEJU),
    photo('h4', '2026-01-14T20:00:00', SEOUL),
    noGps('lost', '2026-01-11T13:00:00'),
    noGps('old', '2024-05-05T09:00:00'),
    noDate('shot'),
  ];
  const stopOf = (journey, id) => journey.stops.find((stop) => stop.id === id);
  /** 넣은 사진 때문에 달라져도 되는 칸(사진 목록 · 장수)만 빼고 비교해요. */
  const withoutPhotos = (journey) => ({
    ...journey,
    stops: journey.stops.map((stop) => {
      const { photoIds: _photoIds, photoCount: _photoCount, ...rest } = stop;
      return rest;
    }),
    unlocated: [],
  });

  test('넣은 사진은 지점의 사진 목록에 들어가고 위치 확인 필요에서 빠져요', async () => {
    // given
    const corrections = [place('c1', ['lost', 'old', 'shot', 'b1'])];

    // when
    const journey = await buildJourney(photos, corrections, findPlace);

    // then
    const busan = stopOf(journey, 'b1');
    expect(busan.photoIds).toEqual(['b1', 'lost', 'old', 'shot', 'b2']);
    expect(busan.photoCount).toBe(5);
    expect(journey.unlocated).toEqual([]);
  });

  test('넣은 사진은 지점 · 구간 · 여행의 시각과 기간을 바꾸지 않아요', async () => {
    // given
    const before = await buildJourney(photos, [], findPlace);
    const corrections = [place('c1', ['lost', 'old', 'shot', 'b1'])];

    // when
    const journey = await buildJourney(photos, corrections, findPlace);

    // then
    expect(before.unlocated).toEqual(['lost', 'old', 'shot']);
    expect(withoutPhotos(journey)).toEqual(withoutPhotos(before));
  });

  test('사진이 한 장뿐인 지점에 넣어도 그 지점의 시각은 위치 있는 사진의 시각이에요', async () => {
    // given: 제주는 j1 한 장이라 넣은 사진이 목록의 끝에 놓여요
    const before = await buildJourney(photos, [], findPlace);
    const corrections = [place('c1', ['old', 'shot', 'j1'])];

    // when
    const journey = await buildJourney(photos, corrections, findPlace);

    // then: 찍은 시각이 없는 사진이 끝이어도 지점과 집으로 돌아오는 구간의 시각이 그대로예요
    const jeju = stopOf(journey, 'j1');
    expect(jeju.photoIds).toEqual(['j1', 'old', 'shot']);
    expect(jeju.from).toBe('2026-01-13T15:00:00+09:00');
    expect(jeju.to).toBe('2026-01-13T15:00:00+09:00');
    expect(withoutPhotos(journey)).toEqual(withoutPhotos(before));
    expect(journey.legs.every((leg) => Number.isFinite(leg.hours))).toBe(true);
  });

  test('넣은 사진을 07에서 빼면 지점에서도 빠져요', async () => {
    // given
    const corrections = [place('c1', ['lost', 'shot', 'b1']), exclude('c2', 'lost')];

    // when
    const journey = await buildJourney(photos, corrections, findPlace);

    // then
    expect(stopOf(journey, 'b1').photoIds).toEqual(['b1', 'shot', 'b2']);
    expect(journey.excluded).toEqual(['lost']);
    expect(journey.unlocated).toEqual(['old']);
  });

  test('기준 사진을 07에서 빼도 넣은 사진은 그 지점에 남아요', async () => {
    // given: 기준 사진 b1을 빼면 부산 지점은 b2 한 장이에요
    const corrections = [place('c1', ['lost', 'shot', 'b1']), exclude('c2', 'b1')];

    // when
    const journey = await buildJourney(photos, corrections, findPlace);

    // then
    const busan = stopOf(journey, 'b2');
    expect(busan.photoIds).toEqual(['b2', 'lost', 'shot']);
    expect(busan.from).toBe('2026-01-12T11:00:00+09:00');
    expect(busan.to).toBe('2026-01-12T11:00:00+09:00');
    expect(journey.unlocated).toEqual(['old']);
  });

  test('기준 사진을 영구 삭제하면 넣은 사진이 위치 확인 필요로 돌아가요', async () => {
    // given: 서버가 지운 사진의 연결을 지워서, 보정에는 넣은 사진만 남아요
    const corrections = cascadeDeletedPhoto([place('c1', ['lost', 'shot', 'b1'])], 'b1');
    const kept = photos.filter((item) => item.id !== 'b1');

    // when
    const journey = await buildJourney(kept, corrections, findPlace);

    // then
    expect(corrections[0].photoIds).toEqual(['lost', 'shot']);
    expect(stopOf(journey, 'b2').photoIds).toEqual(['b2']);
    expect(journey.unlocated).toEqual(['lost', 'old', 'shot']);
  });

  test('넣은 사진만 든 지점에서 출발하는 이동 수단 보정은 위치 있는 사진으로 걸어요', async () => {
    // given: 부산 → 제주 구간을 부산의 마지막 위치 있는 사진(b2)으로 고쳐요
    const corrections = [
      place('c1', ['shot', 'b1']),
      { id: 'c2', type: 'mode', fromPhotoId: 'b2', mode: 'car' },
    ];

    // when
    const journey = await buildJourney(photos, corrections, findPlace);

    // then
    const leg = journey.legs.find((item) => item.from === 'b1' && item.to === 'j1');
    expect(leg).toMatchObject({ mode: 'car', modeSource: 'user' });
    expect(leg.departAt).toBe('2026-01-12T11:00:00+09:00');
  });

  test('edge의 시드니에서 위치가 꺼져 있던 하루 사진을 넣으면 시드니의 사진만 늘어요', async () => {
    // given
    const lostIds = ['p_6a6b8f', 'p_f0656b', 'p_1b0115'];
    const corrections = [...edgeSeed.corrections, place('c_place', [...lostIds, 'p_0b4ad7'])];
    const findEdgePlace = makeFindPlace(edgeGroup);
    const before = await buildJourney(edgeSeed.photos, edgeSeed.corrections, findEdgePlace);

    // when
    const journey = await buildJourney(edgeSeed.photos, corrections, findEdgePlace);

    // then
    const sydney = journey.stops.find((stop) => stop.photoIds.includes('p_0b4ad7'));
    const sydneyBefore = before.stops.find((stop) => stop.id === sydney.id);
    expect(sydney.photoIds).toEqual(expect.arrayContaining(lostIds));
    expect(sydney.photoCount).toBe(sydneyBefore.photoCount + 3);
    expect(journey.unlocated).toEqual(before.unlocated.filter((id) => !lostIds.includes(id)));
    expect(withoutPhotos(journey)).toEqual(withoutPhotos(before));
  });
});
