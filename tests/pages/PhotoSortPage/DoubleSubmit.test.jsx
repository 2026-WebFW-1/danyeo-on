import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import PlacedRow from '@/pages/PhotoSortPage/PlacedRow';
import UnlocatedGroup from '@/pages/PhotoSortPage/UnlocatedGroup';

vi.mock('@/hooks/usePhoto', () => ({ usePhoto: () => null }));

// 같은 순간에 온 두 번째 누름은 다시 그리기 전이라 disabled로 못 막아요(#300).
// 그래서 act 안에서 click()을 연달아 불러, 그리기 전에 두 번 닿게 해요.

const GROUP = { key: '2026-01-11', date: '2026-01-11', photos: [{ id: 'p1', fileKey: null }] };
const OPTION = {
  id: 's1',
  city: '시드니',
  country: '호주',
  from: '2026-01-10',
  to: '2026-01-14',
  dateRange: '2026.01.10 — 01.14',
  photoCount: 3,
  coverFileKey: null,
  anchorPhotoId: 'p_anchor',
};
const PLACED = {
  key: 'c1',
  correctionIds: ['c1'],
  photos: [{ id: 'p1', fileKey: null }],
  city: '시드니',
  dateRange: '2026.01.10 — 01.14',
};

let container;
let root;

const buttonByText = (text) =>
  [...container.querySelectorAll('button')].find((button) => button.textContent === text);

/** 끝나지 않는 요청이에요. 요청 중인 채로 두 번째 누름을 보내려고요. */
const pending = () => vi.fn(() => new Promise(() => {}));

async function renderGroup(props) {
  await act(async () =>
    root.render(
      <UnlocatedGroup
        group={GROUP}
        stopOptions={[OPTION]}
        canEdit
        onExclude={pending()}
        {...props}
      />,
    ),
  );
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

describe('같은 순간에 두 번 눌러도 한 번만 보내요', () => {
  test('[이 지점에 넣기]는 onPlace를 한 번만 불러요', async () => {
    const onPlace = pending();
    await renderGroup({ onPlace });
    await act(async () => buttonByText('지점에 넣기').click());
    await act(async () => container.querySelector('input[type="radio"]').click());

    await act(async () => {
      const confirm = buttonByText('이 지점에 넣기');
      confirm.click();
      confirm.click();
    });

    expect(onPlace).toHaveBeenCalledTimes(1);
  });

  test('[타임라인에서 제외]는 onExclude를 한 번만 불러요', async () => {
    const onExclude = pending();
    await renderGroup({ onPlace: pending(), onExclude });

    await act(async () => {
      const exclude = buttonByText('타임라인에서 제외');
      exclude.click();
      exclude.click();
    });

    expect(onExclude).toHaveBeenCalledTimes(1);
  });

  test('제외가 진행 중이면 넣기는 막혀요', async () => {
    const onPlace = pending();
    const onExclude = pending();
    await renderGroup({ onPlace, onExclude });
    await act(async () => buttonByText('지점에 넣기').click());
    await act(async () => container.querySelector('input[type="radio"]').click());
    const confirm = buttonByText('이 지점에 넣기');

    await act(async () => {
      buttonByText('타임라인에서 제외').click();
      confirm.click();
    });

    expect(onExclude).toHaveBeenCalledTimes(1);
    expect(onPlace).not.toHaveBeenCalled();
  });

  test('실패한 뒤에는 다시 보낼 수 있어요', async () => {
    const onExclude = vi.fn().mockRejectedValueOnce(new Error('실패')).mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderGroup({ onPlace: pending(), onExclude });

    await act(async () => buttonByText('타임라인에서 제외').click());
    await act(async () => buttonByText('타임라인에서 제외').click());

    expect(onExclude).toHaveBeenCalledTimes(2);
  });

  test('[되돌리기]는 onUndo를 한 번만 불러요', async () => {
    const onUndo = pending();
    await act(async () => root.render(<PlacedRow group={PLACED} canEdit onUndo={onUndo} />));

    await act(async () => {
      const undo = buttonByText('되돌리기');
      undo.click();
      undo.click();
    });

    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
