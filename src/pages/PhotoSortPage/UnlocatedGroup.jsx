import { useRef, useState } from 'react';

import PhotoGridCell from '@/components/common/PhotoGridCell';
import { SORT_GROUP_PREVIEW_COUNT } from '@/constants/photoSort';
import { useInView } from '@/hooks/useInView';
import { sortStopOptions } from '@/utils/photoSort';

import StopPicker from './StopPicker';

/**
 * 07b 위치 확인 필요의 날짜 묶음 하나예요. 날짜 · 장수 | 안내 | [지점에 넣기] · [타임라인에서 제외], 아래로 사진 미리보기.
 *
 * 호출: UnlocatedTab이 묶음마다 그려요.
 * <UnlocatedGroup group={group} stopOptions={stopOptions} canEdit
 *   onPlace={(photoIds, option) => ...} onExclude={(photoIds) => ...} />
 *
 * 의도:
 *  - [지점에 넣기]는 묶음 아래로 내 지점 목록을 펼쳐요(StopPicker). 고르면 묶음의 사진을 모두 그 지점에 넣어요(#291).
 *    넣은 사진은 바로 이 묶음에서 빠지고, 탭 아래 "지점에 넣은 사진"에서 되돌릴 수 있어요.
 *    찍은 날짜가 없는 묶음도 같아요. 지점을 고르면 그 지점이 머문 기간 안에 들어가서 날짜는 따로 받지 않아요.
 *  - 넣는 단위는 날짜 묶음째예요. 한 장씩 고르지는 않아요.
 *  - 고를 지점이 하나도 없으면 [지점에 넣기]를 그리지 않아요.
 *  - [타임라인에서 제외]는 묶음의 사진을 모두 빼요. 뺀 사진은 바로 이 묶음에서 빠지고 제외한 사진 탭에 들어가요.
 *    일부만 실패하면 실패한 사진만 남아서, 다시 누르면 남은 사진만 빼요.
 *  - 피그마 07b의 추정 위치 · 확신 · [모두 ○○로]와, 새 위치를 지도에서 찍는 [직접 지정](C109)은 다루지 않아요.
 *  - 사진은 앞에서부터 SORT_GROUP_PREVIEW_COUNT장만 보여 주고 나머지는 +N으로 적어요. 묶음이 화면 가까이 왔을 때 그려요.
 *  - 요청 중에 온 누름은 무시해요. 버튼의 disabled는 다시 그린 뒤에야 걸려서, 같은 순간에 두 번 눌리면
 *    보정이 두 번 저장돼요. 그래서 ref로 바로 막아요(#300). 지점에 넣기와 제외는 서로의 요청 중에도 막아요.
 *  - 펼침 · 요청 중 · 실패는 이 묶음에서만 쓰는 값이라 여기 둬요. 실패 안내는 누른 버튼 가까이에 둬요:
 *    제외는 머리 줄의 버튼 아래, 넣기는 목록의 확정 줄(StopPicker)이에요.
 *
 * @param {object} props
 * @param {import('@/utils/photoSort').UnlocatedGroup} props.group
 * @param {import('@/utils/photoSort').StopOption[]} props.stopOptions 고를 수 있는 내 지점. 여행한 순서
 * @param {boolean} props.canEdit 보정을 다 불러왔을 때만 true
 * @param {(photoIds: string[], option: import('@/utils/photoSort').StopOption) => Promise<unknown>} props.onPlace 실패하면 던져요
 * @param {(photoIds: string[]) => Promise<unknown>} props.onExclude 하나라도 실패하면 던져요
 */
export default function UnlocatedGroup({ group, stopOptions, canEdit, onPlace, onExclude }) {
  const { ref, isInView } = useInView();
  const [isOpen, setIsOpen] = useState(false);
  // 진행 중인 요청이에요. 'place' · 'exclude' · null
  const [working, setWorking] = useState(null);
  // 같은 순간에 온 두 번째 누름은 다시 그리기 전이라 working으로는 못 막아요. 바로 읽을 수 있는 ref로 한 번 더 막아요(#300).
  const isRunningRef = useRef(false);
  const [failed, setFailed] = useState(null);
  const preview = group.photos.slice(0, SORT_GROUP_PREVIEW_COUNT);
  const restCount = group.photos.length - preview.length;
  const title = group.date ?? '날짜 없음';
  const pickerId = `unlocated-stops-${group.key}`;
  const photoIds = group.photos.map((photo) => photo.id);

  const run = async (kind, action) => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setWorking(kind);
    setFailed(null);
    try {
      await action();
    } catch (error) {
      console.error(error);
      setFailed(kind);
    } finally {
      isRunningRef.current = false;
      setWorking(null);
    }
  };

  const handleExclude = () => run('exclude', () => onExclude(photoIds));
  const handlePlace = (option) => run('place', () => onPlace(photoIds, option));

  return (
    <li ref={ref} className="flex flex-col gap-5 border-t border-line pt-5">
      <div className="flex items-start">
        <div className="flex w-65 shrink-0 flex-col gap-1">
          <h3 className="text-3xl font-bold text-ink">{title}</h3>
          <p className="text-md leading-body-md text-muted">사진 {group.photos.length}장</p>
        </div>
        <p className="flex-1 pt-1.5 text-md leading-body-md text-muted">
          {group.date
            ? '사진에 위치가 없어 지도와 여행에 넣지 못했어요.'
            : '사진에 찍은 날짜가 없어 타임라인에 놓지 못했어요. 스크린샷이나 저장한 이미지일 수 있어요.'}
        </p>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="flex items-center gap-3">
            {stopOptions.length > 0 && (
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={pickerId}
                aria-label={
                  isOpen
                    ? `${title} 지점 고르기 닫기`
                    : `${title} 사진 ${group.photos.length}장 지점에 넣기`
                }
                onClick={() => setIsOpen((prev) => !prev)}
                disabled={!canEdit || working !== null}
                className="border border-ink bg-white px-5 py-2.75 text-md font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:border-line disabled:bg-line disabled:text-dim"
              >
                {isOpen ? '닫기' : '지점에 넣기'}
              </button>
            )}
            <button
              type="button"
              onClick={handleExclude}
              disabled={!canEdit || working !== null}
              aria-label={`${title} 사진 ${group.photos.length}장 타임라인에서 제외`}
              className="bg-ink px-5 py-3 text-md font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-dim"
            >
              {working === 'exclude' ? '제외하는 중…' : '타임라인에서 제외'}
            </button>
          </div>
          {failed === 'exclude' && (
            <p role="alert" className="text-sm text-accent">
              일부 사진을 빼지 못했어요. 다시 눌러 주세요.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 pl-65">
        {preview.map((photo) => (
          <div key={photo.id} className="w-32">
            {isInView ? (
              <PhotoGridCell fileKey={photo.fileKey} index={0} />
            ) : (
              <div className="aspect-square bg-line" />
            )}
          </div>
        ))}
        {restCount > 0 && (
          <p className="pl-2 font-serif text-lg font-bold text-muted">+{restCount}</p>
        )}
      </div>

      {isOpen && canEdit && (
        <div id={pickerId}>
          <StopPicker
            name={`place-${group.key}`}
            options={sortStopOptions(stopOptions, group.date ? group.key : null)}
            photoCount={group.photos.length}
            isWorking={working === 'place'}
            hasFailed={failed === 'place'}
            onConfirm={handlePlace}
          />
        </div>
      )}
    </li>
  );
}
