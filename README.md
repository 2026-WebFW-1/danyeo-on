# 다녀온.

2026 웹프레임워크1 팀 프로젝트 · 여행 기록을 동선으로 공유하는 웹 서비스

<a href="docs/images/poster.webp"><img src="docs/images/poster.webp" alt="다녀온. 포스터: 홈, 사진 올리기, 지도 재생, Places와 챕터, n년 전 오늘 화면을 쓰는 순서대로 소개" width="480"></a>

사진을 올리면 촬영 시각과 위치를 읽어 여행으로 묶고, 그 동선을 지도 · 기록 · 여권 화면으로 보여 줘요.

- 배포: https://danyeo-on.vercel.app (`main` 기준)
- 백엔드(Supabase): [danyeo-on-be](https://github.com/2026-WebFW-1/danyeo-on-be)

## 화면

| 주소             | 화면        | 하는 일                                                          |
| ---------------- | ----------- | ---------------------------------------------------------------- |
| `/`              | 홈          | 지구본과 전체 합계, 1년 전 이맘때                                |
| `/map`           | 지도 재생   | 동선을 지도에서 재생. 기간 고르기, 확대 · 이동, 이동 수단 고치기 |
| `/places`        | 전체 기록   | 여행 탭으로 보는 도시별 기록                                     |
| `/chapter/:slug` | 챕터        | 오래 머문 곳의 사진 콜라주와 글 쓰기                             |
| `/passport`      | Passport    | 통계 · 입국 스탬프 · 여행 캘린더 · 기록                          |
| `/upload`        | 사진 올리기 | 사진을 골라 촬영 정보를 읽고 여행으로 묶어 저장                  |
| `/edit/photos`   | 사진 정리   | 여행 이름 바꾸기 · 나누기, 사진 빼기 · 복구, 위치 없는 사진 확인 |
| `/credits`       | 출처        | 밖에서 받아 쓰는 데이터와 데모 사진의 출처 · 라이선스            |
| `/login`         | 로그인      | 이메일 로그인. 나머지 화면은 로그인한 뒤에만 볼 수 있어요        |

## 기술 스택

- React 19 + Vite 8 (JavaScript)
- React Router 8, Zustand 5
- Tailwind CSS 4 (클래스 합치기는 clsx + tailwind-merge)
- d3-geo + topojson-client + world-atlas (지도와 지구본을 지도 서비스 없이 SVG로 직접 그려요)
- exifr (사진에서 촬영 시각과 위치 읽기)
- Supabase (로그인 · DB · 사진 저장)
- Vitest 5 (브라우저 모드, Playwright Chromium)
- pnpm 12
- ESLint, Prettier

## 실행 방법

> 패키지 매니저는 **pnpm**이에요. `npm install` · `npm start`는 막혀 있어서 오류가 나요. 아래 명령을 순서대로 따라 해 주세요.

### 실행 환경

| 항목     | 버전                                                                             |
| -------- | -------------------------------------------------------------------------------- |
| Node     | 26 (`.nvmrc`에 적혀 있어요)                                                      |
| pnpm     | 12. 설치한 버전이 달라도 프로젝트에 고정된 버전(12.9.1)을 자동으로 받아 실행해요 |
| 브라우저 | Chrome 최신 버전                                                                 |

pnpm이 없으면 한 번만 설치해 주세요.

```bash
npm install -g pnpm
```

### 1. 소스 준비

압축 파일로 받았다면 압축을 풀고 그 폴더(이 README가 있는 곳)에서 터미널을 열어요. git으로 받는다면 아래처럼 해요.

```bash
git clone https://github.com/2026-WebFW-1/danyeo-on.git
cd danyeo-on
```

### 2. 환경 변수

로그인과 데이터 저장은 Supabase 서버를 써요. 서버 주소와 키를 최상위 폴더의 `.env.local`에서 읽어요.

- **제출 파일로 받았다면** 값이 든 `.env.local`이 이미 들어 있어서 할 일이 없어요.
- **git으로 받았다면** 이 파일은 git에 올라가지 않아서 직접 만들어야 해요. `cp .env.example .env.local`로 만든 뒤 아래 두 값을 넣어요. 값은 Supabase 대시보드에서 확인하고, 대시보드 주소는 [danyeo-on-be README](https://github.com/2026-WebFW-1/danyeo-on-be#readme)에 있어요.

| 이름                            | 값                                                |
| ------------------------------- | ------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Supabase 프로젝트 주소                            |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | publishable 키 (브라우저에 그대로 보이는 공개 키) |

값이 없으면 화면은 뜨지만 로그인할 때 "서버에 연결하지 못했어요"가 나와요.

### 3. 설치하고 실행

```bash
pnpm install
pnpm dev
```

브라우저에서 http://localhost:5173 을 열면 로그인 화면이 나와요. 아래 [데모 계정](#데모-계정)의 버튼을 누르면 바로 들어가요. 서버는 터미널에서 `Ctrl + C`로 꺼요.

### 4. 빌드해서 실행

배포용으로 빌드한 결과를 보려면 아래처럼 해요. 빌드 결과는 `dist/`에 생겨요.

```bash
pnpm build
pnpm preview
```

브라우저에서 http://localhost:4173 을 열면 돼요. 빌드한 화면에는 데모 계정 버튼이 없어서 이메일과 비밀번호를 직접 입력해요.

### 데모 계정

미리 만들어 둔 계정이 세 개 있어요. 모두 가상의 인물이에요.

| 계정                | 로그인 화면 버튼   | 설명                                                                                      |
| ------------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| `seojin@demo.local` | [윤서진으로 보기]  | 여행을 좋아하는 평범한 사용자예요. 2년 동안 다닌 여행 14개가 들어 있어요                  |
| `edge@demo.local`   | [경계 케이스 계정] | 이하람. 경유, 날짜변경선, 위치 없는 사진처럼 특이한 경우를 모아 둔 계정이에요 (여행 11개) |
| `empty@demo.local`  | [빈 계정]          | 사진이 없는 계정이에요. 사진을 직접 올려 보며 써 볼 수 있어요                             |

비밀번호는 모두 `demo1234`예요. `pnpm dev`로 띄운 로그인 화면에는 계정을 바로 고르는 버튼이 있고, 배포본에서는 이메일과 비밀번호를 직접 입력해요.

> 데모 계정에서 이름 바꾸기 · 사진 빼기 같은 보정을 저장하면 그 계정의 여행이 다시 계산되어 저장돼요. 모두가 같이 보는 데이터라서, 확인이 끝나면 되돌려 주세요.

사진 올리기를 직접 해 보려면 `empty@demo.local`로 로그인해서 [+ 사진 추가]를 누르고, `public/test-photos` 폴더를 [폴더 고르기]로 고르거나 화면에 끌어다 놓아요. 어떤 사진이 들어 있고 어떻게 정리되는지는 [public/test-photos/README.md](public/test-photos/README.md)에 있어요. 앱에는 사진을 한 번에 지우는 기능이 없어서, 빈 계정을 처음 상태로 비우고 싶을 때는 `scripts/reset-empty.mjs`를 사용해 주세요. 위의 `.env.local`을 그대로 써요.

```bash
node --env-file=.env.local scripts/reset-empty.mjs        # 남은 개수만 보여 줌
node --env-file=.env.local scripts/reset-empty.mjs --yes  # 실제로 비움
```

데이터 모양은 [src/data/README.md](src/data/README.md)에 있어요.

## 외부 데이터와 출처

앱 안에서는 `/credits`(01 지도 오른쪽 아래의 [출처])에서 볼 수 있어요.

| 데이터                 | 출처                                                                                                             | 라이선스 · 표기                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 지점 이름(도시 · 나라) | OpenStreetMap의 공개 [Nominatim](https://nominatim.org/) 서버 (`src/constants/geocode.js`)                       | ODbL. [`© OpenStreetMap contributors`](https://www.openstreetmap.org/copyright)          |
| 세계 지도 모양         | [Natural Earth](https://www.naturalearthdata.com/)를 담은 [world-atlas](https://github.com/topojson/world-atlas) | Natural Earth는 퍼블릭 도메인(표기 의무 없음), world-atlas는 ISC(© Michael Bostock)      |
| 데모 사진              | 위키미디어 공용(출처가 적힌 사진 기준)                                                                           | 사진마다 달라요(CC0 · CC BY · CC BY-SA · 퍼블릭 도메인 · 공공누리 제1유형 · Attribution) |

데모 사진의 저작자 · 라이선스 · 원본 주소는 아래 파일에 있고, `/credits`가 로그인한 데모 계정이 쓰는 사진만 골라 보여 줘요.

- 추가 확보한 사진: Supabase Storage `demo-assets`의 `<uuid>/<인물>/coverage-credits.json`
- 처음부터 있던 사진: `public/photos/credits.json`. 109장 가운데 9장은 저작자 · 라이선스가 비어 있어요. 사진 파일이 없는 항목이라 화면에 쓰이지 않아요.

CC BY · CC BY-SA · 공공누리 제1유형 · Attribution 사진은 저작자(출처) 표시가 있어야 쓸 수 있어요. 사진을 바꾸거나 다른 곳에 다시 올릴 때는 이 파일들도 같이 맞춰 주세요.

## 명령어

| 명령어               | 하는 일                        |
| -------------------- | ------------------------------ |
| `pnpm dev`           | 개발 서버 실행                 |
| `pnpm build`         | 배포용 빌드 (`dist/`)          |
| `pnpm preview`       | 빌드한 결과를 로컬에서 띄우기  |
| `pnpm lint`          | ESLint 검사                    |
| `pnpm format`        | 모든 파일을 Prettier로 포맷    |
| `pnpm format:check`  | 포맷이 맞는지만 검사           |
| `pnpm test`          | 테스트 실행 (고치면 다시 실행) |
| `pnpm test --run`    | 테스트를 한 번만 실행          |
| `pnpm test:coverage` | 테스트 한 번 실행 + 커버리지   |

테스트는 실제 Chromium에서 돌아요. 처음 한 번 브라우저를 받아 주세요.

```bash
pnpm exec playwright install chromium
```

PR을 올리면 CI가 lint → 테스트 → 빌드를 순서대로 검사해요.

## 기여하기

작업을 시작하기 전에 [기여 가이드](CONTRIBUTING.md)를 읽어 주세요.

- [Git 규칙](docs/GIT_CONVENTION.md): 브랜치, 커밋, PR
- [코드 컨벤션](docs/CODE_CONVENTION.md): 폴더 구조, 이름 규칙, 컴포넌트·상태·스타일
