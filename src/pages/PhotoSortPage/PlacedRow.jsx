import { useRef, useState } from 'react';

import PhotoGridCell from '@/components/common/PhotoGridCell';
import { SORT_THUMB_COUNT } from '@/constants/photoSort';

/**
 * "지점에 넣은 사진"의 한 줄이에요. 사진 미리보기 | 넣은 지점 · 장수 | [되돌리기].
 *
 * 호출: PlacedList가 넣은 묶음마다 그려요.
 * <PlacedRow group={group} canEdit onUndo={(group) => ...} />
 *
 * 의도:
 *  - [되돌리기]는 그 묶음을 넣은 place 보정을 지워요. 같은 요청이 두 번 저장돼 똑같이 겹친 보정도 한 번에 지워요(#300).
 *    요청 중에 온 누름은 무시해요. 사진은 여행을 다시 정리한 뒤 위치 확인 필요로 돌아와요.
 *  - 넣은 지점의 사진을 모두 빼거나 그곳을 집으로 지정하면 지점이 여행에서 사라져요. 그때도 줄을 남겨 되돌릴 수 있게 하고,
 *    지점 이름 대신 사정을 적어요.
 *  - 요청 중 · 실패는 이 줄에서만 쓰는 값이라 여기 둬요.
 *
 * @param {object} props
 * @param {import('@/utils/photoSort').PlacedGroup} props.group
 * @param {boolean} props.canEdit 보정을 다 불러왔을 때만 true
 * @param {(group: import('@/utils/photoSort').PlacedGroup) => Promise<unknown>} props.onUndo 실패하면 던져요
 */
export default function PlacedRow({ group, canEdit, onUndo }) {
  const [isWorking, setIsWorking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  // 같은 순간에 온 두 번째 누름은 다시 그리기 전이라 isWorking으로는 못 막아요. ref로 바로 막아요(#300).
  const isRunningRef = useRef(false);
  const thumbs = group.photos.slice(0, SORT_THUMB_COUNT);
  const place = group.city ?? '지금은 없는 지점';

  const handleUndo = async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setIsWorking(true);
    setHasFailed(false);
    try {
      await onUndo(group);
    } catch (error) {
      console.error(error);
      setHasFailed(true);
    } finally {
      isRunningRef.current = false;
      setIsWorking(false);
    }
  };

  return (
    <li className="flex items-center gap-6 border-t border-line py-4">
      <div className="flex w-59 shrink-0 gap-2">
        {thumbs.map((photo) => (
          <div key={photo.id} className="w-16">
            <PhotoGridCell fileKey={photo.fileKey} index={0} />
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-md font-bold text-ink">
          {group.city ? (
            <>
              {group.city} <span className="font-normal text-muted">{group.dateRange}</span>
            </>
          ) : (
            '넣은 지점이 지금은 여행에 없어요(집이 됐거나 그곳 사진을 모두 뺐어요)'
          )}
        </p>
        <p className="text-sm text-muted">사진 {group.photos.length}장</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={!canEdit || isWorking}
          aria-label={`${place}에 넣은 사진 ${group.photos.length}장 되돌리기`}
          className="border border-ink bg-white px-5 py-2.5 text-md font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:border-line disabled:bg-line disabled:text-dim"
        >
          {isWorking ? '되돌리는 중…' : '되돌리기'}
        </button>
        {hasFailed && (
          <p role="alert" className="text-sm text-accent">
            되돌리지 못했어요. 다시 눌러 주세요.
          </p>
        )}
      </div>
    </li>
  );
}
