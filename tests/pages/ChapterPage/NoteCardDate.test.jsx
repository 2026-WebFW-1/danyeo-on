import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import NoteCard from '@/pages/ChapterPage/NoteCard';
import '@/styles/global.css';

// 제목 없는 글의 메모 카드에 날짜 표시(#320). 실제 스타일(global.css)을 읽고 줄 수와 카드 높이를 봐요.

const LONG_TEXT = '공항에서 스카이트레인을 타고 다운타운까지 30분. '.repeat(12);
// 피그마 02의 메모 카드 높이예요(본문 4줄).
const MEMO_HEIGHT = 173;

let container;
let root;

const render = (ui) => act(async () => root.render(ui));
const getBody = () => container.querySelector('p.text-lg');
const countLines = (element) =>
  Math.round(element.clientHeight / parseFloat(getComputedStyle(element).lineHeight));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  // 메모 칸의 폭이에요(constants/collage.js의 MEMO_SLOTS).
  container.style.width = '300px';
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('메모 카드의 날짜 (#320)', () => {
  test('글에서 온 메모는 본문 위에 날짜를 보여 줘요', async () => {
    await render(<NoteCard text="제목 없이 적은 짧은 글" date="2025-07-01" onEdit={() => {}} />);

    const [date, body] = container.querySelectorAll('p');
    expect(date.textContent).toBe('2025-07-01');
    expect(body.textContent).toBe('제목 없이 적은 짧은 글');
  });

  test('사진별 글은 그 사진을 찍은 날짜를 보여 줘요', async () => {
    await render(<NoteCard text="수상비행기 터미널 앞에서" photoDate="2025-06-28" />);

    const [date, body] = container.querySelectorAll('p');
    expect(date.textContent).toBe('2025-06-28');
    expect(body.textContent).toBe('수상비행기 터미널 앞에서');
  });

  test('사진별 글은 날짜가 보여도 눌러서 고치는 버튼이 없어요', async () => {
    await render(
      <NoteCard text="수상비행기 터미널 앞에서" photoDate="2025-06-28" onEdit={() => {}} />,
    );

    expect(container.querySelector('button')).toBeNull();
  });

  test('찍은 날짜를 모르는 사진의 글은 본문만 보여 줘요', async () => {
    await render(<NoteCard text="수상비행기 터미널 앞에서" />);

    expect(container.querySelectorAll('p')).toHaveLength(1);
  });

  test('날짜가 있으면 본문은 3줄까지, 없으면 4줄까지 보여 줘요', async () => {
    await render(<NoteCard text={LONG_TEXT} date="2025-07-01" onEdit={() => {}} />);
    expect(countLines(getBody())).toBe(3);

    await render(<NoteCard text={LONG_TEXT} />);
    expect(countLines(getBody())).toBe(4);
  });

  test('날짜가 들어가도 카드가 원래 높이보다 커지지 않아요', async () => {
    await render(<NoteCard text={LONG_TEXT} date="2025-07-01" onEdit={() => {}} />);

    expect(container.firstElementChild.offsetHeight).toBeLessThanOrEqual(MEMO_HEIGHT);
  });

  test('날짜가 있어도 카드 전체를 눌러 고칠 수 있어요', async () => {
    const opened = [];
    await render(
      <NoteCard text="제목 없이 적은 짧은 글" date="2025-07-01" onEdit={(d) => opened.push(d)} />,
    );

    const rect = container.querySelector('p').getBoundingClientRect();
    await act(async () => document.elementFromPoint(rect.left + 5, rect.top + 5).click());

    expect(opened).toEqual(['2025-07-01']);
  });
});
