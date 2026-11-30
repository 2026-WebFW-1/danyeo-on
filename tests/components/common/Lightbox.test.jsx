import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import Lightbox from '@/components/common/Lightbox';
import '@/styles/global.css';

// 크게 보는 사진 아래의 한 줄 설명(#322). 실제 스타일(global.css)을 읽고 자리를 봐요.

const PHOTOS = [
  { id: 'p1', fileKey: 'public:/photos/vancouver-6.webp' },
  { id: 'p2', fileKey: null },
];
const CAPTION = 'IMG_0186.JPG · 2025.06.28 18:30 · 밴쿠버';
// 사진 둘레에 비워 둔 아래쪽 여백이에요(py-16).
const BOTTOM_PADDING = 64;

let container;
let root;

const render = (props) =>
  act(async () =>
    root.render(
      <Lightbox photos={PHOTOS} index={0} onClose={() => {}} onChange={() => {}} {...props} />,
    ),
  );
const dialog = () => container.querySelector('[role="dialog"]');
const caption = () => dialog().querySelector('p');

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('Lightbox의 사진 설명 (#322)', () => {
  test('caption을 주면 한 줄로 보여 줘요', async () => {
    await render({ caption: CAPTION });

    expect(caption().textContent).toBe(CAPTION);
  });

  test('caption이 없으면 설명을 그리지 않아요', async () => {
    await render();

    expect(caption()).toBeNull();
  });

  test('설명은 사진 아래 여백 안에 놓여서 사진을 가리지 않아요', async () => {
    await render({ caption: CAPTION });

    const box = dialog().getBoundingClientRect();
    const rect = caption().getBoundingClientRect();
    expect(rect.top).toBeGreaterThanOrEqual(box.bottom - BOTTOM_PADDING);
    expect(rect.bottom).toBeLessThanOrEqual(box.bottom);
  });

  test('긴 설명은 줄을 바꾸지 않고 끝을 줄여요', async () => {
    await render({ caption: CAPTION });
    const oneLineHeight = caption().getBoundingClientRect().height;

    await render({ caption: `${CAPTION} · `.repeat(30) });

    expect(caption().getBoundingClientRect().height).toBe(oneLineHeight);
    expect(caption().scrollWidth).toBeGreaterThan(caption().clientWidth);
  });

  test('설명 위를 눌러도 뒷배경을 누른 것처럼 닫혀요', async () => {
    let closed = 0;
    await render({ caption: CAPTION, onClose: () => (closed += 1) });

    const rect = caption().getBoundingClientRect();
    const target = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    await act(async () => target.click());

    expect(target).toBe(dialog());
    expect(closed).toBe(1);
  });
});
