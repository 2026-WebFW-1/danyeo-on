import { useEffect, useRef, useState } from 'react';

import { PLACED_UNDO_LOCK_MS } from '@/constants/photoSort';

import PlacedRow from './PlacedRow';

/**
 * 07b 아래의 "지점에 넣은 사진" 목록이에요. 위치 확인 필요에서 지점에 넣은 사진을 넣은 묶음별로 보여 주고 되돌리게 해요.
 *
 * 호출: UnlocatedTab이 넣은 묶음이 있을 때 날짜 묶음 아래에 그려요.
 * <PlacedList groups={placedGroups} canEdit onUndo={(group) => ...} />
 *
 * 의도:
 *  - 넣은 사진은 위치 확인 필요에서 사라지고 여행 사진 사이에 섞여서, 되돌릴 곳을 넣은 자리 가까이에 둬요.
 *  - 피그마에 이 목록의 디자인이 없어서 07b 날짜 묶음과 같은 줄 모양으로 그려요.
 *  - 되돌린 줄이 빠지면 아래 줄이 마우스 아래로 올라와서, 곧바로 이어 누르면 다른 줄이 되돌려져요.
 *    그래서 되돌리는 동안과 끝난 뒤 PLACED_UNDO_LOCK_MS 동안 모든 줄의 [되돌리기]를 잠가요(줄에는 canEdit=false로 알려요).
 *    실패하면 바로 풀어서 그 줄을 다시 누를 수 있게 하고, 던진 오류는 그대로 줄에 넘겨 실패 안내가 뜨게 해요.
 *
 * @param {object} props
 * @param {import('@/utils/photoSort').PlacedGroup[]} props.groups
 * @param {boolean} props.canEdit 보정을 다 불러왔을 때만 true
 * @param {(group: import('@/utils/photoSort').PlacedGroup) => Promise<unknown>} props.onUndo 실패하면 던져요
 */
export default function PlacedList({ groups, canEdit, onUndo }) {
  const [isLocked, setIsLocked] = useState(false);
  const timerRef = useRef(null);
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimeout(timerRef.current);
    };
  }, []);

  const handleUndo = async (group) => {
    clearTimeout(timerRef.current);
    setIsLocked(true);
    try {
      await onUndo(group);
    } catch (error) {
      setIsLocked(false);
      throw error;
    }
    // 마지막 줄을 되돌려 목록이 사라졌으면 풀 일이 없어요.
    if (!isMountedRef.current) return;
    timerRef.current = setTimeout(() => setIsLocked(false), PLACED_UNDO_LOCK_MS);
  };

  return (
    <section aria-labelledby="placed-photos" className="pt-20">
      <h3 id="placed-photos" className="text-2xl font-bold text-ink">
        지점에 넣은 사진
      </h3>
      <p className="pt-2 pb-6 text-md leading-body-md text-muted">
        직접 지점에 넣은 사진이에요. 되돌리면 다시 위치 확인 필요로 돌아와요.
      </p>
      <ul className="flex flex-col">
        {groups.map((group) => (
          <PlacedRow
            key={group.key}
            group={group}
            canEdit={canEdit && !isLocked}
            onUndo={handleUndo}
          />
        ))}
      </ul>
    </section>
  );
}
