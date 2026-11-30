import { cn } from '@/utils/cn';

import CollagePhoto from './CollagePhoto';
import { PHOTO_CLASS } from './cardClass';
import NoteCard from './NoteCard';
import PostCard from './PostCard';
import Sticker from './Sticker';

// 기울기는 상자 가운데를 축으로 돌아서(CSS 기본), 피그마와 같은 자리에 놓여요.
function getBoxStyle({ x, y, width, height, rotate }) {
  return {
    left: x,
    top: y,
    width,
    height,
    transform: rotate === 0 ? undefined : `rotate(${rotate}deg)`,
  };
}

// 사진과 글 조각이에요. 겹쳐서 가려진 사진 · 글을 다 볼 수 있게, 마우스를 올리거나 초점이 가면 맨 위로 올려요.
// 스티커는 다른 조각 위에 붙이는 이름표라서 올리지 않아요.
const RAISED_KINDS = ['photo', 'hero', 'card', 'memo'];
// group/piece는 안쪽 카드가 같은 순간에 글 전체를 펼치는 데 써요(cardClass의 EXPAND_TEXT_CLASS).
const RAISE_CLASS = 'group/piece hover:z-10 focus-within:z-10';

/**
 * 콜라주에 놓인 조각 하나예요. 종류(kind)에 맞는 조각을 layoutCollage가 정한 자리에 그려요.
 *
 * 호출: Collage가 layout.items를 하나씩 그려요. 쌓이는 순서는 items가 z 순서로 정렬되어 있어서 그리는 순서가 곧 위아래예요.
 * <CollageItem item={item} onOpenPhoto={handleOpenPhoto} onEdit={handleEdit} />
 *
 * 의도: 올리는 것은 CSS(z-index)로만 해요. 마우스를 떼면 원래 순서로 돌아가고, 배치(layoutCollage)는 바뀌지 않아요.
 * 글이 든 조각은 올라온 동안 줄 수 제한이 풀려 글 전체가 보여요. 칸보다 길어진 만큼은 아래 조각을 덮어요.
 *
 * @param {object} props
 * @param {import('@/utils/layoutCollage').CollageItem} props.item
 * @param {(photo: import('@/types').PhotoRef) => void} props.onOpenPhoto 사진을 눌렀을 때
 * @param {(date: string) => void} [props.onEdit] 글 카드를 눌렀을 때. 그 글의 날짜를 넘겨요
 */
export default function CollageItem({ item, onOpenPhoto, onEdit }) {
  const handleOpenPhoto = () => onOpenPhoto(item.photo);

  return (
    <div
      className={cn('absolute', RAISED_KINDS.includes(item.kind) && RAISE_CLASS)}
      style={getBoxStyle(item)}
    >
      {item.kind === 'hero' && (
        <PostCard
          post={item.post}
          photo={item.photo}
          isHero
          onOpenPhoto={handleOpenPhoto}
          onEdit={onEdit}
        />
      )}
      {item.kind === 'card' && <PostCard post={item.post} onEdit={onEdit} />}
      {item.kind === 'memo' && (
        <NoteCard text={item.text} date={item.date} photoDate={item.photoDate} onEdit={onEdit} />
      )}
      {item.kind === 'photo' && (
        <CollagePhoto
          photo={item.photo}
          onOpen={handleOpenPhoto}
          className={`size-full ${PHOTO_CLASS}`}
        />
      )}
      {item.kind === 'sticker' && <Sticker label={item.label} size={item.size} />}
    </div>
  );
}
