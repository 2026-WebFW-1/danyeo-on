import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import { PLACED_UNDO_LOCK_MS } from '@/constants/photoSort';
import PlacedList from '@/pages/PhotoSortPage/PlacedList';

const photos = [{ id: 'p1', fileKey: null }];
const group = (key, city) => ({
  key,
  correctionIds: [key],
  photos,
  city,
  dateRange: city && '2026.01.10 — 01.14',
});
const sydney = group('c_sydney', '시드니');
const newYork = group('c_ny', '뉴욕');
const gone = group('c_gone', null);

let container;
let root;

async function render(groups, onUndo, canEdit = true) {
  await act(async () =>
    root.render(<PlacedList groups={groups} canEdit={canEdit} onUndo={onUndo} />),
  );
}

async function click(element) {
  await act(async () => element.click());
}

const buttons = () => [...container.querySelectorAll('button')];
const disabledStates = () => buttons().map((button) => button.disabled);

/** 끝나는 때를 테스트가 정하는 Promise예요. */
function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('PlacedList [되돌리기]의 접근성 이름', () => {
  test('넣은 지점이 사라진 줄은 "지금은 없는 지점에 넣은 사진 N장 되돌리기"예요', async () => {
    await render([gone], vi.fn());

    expect(
      container.querySelector('button[aria-label="지금은 없는 지점에 넣은 사진 1장 되돌리기"]'),
    ).not.toBeNull();
  });

  test('지점이 있는 줄은 "{도시}에 넣은 사진 N장 되돌리기"예요', async () => {
    await render([sydney], vi.fn());

    expect(
      container.querySelector('button[aria-label="시드니에 넣은 사진 1장 되돌리기"]'),
    ).not.toBeNull();
  });
});

describe('PlacedList 연달아 되돌리기 막기', () => {
  test('한 줄을 되돌리는 동안과 끝난 뒤 잠깐은 모든 줄의 [되돌리기]가 잠겨요', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onTestFinished(() => vi.useRealTimers());
    const pending = deferred();
    const onUndo = vi.fn().mockReturnValue(pending.promise);
    await render([sydney, newYork], onUndo);
    expect(disabledStates()).toEqual([false, false]);

    await click(buttons()[0]);

    // 요청 중: 누른 줄은 자기 안내를 보이고, 나머지 줄은 눌리지 않아요.
    expect(buttons()[0].textContent).toBe('되돌리는 중…');
    expect(disabledStates()).toEqual([true, true]);

    await act(async () => pending.resolve());
    await act(async () => vi.advanceTimersByTime(PLACED_UNDO_LOCK_MS - 1));
    expect(disabledStates()).toEqual([true, true]);

    await act(async () => vi.advanceTimersByTime(1));
    expect(disabledStates()).toEqual([false, false]);
    expect(onUndo).toHaveBeenCalledExactlyOnceWith(sydney);
  });

  test('되돌리기가 실패하면 바로 풀리고, 그 줄은 안내와 함께 다시 누를 수 있어요', async () => {
    const onUndo = vi.fn().mockRejectedValueOnce({ code: 'REMOVE_FAILED' }).mockResolvedValue();
    await render([sydney, newYork], onUndo);

    await click(buttons()[0]);

    expect(disabledStates()).toEqual([false, false]);
    expect(container.querySelector('[role="alert"]').textContent).toContain('되돌리지 못했어요');

    await click(buttons()[0]);
    expect(onUndo).toHaveBeenCalledTimes(2);
  });

  test('마지막 줄을 되돌려 목록이 사라져도 오류 없이 끝나고 남는 타이머가 없어요', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onTestFinished(() => vi.useRealTimers());
    const pending = deferred();
    await render([sydney], vi.fn().mockReturnValue(pending.promise));
    await click(buttons()[0]);

    // 되돌리는 중에 줄이 빠져 목록이 사라져요.
    await act(async () => root.render(null));
    await act(async () => pending.resolve());

    expect(vi.getTimerCount()).toBe(0);
  });

  test('목록이 사라지면 잠금 타이머도 지워요', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onTestFinished(() => vi.useRealTimers());
    await render([sydney, newYork], vi.fn().mockResolvedValue());
    await click(buttons()[0]);
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => root.render(null));

    expect(vi.getTimerCount()).toBe(0);
  });
});
