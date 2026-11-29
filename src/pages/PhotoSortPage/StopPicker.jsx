import { useState } from 'react';

import PhotoGridCell from '@/components/common/PhotoGridCell';

/**
 * 07b 날짜 묶음 아래로 펼쳐지는 지점 고르기예요. 내 지점 라디오 목록과, 고른 지점을 알리는 확정 줄이에요.
 *
 * 책임: 어느 지점을 골랐는지만 들고, [이 지점에 넣기]를 누르면 고른 지점을 onConfirm에 넘겨요. 저장은 UnlocatedGroup이 해요.
 * 호출: UnlocatedGroup이 [지점에 넣기]로 펼쳤을 때만 그려요.
 * <StopPicker name="place-2026-01-11" options={options} photoCount={3} isWorking={false} hasFailed={false}
 *   onConfirm={(option) => ...} />
 *
 * 의도:
 *  - 지점은 "도시 + 머문 기간"으로 보여 줘요. 같은 도시를 두 번 들렀으면 기간으로 구분해요.
 *  - 그날 머문 지점에는 배지를 붙여요. 목록은 묶음의 날짜에 가까운 지점이 먼저예요(sortStopOptions).
 *  - 새 위치를 지도에서 찍거나 도시를 검색하지는 않아요(#291). 이미 있는 내 지점에만 넣어요.
 *  - 저장에 실패하면 누른 버튼 옆, 확정 줄의 안내 자리에 알려요. 고른 지점은 그대로라 다시 누르면 돼요.
 *  - 고른 지점은 닫으면 사라져요. 접힌 동안 남길 이유가 없어서 이 컴포넌트의 지역 상태예요.
 *  - 피그마 07b에 이 목록의 디자인이 없어서 05 집 고르기(HomePicker)와 같은 줄 모양으로 그려요.
 *
 * @param {object} props
 * @param {string} props.name 라디오 묶음 이름. 묶음마다 달라야 해요
 * @param {(import('@/utils/photoSort').StopOption & { isOnDate: boolean })[]} props.options
 * @param {number} props.photoCount 넣을 사진 수
 * @param {boolean} props.isWorking 저장하는 중이면 true
 * @param {boolean} props.hasFailed 방금 저장에 실패했으면 true
 * @param {(option: import('@/utils/photoSort').StopOption) => void} props.onConfirm
 */
export default function StopPicker({ name, options, photoCount, isWorking, hasFailed, onConfirm }) {
  const [selectedId, setSelectedId] = useState(null);
  const selected = options.find((option) => option.id === selectedId) ?? null;

  return (
    <div className="pl-65">
      <div
        role="radiogroup"
        aria-label="사진을 넣을 지점"
        className="max-h-91 overflow-y-auto border border-line bg-white"
      >
        {options.map((option) => (
          <label
            key={option.id}
            className="flex h-14 cursor-pointer items-center gap-4 border-b border-line px-4 last:border-b-0 has-checked:bg-paper has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-50"
          >
            <input
              type="radio"
              name={name}
              className="peer sr-only"
              checked={option.id === selectedId}
              disabled={!option.anchorPhotoId || isWorking}
              onChange={() => setSelectedId(option.id)}
            />
            <span
              aria-hidden="true"
              className="flex size-4 shrink-0 items-center justify-center rounded-full border border-ink peer-checked:after:size-2 peer-checked:after:rounded-full peer-checked:after:bg-ink"
            />
            <div className="size-10 shrink-0">
              <PhotoGridCell fileKey={option.coverFileKey} index={0} />
            </div>
            <span className="text-md font-bold text-ink">{option.city}</span>
            <span className="text-sm text-muted">{option.dateRange}</span>
            <span className="ml-auto flex items-center gap-3">
              {option.isOnDate && (
                <span className="bg-ink px-2 py-0.5 text-2xs font-medium whitespace-nowrap text-white">
                  그날 머문 곳
                </span>
              )}
              <span className="text-sm text-muted">사진 {option.photoCount}장</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-6 pt-5">
        {hasFailed ? (
          <p role="alert" className="text-md text-accent">
            사진을 지점에 넣지 못했어요. 다시 눌러 주세요.
          </p>
        ) : (
          <p aria-live="polite" className="text-md text-body">
            {selected
              ? `${selected.city}(${selected.dateRange})에 사진 ${photoCount}장을 넣어요. 그 지점의 날짜와 지도 위치는 바뀌지 않아요.`
              : '이 사진을 찍은 지점을 골라 주세요.'}
          </p>
        )}
        <button
          type="button"
          disabled={!selected || isWorking}
          onClick={() => onConfirm(selected)}
          className="shrink-0 bg-ink px-5 py-3 text-md font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-line disabled:text-dim"
        >
          {isWorking ? '넣는 중…' : '이 지점에 넣기'}
        </button>
      </div>
    </div>
  );
}
