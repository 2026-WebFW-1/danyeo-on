import { usePhoto } from '@/hooks/usePhoto';
import { cn } from '@/utils/cn';
import { movePhoto } from '@/utils/postPhotos';

const NO_IDS = [];
const MOVE_BUTTON_CLASS = 'border border-line px-1.5 text-xs text-ink disabled:opacity-30';

/**
 * 글에 붙일 그날 사진 줄
 *
 * 책임: 그날 사진(과 직접 넣은 사진)을 썸네일로 보여 주고, 눌러서 넣고 빼고, ← →로 고른 사진의 순서를 바꿉니다.
 * 고른 사진 목록은 PostEditor가 들고 있습니다.
 *
 * 호출: PostEditor
 * <PostPhotoPicker photos={[...dayPhotos, ...extraPhotos]} extraIds={extraIds} selectedIds={form.photoIds} isDisabled={isSaving} onChange={(ids) => ...} />
 *
 * 의도:
 *  - 고른 사진은 고른 순서대로 앞에 번호를 붙여 두고, 안 고른 사진은 흐리게 뒤에 둡니다. 첫 장이 02의 대표 사진이 돼요.
 *  - 안 고른 사진을 누르면 맨 뒤에 넣습니다.
 *  - 직접 넣은 사진(extraIds, #299)은 찍은 날짜가 없거나 이 지점의 글 날짜 밖이라서, 다른 날짜의 사진이 보이는 까닭을 알 수 있게
 *    썸네일에 "직접" 표시를 달고(버튼 이름 끝에도 붙어요), 하나라도 있으면 목록 아래에 한 줄 안내를 둡니다.
 *    따로 구역을 나누지 않아요. 고른 사진이 앞으로 오는 목록이라 직접 넣은 사진도 고르면 앞으로 와서, 구역 제목이 맞지 않아요.
 *
 * 주의할 것들:
 *  - 썸네일을 CollagePhoto로 그리지 않습니다. CollagePhoto는 "사진 크게 보기" 버튼이라 고르기 버튼 안에 넣으면 버튼이 겹쳐요.
 *  - 사진 파일이 없는 사진(fileKey가 null)도 회색 칸으로 고를 수 있습니다.
 *  - 마지막 한 장은 뺄 수 없습니다. 빈 목록은 다시 열 때 "그날 사진 전부"가 돼서(utils/postPhotos),
 *    뺀 줄 알았던 사진이 다른 걸 고쳐 저장할 때 말없이 다시 붙어요.
 *
 * 피그마: https://www.figma.com/design/gwBUdHoYY9mr6JtNbvCsxY/danyeo-on?node-id=195-158
 *
 * @param {object} props
 * @param {import('@/types').Photo[]} props.photos 그날 사진(촬영 순서) 뒤에 직접 넣은 사진
 * @param {string[]} [props.extraIds] photos 중 직접 넣은 사진의 ID
 * @param {string[]} props.selectedIds 고른 사진 ID, 붙일 순서
 * @param {boolean} props.isDisabled
 * @param {(ids: string[]) => void} props.onChange
 */
export default function PostPhotoPicker({
  photos,
  extraIds = NO_IDS,
  selectedIds,
  isDisabled,
  onChange,
}) {
  const selected = selectedIds
    .map((id) => photos.find((photo) => photo.id === id))
    .filter((photo) => photo !== undefined);
  const unselected = photos.filter((photo) => !selectedIds.includes(photo.id));

  // 고른 줄과 안 고른 줄을 한 배열로 그려요. 따로 그리면 줄을 옮긴 사진이 새로 그려져 누른 버튼의 포커스가 사라져요.
  const items = [
    ...selected.map((photo, index) => (
      <li key={photo.id} className="flex flex-col items-center gap-1">
        <PhotoButton
          photo={photo}
          order={index + 1}
          isExtra={extraIds.includes(photo.id)}
          isDisabled={isDisabled || selected.length === 1}
          onClick={() => onChange(selectedIds.filter((id) => id !== photo.id))}
        />
        <div className="flex gap-1">
          <button
            type="button"
            aria-label={`${photo.fileName} 앞으로`}
            disabled={isDisabled || index === 0}
            onClick={() => onChange(movePhoto(selectedIds, index, index - 1))}
            className={MOVE_BUTTON_CLASS}
          >
            ←
          </button>
          <button
            type="button"
            aria-label={`${photo.fileName} 뒤로`}
            disabled={isDisabled || index === selected.length - 1}
            onClick={() => onChange(movePhoto(selectedIds, index, index + 1))}
            className={MOVE_BUTTON_CLASS}
          >
            →
          </button>
        </div>
      </li>
    )),
    ...unselected.map((photo) => (
      <li key={photo.id}>
        <PhotoButton
          photo={photo}
          isExtra={extraIds.includes(photo.id)}
          isDisabled={isDisabled}
          onClick={() => onChange([...selectedIds, photo.id])}
        />
      </li>
    )),
  ];

  return (
    <>
      <ul className="flex flex-wrap gap-2">{items}</ul>
      {extraIds.length > 0 && (
        <p className="text-xs font-normal text-dim">
          &lsquo;직접&rsquo; 표시는 직접 넣은 사진이에요. 찍은 날짜가 없거나 다른 날이어도 이 지점의
          어느 날 글에든 붙일 수 있어요.
        </p>
      )}
    </>
  );
}

function PhotoButton({ photo, order, isExtra = false, isDisabled, onClick }) {
  const src = usePhoto(photo.fileKey, 'thumb');
  const isSelected = order !== undefined;

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      aria-label={`사진 ${photo.fileName} ${isSelected ? '빼기' : '넣기'}${isExtra ? ' (직접 넣은 사진)' : ''}`}
      disabled={isDisabled}
      onClick={onClick}
      className={cn(
        'relative block size-16 overflow-clip bg-line disabled:cursor-default',
        !isSelected && 'opacity-40',
      )}
    >
      {src && <img src={src} alt="" loading="lazy" className="size-full object-cover" />}
      {isExtra && (
        <span className="absolute right-0 bottom-0 bg-white px-1 text-xs font-bold text-ink">
          직접
        </span>
      )}
      {isSelected && (
        <span className="absolute top-0 left-0 bg-ink px-1 text-xs font-bold text-white">
          {order}
        </span>
      )}
    </button>
  );
}
