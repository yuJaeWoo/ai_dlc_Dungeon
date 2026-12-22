# U3 `web` 코드 요약

- 계획: `aidlc-docs/construction/plans/web-code-generation-plan.md` (34단계)
- 확인: 2026-12-17, `pnpm verify`와 `pnpm e2e` 통과
- 커밋과 푸시는 하지 않았다. CI 워크플로는 푸시된 뒤에야 처음 돈다
- 실제 LLM, 실제 카카오 로그인, Docker 이미지, Chromium 밖의 브라우저는 확인하지 못했다 (5장)

---

## 1. 확인 결과

| 검사 | 결과 |
|---|---|
| 서식 (`format:check`), 코드 검사 (`lint`, 경고 0 허용) | 통과 |
| 의존 방향 (`check:deps`) | 통과. `web`은 `shared`와 허용 목록의 패키지만 쓴다 |
| 커버리지 제외 목록 (`check:coverage-excludes`) | 통과. 제외 6갈래, 틀 파일 15개(모두 40줄 이하), `types.ts` 1개 |
| 타입 검사 (`typecheck`), 빌드 (`build`, `build:web`) | 통과. 화면 11개가 모두 요청마다 그려진다 |
| 테스트 (`engine`) | 9개 파일, 174개 모두 통과 |
| 테스트 (`api`) | 20개 파일, 256개 모두 통과 |
| 테스트 (`web`) | 15개 파일, 295개 모두 통과 |
| 커버리지 (`web`) | 구문 95.55%, 갈래 91.64%, 함수 95.91%, 줄 97.09% (기준: 80 / 75 / 80 / 80) |
| 규칙과 확인의 대응 (`check:rules`) | 엔진 99개, `api` 119개(테스트 96, 예시 대화 23), **`web` 89개 모두 테스트. 예외 없음** |
| 묶음 크기 (`check:bundle`) | 시작 화면 157.6KB / 200KB, 플레이 화면(주사위 제외) 190.7KB / 300KB, 입체 주사위 134.0KB / 250KB (압축한 크기). three.js는 어느 화면의 첫 묶음에도 없다 |
| 브라우저 테스트 (`e2e`) | 13개 모두 통과 (Chromium, 약 30초) |

브라우저 테스트가 본 것 (운영 빌드의 웹 서버 + 고정 사용자와 가짜 LLM으로 뜬 API 서버 + 임시 SQLite):

- 키 등록 → 캐릭터 만들기(다섯 단계) → 모험 시작 → 첫 행동. 서술의 첫 조각이 보일 때 뒤 조각은 아직 없다
- 굴림이 있는 턴(굴림 카드, 유리함, 합계, 변화 줄, 패널의 최근 굴림. 난이도는 어디에도 없다), 전투(HP가 줄어든다)
- 끊긴 서술의 자동 재개(글이 겹치지 않고 처음부터 끝까지 한 번), 거절된 판정의 다시 보내기와 고쳐 쓰기
- 360px의 두 탭과 늘 보이는 HP·방어도, 가로로 넘치지 않음
- 이어 열기, 결말 화면과 다시 읽기, 모험 삭제
- 응답의 보안 헤더. 모든 테스트가 콘텐츠 보안 정책 위반과 페이지 오류를 듣고, 하나라도 있으면 실패한다
- 화면마다 axe (WCAG 2.1 A·AA). 색의 대비도 본다
- `/api` 넘기기: 경로와 쿼리가 그대로 가고, 방문자가 꾸며 보낸 `X-Forwarded-For`는 버려진다

그 밖에 직접 확인한 것:

- **입체 주사위를 눈으로 봤다.** 굴리는 동안과 멈춘 순간의 화면을 찍어 확인했다: 상아색 주사위에 검은 숫자, 결과의 면이 위로 오고 숫자가 바로 선다, 유리함의 버려진 주사위는 흐리게 남는다. 처음에는 주사위가 굴림판에 비해 너무 작아서, 주사위의 수에 맞춰 카메라가 다가서게 고쳤다.
- **`pnpm dev`** 가 API 서버(3001)와 웹 서버(3000)를 띄우고 `/healthz`, `/api/health`, `/home`이 200으로 답했다. 확인 뒤 내렸다.
- 두 Dockerfile의 설치 명령(`pnpm install --frozen-lockfile`, `--filter @aidlc-dungeon/web...`)이 잠금 파일과 맞는지는 Docker 없이 임시 폴더에서 확인했다. 이미지 빌드 자체는 하지 못했다.

브라우저 테스트가 찾아 고친 것:

- 값이 바뀐 자리의 강조 배경이 너무 짙어 그 위의 흐린 글자가 4.5:1에 못 미쳤다. 강조색의 몫을 35%에서 12%로 낮추고, 이 값을 대비 테스트에 넣었다.
- 플레이 화면의 높이가 내비게이션의 높이를 어림한 값에 기대고 있었다. 화면 전체를 세로 flex로 바꿔 어림을 없앴다.

---

## 2. 만든 것

```text
web/
  src/app/            경로. 화면마다 얇은 틀 파일만 둔다 (40줄 이하)
  src/proxy.ts        요청의 맨 앞: /api 넘기기, nonce와 콘텐츠 보안 정책
  src/api/            통신은 여기서만 한다: http, 경로별 함수, TanStack Query, 턴 스트림(SSE)과 사건의 모양 검사
  src/features/       화면별 폴더. 서로 가져다 쓰지 않는다 (sheet만 play가 쓴다)
    landing, auth, home, credential, characters, sheet, adventures, play
  src/features/play/
    state/            순수한 상태 기계 (playReducer), 변화 줄, 지난 턴의 변환
    runtime/          명령을 실행하는 일꾼 (스트림, 다시 읽기, 굴림의 시계, 낭독 알림)
    dice/             굴림 계획과 주사위의 모양(순수), three.js로 그리는 캔버스(늦게 받는다)
    components/       대화 기록, 입력창, 단계 표시와 실패 안내
  src/ui/             공용 구성 요소 (단추, 창, 탭, 알림, 낭독 영역)
  src/lib/            문구, 색, 한국어 표기, 보안 정책, 오류의 글
  e2e/                브라우저 테스트와 테스트용 API 서버 띄우기
  start.mjs           운영 빌드의 웹 서버 띄우기 (Docker 이미지와 같은 방법)
  forwarded-guard.mjs 방문자가 보낸 X-Forwarded-For를 버린다
  Dockerfile
scripts/
  check-bundle.mjs             화면별 묶음 크기
  check-coverage-excludes.mjs  커버리지에서 빼는 파일의 목록
  dev.mjs                      pnpm dev
```

화면: 시작(`/`), 로그인 안내(`/login`), 홈, API 키 설정, 캐릭터 목록·만들기·시트, 모험 목록과 시작, 플레이(`/play/[sessionId]`).

## 3. 다른 단위에서 고친 것

- `shared`: 굴림(`PublicRoll`)에 주사위의 면 수(`sides`)를 더했다. 입체 주사위가 어떤 주사위를 그릴지 알아야 해서다. 예전에 저장된 굴림에는 없을 수 있어 선택 항목이다.
- `engine`: 굴림을 만들 때 `sides`를 채운다.
- `api`: 대본을 따르는 가짜 LLM(`DEV_FAKE_LLM`, 운영에서는 켤 수 없다)을 더했다. 브라우저 테스트와 키 없이 화면을 돌려 보는 데 쓴다.
- 뿌리: `package.json`의 `dev`, `e2e`, `build:web`, `check:bundle`, `check:coverage-excludes`와 `verify`의 차례, `eslint.config.js`의 `web` 규칙, `scripts/check-rules.mjs`(W- 규칙), `scripts/check-deps.mjs`, `docker-compose.yml`(web 추가, 바깥 포트는 web만), `.dockerignore`, `.gitignore`, CI의 브라우저 테스트 단계.

## 4. V-1 ~ V-7의 결과

| 번호 | 결과 |
|---|---|
| V-1 | SSE가 조각대로 오고, 쿠키와 `Origin`이 그대로 가고, 브라우저가 끊으면 API 서버도 안다. 두 가지는 손을 봤다: 넘기기의 기본 시간 제한 30초 → `experimental.proxyTimeout` 125초. 방문자가 보낸 `X-Forwarded-For`가 그대로 넘어감 → `forwarded-guard.mjs` |
| V-2 | **실패.** rewrites의 주소는 빌드에 굳는다. `src/proxy.ts`가 실행 때의 `API_ORIGIN`으로 넘긴다. 경로 처리기는 필요 없었다 |
| V-3 | 통과. TypeScript 6.0과 Next.js 16.5.2 |
| V-4 | Tailwind CSS, Radix의 탭과 접는 구역, three.js는 위반이 없다. Radix의 창(Dialog)만 nonce 없는 `<style>`을 넣어 위반한다. 창은 브라우저의 `<dialog>`로 직접 만들었다. 정책의 문장은 그대로다 |
| V-5 | 이 컴퓨터의 Playwright Chromium에서 WebGL이 돌고 주사위가 그려진다. **CI에서는 확인하지 못했다** |
| V-6 | 통과. `eslint-plugin-jsx-a11y`와 `eslint-plugin-react-hooks`가 ESLint 10에서 돈다 |
| V-7 | 통과. 서술 다시 받기는 서술을 처음부터 다시 쓴다. `api`의 테스트와 브라우저 테스트(끊김 시나리오)가 본다 |

## 5. 확인하지 못한 것

- **실제 LLM**: 한 번도 부르지 않았다. 실제 서술이 흐르는 속도와 모양, 실제 판정에서 굴림 연출이 어떻게 이어지는지는 가짜 LLM의 대본으로만 봤다.
- **실제 카카오 로그인**: 로그인 단추가 가는 주소와 로그인 뒤의 화면 흐름만 테스트로 봤다. 카카오와의 왕복은 하지 않았다.
- **Docker**: 이 컴퓨터의 Docker가 떠 있지 않아 `web/Dockerfile`과 `docker-compose.yml`로 이미지를 빌드하거나 띄워 보지 못했다.
- **CI**: 푸시하지 않아 워크플로가 돈 적이 없다. CI의 Chromium에서 WebGL이 도는지(V-5)도 여기에 걸려 있다. 돌지 않으면 화면은 굴림 카드만으로 동작하도록 되어 있고(주사위를 쓸 수 없음 상태), 브라우저 테스트는 입체 그림에 기대지 않는다.
- **Safari와 Firefox**: 자동 테스트는 Chromium만 돈다.
- **낭독기의 실제 소리**: 낭독 영역에 들어가는 글은 테스트가 보지만 VoiceOver 등으로 듣지는 않았다.
- **조건부 가능, 불가능, 이의 제기, 세계 안에서의 거절, 세계의 기억 (US-6, 7, 9, 10, 12)**: 화면에는 이 결과들을 위한 따로 된 표시가 없다(판정의 종류는 플레이어에게 보이지 않고 서술로 드러난다). 화면은 어떤 서술이든 같은 길로 보여 주고, 이 길은 테스트가 본다. 판정의 내용이 맞는지는 U2의 예시 대화 묶음(실제 LLM)이 보는 것이고 아직 돌리지 않았다.

## 6. 설계와 달라진 점

| 설계 | 실제 | 까닭 |
|---|---|---|
| WP-18: rewrites로 `/api`를 넘긴다 | `src/proxy.ts`에서 넘긴다 | rewrites의 주소는 빌드에 굳는다 (V-2) |
| WP-18: 방문자가 보낸 주소 헤더는 앞쪽에 놓일 뿐이라 쓰이지 않는다 | Next.js는 그 헤더를 고치지 않고 그대로 넘긴다. `forwarded-guard.mjs`가 연결의 실제 주소로 바꿔 쓴다 | 그대로 두면 주소를 꾸며 요청 수 제한을 피할 수 있다 |
| WP-18: 시간 제한은 따로 없다 | `experimental.proxyTimeout` 125초 | 기본값 30초는 긴 턴을 끊는다 |
| WP-15: 창은 Radix Dialog | 브라우저의 `<dialog>` | 보안 정책 위반 (V-4) |
| 턴 스트림의 사건 | 모양이 맞지 않는 사건은 버린다 (`turnEventGuard`) | 서버와 화면의 판이 엇갈려도 화면이 깨지지 않게 |
| 키 등록 | TanStack Query의 변경 캐시를 거치지 않고 직접 보낸다 | 키가 캐시와 개발 도구에 남지 않게 (WEB-NFR-45) |
| 키가 없어 멈춘 턴의 자동 재개 보류 | 메모리에만 둔다 | 브라우저 저장소를 쓰지 않기로 했다. 키 설정에서 새로 고침으로 돌아오면 자동 재개가 한 번 돈다 |
| domain-entities.md의 `PlayState` | `interrupted` 단계에 `resuming`, `note`가 있고, `highlightToken`, `spellDialog`, `narrow`, `run`, `lost`가 더 있다 | 구현하며 필요해진 화면의 상태다. 규칙은 그대로다 |
| 강조 배경 | 강조색 12% | 35%에서는 흐린 글자의 대비가 모자랐다 |
