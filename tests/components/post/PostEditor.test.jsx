import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import PostEditor from '@/components/post/PostEditor';
import { getPosts, removePost, savePost } from '@/services/postService';
import { useAuthStore } from '@/stores/authStore';
import { usePostStore } from '@/stores/postStore';
import { readDraft } from '@/utils/postDraft';

vi.mock('@/services/postService', () => ({
  getPosts: vi.fn(),
  removePost: vi.fn(),
  savePost: vi.fn(),
}));

const DATE = '2025-07-12';
const post = {
  id: 'post_a',
  ownerId: 'u1',
  date: DATE,
  title: '카필라노 흔들다리',
  body: '다리가 흔들렸다',
  tags: ['밴쿠버', '흔들다리'],
  photoIds: ['p_a', 'p_b'],
  updatedAt: '2025-07-12T10:00:00Z',
};

let container;
let root;
let onClose;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const titleInput = () => container.querySelector('input[name="title"]');
const bodyInput = () => container.querySelector('textarea[name="body"]');
const tagInput = () => container.querySelector('input[name="tag"]');
const findButton = (text) =>
  [...container.querySelectorAll('button')].find((button) => button.textContent === text);
const saveButton = () => findButton('저장');
const cancelButton = () => findButton('취소');
// 확인 창은 document.body에 그려져서(portal) container 밖에서 찾아요.
const dialog = () => document.querySelector('[role="dialog"]');
const dialogButton = (text) =>
  [...dialog().querySelectorAll('button')].find((button) => button.textContent === text);
const tagTexts = () =>
  [...container.querySelectorAll('button[aria-label$=" 빼기"]')].map((button) =>
    button.getAttribute('aria-label').replace(' 빼기', ''),
  );

/** 사람이 입력한 것처럼 값을 바꿔요. React가 알아채도록 원래 setter로 넣어요. */
async function type(element, value) {
  const prototype = Object.getPrototypeOf(element);
  const { set } = Object.getOwnPropertyDescriptor(prototype, 'value');
  await act(async () => {
    set.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function press(element, key, init = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  await act(async () => element.dispatchEvent(event));
}

async function click(element) {
  await act(async () => element.click());
}

async function open(posts = [post], props = {}) {
  vi.mocked(getPosts).mockResolvedValue(posts);
  await act(async () =>
    root.render(<PostEditor date={DATE} dayNumber={15} onClose={onClose} {...props} />),
  );
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  usePostStore.getState().reset();
  useAuthStore.setState({ user: { id: 'u1' } });
  onClose = vi.fn();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  usePostStore.getState().reset();
  useAuthStore.getState().reset();
  localStorage.clear();
  vi.resetAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('불러오기', () => {
  test('처음 열면 불러오고, 불러오는 중에는 입력과 저장이 꺼져 있어요', async () => {
    // given
    const request = deferred();
    vi.mocked(getPosts).mockReturnValue(request.promise);

    // when
    await act(async () => root.render(<PostEditor date={DATE} />));

    // then
    expect(getPosts).toHaveBeenCalledTimes(1);
    expect(titleInput().disabled).toBe(true);
    expect(bodyInput().disabled).toBe(true);
    expect(tagInput().disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);

    await act(async () => request.resolve([post]));
    expect(titleInput().disabled).toBe(false);
  });

  test('StrictMode에서도 한 번만 불러와요', async () => {
    // given
    vi.mocked(getPosts).mockResolvedValue([post]);

    // when
    await act(async () =>
      root.render(
        <StrictMode>
          <PostEditor date={DATE} />
        </StrictMode>,
      ),
    );

    // then
    expect(getPosts).toHaveBeenCalledTimes(1);
  });

  test('이미 불러온 뒤에 열면 다시 부르지 않아요', async () => {
    // given
    vi.mocked(getPosts).mockResolvedValue([post]);
    await usePostStore.getState().fetch();

    // when
    await open();

    // then
    expect(getPosts).toHaveBeenCalledTimes(1);
    expect(titleInput().value).toBe(post.title);
  });

  test('실패하면 안내가 보이고 입력과 저장이 꺼지고, 다시 불러올 수 있어요', async () => {
    // given
    vi.mocked(getPosts).mockRejectedValueOnce({ message: '실패' });
    await open();

    // then
    expect(container.textContent).toContain('글을 불러오지 못했어요');
    expect(titleInput().disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);

    // when
    vi.mocked(getPosts).mockResolvedValue([post]);
    await click(findButton('다시 불러오기'));

    // then
    expect(getPosts).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain('글을 불러오지 못했어요');
    expect(findButton('다시 불러오기')).toBeUndefined();
    expect(titleInput().value).toBe(post.title);
  });
});

describe('날짜 줄', () => {
  test('날짜와 Day를 보여 줘요', async () => {
    await open();
    expect(container.textContent).toContain('2025.07.12 (토) · Day 15');
  });

  test('dayNumber가 없으면 날짜만 보여 줘요', async () => {
    await open([post], { dayNumber: undefined });
    expect(container.textContent).toContain('2025.07.12 (토)');
    expect(container.textContent).not.toContain('Day');
  });
});

describe('입력', () => {
  test('있는 글은 그 내용으로 시작하고 저장이 꺼져 있어요', async () => {
    // when
    await open();

    // then
    expect(titleInput().value).toBe(post.title);
    expect(bodyInput().value).toBe(post.body);
    expect(tagTexts()).toEqual(post.tags);
    expect(saveButton().disabled).toBe(true);
  });

  test('다른 날 글은 가져오지 않고 빈 칸으로 시작해요', async () => {
    // when
    await open([{ ...post, date: '2025-07-20' }]);

    // then
    expect(titleInput().value).toBe('');
    expect(bodyInput().value).toBe('');
    expect(tagTexts()).toEqual([]);
    expect(saveButton().disabled).toBe(true);
  });

  test('고치면 저장이 켜지고, 되돌리면 꺼져요', async () => {
    // given
    await open();

    // when, then
    await type(titleInput(), '새 제목');
    expect(saveButton().disabled).toBe(false);

    await type(titleInput(), post.title);
    expect(saveButton().disabled).toBe(true);
  });

  test('고치던 중에 다시 불러오게 되면 저장이 꺼져요', async () => {
    // given
    await open();
    await type(titleInput(), '새 제목');
    vi.mocked(getPosts).mockReturnValue(new Promise(() => {}));

    // when: 계정이 바뀌어 스토어가 처음 상태로 돌아가요
    await act(async () => usePostStore.getState().reset());

    // then
    expect(saveButton().disabled).toBe(true);
    expect(container.querySelector('button[aria-label="밴쿠버 빼기"]').disabled).toBe(true);
  });

  test('DB 제한대로 글자 수를 막아요', async () => {
    await open();
    expect(titleInput().maxLength).toBe(200);
    expect(bodyInput().maxLength).toBe(10000);
    expect(tagInput().maxLength).toBe(50);
  });
});

describe('태그', () => {
  test('Enter로 추가하고 칸을 비워요', async () => {
    // given
    await open();

    // when
    await type(tagInput(), '#여름');
    await press(tagInput(), 'Enter');

    // then
    expect(tagTexts()).toEqual([...post.tags, '여름']);
    expect(tagInput().value).toBe('');
  });

  test('쉼표로 추가하고, 붙여 넣은 여러 개도 나눠요', async () => {
    // given
    await open();

    // when
    await type(tagInput(), '여름,');
    await type(tagInput(), '겨울, 봄');

    // then
    expect(tagTexts()).toEqual([...post.tags, '여름', '겨울', '봄']);
    expect(tagInput().value).toBe('');
  });

  test('같은 태그는 한 번만 들어가요', async () => {
    // given
    await open();

    // when
    await type(tagInput(), '#밴쿠버');
    await press(tagInput(), 'Enter');

    // then
    expect(tagTexts()).toEqual(post.tags);
    expect(saveButton().disabled).toBe(true);
  });

  test('✕로 빼요', async () => {
    // given
    await open();

    // when
    await click(container.querySelector('button[aria-label="밴쿠버 빼기"]'));

    // then
    expect(tagTexts()).toEqual(['흔들다리']);
    expect(saveButton().disabled).toBe(false);
  });

  test('한글을 조합하는 중의 Enter로는 추가하지 않아요', async () => {
    // given
    await open();
    await type(tagInput(), '여름');

    // when
    await press(tagInput(), 'Enter', { isComposing: true });

    // then
    expect(tagTexts()).toEqual(post.tags);
    expect(tagInput().value).toBe('여름');
  });

  test('Enter 없이 쓴 태그만 있어도 저장이 켜지고 같이 저장돼요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();

    // when
    await type(tagInput(), '여름');
    expect(saveButton().disabled).toBe(false);
    await click(saveButton());

    // then
    expect(vi.mocked(savePost).mock.calls[0][0].tags).toEqual([...post.tags, '여름']);
  });
});

describe('저장', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** 저장됨 안내를 보여 주는 시간이 지나요. */
  const passNotice = () => act(async () => vi.advanceTimersByTime(1000));

  test('닫으면 사라지는 카드에서도 저장됨을 보여 준 뒤에 닫아요', async () => {
    // given: 02의 카드처럼 onClose가 편집기를 없애요
    vi.mocked(savePost).mockResolvedValue();
    const close = () => root.render(null);
    await open([post], { onClose: close });
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(container.textContent).toContain('저장됨 · 방금');

    // when
    await passNotice();

    // then
    expect(container.textContent).toBe('');
  });

  test('저장됨을 보여 주는 사이에 다시 고치면 닫지 않아요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await type(titleInput(), '새 제목');
    await click(saveButton());

    // when
    await type(titleInput(), '또 고침');
    await passNotice();

    // then
    expect(onClose).not.toHaveBeenCalled();
    expect(titleInput().value).toBe('또 고침');
  });

  test('저장됨을 보여 주는 사이에 취소하면 한 번만 닫아요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await type(titleInput(), '새 제목');
    await click(saveButton());

    // when
    await click(cancelButton());
    await passNotice();

    // then
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('저장 뒤 고쳤다가 되돌려도 저장됨이 되살아나지 않아요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await type(titleInput(), '새 제목');
    await click(saveButton());

    // when
    await type(titleInput(), '또 고침');
    await type(titleInput(), '새 제목');

    // then
    expect(container.textContent).not.toContain('저장됨 · 방금');
  });

  test('네 칸을 보내고, 저장 중에는 저장과 취소가 꺼지고, 성공하면 닫아요', async () => {
    // given
    const request = deferred();
    vi.mocked(savePost).mockReturnValue(request.promise);
    await open();
    await type(titleInput(), '새 제목');
    await type(bodyInput(), '새 본문');

    // when
    await click(saveButton());

    // then
    expect(savePost).toHaveBeenCalledWith({
      id: post.id,
      date: DATE,
      title: '새 제목',
      body: '새 본문',
      tags: post.tags,
      photoIds: post.photoIds,
    });
    expect(container.textContent).toContain('저장 중…');
    expect(saveButton().disabled).toBe(true);
    expect(cancelButton().disabled).toBe(true);
    expect(onClose).not.toHaveBeenCalled();

    // when
    await act(async () => request.resolve());

    // then
    expect(container.textContent).toContain('저장됨 · 방금');
    expect(saveButton().disabled).toBe(true);
    expect(titleInput().value).toBe('새 제목');
    expect(onClose).not.toHaveBeenCalled();

    // when
    await passNotice();

    // then
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('저장 중에는 제목·본문·태그를 고칠 수 없어요', async () => {
    // given
    const request = deferred();
    vi.mocked(savePost).mockReturnValue(request.promise);
    await open();
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(titleInput().disabled).toBe(true);
    expect(bodyInput().disabled).toBe(true);
    expect(tagInput().disabled).toBe(true);

    // when
    await act(async () => request.resolve());

    // then
    expect(titleInput().disabled).toBe(false);
  });

  test('새 글은 사진 없이 저장해요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open([]);
    await type(titleInput(), '첫 글');

    // when
    await click(saveButton());

    // then
    expect(vi.mocked(savePost).mock.calls[0][0]).toMatchObject({
      title: '첫 글',
      body: '',
      tags: [],
      photoIds: [],
    });
  });

  test('onClose 없이도 저장돼요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open([post], { onClose: undefined });
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(container.textContent).toContain('저장됨 · 방금');
  });

  test('저장한 뒤 다시 고치면 저장됨이 사라져요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await type(titleInput(), '새 제목');
    await click(saveButton());

    // when
    await type(titleInput(), '또 새 제목');

    // then
    expect(container.textContent).not.toContain('저장됨 · 방금');
    expect(saveButton().disabled).toBe(false);
  });

  test('실패하면 쓴 내용이 그대로이고, [다시 시도]가 같은 내용으로 저장해요', async () => {
    // given
    vi.mocked(savePost).mockRejectedValueOnce({ status: 500, code: 'x', message: '실패' });
    await open();
    await type(titleInput(), '새 제목');
    await type(tagInput(), '여름');

    // when
    await click(saveButton());

    // then
    expect(container.querySelector('[role="alert"]').textContent).toContain('저장하지 못했어요');
    expect(container.querySelector('[role="status"]').textContent).toBe('');
    expect(titleInput().value).toBe('새 제목');
    expect(tagInput().value).toBe('여름');
    expect(saveButton().disabled).toBe(false);
    expect(onClose).not.toHaveBeenCalled();

    // when
    vi.mocked(savePost).mockResolvedValue();
    await click(findButton('다시 시도'));

    // then
    expect(savePost).toHaveBeenNthCalledWith(2, ...vi.mocked(savePost).mock.calls[0]);
    expect(container.textContent).not.toContain('저장하지 못했어요');
    await passNotice();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(tagTexts()).toEqual([...post.tags, '여름']);
    expect(tagInput().value).toBe('');
  });
});

describe('취소', () => {
  const LEAVE_QUESTION = '저장하지 않은 내용이 있어요.닫을까요?';

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('고친 게 없으면 묻지 않고 닫아요', async () => {
    // given
    await open();

    // when
    await click(cancelButton());

    // then
    expect(dialog()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('고친 게 있으면 묻고, [계속 쓰기]를 고르면 그대로예요', async () => {
    // given
    await open();
    await type(titleInput(), '새 제목');

    // when
    await click(cancelButton());

    // then
    expect(dialog().textContent).toContain(LEAVE_QUESTION);
    expect(onClose).not.toHaveBeenCalled();

    // when
    await click(dialogButton('계속 쓰기'));

    // then
    expect(dialog()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(titleInput().value).toBe('새 제목');
  });

  test('확인하면 임시본도 지우고 닫아요', async () => {
    // given
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await open();
    await type(titleInput(), '새 제목');
    await act(async () => vi.advanceTimersByTime(500));
    expect(readDraft('u1', DATE)).not.toBeNull();

    // when
    await click(cancelButton());
    await click(dialogButton('닫기'));

    // then
    expect(readDraft('u1', DATE)).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('확인하고 바로 편집기가 사라져도 임시본을 남기지 않아요', async () => {
    // given
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await open();
    await type(titleInput(), '새 제목');

    // when: 0.5초가 지나기 전에 취소하고, 카드가 닫혀요
    await click(cancelButton());
    await click(dialogButton('닫기'));
    await act(async () => root.render(<div />));

    // then
    expect(readDraft('u1', DATE)).toBeNull();
  });

  test('고치기 전 내용으로 돌아가고 닫아요', async () => {
    // given
    await open();
    await type(titleInput(), '새 제목');
    await type(tagInput(), '여름');
    await press(tagInput(), 'Enter');
    await type(tagInput(), '겨울');

    // when
    await click(cancelButton());
    await click(dialogButton('닫기'));

    // then
    expect(titleInput().value).toBe(post.title);
    expect(tagTexts()).toEqual(post.tags);
    expect(tagInput().value).toBe('');
    expect(saveButton().disabled).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(savePost).not.toHaveBeenCalled();
  });

  test('저장 실패 뒤 취소하면, 다시 고쳐도 실패 안내가 보이지 않아요', async () => {
    // given
    vi.mocked(savePost).mockRejectedValue({ status: 500, code: 'x', message: '실패' });
    await open();
    await type(titleInput(), '새 제목');
    await click(saveButton());

    // when
    await click(cancelButton());
    await click(dialogButton('닫기'));

    // then
    expect(container.textContent).not.toContain('저장하지 못했어요');

    // when
    await type(titleInput(), '또 고침');

    // then
    expect(container.textContent).not.toContain('저장하지 못했어요');
  });

  test('저장 실패 뒤 닫았다 다시 열어 고쳐도 실패 안내가 보이지 않아요', async () => {
    // given
    vi.mocked(savePost).mockRejectedValue({ status: 500, code: 'x', message: '실패' });
    await open();
    await type(titleInput(), '새 제목');
    await click(saveButton());
    await act(async () => root.render(null));

    // when
    await open();
    await type(titleInput(), '또 고침');

    // then
    expect(container.textContent).not.toContain('저장하지 못했어요');
  });
});

describe('임시 보관', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const pass = (ms) => act(async () => vi.advanceTimersByTime(ms));
  const findText = (text) => container.textContent.includes(text);

  /** 서버 글(10:00 저장)과 견줄 임시본을 저장소에 바로 넣어요. */
  function storeDraft(userId, savedAt, title = '맡겨 둔 제목') {
    localStorage.setItem(
      `post-draft:${userId}:${DATE}`,
      JSON.stringify({ title, body: post.body, tags: post.tags, photoIds: post.photoIds, savedAt }),
    );
  }

  test('고치면 0.5초 뒤에 임시본이 생겨요', async () => {
    // given
    await open();

    // when
    await type(titleInput(), '새 제목');
    await pass(499);

    // then
    expect(readDraft('u1', DATE)).toBeNull();

    // when
    await pass(1);

    // then
    expect(readDraft('u1', DATE)).toMatchObject({ title: '새 제목', body: post.body });
  });

  test('저장에 성공하면 임시본이 지워져요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await type(titleInput(), '새 제목');
    await pass(500);
    expect(readDraft('u1', DATE)).not.toBeNull();

    // when
    await click(saveButton());

    // then
    expect(readDraft('u1', DATE)).toBeNull();
  });

  test('서버 글보다 새로운 임시본이 있으면 묻고, [불러오기]하면 그 내용으로 채워요', async () => {
    // given
    storeDraft('u1', '2025-07-12T11:00:00Z');

    // when
    await open();

    // then
    expect(findText('저장 안 한 글이 있어요')).toBe(true);
    expect(titleInput().value).toBe(post.title);

    // when
    await click(findButton('불러오기'));

    // then
    expect(findText('저장 안 한 글이 있어요')).toBe(false);
    expect(titleInput().value).toBe('맡겨 둔 제목');
    expect(saveButton().disabled).toBe(false);
  });

  test('[버리기]하면 서버 글 그대로이고 임시본이 지워져요', async () => {
    // given
    storeDraft('u1', '2025-07-12T11:00:00Z');
    await open();

    // when
    await click(findButton('버리기'));

    // then
    expect(findText('저장 안 한 글이 있어요')).toBe(false);
    expect(titleInput().value).toBe(post.title);
    expect(readDraft('u1', DATE)).toBeNull();
  });

  test('서버 글보다 오래된 임시본이면 묻지 않아요', async () => {
    // given
    storeDraft('u1', '2025-07-12T09:00:00Z');

    // when
    await open();

    // then
    expect(findText('저장 안 한 글이 있어요')).toBe(false);
  });

  test('다른 계정의 임시본은 보이지 않아요', async () => {
    // given
    storeDraft('u2', '2025-07-12T11:00:00Z');

    // when
    await open();

    // then
    expect(findText('저장 안 한 글이 있어요')).toBe(false);
  });

  test('고친 뒤 0.5초가 지나기 전에 편집기가 사라져도 임시본이 남아요', async () => {
    // given
    await open();
    await type(titleInput(), '새 제목');
    await pass(100);

    // when: 앱 안 링크로 다른 화면에 가요
    await act(async () => root.render(<div />));

    // then
    expect(readDraft('u1', DATE)).toMatchObject({ title: '새 제목' });
  });

  test('다른 계정으로 바뀌면 그 계정의 임시본을 묻고, 이전 계정의 입력은 남기지 않아요', async () => {
    // given
    storeDraft('u1', '2025-07-12T11:00:00Z', 'u1이 맡긴 제목');
    storeDraft('u2', '2025-07-12T11:00:00Z', 'u2가 맡긴 제목');
    await open();
    await click(findButton('불러오기'));
    expect(titleInput().value).toBe('u1이 맡긴 제목');

    // when: 다른 탭에서 u2로 로그인해요
    await act(async () => useAuthStore.setState({ user: { id: 'u2' } }));

    // then
    expect(titleInput().value).toBe(post.title);
    expect(findText('저장 안 한 글이 있어요')).toBe(true);

    // when
    await click(findButton('불러오기'));

    // then
    expect(titleInput().value).toBe('u2가 맡긴 제목');
  });

  test('묻는 동안 고쳐도 맡겨 둔 임시본을 덮지 않아요', async () => {
    // given
    storeDraft('u1', '2025-07-12T11:00:00Z');
    await open();

    // when
    await type(titleInput(), '다른 제목');
    await pass(500);

    // then
    expect(readDraft('u1', DATE).title).toBe('맡겨 둔 제목');
  });

  test('로그인이 풀린 뒤에는 임시본을 쓰지 않아요', async () => {
    // given
    await open();
    await type(titleInput(), '새 제목');

    // when
    await act(async () => useAuthStore.setState({ user: null }));
    await pass(500);

    // then
    expect(localStorage.length).toBe(0);
  });

  test('localStorage가 오류를 던져도 고치고 저장할 수 있어요', async () => {
    // given
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    vi.mocked(savePost).mockResolvedValue();
    await open();

    // when
    await type(titleInput(), '새 제목');
    await pass(500);
    await click(saveButton());

    // then
    expect(savePost).toHaveBeenCalledWith(expect.objectContaining({ title: '새 제목' }));
    expect(findText('저장됨 · 방금')).toBe(true);
  });
});

describe('떠나기', () => {
  /** 탭을 닫거나 새로고침할 때처럼 beforeunload를 보내고, 막았는지 돌려줘요. */
  function leavePage() {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  test('고친 게 있을 때만 탭 닫기·새로고침을 막아요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await open();

    // then
    expect(leavePage()).toBe(false);

    // when
    await type(titleInput(), '새 제목');

    // then
    expect(leavePage()).toBe(true);

    // when
    await click(saveButton());

    // then
    expect(leavePage()).toBe(false);
  });

  test('편집기가 닫히면 더 막지 않아요', async () => {
    // given
    await open();
    await type(titleInput(), '새 제목');

    // when
    await act(async () => root.render(null));

    // then
    expect(leavePage()).toBe(false);
  });
});

describe('사진', () => {
  const DAY_PHOTOS = [
    { id: 'p_a', fileKey: null, fileName: 'A.JPG', takenAt: '2025-07-12T10:00:00' },
    { id: 'p_b', fileKey: null, fileName: 'B.JPG', takenAt: '2025-07-12T11:00:00' },
    { id: 'p_c', fileKey: null, fileName: 'C.JPG', takenAt: '2025-07-12T12:00:00' },
  ];

  const openWithPhotos = (posts = [post], dayPhotos = DAY_PHOTOS) => open(posts, { dayPhotos });
  const selectedLabels = () =>
    [...container.querySelectorAll('button[aria-pressed="true"]')].map((button) =>
      button.getAttribute('aria-label'),
    );
  const photoButtons = () => [...container.querySelectorAll('button[aria-pressed]')];

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('새 글은 그날 사진이 모두 골라져 있고 저장이 꺼져 있어요', async () => {
    // when
    await openWithPhotos([]);

    // then
    expect(selectedLabels()).toEqual(['사진 A.JPG 빼기', '사진 B.JPG 빼기', '사진 C.JPG 빼기']);
    expect(saveButton().disabled).toBe(true);
  });

  test('글이 있으면 그 photoIds 순서로 골라져 있고, 그날 사진이 아닌 ID는 빠져요', async () => {
    // when
    await openWithPhotos([{ ...post, photoIds: ['p_gone', 'p_c', 'p_a'] }]);

    // then
    expect(selectedLabels()).toEqual(['사진 C.JPG 빼기', '사진 A.JPG 빼기']);
    expect(saveButton().disabled).toBe(true);
  });

  test('순서를 바꾸고 사진을 넣으면 저장이 켜지고, 그 순서로 저장해요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await openWithPhotos();

    // when
    await click(container.querySelector('[aria-label="B.JPG 앞으로"]'));
    await click(container.querySelector('[aria-label="사진 C.JPG 넣기"]'));

    // then
    expect(saveButton().disabled).toBe(false);

    // when
    await click(saveButton());

    // then
    expect(savePost).toHaveBeenCalledWith(
      expect.objectContaining({ photoIds: ['p_b', 'p_a', 'p_c'] }),
    );
  });

  test('사진은 한 장까지만 뺄 수 있어서 빈 목록으로 저장되지 않아요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await openWithPhotos();

    // when
    await click(container.querySelector('[aria-label="사진 A.JPG 빼기"]'));

    // then
    expect(container.querySelector('[aria-label="사진 B.JPG 빼기"]').disabled).toBe(true);

    // when
    await click(saveButton());

    // then
    expect(savePost).toHaveBeenCalledWith(expect.objectContaining({ photoIds: ['p_b'] }));
  });

  test('그날 사진이 없으면 사진 칸이 없고 photoIds는 글 그대로예요', async () => {
    // given
    vi.mocked(savePost).mockResolvedValue();
    await openWithPhotos([post], []);

    // when
    await type(titleInput(), '새 제목');
    await click(saveButton());

    // then
    expect(photoButtons()).toEqual([]);
    expect(container.textContent).not.toContain('사진');
    expect(savePost).toHaveBeenCalledWith(expect.objectContaining({ photoIds: post.photoIds }));
  });

  describe('직접 넣은 사진(extraPhotos, #299)', () => {
    const EXTRA = { id: 'p_x', fileKey: null, fileName: 'X.JPG', takenAt: null };
    const withExtra = (posts) => open(posts, { dayPhotos: DAY_PHOTOS, extraPhotos: [EXTRA] });

    test('새 글은 그날 사진만 골라져 있고, 직접 넣은 사진은 맨 뒤에 안 골라진 채 있어요', async () => {
      // when
      await withExtra([]);

      // then
      expect(selectedLabels()).toEqual(['사진 A.JPG 빼기', '사진 B.JPG 빼기', '사진 C.JPG 빼기']);
      expect(photoButtons().at(-1).getAttribute('aria-label')).toBe(
        '사진 X.JPG 넣기 (직접 넣은 사진)',
      );
      expect(saveButton().disabled).toBe(true);
    });

    test('글에 붙은 직접 넣은 사진은 골라진 채 열리고, 저장해도 빠지지 않아요', async () => {
      // given
      vi.mocked(savePost).mockResolvedValue();
      await withExtra([{ ...post, photoIds: ['p_x', 'p_a'] }]);

      // then
      expect(selectedLabels()).toEqual(['사진 X.JPG 빼기 (직접 넣은 사진)', '사진 A.JPG 빼기']);
      expect(saveButton().disabled).toBe(true);

      // when
      await type(titleInput(), '새 제목');
      await click(saveButton());

      // then
      expect(savePost).toHaveBeenCalledWith(expect.objectContaining({ photoIds: ['p_x', 'p_a'] }));
    });

    test('그날 사진이 없어도 직접 넣은 사진이 있으면 사진 칸이 있고, 골라서 저장할 수 있어요', async () => {
      // given
      vi.mocked(savePost).mockResolvedValue();
      await open([], { dayPhotos: [], extraPhotos: [EXTRA] });

      // then
      expect(photoButtons()).toHaveLength(1);

      // when
      await click(container.querySelector('[aria-label="사진 X.JPG 넣기 (직접 넣은 사진)"]'));
      await click(saveButton());

      // then
      expect(savePost).toHaveBeenCalledWith(expect.objectContaining({ photoIds: ['p_x'] }));
    });
  });

  test('저장 중에는 사진 버튼이 꺼져요', async () => {
    // given
    const request = deferred();
    vi.mocked(savePost).mockReturnValue(request.promise);
    await openWithPhotos();
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(photoButtons()).toHaveLength(3);
    expect(photoButtons().every((button) => button.disabled)).toBe(true);

    // cleanup
    await act(async () => request.resolve());
  });

  test('임시본을 불러오면 고른 사진도 돌아오고, 그날 사진이 아닌 ID는 빠져요', async () => {
    // given
    localStorage.setItem(
      `post-draft:u1:${DATE}`,
      JSON.stringify({
        title: post.title,
        body: post.body,
        tags: post.tags,
        photoIds: ['p_gone', 'p_c'],
        savedAt: '2025-07-12T11:00:00Z',
      }),
    );
    await openWithPhotos();

    // when
    await click(findButton('불러오기'));

    // then
    expect(selectedLabels()).toEqual(['사진 C.JPG 빼기']);
  });
});

describe('지우기', () => {
  const DELETE_QUESTION = '이 글을 지울까요?되돌릴 수 없어요.';
  const deleteButton = () => findButton('글 지우기');

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('새 글에는 [글 지우기]가 없어요', async () => {
    // when
    await open([]);

    // then
    expect(deleteButton()).toBeUndefined();
  });

  test('묻고, [취소]를 고르면 지우지 않아요', async () => {
    // given
    await open();

    // when
    await click(deleteButton());

    // then
    expect(dialog().textContent).toContain(DELETE_QUESTION);

    // when
    await click(dialogButton('취소'));

    // then
    expect(dialog()).toBeNull();
    expect(removePost).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('묻는 중에 다른 계정으로 바뀌면 확인 창을 닫아요', async () => {
    // given
    await open();
    await click(deleteButton());

    // when
    await act(async () => useAuthStore.setState({ user: { id: 'u2' } }));

    // then: 이전 계정에서 띄운 확인으로 새 계정의 글을 지우지 않아요
    expect(dialog()).toBeNull();
    expect(removePost).not.toHaveBeenCalled();
  });

  test('확인하면 지우고, 임시본도 지우고 닫아요', async () => {
    // given
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.mocked(removePost).mockResolvedValue(true);
    await open();
    await type(titleInput(), '고치던 제목');
    await act(async () => vi.advanceTimersByTime(500));
    expect(readDraft('u1', DATE)).not.toBeNull();

    // when
    await click(deleteButton());
    await click(dialogButton('지우기'));
    await act(async () => vi.advanceTimersByTime(500));

    // then
    expect(removePost).toHaveBeenCalledWith(post.id);
    expect(usePostStore.getState().byDate[DATE]).toBeUndefined();
    expect(readDraft('u1', DATE)).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('지우는 중에는 지우는 중…이고 입력과 버튼이 모두 꺼져요', async () => {
    // given
    const request = deferred();
    vi.mocked(removePost).mockReturnValue(request.promise);
    await open();

    // when
    await click(deleteButton());
    await click(dialogButton('지우기'));

    // then
    expect(container.textContent).toContain('지우는 중…');
    expect(titleInput().disabled).toBe(true);
    expect(bodyInput().disabled).toBe(true);
    expect(tagInput().disabled).toBe(true);
    expect(cancelButton().disabled).toBe(true);
    expect(deleteButton().disabled).toBe(true);

    // cleanup
    await act(async () => request.resolve(true));
  });

  test('저장 중에는 [글 지우기]가 꺼져요', async () => {
    // given
    const request = deferred();
    vi.mocked(savePost).mockReturnValue(request.promise);
    await open();
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(deleteButton().disabled).toBe(true);

    // cleanup
    await act(async () => request.resolve());
  });

  test('지우기에 실패한 뒤 저장하는 중에는 지우기 [다시 시도]를 누를 수 없어요', async () => {
    // given
    vi.mocked(removePost).mockRejectedValueOnce({ status: 0, code: 'REMOVE_FAILED', message: 'x' });
    const request = deferred();
    vi.mocked(savePost).mockReturnValue(request.promise);
    await open();
    await click(deleteButton());
    await click(dialogButton('지우기'));
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    const retry = findButton('다시 시도');
    expect(retry === undefined || retry.disabled).toBe(true);

    // cleanup
    await act(async () => request.resolve());
  });

  test('저장됨을 보여 주는 동안에는 [글 지우기]가 꺼져요', async () => {
    // given
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(container.textContent).toContain('저장됨 · 방금');
    expect(deleteButton().disabled).toBe(true);
  });

  test('지우기에 실패한 뒤 다른 계정으로 바뀌면 지우기 [다시 시도]가 사라져요', async () => {
    // given
    vi.mocked(removePost).mockRejectedValueOnce({ status: 0, code: 'REMOVE_FAILED', message: 'x' });
    await open();
    await click(deleteButton());
    await click(dialogButton('지우기'));
    expect(container.textContent).toContain('지우지 못했어요');

    // when: 다른 탭에서 u2로 로그인해요
    await act(async () => useAuthStore.setState({ user: { id: 'u2' } }));

    // then
    expect(container.textContent).not.toContain('지우지 못했어요');
    expect(findButton('다시 시도')).toBeUndefined();
  });

  test('지우는 중에 다른 계정으로 바뀌면, 이전 계정의 지우기가 끝나도 편집기를 닫지 않아요', async () => {
    // given
    const request = deferred();
    vi.mocked(removePost).mockReturnValue(request.promise);
    await open();
    await click(deleteButton());
    await click(dialogButton('지우기'));

    // when
    await act(async () => useAuthStore.setState({ user: { id: 'u2' } }));
    await act(async () => request.resolve(true));

    // then
    expect(onClose).not.toHaveBeenCalled();
  });

  test('지우기에 실패한 뒤 고쳐서 저장하면 지우기 실패 안내가 사라져요', async () => {
    // given
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.mocked(removePost).mockRejectedValueOnce({ status: 0, code: 'REMOVE_FAILED', message: 'x' });
    vi.mocked(savePost).mockResolvedValue();
    await open();
    await click(deleteButton());
    await click(dialogButton('지우기'));
    await type(titleInput(), '새 제목');

    // when
    await click(saveButton());

    // then
    expect(container.textContent).toContain('저장됨 · 방금');
    expect(container.textContent).not.toContain('지우지 못했어요');
    expect(findButton('다시 시도')).toBeUndefined();
  });

  test('지우는 중에는 저장 안 한 글의 [불러오기]·[버리기]도 꺼져요', async () => {
    // given
    localStorage.setItem(
      `post-draft:u1:${DATE}`,
      JSON.stringify({ ...post, title: '맡겨 둔 제목', savedAt: '2025-07-12T11:00:00Z' }),
    );
    const request = deferred();
    vi.mocked(removePost).mockReturnValue(request.promise);
    await open();
    expect(container.textContent).toContain('저장 안 한 글이 있어요');

    // when
    await click(deleteButton());
    await click(dialogButton('지우기'));

    // then
    expect(findButton('불러오기').disabled).toBe(true);
    expect(findButton('버리기').disabled).toBe(true);

    // cleanup
    await act(async () => request.resolve(true));
  });

  test('실패하면 글이 그대로이고, [다시 시도]가 다시 지워요', async () => {
    // given
    vi.mocked(removePost).mockRejectedValueOnce({ status: 0, code: 'REMOVE_FAILED', message: 'x' });
    await open();

    // when
    await click(deleteButton());
    await click(dialogButton('지우기'));

    // then
    expect(container.textContent).toContain('지우지 못했어요');
    expect(titleInput().value).toBe(post.title);
    expect(onClose).not.toHaveBeenCalled();

    // when
    vi.mocked(removePost).mockResolvedValueOnce(true);
    await click(findButton('다시 시도'));

    // then
    expect(removePost).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
