// 07 사진 정리 화면의 주소예요. Nav의 [편집 모드]와 13 올리기의 [사진 정리하기]가 여기로 보내요.
export const PHOTO_SORT_PATH = '/edit/photos';

// 07 사진 정리가 보던 탭을 주소에 남기는 칸 이름이에요. 예: /edit/photos?tab=unlocated
export const SORT_TAB_PARAM = 'tab';

// 07의 탭이에요. 순서대로 그려요. 13 올리기 결과에서 위치 확인(07b)으로 바로 보낼 때도 이 값을 써요.
export const SORT_TABS = [
  { key: 'trips', label: '여행 묶음' },
  { key: 'unlocated', label: '위치 확인 필요' },
  { key: 'excluded', label: '제외한 사진' },
];

// ?tab=이 없거나 모르는 값이면 여행 묶음(07a)을 보여 줘요.
export const DEFAULT_SORT_TAB = 'trips';

// 07a 여행 줄에 보여 줄 썸네일 수예요(피그마 07a).
export const SORT_THUMB_COUNT = 3;

// 여행 이름을 고칠 때 받는 최대 글자 수예요. 01 · 03의 탭과 제목에서 한 줄에 들어가는 길이로 잡았어요.
export const SORT_NAME_MAX_LENGTH = 30;

// ⋯로 펼친 여행 사진과 제외한 사진을 한 번에 그리는 수예요. 올린 사진은 칸마다 서명 주소를 받아서,
// 수백 장을 한꺼번에 그리면 요청이 몰려요. 나머지는 [더 보기]로 이만큼씩 늘려요.
export const SORT_PHOTO_PAGE_SIZE = 48;

// 07b 날짜 묶음마다 미리 보여 줄 사진 수예요. 1200px 폭에서 날짜 칸(260px)을 빼고 128px 칸이 한 줄에 들어가는 만큼이에요.
// 나머지는 +N으로 적어요(피그마 07b).
export const SORT_GROUP_PREVIEW_COUNT = 6;

// 경유 후보로 보는 기준이에요(기능 명세 C107). 머문 시간이 이보다 짧고, 대형 · 중형 공항에서 이 거리 안인 지점이에요.
// 지점 좌표는 그 지점 사진들의 가운데라, 공항 안에서만 찍은 사진이면 이 거리 안에 들어와요.
export const TRANSIT_MAX_STAY_HOURS = 6;
export const TRANSIT_AIRPORT_KM = 3;

// [되돌리기] 뒤에 다른 줄의 [되돌리기]를 잠가 두는 시간(ms)이에요. 되돌린 줄이 빠지면 아래 줄이 마우스 아래로 올라와서,
// 곧바로 이어 누르면 다른 줄이 되돌려져요. 요청이 끝난 뒤에도 이만큼 더 기다려요.
export const PLACED_UNDO_LOCK_MS = 500;
