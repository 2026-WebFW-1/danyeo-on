// empty@demo.local 계정을 처음 상태(사진·보정·글 없음, 빈 여행 계산)로 되돌린다.
// 앱에 사진을 한 번에 지우는 기능이 없어서, 테스트나 제출 전에 이 스크립트로 비운다.
// 그 계정으로 로그인해 본인 권한(RLS)으로 지운다. 다른 계정은 건드릴 수 없다.
//
// 사용: node --env-file=.env.local scripts/reset-empty.mjs        남은 개수만 보여 준다
//       node --env-file=.env.local scripts/reset-empty.mjs --yes  실제로 지운다
import assert from 'node:assert/strict';

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key)
  throw new Error('.env.local에 VITE_SUPABASE_URL과 VITE_SUPABASE_PUBLISHABLE_KEY가 필요해요.');
const EMAIL = 'empty@demo.local';
const PASSWORD = 'demo1234';
const BUCKET = 'photos';
const confirmed = process.argv.includes('--yes');
// 데모 seed(BE supabase/seed.sql)의 empty 계정 여행 계산과 같은 값. 행을 지우지 않고 이 값으로 되돌린다.
const EMPTY_JOURNEY = {
  home: null,
  stops: [],
  legs: [],
  trips: [],
  unlocated: [],
  excluded: [],
  periods: null,
};

async function call(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

async function signIn() {
  const { status, data } = await call('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(status, 200, `${EMAIL} 로그인 실패: ${JSON.stringify(data)}`);
  return { token: data.access_token, uid: data.user.id };
}

// 이미지 경로는 <uid>/full/<사진 ID>.webp, <uid>/thumb/<사진 ID>.webp 두 벌이다.
async function listImages(token, uid) {
  const paths = [];
  for (const size of ['full', 'thumb']) {
    for (let offset = 0; ; offset += 1000) {
      const { status, data } = await call(`/storage/v1/object/list/${BUCKET}`, {
        token,
        method: 'POST',
        body: { prefix: `${uid}/${size}/`, limit: 1000, offset },
      });
      assert.equal(status, 200, `이미지 목록을 못 읽었어요: ${JSON.stringify(data)}`);
      paths.push(...data.filter((item) => item.id).map((item) => `${uid}/${size}/${item.name}`));
      if (data.length < 1000) break;
    }
  }
  return paths;
}

async function countRows(token) {
  const mine = (await call('/rest/v1/rpc/my_data', { token, method: 'POST', body: {} })).data;
  const journeys = (await call('/rest/v1/journeys?select=payload', { token })).data;
  return {
    photos: mine.photos.length,
    corrections: mine.corrections.length,
    posts: mine.posts.length,
    stops: journeys.reduce((sum, row) => sum + (row.payload?.stops?.length ?? 0), 0),
  };
}

function print(counts, images) {
  console.log(
    `  사진 ${counts.photos} · 보정 ${counts.corrections} · 글 ${counts.posts} · 여행 계산의 지점 ${counts.stops} · 이미지 파일 ${images}`,
  );
}

const { token, uid } = await signIn();
const before = await countRows(token);
const images = await listImages(token, uid);
console.log(`${EMAIL} 에 남은 것`);
print(before, images.length);

if (!confirmed) {
  console.log('\n지우려면 --yes 를 붙여 다시 실행하세요.');
  process.exit(0);
}

// 글·보정을 먼저 지운다. 사진을 지우면 연결 표(post_photos 등)는 cascade로 같이 지워진다.
for (const table of ['posts', 'corrections', 'photos']) {
  const { status, data } = await call(`/rest/v1/${table}?owner_id=eq.${uid}`, {
    token,
    method: 'DELETE',
  });
  assert.equal(status, 204, `${table} 를 못 지웠어요: ${JSON.stringify(data)}`);
}
const reset = await call(`/rest/v1/journeys?owner_id=eq.${uid}`, {
  token,
  method: 'PATCH',
  body: { payload: EMPTY_JOURNEY },
});
assert.equal(reset.status, 204, `여행 계산을 못 되돌렸어요: ${JSON.stringify(reset.data)}`);
for (let i = 0; i < images.length; i += 1000) {
  const { status, data } = await call(`/storage/v1/object/${BUCKET}`, {
    token,
    method: 'DELETE',
    body: { prefixes: images.slice(i, i + 1000) },
  });
  assert.equal(status, 200, `이미지를 못 지웠어요: ${JSON.stringify(data)}`);
}

const after = await countRows(token);
const left = await listImages(token, uid);
console.log('\n지운 뒤');
print(after, left.length);
assert.equal(
  Object.values(after).reduce((a, b) => a + b, 0) + left.length,
  0,
  '아직 남은 게 있어요',
);
console.log('비웠어요.');
