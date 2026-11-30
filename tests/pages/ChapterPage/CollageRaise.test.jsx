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

const renderPair = (lower, upper) =>
  act(async () =>
    root.render(
      <>
        <div className="relative h-50 w-75">
          <CollageItem item={below(lower)} onOpenPhoto={() => {}} />
          <CollageItem item={above(upper)} onOpenPhoto={() => {}} />
        </div>
        <div data-away className="size-20" />
      </>,
    ),
  );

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
