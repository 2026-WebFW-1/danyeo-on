import PagedPhotoList from './PagedPhotoList';
import SortPhotoCard from './SortPhotoCard';

const PENDING_SPLIT_CAPTION = '여기서 나눠요 · 정리 중';
const PLACED_CAPTION = '직접 넣은 사진';

/**
 * ⋯로 펼친 여행의 사진 목록이에요. 사진마다 [빼기]와 [여기서 나누기]가 있어요.
 *
 * 호출: TripRow가 펼쳤을 때 줄 아래에 그려요.
 * <TripPhotos tripName="방콕 · 다낭" photos={trip.photos} splittingPhotoIds={trip.splittingPhotoIds}
 *   placedPhotoIds={trip.placedPhotoIds} canEdit onExclude={handleExclude} onSplit={handleSplit} />
 *
 * 의도:
 *  - 뺀 사진은 보정 목록으로 바로 목록에서 빠지고 제외한 사진 탭에 들어가요(selectSortTrips · selectExcludedIds).
 *  - 나누기는 Journey를 다시 계산해야 줄이 둘이 돼요. 그동안 나눌 사진에는 [여기서 나누기] 대신 정리 중이라고 적어요.
 *  - 첫 사진 앞에서는 나눌 게 없어서 첫 사진에는 [여기서 나누기]가 없어요.
 *  - 07b에서 지점에 직접 넣은 사진은 찍은 시각이 없거나 여행 기간 밖일 수 있어서 [여기서 나누기]가 없고, 직접 넣은 사진이라고 적어요.
 *    되돌리기는 위치 확인 필요 탭 아래에서 해요.
 *
 * @param {object} props
 * @param {string} props.tripName
 * @param {import('@/types').PhotoRef[]} props.photos
 * @param {string[]} props.splittingPhotoIds
 * @param {string[]} props.placedPhotoIds 지점에 직접 넣은 위치 없는 사진
 * @param {boolean} props.canEdit
 * @param {(photoId: string) => Promise<unknown>} props.onExclude 실패하면 던져요
 * @param {(photoId: string) => Promise<unknown>} props.onSplit 실패하면 던져요
 */
export default function TripPhotos({
  tripName,
  photos,
  splittingPhotoIds,
  placedPhotoIds,
  canEdit,
  onExclude,
  onSplit,
}) {
  const firstPhotoId = photos[0]?.id;

  const buildActions = (photo) => {
    const exclude = {
      label: '빼기',
      workingLabel: '빼는 중…',
      failMessage: '사진을 빼지 못했어요',
      onAction: () => onExclude(photo.id),
    };
    const split = {
      label: '여기서 나누기',
      workingLabel: '나누는 중…',
      failMessage: '여행을 나누지 못했어요',
      onAction: () => onSplit(photo.id),
    };
    const canSplit =
      photo.id !== firstPhotoId &&
      !splittingPhotoIds.includes(photo.id) &&
      !placedPhotoIds.includes(photo.id);
    return canSplit ? [exclude, split] : [exclude];
  };

  const getCaption = (photoId) => {
    if (splittingPhotoIds.includes(photoId)) return PENDING_SPLIT_CAPTION;
    return placedPhotoIds.includes(photoId) ? PLACED_CAPTION : undefined;
  };

  return (
    <div className="border-t border-line bg-paper px-8 py-6">
      <p className="pb-5 text-sm text-muted">
        이 여행이 아닌 사진을 빼면 지도와 기록에서 빠져요. 제외한 사진 탭에서 되돌릴 수 있어요.
        [여기서 나누기]를 누르면 그 사진부터 새 여행이 돼요.
      </p>
      <PagedPhotoList
        items={photos}
        label={`${tripName} 사진`}
        renderItem={(photo) => (
          <SortPhotoCard
            key={photo.id}
            fileKey={photo.fileKey}
            caption={getCaption(photo.id)}
            canAct={canEdit}
            actions={buildActions(photo)}
          />
        )}
      />
    </div>
  );
}
