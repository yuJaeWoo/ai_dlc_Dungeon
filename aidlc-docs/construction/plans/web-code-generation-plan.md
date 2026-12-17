# U3 `web` 코드 생성 계획 (Code Generation Plan)

**이 문서가 U3 코드 생성의 유일한 기준이다.** 여기에 적힌 단계만, 적힌 순서대로 실행한다. 단계를 마치면 그 자리에서 `[x]`로 표시한다.

---

## 단위의 맥락

| 항목 | 내용 |
|---|---|
| 단위 | U3 `web`: 웹 클라이언트 전체 |
| 프로젝트 유형 | Greenfield. 여러 단위가 하나로 배포되는 구성 |
| 작업 위치 | `/Users/yujaeu/Documents/aidlc_dungeon` (저장소 루트) |
| 코드가 놓이는 곳 | `web/`, 그리고 `shared/`, `engine/`, `api/`, `scripts/`, 루트 설정의 수정 |
| 문서가 놓이는 곳 | `aidlc-docs/construction/web/code/` (요약 문서만) |
| 브랜치 | `dev` |
| 앞선 단위에 대한 의존 | U1 `core`의 `shared`(타입만), U2 `api`(HTTP와 SSE) |
| 이 단위를 쓰는 단위 | 없다. 마지막 단위다 |
| 소유하는 데이터베이스 엔티티 | 없다. 브라우저에 아무것도 저장하지 않는다 |

### 기준 문서

| 문서 | 쓰임 |
|---|---|
| `construction/web/functional-design/business-logic-model.md` | 화면과 흐름, 문구, 굴림의 연출, 실패의 처리 |
| `construction/web/functional-design/business-rules.md` | 규칙 `W-…` 89개. 테스트가 번호를 참조한다 |
| `construction/web/functional-design/domain-entities.md` | `PlayState`, `TurnPhase`, `ChatEntry`, `CharacterDraft`, `UiError` |
| `construction/web/functional-design/frontend-components.md` | 구성 요소의 계층과 속성, W7의 함수 |
| `construction/web/nfr-requirements/` | WEB-NFR-1~82, 도구와 버전, 확인할 것 V-1~V-7 |
| `construction/web/nfr-design/` | 패턴 WP-1~23, 폴더와 구성 요소, 가져오기의 규칙 |

### 이 단위가 맡은 스토리

15개 스토리가 모두 이 단위에서 완료된다. 해당 단계가 끝나면 표시한다.

- [x] US-1 소셜 로그인: 시작 화면, 로그인 실패 안내, 미로그인 접근 돌려보내기 (Step 14, 15)
- [x] US-2 API 키 등록: 키 입력 화면과 안내, 오류 안내 (Step 16)
- [x] US-3 캐릭터 생성: 다섯 단계의 폼, 검증 오류 (Step 18, 19)
- [x] US-4 모험 시작: 새 모험, 시작 화면, 플레이 화면 열기 (Step 20, 26)
- [x] US-5 자유 제안과 허용: 보내기, 결과, 다시 보내기와 서술 이어 받기 (Step 22, 24, 26)
- [x] US-6 조건부 가능: 결과 표시 (Step 26)
- [x] US-7 불가능: 결과 표시, 곧바로 다음 제안 (Step 26)
- [x] US-8 주사위 판정: 굴림 카드, 입체 주사위, 연출의 차례 (Step 17, 22, 25, 27)
- [x] US-9 이의 제기: 결과 표시 (Step 26)
- [x] US-10 세계 안에서 거절: 결과 표시 (Step 26)
- [x] US-11 상태 패널: 패널, 강조와 변화 줄, 최근 굴림, 좁은 화면의 탭 (Step 17, 23, 26)
- [x] US-12 세계의 기억: 결과 표시 (Step 26)
- [x] US-13 전투: 굴림과 HP 변화의 표시 (Step 23, 26)
- [x] US-14 이어 하기: 모험 목록, 이어 열기, 끊긴 서술 다시 받기, 끊긴 스트림의 복구 (Step 20, 22, 24)
- [x] US-15 결말: 결말 화면, 완료된 세션 읽기, 새로 시작 (Step 20, 26)

스토리의 인수 기준 가운데 사람이 봐야 하는 것(US-15의 기준 5: 처음부터 끝까지 플레이)은 이 단계에서 확인하지 않는다.

### 정해 둔 것

| 항목 | 값 |
|---|---|
| 패키지 이름 | `@aidlc-dungeon/web` (비공개) |
| 구현 순서 | 확인 → U1·U2의 수정 → 뼈대 → 통신 → 플레이 밖의 화면 → 플레이 화면 → 브라우저 테스트 → 실행 구성 |
| 테스트 파일의 위치 | 단위와 구성 요소는 코드 옆, 브라우저 테스트는 `web/e2e/` |
| 주석과 메시지의 언어 | 코드의 이름은 영어, 주석과 화면의 글은 한국어 |
| 포트 | 웹 3000, API 3001 (로컬 개발) |

### 실행 중에 하는 일과 하지 않는 일

- 단계마다 코드를 쓴 뒤 그 단계의 테스트를 돌려 통과를 확인한다. 마지막에 `pnpm verify`와 `pnpm e2e`를 돌린다.
- **패키지 설치**: 패키지 저장소에서 내려받는다. tech-stack-decisions.md의 허용 목록에 있는 것과 개발 도구(Next.js, React, TanStack Query, Radix, three.js, Tailwind CSS, Testing Library, Playwright, axe 등)다.
- **브라우저 내려받기**: 브라우저 테스트를 돌리려면 Playwright의 Chromium(100MB 남짓)을 이 컴퓨터에 내려받는다.
- **로컬 서버 띄우기**: 확인과 브라우저 테스트를 위해 이 컴퓨터에서 API 서버와 웹 서버를 잠깐 띄웠다가 내린다. 바깥에서 닿지 않는 주소(`localhost`)다.
- **실제 LLM은 부르지 않는다.** 브라우저 테스트는 대본을 따르는 가짜 LLM으로 돈다.
- **카카오에 실제로 로그인하지 않는다.** 브라우저 테스트는 개발용 고정 사용자로 돈다. 로그인 단추가 카카오의 주소로 보내는지는 주소만 확인한다.
- **Docker 이미지의 빌드**: Docker가 떠 있으면 빌드해 확인한다. 떠 있지 않으면 파일만 만들고 "확인하지 못함"으로 적는다 (U2와 같다).
- 커밋과 푸시는 하지 않는다. 요청하시면 한다.

**이 단계에서 확인할 수 없는 것**: 실제 LLM으로 흐르는 서술의 속도와 모양, 실제 카카오 로그인의 왕복, Safari와 Firefox에서의 모양(자동 테스트는 Chromium만), 낭독기로 듣는 실제 소리, CI의 실행(푸시하지 않는다). 이것들은 코드 요약 문서에 "확인하지 못함"으로 적는다.

---

## 단계

### 먼저 확인할 것

- [x] **Step 1. 빈 웹 패키지로 구성 확인 (V-3, Next.js 16의 문서)**
  - `web/` 패키지를 만든다: Next.js 16, React 19, TypeScript 6.0, 화면 하나, `shared`의 타입을 가져다 쓰는 코드 한 줄
  - 타입 검사, 운영 빌드(독립 실행 출력), Vitest와 jsdom으로 구성 요소 테스트 하나가 도는지 본다
  - Next.js 16의 문서에서 확인한다: 요청의 맨 앞에서 도는 파일의 이름(`proxy.ts`인가), nonce를 화면에 내려 주는 방법, rewrites와 환경 변수가 읽히는 때
  - TypeScript 6.0에서 되지 않으면 `web`만 Next.js가 받는 판으로 내리고 문서에 적는다
  - **결과**: TypeScript 6.0에서 타입 검사, 빌드, 테스트가 모두 된다 (V-3 통과). 파일 이름은 `src/proxy.ts`가 맞다(설치된 Next.js 16.5.2에 든 문서로 확인). nonce는 요청 헤더의 정책에서 Next.js가 읽어 자기 스크립트에 붙인다. 화면은 요청마다 그려져야 한다

- [x] **Step 2. `/api` 넘기기 확인 (V-1, V-2)**
  - API 서버를 띄우고 rewrites를 거쳐 확인한다: SSE가 조각대로 오는가(모이지 않는가), 60초가 넘는 요청이 끊기지 않는가, 쿠키와 `Origin`이 그대로 가는가, API 서버가 방문자의 주소를 읽는가, 브라우저가 끊으면 API 서버도 끊김을 아는가
  - `API_ORIGIN`이 빌드 때가 아니라 실행 때 읽히는지 본다
  - 하나라도 안 되면 넘기는 자리를 경로 처리기(`app/api/[...path]/route.ts`)로 바꾼다 (WP-18). 결과를 tech-stack-decisions.md 5장에 적는다
  - **결과**: (1) rewrites의 주소는 빌드에 굳는다(V-2 실패). `proxy.ts`에서 실행 때의 `API_ORIGIN`으로 넘기는 것으로 바꿨다. 경로 처리기는 필요 없다. (2) SSE가 0.5초 간격 그대로 온다, 쿠키와 `Origin`이 그대로 간다, 브라우저가 끊으면 상류도 끊김을 안다. (3) 넘기기의 기본 시간 제한이 30초라 70초 요청이 500으로 끝났다. `experimental.proxyTimeout`을 125초로 두어 통과. (4) 방문자가 보낸 `X-Forwarded-For`를 Next.js가 그대로 넘긴다(위조 가능). 서버를 띄울 때 얹는 `forwarded-guard.mjs`가 연결의 실제 주소로 바꿔 쓴다. WP-18의 설명과 다르므로 문서를 고친다

- [x] **Step 3. 보안 정책 확인 (V-4)**
  - WP-17의 정책을 붙인 운영 빌드에서 Tailwind CSS의 스타일, Radix의 창과 탭, three.js의 장면 하나가 정책 위반 없이 도는지 브라우저로 본다
  - 걸리는 것이 있으면 걸리는 쪽을 바꾼다. `script-src`는 느슨하게 하지 않는다. 정책의 문장이 바뀌면 WP-17을 고친다
  - **결과**: Tailwind CSS, Radix의 탭과 접는 구역, three.js(캔버스 무늬 포함)는 위반이 없다. Radix의 창(Dialog)만 nonce 없는 `<style>`을 넣어 위반한다(스크롤 잠금). 창은 브라우저의 `<dialog>` 요소로 직접 만든다. 정책의 문장은 그대로다 (V-4)

- [x] **Step 4. 코드 검사와 테스트 도구 확인 (V-5, V-6)**
  - `eslint-plugin-jsx-a11y`가 ESLint 10에서 도는지 본다. 안 되면 넣지 않고 axe 검사에 맡긴다 (WP-16)
  - Playwright의 Chromium에서 WebGL 맥락이 만들어지는지 본다. 안 되면 브라우저 테스트에서 입체 주사위는 "쓸 수 없을 때의 길"만 확인하고 문서에 적는다
  - **결과**: `eslint-plugin-jsx-a11y`와 `eslint-plugin-react-hooks` 모두 ESLint 10에서 돈다(jsx-a11y는 동반 판 범위의 경고만 난다). 둘 다 넣는다 (V-6). 이 컴퓨터의 Playwright Chromium에서 WebGL 맥락이 만들어진다 (V-5. CI에서는 확인하지 못했다)

### U1, U2의 수정

- [x] **Step 5. `shared`와 `engine`: 굴림의 면 수**
  - `PublicRoll`의 `amount`에 `sides?: 4 | 6 | 8 | 10 | 12 | 20`
  - `engine`의 `toPublicRolls`가 면 수를 채운다. 테스트를 고치고 더한다. U1의 business-rules.md에 한 줄을 더한다
  - `api`의 저장된 굴림 읽기 검사가 `sides` 없는 것을 받는지 테스트로 확인한다 (V-7도 여기서 테스트로 확인한다: 서술 다시 받기가 서술을 처음부터 다시 쓴다)

- [x] **Step 6. `api`: 대본을 따르는 가짜 LLM**
  - `DEV_FAKE_LLM` 설정. 운영 환경에서 켜져 있으면 뜨지 않는다. 켜진 채 뜨면 경고 로그
  - `api/src/llm/scripted-llm-client.ts`: WP-21의 대본 여섯 가지, 조각 사이의 간격
  - `llm.module`이 설정에 따라 구현을 고른다. 단위 테스트와 통합 테스트(대본마다 턴 하나)
  - `.env.example`에 변수를 더하고 `APP_ORIGIN`의 기본값을 `http://localhost:3000`으로 고친다

### 뼈대

- [x] **Step 7. `web` 패키지의 설정**
  - `package.json`(허용 목록의 의존만), `tsconfig.json`, `next.config.ts`(Step 2의 결과대로), `vitest.config.ts`(커버리지 80/75, 빠지는 파일의 경로), `playwright.config.ts`
  - `eslint.config.js`에 `web`의 규칙을 더한다: 가져오기의 방향(WP-23), 금지 규칙(WP-19), React 훅의 규칙, Step 4의 결과
  - `check:deps`를 `web`까지 넓힌다

- [x] **Step 8. 색, 글꼴, 기본 구성 요소 (`styles/`, `ui/`)**
  - 색과 글꼴의 변수(WP-11), Tailwind CSS의 진입점, 자체 제공 글꼴의 연결
  - `ui/`: `Button`, `LinkButton`, `Dialog`, `Collapsible`, `Tabs`, `Field`, `TextArea`, `Notice`, `LiveRegion`, `ExternalLink`, `PageTitle`, `ErrorBoundary`, `Spinner`, `Skeleton`
  - 테스트: 색의 대비 계산(WP-11의 표 전체), 누르는 넓이, 초점, 바깥 링크의 속성, axe

- [x] **Step 9. 순수한 도움 함수 (`lib/`)**
  - `safeReturnPath`, `csp`(`buildCsp`와 헤더), `contrast`, `korean`(조사, 수와 날짜), `text`(고정 문구), `settings`(값의 한곳)
  - 단위 테스트: 바깥 주소의 여러 모양, 정책의 문장(운영에 `unsafe-eval`이 없다 등), 받침에 따른 조사

- [x] **Step 10. 요청의 맨 앞과 화면의 틀**
  - Step 1에서 확인한 이름의 파일: nonce와 정책, 그 밖의 헤더
  - `app/layout.tsx`, `app/error.tsx`, `app/not-found.tsx`, `app/healthz/route.ts`
  - 운영 빌드를 띄워 응답의 헤더를 확인한다

### 통신

- [x] **Step 11. W7: 보통의 요청 (`api/http`, `api/endpoints`)**
  - `fetch`를 부르는 유일한 곳, 시간 제한, 오류의 변환(`UiError`), `unauthenticated`의 알림
  - API마다 함수 하나 (frontend-components.md의 W7 목록 그대로)
  - 단위 테스트: 오류 코드 16가지의 변환, 서버에 닿지 못함, 깨진 본문, 시간 제한, 요청의 본문이 오류에 실리지 않음

- [x] **Step 12. W7: 턴 스트림 (`api/turnStream`, `api/turnEventGuard`)**
  - `openTurnStream` (WP-5): 스트림 전의 거절, 이벤트의 검사, 주석 줄, 30초의 멈춤, 끊기
  - 단위 테스트: 조각이 이벤트의 중간에서 잘려 올 때, 모르는 이벤트, 멈춤, 화면을 떠남

- [x] **Step 13. W7: 받아 둔 자료 (`api/queries`, `QueryProvider`)**
  - 이름과 요청 함수, 무효 규칙의 표(WP-7), 도구의 설정(낡음, 재시도, 초점)
  - 테스트: 바꾸는 요청마다 무효가 되는 이름, 재시도하지 않는 오류, 키 등록의 입력이 남지 않음

### 플레이 밖의 화면

- [x] **Step 14. 로그인 상태와 틀 (`features/auth`)**
  - `AuthGate`(미로그인이면 시작 화면으로, 돌아올 주소), `TopNav`, 로그아웃
  - 테스트: W-NAV 규칙

- [x] **Step 15. 시작 화면 (`features/landing`)**
  - 소개, 예시 대화 네 토막, 어떻게 만들었는가, 카카오 로그인 단추, 로그인 실패 안내(`/login?error=1`)
  - 테스트: 로그인한 사람은 홈으로, 실패 안내의 문구, axe

- [x] **Step 16. 홈과 API 키 설정 (`features/home`, `features/credential`)**
  - 홈: 카드 셋, 할 일 목록(막지 않는다)
  - 키 설정: 입력, 안내(보관, 전송, 비용), 등록·교체·삭제, 오류 안내
  - 테스트: W-KEY 규칙, 키의 값이 요청 뒤에 비워짐

- [x] **Step 17. 공유 기능 (`features/sheet`)**
  - `StatusPanel`(한 줄로 긴 스크롤, 접는 구역), `RollCard`와 `rollText`, `SpellPicker`, `SpellChoiceDialog`, `labels`
  - 테스트: W-STATE, W-ROLL-7 ~ 9, 굴림의 글이 화면과 낭독기에서 같음, axe

- [x] **Step 18. 캐릭터 목록과 시트 (`features/characters`)**
  - 목록(10개까지), 시트 화면, 주문 고르기
  - 테스트: W-CHR의 목록과 시트 규칙

- [x] **Step 19. 캐릭터 만들기 (`features/characters`)**
  - 다섯 단계, 초안의 검증(순수한 함수), 서버의 필드별 오류를 단계와 입력에 잇기, 초점의 이동
  - 테스트: W-CHR의 만들기 규칙, 검증 함수의 단위 테스트

- [x] **Step 20. 모험 (`features/adventures`)**
  - 목록(진행 중과 완료), 새 모험(캐릭터와 시나리오 고르기), 시작하는 동안의 화면(120초 상한), 삭제의 확인 창
  - 테스트: W-ADV 규칙

### 플레이 화면

- [x] **Step 21. 상태의 바탕 (`features/play/state`)**
  - `transcript`(서버의 항목을 대화 기록으로), `changeLines`(변화 줄), `announcements`(낭독기의 글)
  - 단위 테스트: W-CHANGE 규칙, 조사, 낭독기의 글

- [x] **Step 22. 상태를 바꾸는 함수 (`playReducer`, `playEffects`)**
  - 사건의 목록과 명령의 목록(WP-1), 턴 번호, 굴림 연출의 줄(차례, 붙잡기, 6초 상한, 건너뛰기), 실패와 재개, 끊긴 스트림의 복구(WP-6), 좁은 화면의 탭과 새 내용(WP-13), 입체 주사위의 상태(WP-10)
  - 단위 테스트: W-PLAY, W-ROLL-1 ~ 6, W-FAIL, W-RESUME 규칙을 사건의 목록으로. 이 단계가 규칙의 가장 큰 몫을 맡는다

- [x] **Step 23. 일꾼 (`features/play/runtime`)**
  - `usePlaySession`(명령의 실행, 화면을 떠나면 끊기), `revealClock`, `visibility`(보임, 망, 움직임 줄이기)
  - 테스트: 가짜 W7과 가짜 시계로. 다시 받기의 횟수와 간격, 늦게 온 사건이 버려짐

- [x] **Step 24. 입체 주사위의 계획과 기하 (`features/play/dice`)**
  - `rollPlan`, `diceGeometry`(모양 여섯, 눈과 자세, 시간에 따른 움직임)
  - 단위 테스트: 모양마다 모든 눈에 대해 "그 눈이 위다", 끝 시각에 끝 자세, 계획의 길이와 상한

- [x] **Step 25. 입체 주사위의 그리기와 굴림판**
  - `DiceCanvas`(three.js, 따로 받는 묶음, 커버리지 밖), `DiceTray`(받아 오기, 쓸 수 있는지의 판단, 건너뛰기, 오류 경계)
  - 테스트: 그리기를 가짜로 바꿔 굴림판의 동작을. 받지 못했을 때와 맥락을 잃었을 때

- [x] **Step 26. 플레이 화면의 구성 요소 (`features/play/components`)**
  - `PlayScreen`, `PlayLayout`과 `NarrowTabs`, `ChatLog`와 항목들, `ActionInput`, `Suggestions`, `EndingBar`, `SpellChoiceBanner`, 낭독기의 알림 자리, 초점의 이동
  - 구성 요소 테스트: 한 턴의 흐름(가짜 스트림에 이벤트를 하나씩), 실패의 갈래마다 보이는 것, 결말, 좁은 화면의 탭, axe

- [x] **Step 27. 주소와 기능 잇기 (`app/`)**
  - 화면 아홉 개의 얇은 파일, 로그인한 사람의 묶음
  - `check:coverage-excludes` 스크립트(빠지는 목록과 실제 파일의 대조, 틀 파일의 줄 수 상한)

### 브라우저 테스트

- [x] **Step 28. 준비와 첫 턴까지 (`web/e2e/`)**
  - 띄우기: 임시 SQLite, API 서버(고정 사용자, 가짜 LLM), 운영 빌드의 웹 서버. 끝나면 내리고 지운다
  - 정책 위반 사건을 모든 테스트가 듣는다
  - 시나리오: 키 등록 → 캐릭터 만들기 → 모험 시작 → 첫 행동 → 서술이 다 오기 전에 앞부분이 보인다

- [x] **Step 29. 나머지 시나리오**
  - 굴림이 있는 턴(굴림 카드, 합계, 패널의 변화), 전투, 끊긴 서술의 재개, 거절된 판정의 다시 보내기, 결말, 이어 열기, 모험 삭제
  - 좁은 화면(360px)의 탭, 응답 헤더의 확인, 화면마다 axe
  - 방문자의 주소가 API 서버에 닿는지의 확인 (WP-18)
  - **결과**: 13개 통과. 접근성 검사가 강조 배경의 대비 부족을 찾아 고쳤다(강조색 35% → 12%). 입체 주사위는 화면을 찍어 눈으로 확인했고, 너무 작게 보여 카메라를 굴림판에 맞췄다
  - US-6, 7, 9, 10, 12는 화면에 따로 된 표시가 없다(판정의 종류는 서술로 드러난다). 서술을 보여 주는 길은 테스트가 본다. 판정의 내용은 U2의 예시 대화 묶음이 볼 것이고 아직 돌리지 않았다

### 실행 구성과 마무리

- [x] **Step 30. 묶음 크기와 규칙의 대응**
  - `check:bundle`(화면별 기준, three.js가 플레이 밖에 섞이지 않음)
  - `check:rules`를 `web`까지 넓힌다. `W-` 규칙마다 통과한 테스트가 있는지, 예외 목록과 그 까닭

- [x] **Step 31. 실행 구성**
  - `web/Dockerfile`, `docker-compose.yml`(웹만 바깥 포트, `TRUST_PROXY_HOPS=1`, `APP_ORIGIN`), `.dockerignore`
  - 루트 `package.json`: `dev`, `e2e`, `verify`의 차례. `.github/workflows/ci.yml`에 브라우저 테스트 단계
  - Docker가 떠 있으면 이미지를 빌드해 본다
  - **결과**: Docker가 떠 있지 않아 이미지는 빌드하지 못했다. 두 Dockerfile의 설치 명령이 잠금 파일과 맞는지만 임시 폴더에서 확인했다. `pnpm dev`는 띄워서 확인했다

- [x] **Step 32. 전체 확인**
  - `pnpm verify`와 `pnpm e2e`를 돌린다. 실패하면 고친다
  - 커버리지(80/75), 묶음 크기, 규칙의 대응 결과를 적어 둔다
  - **결과**: `pnpm verify` 통과, `pnpm e2e` 13개 통과. `web` 테스트 295개, 커버리지 구문 95.55% / 갈래 91.64% / 함수 95.91% / 줄 97.09%. 묶음: 시작 157.6KB, 플레이 190.7KB, 주사위 134.0KB. `W-` 규칙 89개 모두 테스트, 예외 없음

- [x] **Step 33. 문서**
  - `README.md`: 실행 방법(로컬, Docker Compose), 포트와 변수, 화면 소개
  - `aidlc-docs/construction/web/code/code-summary.md`: 만든 것, 고친 것, 확인한 것과 확인하지 못한 것, V-1~V-7의 결과, 설계와 달라진 점
  - tech-stack-decisions.md 5장에 확인의 결과를 적는다

- [x] **Step 34. 완료 메시지를 내고 승인을 기다린다**

---

## 이 단위에서 하지 않는 것

| 항목 | 다루는 곳 |
|---|---|
| 실제 LLM으로 돌려 보기, 지시문 다듬기 | 요청하실 때. 키와 비용이 든다 |
| 실제 카카오 로그인의 확인 | 앱을 등록하신 뒤 |
| Safari, Firefox에서의 확인과 낭독기로 듣는 확인 | Build and Test의 지시서에 사람이 하는 절차로 적는다 |
| 배포 | 정해지지 않음 (NFR-3.1) |
| 소리, 밝은 한 벌, 다른 언어 | 만들지 않는다 |

---

## 규모

- 단계 34개
- 고치는 파일: `shared` 1개, `engine` 소스 1~2개와 테스트 1~2개, `api` 소스 약 4개와 테스트 약 3개, 스크립트 2개, 루트 설정 약 6개
- 새로 만드는 파일: `web` 소스 약 110개(구성 요소 약 45개), 테스트 약 70개, 브라우저 테스트 약 10개, 설정 약 8개, 스크립트 2개, 문서 1개
- 가장 큰 단일 작업: 상태를 바꾸는 함수와 그 테스트 (Step 22), 입체 주사위의 기하 (Step 24)
- 테스트가 확인하는 규칙: `W-` 규칙 89개. 코드로 확인할 수 없는 것은 예외 목록에 까닭과 함께 적는다
