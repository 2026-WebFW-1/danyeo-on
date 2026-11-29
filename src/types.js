// 여러 파일이 같이 쓰는 데이터의 모양을 JSDoc @typedef로 적어 둔 곳이에요.
// 모양의 기준은 src/data/README.md의 fixtures(<인물>.journey.json)예요.
// 다른 파일에선 `@param {import('@/types').Journey} journey`처럼 불러다 써요.

/**
 * 머문 곳 하나. 집은 들어 있지 않아요.
 *
 * @typedef {object} Stop
 * @property {string} id 이 지점의 첫 사진 ID
 * @property {string} tripId 속한 여행 ID
 * @property {number} lat
 * @property {number} lng
 * @property {string} city 도시 이름. 예: '밴쿠버'
 * @property {string} country 나라 이름. 예: '캐나다'
 * @property {string} cc 나라 코드. 예: 'CA'
 * @property {string} from 처음 찍은 시각(시간대 포함). 예: '2025-06-28T18:30:51-07:00'
 * @property {string} to 마지막으로 찍은 시각(시간대 포함)
 * @property {number} days 머문 날 수
 * @property {boolean} chapter 14일 이상 머물렀으면 true(챕터)
 * @property {string | null} slug 챕터 주소 조각. 챕터가 아니면 null. 예: '밴쿠버-2025'
 * @property {boolean} transit 경유지면 true. 선·통계에서 빠져요
 * @property {string[]} photoIds
 * @property {number} photoCount
 * @property {string | null} coverFileKey 대표 사진. public: 로컬 키 또는 demo:<uuid>/<인물>/<파일명>.webp
 */

/**
 * 좌표로 찾은 장소 이름이에요. `Stop`의 이름 칸(`city`, `country`, `cc`)만 뽑은 모양이고, `reverseCity`가 돌려줘요.
 *
 * @typedef {Pick<Stop, 'city' | 'country' | 'cc'>} Place
 */

/**
 * 지점과 지점 사이의 이동 구간 하나.
 *
 * @typedef {object} Leg
 * @property {string} id 계산할 때마다 새로 매겨져요. 예: 'leg_1'
 * @property {string | null} tripId 집을 안 들르고 다음 여행으로 가는 구간(gap)이면 null
 * @property {'outbound' | 'between' | 'gap' | 'return'} kind 집→첫 지점 | 여행 안 | 집 안 들르고 다음 여행 | →집
 * @property {string} from 'home' 또는 지점 ID
 * @property {string} to 'home' 또는 지점 ID
 * @property {string} [fromPhotoId] 집에서 나가는 구간(from이 'home')에만 있어요. 집을 떠나기 직전에 찍은 사진 ID예요.
 *   집을 직접 지정한 계정이 여행 사이에 끼운 집(사진이 없어요)에서 나가는 구간에는 없어요. 그 구간은 이동 수단을 고칠 수 없어요(#269)
 *   이동 수단 보정이 출발 지점의 사진으로 구간을 가리키는데, 집은 지점(Stop)이 아니라 화면이 사진을 알 길이 없어서 실어요(#249)
 * @property {[number, number]} fromLatLng
 * @property {[number, number]} toLatLng
 * @property {string} departAt 출발 시각(시간대 포함)
 * @property {string} arriveAt 도착 시각(시간대 포함)
 * @property {number} hours
 * @property {'photos' | 'estimated'} timing 사진 시각 | 거리로 추정
 * @property {number} km
 * @property {'flight' | 'train' | 'car'} mode
 * @property {'auto' | 'user'} modeSource
 * @property {boolean} crossesAntimeridian 날짜변경선을 넘는 구간이면 true
 */

/**
 * 여행 하나. 지점과 구간은 ID로 가리켜요.
 *
 * @typedef {object} Trip
 * @property {string[]} [outingStartIds] 한 여행 안에서 집을 다시 떠난 뒤의 첫 지점 ID
 * @property {string} id 이 여행의 첫 사진 ID
 * @property {string} name 예: '방콕 · 다낭'
 * @property {'auto' | 'user'} nameSource
 * @property {string} from 시작 시각(시간대 포함)
 * @property {string} to 끝 시각(시간대 포함)
 * @property {number} days
 * @property {string[]} stopIds
 * @property {string[]} legIds
 * @property {boolean} chapter 챕터 지점이 하나라도 있으면 true
 */

/**
 * 사진과 보정으로 계산한, 화면이 받는 여행 기록 전체.
 * 여행이 0개면 배열은 전부 비고 home·periods는 null이에요.
 *
 * @typedef {object} Journey
 * @property {number} [rulesVersion] 계산한 규칙의 판(JOURNEY_RULES_VERSION). #247 전에 저장된 Journey와 빈 Journey에는 없어요
 * @property {{ lat: number, lng: number, city: string, cc?: string, source?: 'user' } | null} home
 *   source: 사용자가 집으로 지정했을 때만 'user'로 있고, 자동 판단이면 칸이 없어요
 *   cc: 집이 있는 나라 코드. 예: 'KR'. 못 찾았으면 빈 글자이고, #179 전에 저장된 Journey에는 없어요
 * @property {Stop[]} stops
 * @property {Leg[]} legs
 * @property {Trip[]} trips
 * @property {string[]} unlocated 위치가 없어 지점에 못 넣은 사진 ID
 * @property {string[]} excluded 사용자가 뺀 사진 ID
 * @property {{ anchor: string, '1y': { from: string, to: string }, '2y': { from: string, to: string }, all: { from: string, to: string } } | null} periods
 */

/**
 * 한 여행을 목록(03 전체 기록의 탭 줄 등)에 보여 줄 때 필요한 값이에요.
 *
 * @typedef {object} TripListItem
 * @property {string} id 여행 ID
 * @property {string} no 목록 번호. 예: '01', '14'
 * @property {string} name 여행 이름. 예: '방콕 · 다낭'
 * @property {string} from 시작 날짜. 예: '2024-07-11'
 * @property {string} to 끝 날짜. 예: '2024-07-16'
 * @property {number} days
 * @property {boolean} chapter 챕터 지점이 있는 여행이면 true
 */

/**
 * 한 여행의 요약 숫자(StatRow에 들어가는 값)예요.
 *
 * @typedef {object} TripStats
 * @property {number} days 여행 일수
 * @property {number} cities 도시 수. 경유 지점은 안 세고, 이름이 같아도 나라가 다르면 따로 세요
 * @property {number} km 이동 거리 합. 집을 안 들르고 앞 여행에서 바로 온 구간(gap)도 넣고, 반올림한 정수예요
 * @property {number} photos 사진 수. 경유 지점의 사진은 빼요
 */

/**
 * 전체 여행을 한꺼번에 센 합계예요. 03 머리말과 00 홈의 통계 줄이 같은 값을 써요.
 *
 * @typedef {object} JourneyTotals
 * @property {number} stops 지점 수. 경유 지점은 빼요
 * @property {number} trips 여행 수
 * @property {number} cities 도시 수. 같은 도시에 여러 번 가도 한 번만 세요
 * @property {number} countries 나라 수
 * @property {number} km 이동 거리 합. 집을 안 들르고 가는 구간(gap)까지 모든 구간을 더하고, 반올림한 정수예요
 * @property {number} photos 사진 수. 경유 지점의 사진은 빼요
 * @property {number} flights 비행기로 이동한 구간 수
 * @property {{ year: number, month: number } | null} firstTripStart 첫 여행을 시작한 연·월. 여행이 없으면 null
 */

/**
 * 05 Passport 통계 6칸의 숫자예요. km · flights · countries · cities · photos는 JourneyTotals와 같은 값이에요.
 *
 * @typedef {object} PassportStats
 * @property {number} km 이동 거리 합
 * @property {number} flights 비행 구간 수(편도)
 * @property {number} flightHours 비행 구간을 거리 ÷ 속도로 추정한 시간의 합. 반올림한 정수예요
 * @property {number} nightsAway 집 밖에서 잔 밤 수. 여행마다 (일수 - 1)에, 집에 안 들르고 이어진 여행 사이(gap)의 밤을 더해요
 * @property {number} countries 나라 수
 * @property {number} cities 도시 수
 * @property {number} photos 사진 수. 경유 지점의 사진은 빼요
 */

/**
 * 05 입국 스탬프 하나예요. 나라마다 하나이고, 그 나라에 처음 들어간 여행을 가리켜요.
 *
 * @typedef {object} PassportStamp
 * @property {string} cc 나라 코드. 예: 'JP'. 나라마다 하나라 key로 써요
 * @property {string} country 나라 이름. 예: '일본'
 * @property {string} tripId 처음 들어간 여행 ID. 누르면 01 지도의 ?trip=으로 가요
 * @property {string} enteredOn 처음 들어간 현지 날짜. 예: '2024-10-03'
 * @property {number} days 그 입국에서 머문 날 수. 집에 돌아오기 전까지 이어서 머문 같은 나라 도시를 합쳐요(gap으로 나뉜 여행도요)
 */

/**
 * 05 여행 캘린더의 하루 칸이에요.
 *
 * @typedef {object} PassportCalendarDay
 * @property {string} date 현지 날짜. 예: '2025-07-12'. 칸마다 달라서 key로 써요
 * @property {'trip' | 'home' | 'future' | null} kind 여행한 날 | 집에 있던 날 | 오늘 뒤 | 24개월 밖이라 비워 두는 칸
 */

/**
 * 05 여행 캘린더 한 장이에요. 한 주가 한 열이고, 열마다 월요일부터 일요일까지 7칸이에요.
 *
 * @typedef {object} PassportCalendar
 * @property {{ id: string, days: PassportCalendarDay[] }[]} weeks id는 그 주 월요일 날짜예요
 * @property {{ id: string, column: number, label: string, isYear: boolean }[]} months 달의 1일이 든 열. 1월은 label이 연도예요. id 예: '2025-01'
 * @property {number} tripDays 24개월 중 오늘까지 여행한 날 수
 * @property {{ days: number, from: string, to: string, startColumn: number, endColumn: number } | null} longestRest 두 여행 사이에 집에 있던 가장 긴 기간. 없으면 null
 */

/**
 * 05 기록(RECORDS) 세 칸의 값이에요(selectPassportRecords). 고를 지점이 없으면 그 칸은 null이에요.
 *
 * @typedef {object} PassportRecords
 * @property {{ stop: Stop, hasMostPhotos: boolean } | null} longestStay 가장 오래 머문 지점. 사진도 가장 많이 남겼으면 hasMostPhotos가 true예요
 * @property {{ stop: Stop, km: number, homeCity: string } | null} farthest 집에서 직선거리가 가장 먼 지점. km는 반올림한 정수이고, 집을 모르면 null이에요
 * @property {{ cc: string, country: string, visits: number, cities: string[], coverStop: Stop } | null} mostVisited
 *   따로 나간 횟수(visits)가 가장 많은 나라. 집이 있는 나라는 빼요. cities는 간 순서대로 겹치지 않게 모은 도시 이름이에요
 */

/**
 * 05 기록 카드 하나에 들어갈 글자와 사진이에요(formatPassportRecords).
 *
 * @typedef {object} PassportRecordCard
 * @property {string} label 예: 'LONGEST STAY'. 카드마다 달라서 key로 써요
 * @property {string} value 예: '밴쿠버 · 57일'
 * @property {string} description
 * @property {string | null} coverFileKey 카드 위 사진. 없으면 회색 칸이에요
 */

/**
 * 02 챕터 화면 머리의 `03 / 12`에 쓰는 챕터 하나예요.
 *
 * @typedef {object} ChapterItem
 * @property {Stop} stop 챕터 지점
 * @property {string} no 챕터 순번. 예: '03'
 * @property {string} total 전체 챕터 수. 예: '12'
 */

/**
 * 지점으로 들어오는 이동 구간이에요. 03 도시 블록 위의 "서울에서 · 3,717km" 한 줄에 쓰는 값이에요.
 *
 * @typedef {object} StopInbound
 * @property {string} fromName 어디서 오는지. 집에서 오면 집의 도시 이름, 아니면 앞 지점의 도시 이름
 * @property {number} km
 * @property {'flight' | 'train' | 'car'} mode
 */

/**
 * 03 도시 블록 하나에 쓰는 지점이에요. days·photoCount·coverFileKey 같은 값은 stop에서 그대로 써요.
 *
 * @typedef {object} TripStopItem
 * @property {Stop} stop
 * @property {StopInbound | null} inbound 들어오는 구간이 없으면 null
 */

/**
 * 하루에 하나 쓰는 글. 현지 날짜(`date`)에 붙어요.
 *
 * @typedef {object} Post
 * @property {string} id
 * @property {string} ownerId
 * @property {string} date 예: '2025-01-12'
 * @property {string} title
 * @property {string} body
 * @property {string[]} tags
 * @property {string[]} photoIds
 * @property {string} updatedAt
 */

/**
 * 저장된 사진 한 장이에요(photoService). seed의 photos 한 줄, my_data()의 photos 한 줄과 같은 모양이에요.
 *
 * @typedef {object} Photo
 * @property {string} id 브라우저가 만든 값이에요. 예: 'p_c2a066'
 * @property {string} ownerId 올린 사람의 uuid예요. AuthUser.id와 같은 값이라, 로그인한 사람의 사진인지 photo.ownerId === user.id로 확인해요
 * @property {string} fileName 원본 파일 이름이에요. 예: 'IMG_0001.JPG'
 * @property {string | null} takenAt 현지 시각, 시간대 없음. 예: '2024-03-04T18:38:50'
 * @property {string | null} offset 예: '+09:00'
 * @property {boolean} timeUncertain offset이 없으면 true예요
 * @property {number | null} lat
 * @property {number | null} lng
 * @property {{ make, model, focal, aperture, shutter, iso } | null} camera
 * @property {string | null} fileKey 이미지 위치예요. usePhoto로 주소로 바꿔요. 없으면 null(회색 칸)
 *   예: 'demo:<uuid>/seojin/tokyo-1.webp', 'public:/photos/tokyo-1.webp'
 * @property {string} uploadedAt 저장한 시각(시간대 포함)이에요
 */

/**
 * 사용자가 자동 결과를 고친 기록 하나예요(my_data의 corrections). 대상은 항상 사진 ID로 가리켜요.
 * type마다 붙는 칸이 달라요. 기준 사진이 지워지면 보정만 남아 사진 칸이 null이나 빈 배열일 수 있어요.
 *
 * @typedef {object} Correction
 * @property {string} id
 * @property {string} ownerId
 * @property {'rename' | 'exclude' | 'transit' | 'mode' | 'split' | 'merge' | 'home' | 'place'} type
 * @property {string} createdAt
 * @property {string | null} [anchorPhotoId] rename: 이 사진이 든 여행의 이름을 바꿔요
 * @property {string} [name] rename: 새 이름
 * @property {string | null} [photoId] exclude: 계산에서 뺄 사진
 * @property {string | null} [fromPhotoId] mode: 이 사진에서 출발하는 구간
 * @property {'flight' | 'train' | 'car'} [mode] mode: 고친 이동 수단
 * @property {string | null} [beforePhotoId] split: 이 사진 앞에서 여행을 나눠요
 * @property {string[]} [photoIds] transit: 경유 지점의 사진들 · merge: 합칠 두 여행의 사진 [a, b] · home: 집으로 지정한 사진 한 장
 *   · place: 지점에 넣을 위치 없는 사진들과, 맨 끝에 그 지점의 사진(기준 사진) 한 장
 */

/**
 * 새로 저장할 보정이에요(useCorrectionStore의 add). type과 그 type의 칸만 넘겨요.
 * id는 스토어가 만들고, ownerId · createdAt은 서버가 정해요.
 * 예: { type: 'rename', anchorPhotoId: 'p_c60246', name: '졸업 여행' } · { type: 'exclude', photoId: 'p_c2a066' } · { type: 'home', photoIds: ['p_c2a066'] }
 * · { type: 'place', photoIds: ['p_noGps1', 'p_noGps2', 'p_c2a066'] }
 *
 * @typedef {Omit<Correction, 'id' | 'ownerId' | 'createdAt'>} CorrectionInput
 */

/**
 * rpc('my_data')의 응답이에요. 로그인한 사람의 데이터 전부예요. 사진별 글(photo_notes)은 들어 있지 않아요.
 *
 * @typedef {object} MyData
 * @property {{ id: string, email: string, name: string, picture: string | null, provider: string, createdAt: string } | null} user
 * @property {Photo[]} photos 촬영 시각 순서, 시각 없는 사진은 맨 뒤
 * @property {Correction[]} corrections 만든 순서
 * @property {Post[]} posts 날짜 순서
 */

/**
 * 사진 저장 결과예요(savePhotos). 넘긴 사진 ID를 둘로 나눠요.
 * rpc('save_photos')는 새로 저장된 ID 배열만 돌려줘서, savePhotos가 넘긴 ID와 비교해 만들어요.
 *
 * @typedef {object} SavePhotosResult
 * @property {string[]} saved 새로 저장된 사진
 * @property {string[]} skipped 이미 있어서 건너뛴 사진(같은 파일 이름·촬영 시각)
 */

/**
 * 사진 한 장을 화면에 보여 줄 때 필요한 값이에요(PhotoGrid, Lightbox).
 * seed의 photos 한 줄에서 이 둘만 있으면 돼요.
 *
 * @typedef {object} PhotoRef
 * @property {string} id
 * @property {string | null} fileKey 이미지가 없는 사진이면 null이에요(회색 칸으로 그려요)
 */

/**
 * 데모 사진 한 장의 출처예요(creditService, 출처 페이지).
 *
 * @typedef {object} PhotoCredit
 * @property {string} fileName 예: 'commons-021e9c32fa3441d5.webp'
 * @property {string} title 예: 'August 2007, Seoul at dawn'
 * @property {string} author
 * @property {string} license 예: 'CC BY-SA 4.0'
 * @property {string | null} licenseUrl
 * @property {string | null} sourceUrl 원본이 있는 주소
 */

/**
 * 사진 올리기에서 고른 사진을 썸네일로 줄이고 촬영 정보를 읽은 한 장이에요(useUploadStore, PhotoPile).
 * 아직 저장 전이라 브라우저 메모리에만 있어요.
 *
 * @typedef {object} PilePhoto
 * @property {string} id 고른 순서와 파일 이름으로 만든 값이에요. 예: '3-IMG_0214.jpg'
 * @property {number} order 고른 순서(0부터)예요. 더미에서 놓일 자리를 정할 때 써요(PhotoPile)
 * @property {string} filename 원본 파일 이름이에요. 예: 'IMG_0214.jpg'
 * @property {Blob | null} thumb 저장할 때 다시 줄이지 않고 올릴 썸네일이에요
 * @property {string | null} src 썸네일의 blob: 주소예요. useUploadStore.reset()이 해제해요.
 *   브라우저가 못 그리는 사진(Chrome·Windows의 HEIC 등)이면 null이고 회색 칸으로 그려요
 * @property {boolean} readable 원본을 열어 촬영 정보를 읽을 수 있었는지예요(readExif).
 *   false면 timeUncertain은 true, 나머지 값은 null이에요
 * @property {string | null} takenAt 현지 시각, 시간대 없음. 예: '2024-11-24T08:30:49'
 * @property {string | null} offset 예: '+09:00'
 * @property {boolean} timeUncertain offset이 없으면 true예요
 * @property {number | null} lat
 * @property {number | null} lng
 * @property {{ make, model, focal, aperture, shutter, iso } | null} camera
 */

/**
 * 고를 때 사진 목록에서 이름으로 뺀 파일과 그 이유예요(filterPhotoFiles).
 *
 * @typedef {object} SkippedFile
 * @property {string} fileName
 * @property {'hidden' | 'unsupported'} reason
 *   hidden: 숨김 파일(._IMG_0001.jpg, .DS_Store) · unsupported: 받지 않는 형식
 */

/**
 * 로그인한 사람(useAuthStore의 user).
 *
 * @typedef {object} AuthUser
 * @property {string} id Supabase uuid. 사진·글·보정의 owner_id예요(seed의 'u_seojin'이 아니에요)
 * @property {string} email
 * @property {string} name 화면에 보일 이름. 예: '윤서진'
 */

/**
 * 시각과 위치가 다 있는 사진이에요. group이 거른 뒤에 쓰고, 이 사진만 지점에 들어가요.
 *
 * @typedef {Photo & { takenAt: string, lat: number, lng: number }} LocatedPhoto
 */

/**
 * group이 묶은 지점이에요. 이름(city 등)·경유·대표 사진은 아직 없고 buildJourney가 붙여요.
 * from·to는 사진의 takenAt 그대로라 시간대가 붙어 있지 않아요. 시간대는 offset에 따로 있어요.
 *
 * @typedef {object} GroupStop
 * @property {string} id 이 지점의 첫 사진 ID
 * @property {number} lat 사진 좌표 평균, 소수 5자리
 * @property {number} lng
 * @property {string | null} offset 첫 사진의 시간대. 예: '+09:00'
 * @property {string} from 첫 사진 시각. 예: '2024-09-01T19:00:59'
 * @property {string} to 마지막 사진 시각
 * @property {number} days 첫날과 마지막 날을 모두 센 날 수
 * @property {string[]} photoIds 시각 순서. 사용자가 직접 넣은 위치 없는 사진(place 보정)은 첫 사진과 마지막 사진 사이에 있고,
 *   지점에 사진이 한 장뿐일 때만 그 뒤에 있어요(group의 orderStopPhotos)
 * @property {boolean} isHome 집에서 60km 안이면 true
 * @property {boolean} chapter 집이 아니고 14일 이상 머물렀으면 true
 */

/**
 * group이 묶은 여행 안의 구간이에요. 집에서 나가고 들어오는 구간은 buildJourney가 만들어요.
 *
 * @typedef {object} GroupLeg
 * @property {string} from 지점 ID
 * @property {string} to 지점 ID
 * @property {number} km 반올림한 정수
 * @property {'flight' | 'train' | 'car'} mode legMode(km). 나라는 보지 않고 거리로만 정해요
 */

/**
 * @typedef {object} GroupTrip
 * @property {string} id 첫 지점 ID
 * @property {string[]} stopIds
 * @property {string} from 첫 지점의 from
 * @property {string} to 마지막 지점의 to
 * @property {number} days
 * @property {GroupLeg[]} legs
 */

/**
 * group(photos)의 결과예요.
 *
 * @typedef {object} GroupResult
 * @property {{ lat: number, lng: number, source?: 'user' } | null} home 자동 판단은 지역이 하나뿐이면 null
 *   source: 사용자가 집으로 지정했을 때만 'user'로 있고, 자동 판단이면 칸이 없어요
 * @property {GroupStop[]} stops 시각 순서
 * @property {GroupTrip[]} trips
 * @property {string[]} unlocated 시각이나 위치가 없어 지점에 못 넣은 사진 ID. 받은 순서 그대로예요
 */

// 값을 내보내는 게 없어도 import('@/types')로 불러올 수 있게 모듈로 만들어요.
export {};
