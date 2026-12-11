/**
 * 로그인이 서버 쪽 문제(5xx, 응답 없음)로 실패했을 때 폼 대신 보이는 카드
 *
 * 호출: LoginPage에서 isServerSideError가 true일 때
 *
 * 의도: 폼 아래 한 줄로는 비밀번호 문제인지 서버 문제인지 헷갈려서, 서버 문제는 화면을 바꿔 알려요(#328).
 * [다시 시도]는 바로 다시 요청하지 않고 폼으로 돌려보내요. 서버가 켜지는 중이면 곧바로 다시 보내도 또 실패해요.
 *
 * 주의할 점: 피그마에 이 화면이 없어서 카드 모양은 NotFoundPage를 따릅니다. NotFoundPage를 바꾸면 여기도 맞춥니다.
 */
export default function ServerErrorNotice({ onRetry }) {
  return (
    <section
      role="alert"
      className="flex w-full flex-col items-center gap-3 border border-line bg-white p-10 text-center"
    >
      <h2 className="text-4xl font-bold text-ink">서버가 잠시 응답하지 않아요</h2>
      <p className="text-lg leading-body-lg text-muted">
        잠시 후 다시 시도해 주세요
        <br />
        계속되면 조금 뒤에 다시 들어와 주세요
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="bg-nav px-6 py-4 text-lg font-bold text-white"
      >
        다시 시도
      </button>
    </section>
  );
}
