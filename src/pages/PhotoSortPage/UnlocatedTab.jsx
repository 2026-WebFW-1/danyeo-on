import PlacedList from './PlacedList';
import { SECTION_CLASS } from './sectionClass';
import UnlocatedGroup from './UnlocatedGroup';

/**
 * 07b 위치 확인 필요 탭이에요. 타임라인에 놓지 못한 사진(journey.unlocated)을 찍은 날짜별로 묶어 보여 줘요.
 * unlocated에는 위치가 없는 사진뿐 아니라, 위치는 있고 찍은 시각만 없는 사진도 들어 있어요(group.js). 그래서 머리 문구는
 * 두 경우를 함께 말하고, 왜 놓지 못했는지는 묶음마다 적어요(UnlocatedGroup).
 *
 * 호출: PhotoSortPage가 ?tab=unlocated일 때 그려요. 13 올리기 결과에서 이 탭으로 바로 올 수 있어요.
 * <UnlocatedTab groups={groups} stopOptions={stopOptions} placedGroups={placedGroups} canEdit
 *   onPlace={handlePlace} onUndoPlace={handleUndoPlace} onExclude={handleExcludeMany} />
 *
 * 의도:
 *  - 묶음째 이미 있는 내 지점에 넣거나(#291) 타임라인에서 빼요. 새 위치를 추정하거나 지도에서 정하는 일(C109)은 하지 않아요.
 *  - 지점에 넣은 사진은 묶음에서 빠져요. 되돌릴 수 있게 탭 아래에 넣은 묶음을 따로 보여 줘요(PlacedList).
 *  - 비었을 때는 사실만 말해요. 마지막 묶음을 빼서 비었으면 사진은 여행이 아니라 제외한 사진으로 간 거예요.
 *
 * @param {object} props
 * @param {import('@/utils/photoSort').UnlocatedGroup[]} props.groups
 * @param {import('@/utils/photoSort').StopOption[]} props.stopOptions 사진을 넣을 수 있는 내 지점. 없으면 넣기를 그리지 않아요
 * @param {import('@/utils/photoSort').PlacedGroup[]} props.placedGroups 지점에 넣은 묶음
 * @param {boolean} props.canEdit 보정을 다 불러왔을 때만 true
 * @param {(photoIds: string[], option: import('@/utils/photoSort').StopOption) => Promise<unknown>} props.onPlace
 * @param {(group: import('@/utils/photoSort').PlacedGroup) => Promise<unknown>} props.onUndoPlace
 * @param {(photoIds: string[]) => Promise<unknown>} props.onExclude
 */
export default function UnlocatedTab({
  groups,
  stopOptions,
  placedGroups,
  canEdit,
  onPlace,
  onUndoPlace,
  onExclude,
}) {
  const photoCount = groups.reduce((sum, group) => sum + group.photos.length, 0);
  const placedList = placedGroups.length > 0 && (
    <PlacedList groups={placedGroups} canEdit={canEdit} onUndo={onUndoPlace} />
  );

  if (groups.length === 0) {
    return (
      <div className={SECTION_CLASS}>
        <p className="pt-12 text-center text-lg leading-body-lg text-muted">
          위치를 확인할 사진이 없어요.
        </p>
        {placedList}
      </div>
    );
  }

  return (
    <div className={SECTION_CLASS}>
      <section aria-label="위치 확인 필요" className="pt-8">
        <p className="pb-12 text-lg leading-body-lg text-body">
          위치나 찍은 날짜가 없어 타임라인에 놓지 못한 사진 {photoCount.toLocaleString('en-US')}
          장이에요. 찍은 날짜별로 묶었어요.{' '}
          {stopOptions.length > 0 && '여행 중에 찍은 사진이면 다녀온 지점에 넣을 수 있어요. '}
          여행이 아닌 사진은 타임라인에서 빼 주세요.
        </p>
        <ul className="flex flex-col gap-12">
          {groups.map((group) => (
            <UnlocatedGroup
              key={group.key}
              group={group}
              stopOptions={stopOptions}
              canEdit={canEdit}
              onPlace={onPlace}
              onExclude={onExclude}
            />
          ))}
        </ul>
      </section>
      {placedList}
    </div>
  );
}
