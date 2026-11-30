import { cn } from '@/utils/cn';

import { CARD_CLASS, EXPAND_SCROLL_CLASS, EXPAND_TEXT_CLASS } from './cardClass';
import EditCardButton from './EditCardButton';

/**
 * 콜라주의 메모 카드예요. 제목 없이 본문만 있는 짧은 글이에요. 글에서 온 메모는 날짜도 보여 줘요. 사진별 글이나 제목 없는 짧은 글의 본문을 담아요.
 *
 * 호출: Collage가 메모 칸에 그려요. 폭은 칸이 정해요.
 * <NoteCard text="비 오는 날이 이렇게 많을 줄은 몰랐는데…" photoDate="2025-07-05" />
 * <NoteCard text="제목 없이 적은 짧은 글" date="2025-07-01" onEdit={handleEdit} />
 *
 * 의도:
 *  - 본문 위에 날짜를 보여 줘요(#320). 글(posts)에서 온 메모는 그 글의 날짜(date), 사진별 글은 그 사진을 찍은 날짜(photoDate)예요.
 *    제목만 비웠다고 날짜가 사라지면 글 카드와 달라 보이고, 사진별 글도 언제 것인지 알 수 없었어요.
 *    모양은 글 카드(PostCard)의 날짜와 같아요. 날짜 줄이 드는 만큼 본문은 3줄까지만 보여 줘서 카드가 커지지 않아요.
 *    촬영 시각이 없는 사진의 글은 날짜 없이 본문만 4줄까지 보여 줘요.
 *  - 4줄까지만 보여 줘서(173px) 칸 사이 간격 안에 들어와요. line-clamp는 안쪽 글에 걸어요.
 *    안쪽 여백(padding)이 있는 요소에 걸면 잘려야 할 다음 줄이 여백에 비쳐요.
 *  - 글의 줄바꿈은 공백처럼 이어서 보여요. 빈 줄을 살리면 그 줄이 4줄 안을 쓰고 "…"만 홀로 남아요(PostCard와 같아요).
 *  - 피그마의 글 상자는 카드보다 52px 좁아서(300px 카드에 248px), 오른쪽 여백만 22px로 줄여요(PostCard와 같아요).
 *  - 콜라주에서 마우스를 올리거나 초점이 가면 4줄 제한이 풀려 글 전체가 보여요(#318). 사진별 글은 눌러서 열 화면이 없어서
 *    이때만 끝까지 읽을 수 있어요. 아주 긴 글은 카드 안에서 스크롤해요.
 *  - 글(posts)에서 온 메모는 date가 있어서 눌러서 고칠 수 있어요. 사진별 글(photo_notes)은 글이 아니라서 date가 없고,
 *    눌러도 아무 일이 없어요(버튼을 덮지 않아요).
 *  - 카드 바탕은 화살표 커서예요(#278). 누를 수 없는 메모에서 브라우저 기본인 글자 선택 커서("I")가 나와 고칠 수 있는
 *    것처럼 보였어요. 글에서 온 메모는 위에 덮인 [고치기] 버튼(EditCardButton)이 손가락 커서라 그대로예요.
 *
 * @param {object} props
 * @param {string} props.text
 * @param {string} [props.date] 글에서 온 메모의 날짜. 사진별 글이면 없어요. 있어야 눌러서 고칠 수 있어요
 * @param {string} [props.photoDate] 사진별 글이 붙은 사진을 찍은 날짜. 보여 주기만 해요
 * @param {(date: string) => void} [props.onEdit] 눌렀을 때. 이 글의 날짜를 넘겨요
 */
export default function NoteCard({ text, date, photoDate, onEdit }) {
  const shownDate = date ?? photoDate;
  const hasDate = shownDate !== undefined;

  return (
    <div className={cn(CARD_CLASS, 'relative flex cursor-default flex-col gap-2 p-7 pr-5.5')}>
      {hasDate && <p className="font-serif text-sm font-bold text-muted">{shownDate}</p>}
      <div className={EXPAND_SCROLL_CLASS}>
        <p
          className={cn(
            'text-lg leading-body-lg break-words text-body',
            hasDate ? 'line-clamp-3' : 'line-clamp-4',
            EXPAND_TEXT_CLASS,
          )}
        >
          {text}
        </p>
      </div>
      {date !== undefined && onEdit && <EditCardButton date={date} onEdit={onEdit} />}
    </div>
  );
}
