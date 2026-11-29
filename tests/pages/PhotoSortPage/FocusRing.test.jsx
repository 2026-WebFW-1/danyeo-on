import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import '@/styles/global.css';
import PlacedRow from '@/pages/PhotoSortPage/PlacedRow';
import StopPicker from '@/pages/PhotoSortPage/StopPicker';
import UnlocatedGroup from '@/pages/PhotoSortPage/UnlocatedGroup';

// 진짜 CSS를 불러와서, 키보드 초점이 갔을 때 그려지는 윤곽선을 브라우저에서 직접 읽어요.
// Windows Chrome의 기본 초점 표시(0.8px 어두운 선)는 검은 버튼에서 보이지 않아서 정한 표시예요.
const stopOption = {
  id: 's1',
  city: '시드니',
  country: '호주',
  from: '2026-01-10',
  to: '2026-01-14',
  dateRange: '2026.01.10 — 01.14',
  photoCount: 3,
  coverFileKey: null,
  anchorPhotoId: 'p1',
  isOnDate: false,
};
const photos = [{ id: 'p1', fileKey: null }];

let container;
let root;

async function render(element) {
  await act(async () => root.render(element));
}

/** 키보드로 초점을 옮긴 것처럼 만들어요(:focus-visible은 마우스 클릭으로 간 초점에는 안 켜져요). */
async function focusByKeyboard(element) {
  element.focus();
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}{Tab}');
  expect(document.activeElement).toBe(element);
}

/** accent 토큰을 브라우저가 계산한 rgb 값으로 바꿔요. */
function accentColor() {
  const probe = document.createElement('span');
  probe.style.color = 'var(--color-accent)';
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('위치 확인 필요 탭 버튼의 키보드 초점 표시', () => {
  const buttonOf = (name) => container.querySelector(`button[aria-label$="${name}"]`);

  async function expectRing(button) {
    await focusByKeyboard(button);
    const style = getComputedStyle(button);
    expect(style.outlineStyle).toBe('solid');
    expect(style.outlineWidth).toBe('2px');
    expect(style.outlineOffset).toBe('2px');
    expect(style.outlineColor).toBe(accentColor());
  }

  test('[지점에 넣기]와 [타임라인에서 제외]는 2px accent 윤곽선이 떠 있어요', async () => {
    const group = { key: '2026-01-11', date: '2026.01.11', photos };
    await render(
      <UnlocatedGroup
        group={group}
        stopOptions={[stopOption]}
        canEdit
        onPlace={vi.fn()}
        onExclude={vi.fn()}
      />,
    );

    await expectRing(buttonOf('지점에 넣기'));
    await expectRing(buttonOf('타임라인에서 제외'));
  });

  test('열린 뒤의 [닫기]도 같아요', async () => {
    const group = { key: '2026-01-11', date: '2026.01.11', photos };
    await render(
      <UnlocatedGroup
        group={group}
        stopOptions={[stopOption]}
        canEdit
        onPlace={vi.fn()}
        onExclude={vi.fn()}
      />,
    );
    await act(async () => buttonOf('지점에 넣기').click());

    await expectRing(buttonOf('지점 고르기 닫기'));
  });

  test('[이 지점에 넣기]는 2px accent 윤곽선이 떠 있어요', async () => {
    await render(
      <StopPicker
        name="focus"
        options={[stopOption]}
        photoCount={1}
        isWorking={false}
        hasFailed={false}
        onConfirm={vi.fn()}
      />,
    );
    await act(async () => container.querySelector('input[type="radio"]').click());

    await expectRing(
      [...container.querySelectorAll('button')].find((b) => b.textContent === '이 지점에 넣기'),
    );
  });

  test('[되돌리기]는 2px accent 윤곽선이 떠 있어요', async () => {
    const group = {
      key: 'c1',
      correctionIds: ['c1'],
      photos,
      city: '시드니',
      dateRange: '2026.01.10 — 01.14',
    };
    await render(
      <ul>
        <PlacedRow group={group} canEdit onUndo={vi.fn()} />
      </ul>,
    );

    await expectRing(buttonOf('되돌리기'));
  });
});
