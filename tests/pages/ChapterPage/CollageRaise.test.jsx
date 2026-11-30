import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';

import CollageItem from '@/pages/ChapterPage/CollageItem';
import '@/styles/global.css';

// 콜라주에서 마우스를 올린 사진 · 글을 맨 위로 올리기(#318).
// 실제 스타일(global.css)을 읽고, 두 조각이 겹친 곳에서 맨 위에 있는 요소가 무엇인지 봐요.

const PHOTO = { id: 'p1', fileKey: 'public:/photos/tokyo-1.webp' };
const POST = {
  id: 'post_1',
  date: '2025-07-12',
  title: '카필라노 흔들다리',
  body: '다리 위에서는 걸음이 저절로 느려졌다.',
};

// 아래 조각(왼쪽)과 위 조각(오른쪽)이 x 100~200에서 겹쳐요. 나중에 그린 조각이 위예요.
const below = (item) => ({ key: 'below', x: 0, y: 0, width: 200, height: 200, rotate: 0, ...item });
const above = (item) => ({
  key: 'above',
  x: 100,
  y: 0,
  width: 200,
  height: 200,
  rotate: 0,
  ...item,
});

const PHOTO_ITEM = { kind: 'photo', photo: PHOTO };
const HERO_ITEM = { kind: 'hero', post: POST, photo: PHOTO };
const CARD_ITEM = { kind: 'card', post: POST };
const MEMO_ITEM = { kind: 'memo', text: '수상비행기 터미널 앞에서' };
const STICKER_ITEM = { kind: 'sticker', label: '개스타운', size: 'medium' };

let container;
let root;

// CI는 여러 테스트 파일을 한 브라우저에서 돌려서, 앞 테스트가 남긴 마우스 커서가 조각 위에 있을 수 있어요(#314).
// 그러면 올리기 전인데도 조각이 올라와 있어서, 그린 뒤에 마우스를 먼저 조각 밖으로 옮겨요.
const renderPair = async (lower, upper) => {
  await act(async () =>
    root.render(
      <>
        <div className="relative h-50 w-75">
          <CollageItem item={below(lower)} onOpenPhoto={() => {}} onEdit={() => {}} />
          <CollageItem item={above(upper)} onOpenPhoto={() => {}} onEdit={() => {}} />
        </div>
        {/* 펼쳐진 카드가 덮지 않게 조각들의 오른쪽에 둬요. */}
        <div data-away className="fixed top-0 left-100 size-20" />
      </>,
    ),
  );
  await userEvent.hover(container.querySelector('[data-away]'));
};

const pieces = () => {
  const [lower, upper] = container.firstElementChild.children;
  return { lower, upper };
};

// 두 조각이 겹친 곳(x 150)에서 맨 위에 있는 요소가 이 조각 안에 있는지 봐요.
const isOnTopAtOverlap = (piece) => {
  const rect = container.getBoundingClientRect();
  return piece.contains(document.elementFromPoint(rect.left + 150, rect.top + 100));
};

// 마우스를 조각 밖(옆에 둔 빈 칸)으로 옮겨요.
const moveMouseAway = () => userEvent.hover(container.querySelector('[data-away]'));

// 아래 조각의 가려지지 않은 곳(x 50)에 마우스를 올려요.
const hoverLower = () => userEvent.hover(pieces().lower, { position: { x: 50, y: 100 } });

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  container.style.cssText = 'position: fixed; top: 0; left: 0';
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  // 마우스가 조각 위에 남아 있으면 다른 테스트의 hover 상태에 영향을 줘요.
  await moveMouseAway();
  await act(async () => root.unmount());
  container.remove();
});

describe('콜라주에서 마우스를 올린 사진 · 글을 맨 위로 올리기 (#318)', () => {
  test('마우스를 올리기 전에는 나중에 그린 조각이 위예요', async () => {
    await renderPair(PHOTO_ITEM, CARD_ITEM);

    expect(isOnTopAtOverlap(pieces().upper)).toBe(true);
  });

  test('가려진 사진에 마우스를 올리면 그 사진이 맨 위로 와요', async () => {
    await renderPair(PHOTO_ITEM, CARD_ITEM);

    await hoverLower();

    expect(isOnTopAtOverlap(pieces().lower)).toBe(true);
  });

  test('마우스를 떼면 원래 순서로 돌아가요', async () => {
    await renderPair(PHOTO_ITEM, CARD_ITEM);

    await hoverLower();
    await moveMouseAway();

    expect(isOnTopAtOverlap(pieces().upper)).toBe(true);
  });

  test('사진이 든 hero 카드도 마우스를 올리면 맨 위로 와요', async () => {
    await renderPair(HERO_ITEM, PHOTO_ITEM);

    await hoverLower();

    expect(isOnTopAtOverlap(pieces().lower)).toBe(true);
  });

  test('키보드로 사진에 초점이 가도 맨 위로 와요', async () => {
    await renderPair(PHOTO_ITEM, CARD_ITEM);

    await act(async () => pieces().lower.querySelector('button').focus());

    expect(isOnTopAtOverlap(pieces().lower)).toBe(true);
  });

  test.each([
    ['글 카드', CARD_ITEM],
    ['메모 카드', MEMO_ITEM],
  ])('가려진 %s에 마우스를 올려도 맨 위로 와요', async (_name, item) => {
    await renderPair(item, PHOTO_ITEM);

    await hoverLower();

    expect(isOnTopAtOverlap(pieces().lower)).toBe(true);
  });

  test('스티커는 마우스를 올려도 순서가 그대로예요', async () => {
    await renderPair(STICKER_ITEM, PHOTO_ITEM);

    await userEvent.hover(pieces().lower, { position: { x: 10, y: 10 } });

    expect(pieces().lower.matches(':hover')).toBe(true);
    expect(getComputedStyle(pieces().lower).zIndex).toBe('auto');
  });
});

// 줄 수 제한이 걸려 있으면 글이 칸보다 길어서 잘려요.
const isClipped = (element) => element.scrollHeight > element.clientHeight + 1;
const LONG_TEXT = '공항에서 스카이트레인을 타고 다운타운까지 30분. '.repeat(12);
const LONG_POST = {
  ...POST,
  title: '카필라노 흔들다리를 건너고 숲길을 한참 걸은 날 '.repeat(3),
  body: LONG_TEXT,
};

describe('콜라주에서 마우스를 올린 글을 끝까지 펼치기 (#318)', () => {
  test.each([
    ['메모 카드', { kind: 'memo', text: LONG_TEXT }, 'p'],
    ['글 카드의 본문', { kind: 'card', post: LONG_POST }, 'p.text-lg'],
    ['글 카드의 제목', { kind: 'card', post: LONG_POST }, 'h2'],
    ['hero 카드의 본문', { kind: 'hero', post: LONG_POST, photo: PHOTO }, 'p.text-lg'],
  ])('%s은(는) 잘려 있다가 마우스를 올리면 끝까지 보여요', async (_name, item, selector) => {
    await renderPair(item, PHOTO_ITEM);
    const text = pieces().lower.querySelector(selector);

    expect(isClipped(text)).toBe(true);

    await userEvent.hover(pieces().lower, { position: { x: 50, y: 20 } });

    expect(isClipped(text)).toBe(false);
  });

  test('마우스를 떼면 다시 잘려요', async () => {
    await renderPair({ kind: 'memo', text: LONG_TEXT }, PHOTO_ITEM);
    const text = pieces().lower.querySelector('p');

    await userEvent.hover(pieces().lower, { position: { x: 50, y: 20 } });
    await moveMouseAway();

    expect(isClipped(text)).toBe(true);
  });

  test('키보드로 글 카드에 초점이 가도 끝까지 보여요', async () => {
    await renderPair({ kind: 'card', post: LONG_POST }, PHOTO_ITEM);
    const piece = pieces().lower;

    await act(async () => piece.querySelector('button').focus());

    expect(isClipped(piece.querySelector('p.text-lg'))).toBe(false);
  });

  test('아주 긴 글은 카드가 끝없이 길어지지 않고 본문 칸 안에서 스크롤해요', async () => {
    await renderPair({ kind: 'memo', text: LONG_TEXT.repeat(10) }, PHOTO_ITEM);
    const scroller = pieces().lower.querySelector('p').parentElement;

    await userEvent.hover(pieces().lower, { position: { x: 50, y: 20 } });

    expect(getComputedStyle(scroller).overflowY).toBe('auto');
    expect(scroller.clientHeight).toBeLessThanOrEqual(360);
    expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
  });
});
