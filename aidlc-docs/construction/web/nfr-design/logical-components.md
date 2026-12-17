# U3 `web` 논리 구성 요소 (Logical Components)

U3의 구성 요소와 그 배치다. 패턴은 [nfr-design-patterns.md](nfr-design-patterns.md)에 있다.

기능 설계의 화면 구성 요소(frontend-components.md)를 그대로 따르고, NFR을 받기 위해 생기는 것을 더했다. 파일의 이름은 설계의 이름이며 코드 생성에서 조금 달라질 수 있다.

---

## 1. 전체 배치

```text
   브라우저
   ┌───────────────────────────────────────────────────────────────┐
   │  화면 (features/*)      Landing · Home · Characters · Adventures │
   │                         Credential · Play                       │
   │  플레이 화면의 속       playReducer · playEffects · 일꾼          │
   │                         굴림판 (따로 받는 묶음: three.js)         │
   │  공유                   features/sheet · ui/ · lib/              │
   │  통신 (api/)            W7: 보통의 요청 · 턴 스트림 · 오류 변환    │
   └───────────────┬───────────────────────────────────────────────┘
                   │  같은 출처. 화면과 /api
                   ▼
   ┌──────────── web (Next.js 서버) ─────────────┐
   │  맨 앞: nonce와 보안 정책 (WP-17)            │
   │  화면의 틀 · 정적 파일 · 글꼴                 │
   │  /api/* 넘기기 (WP-18)                      │
   └───────────────┬─────────────────────────────┘
                   │  내부 망. 본문을 읽지 않는다
                   ▼
   ┌──────────── api (U2) ───────────────────────┐
   │  LlmClient: Anthropic 또는 대본 가짜 (WP-21)  │
   └──────────────────────────────────────────────┘
```

**글로 풀어 쓴 것**: 브라우저의 화면은 통신을 모은 한 곳(W7)을 거쳐 같은 출처의 `/api`를 부른다. Next.js 서버는 화면의 틀과 정적 파일을 내주고, 응답에 보안 정책을 붙이고, `/api`를 API 서버로 그대로 넘긴다. API 서버는 바깥에 직접 드러나지 않는다. 입체 주사위를 그리는 코드는 플레이 화면에서만 따로 받는다.

---

## 2. 폴더와 구성 요소 (Q6=A)

```text
web/
├── src/
│   ├── app/                    주소와 기능을 잇는 얇은 파일 (커버리지 밖, 경로로 적는다)
│   │   ├── layout.tsx          글꼴, 바탕, nonce를 읽어 내려 주기
│   │   ├── page.tsx            /            → features/landing
│   │   ├── login/page.tsx      /login       → features/landing (실패 안내)
│   │   ├── (signed-in)/        AuthGate와 TopNav로 감싸는 묶음
│   │   │   ├── home/page.tsx
│   │   │   ├── characters/page.tsx · new/page.tsx · [id]/page.tsx
│   │   │   ├── adventures/page.tsx
│   │   │   ├── play/[sessionId]/page.tsx
│   │   │   └── settings/key/page.tsx
│   │   ├── healthz/route.ts    상태 확인
│   │   └── error.tsx · not-found.tsx
│   ├── proxy.ts                nonce와 보안 정책을 붙인다 (WP-17)
│   ├── features/
│   │   ├── landing/            Landing, ExampleDialogue, HowItWasBuilt
│   │   ├── auth/               AuthGate, TopNav, 로그인 상태
│   │   ├── home/               Home, TodoList, 카드 셋
│   │   ├── characters/         CharacterList, CharacterCreator와 단계들, CharacterSheetPage, 초안의 검증
│   │   ├── adventures/         Adventures, SessionRow, NewAdventure, StartingScreen, DeleteSessionDialog
│   │   ├── credential/         KeySettings
│   │   ├── play/
│   │   │   ├── state/          playReducer, playEffects, 변화 줄, 대화 기록 만들기, 낭독기의 글
│   │   │   ├── runtime/        일꾼: 스트림, 다시 받기, 연출의 시계, 화면이 보이는지
│   │   │   ├── dice/           rollPlan, diceGeometry (기준 안) · DiceCanvas (기준 밖) · 굴림판
│   │   │   └── components/     PlayScreen, ChatLog와 항목들, ActionInput, Suggestions, EndingBar, SpellChoiceBanner
│   │   └── sheet/              StatusPanel, SpellPicker, SpellChoiceDialog, RollCard, 굴림의 글 (공유 기능)
│   ├── api/                    W7 (화면을 모른다)
│   ├── ui/                     기본 구성 요소 (기능을 모른다)
│   ├── lib/                    순수한 도움 함수
│   └── styles/                 색과 글꼴의 변수, Tailwind의 진입점
├── e2e/                        브라우저 테스트
├── next.config.ts              rewrites, 독립 실행 출력, 헤더
├── vitest.config.ts            커버리지의 기준과 빠지는 파일의 경로
├── playwright.config.ts
└── Dockerfile
```

### 2.1 `api/` (W7)

| 구성 요소 | 하는 일 | 패턴 |
|---|---|---|
| `http` | `fetch`를 부르는 유일한 곳. 시간 제한, 오류의 변환, `unauthenticated`의 알림 | WP-4 |
| `endpoints` | API마다 함수 하나. `shared`의 타입으로 받고 돌려준다 | WP-4 |
| `turnStream` | `openTurnStream`. 본문을 읽어 이벤트로 바꾼다. 멈춤의 판단 | WP-5 |
| `turnEventGuard` | 받은 것이 `TurnEvent`의 모양인지 보는 손 검사 | WP-5 |
| `queries` | TanStack Query의 이름, 요청 함수, 무효 규칙의 표 | WP-7 |
| `QueryProvider` | 도구의 설정(낡음, 재시도, 초점) | WP-7 |

### 2.2 `features/play/` (플레이 화면)

| 구성 요소 | 하는 일 | 패턴 |
|---|---|---|
| `playReducer` | 사건을 받아 `PlayState`를 바꾼다 | WP-1 |
| `playEffects` | 사건과 상태에서 다음에 할 일(`Command`)을 낸다 | WP-1 |
| `transcript` | 서버의 `TranscriptEntry[]`를 `ChatEntry[]`로 | 기능 설계 |
| `changeLines` | 앞뒤 상태를 견줘 변화 줄을 만든다. 조사 고르기 포함 | W-CHANGE |
| `announcements` | 낭독기에 전할 글을 만든다 | WP-14 |
| `usePlaySession` (일꾼) | 함수와 화면을 잇는다. `Command`를 실행하고 결과를 사건으로 넣는다. 화면을 떠나면 모두 끊는다 | WP-1, 5, 6 |
| `revealClock` (일꾼) | 연출의 길이를 시계로 재고 끝을 알린다 | WP-9 |
| `visibility` (일꾼) | 화면이 보이는지, 망에 붙어 있는지, 움직임 줄이기인지를 사건으로 넣는다 | WP-6, 10, 15 |
| `rollPlan` | 굴림 하나의 연출 계획 | WP-8 |
| `diceGeometry` | 모양 여섯, 눈과 자세, 시간에 따른 움직임 | WP-8, 9 |
| `DiceCanvas` | three.js로 그린다. 따로 받는 묶음 | WP-8, 9, 10 |
| `DiceTray` (굴림판) | `DiceCanvas`를 뒤에서 받아 오고, 띄우고, 건너뛰기를 받는다. 오류 경계를 가진다 | WP-9, 10 |
| `PlayLayout`, `NarrowTabs` | 폭에 따른 두 가지 배치. 좁은 화면의 탭 줄(HP와 방어도, 새 내용의 점) | WP-12, 13 |
| `useIsNarrow` | 폭이 1024px 미만인지. 스크립트가 폭을 보는 유일한 곳 | WP-13 |
| 화면 구성 요소 | 기능 설계 그대로. 상태의 조각을 받아 그리기만 한다 | WP-2, 3 |

### 2.3 `features/sheet/` (공유 기능)

| 구성 요소 | 쓰는 곳 |
|---|---|
| `StatusPanel` | 플레이 화면, 캐릭터 시트 화면 |
| `RollCard`, `rollText` (굴림을 글로) | 대화 기록, 패널의 최근 굴림, 낭독기의 글 |
| `SpellPicker`, `SpellChoiceDialog` | 캐릭터 만들기, 캐릭터 시트, 플레이 화면 |
| `labels` | 능력치, 기술, 태도, 성패, 물건 종류의 한국어 이름 |

### 2.4 `ui/` (기본 구성 요소)

| 구성 요소 | 하는 일 | 패턴 |
|---|---|---|
| `Button`, `LinkButton` | 누르는 넓이, 초점 표시, 진행 중 표시 | WP-11, 12 |
| `Dialog` | Radix의 창에 모양을 입힌 것 | WP-15 |
| `Collapsible` | Radix의 접는 구역에 모양을 입힌 것 | |
| `Tabs` | Radix의 탭에 모양을 입힌 것 | WP-13 |
| `Field`, `TextArea` | 이름표와 오류를 입력과 묶는다 | WP-14 |
| `Notice` | 안내와 오류. 알림의 역할을 가진다 | WP-14 |
| `LiveRegion` | 낭독기의 알림 자리 | WP-14 |
| `ExternalLink` | 새 창, `noopener noreferrer` | WP-19 |
| `PageTitle` | 화면의 제목, 문서의 제목, 초점 | WP-15 |
| `ErrorBoundary` | 그리다 실패한 자리에 안내와 "다시 불러오기" | WEB-NFR-58 |
| `Spinner`, `Skeleton` | 불러오는 표시. 움직임 줄이기를 따른다 | |

### 2.5 `lib/`

| 구성 요소 | 하는 일 | 패턴 |
|---|---|---|
| `safeReturnPath` | 돌아올 주소의 검사 | WP-19 |
| `csp` | `buildCsp(nonce, mode)`와 그 밖의 헤더 | WP-17 |
| `contrast` | 색의 대비 계산 (테스트가 쓴다) | WP-11 |
| `korean` | 받침에 따른 조사, 수와 날짜의 표기 | W-CHANGE-2 |
| `text` | 화면의 고정 문구 (실패 까닭, 빈 상태, 안내) | W-TEXT |
| `settings` | 값의 한곳: 멈춤 30초, 다시 받기의 횟수와 간격, 연출의 길이와 상한, 시간 제한 | WP-5, 6, 9 |

### 2.6 오류 경계의 자리 (WEB-NFR-58)

| 자리 | 실패하면 |
|---|---|
| `app/error.tsx` | 화면 전체 자리에 안내와 "다시 불러오기" |
| 플레이 화면의 대화 기록 | 그 자리에 안내. 패널과 입력창은 남는다. 다시 불러오면 세션을 다시 받는다 |
| 플레이 화면의 패널 | 그 자리에 안내. 대화는 계속된다 |
| 굴림판 | 아무것도 보이지 않는다. `dice`가 `unavailable`이 되고 그 뒤로 연출 없이 간다 |

---

## 3. 의존의 방향

```text
app/  →  features/{landing, auth, home, characters, adventures, credential, play}
                │                                   │
                │                                   └→ features/sheet
                ▼
        ui/   api/   lib/   styles/
                │
                ▼
        @aidlc-dungeon/shared (타입만)
```

| 규칙 | 강제하는 곳 |
|---|---|
| `web`은 `shared`만 쓴다. `engine`, `api`를 쓰지 않는다 | `check:deps`, 가져오기 규칙 |
| 기능 폴더끼리 가져다 쓰지 않는다. `features/sheet`만 예외다 | 가져오기 규칙 |
| `ui/`, `api/`, `lib/`는 `features/`를 가져다 쓰지 않는다 | 가져오기 규칙 |
| `fetch`는 `api/`에서만 | WP-19의 금지 규칙 |
| `three`는 `features/play/dice/`의 그리기 파일에서만 | 가져오기 규칙. 다른 곳에서 가져오면 플레이 밖의 묶음에 섞인다 |
| `features/play/state/`와 `dice/`의 계획·기하는 React, 브라우저의 것, `three`를 쓰지 않는다 | 가져오기 규칙과 전역 금지. 순수함을 지킨다 |
| `app/`에는 판단이 없다 | 검토와 `check:coverage-excludes`(빠지는 파일의 줄 수에 상한) |

---

## 4. U1, U2에 더해지는 것

| 패키지 | 구성 요소 | 무엇 | 패턴 |
|---|---|---|---|
| `shared` | `PublicRoll` | `amount`에 `sides?` | NFR 요구사항 FQ1 |
| `engine` | `toPublicRolls` | 면 수를 채운다. 테스트와 U1의 business-rules.md를 고친다 | |
| `api` | `config` | `DEV_FAKE_LLM`과 운영 환경의 금지 조합 | WP-21 |
| `api` | `llm/scripted-llm-client` | 대본 가짜 | WP-21 |
| `api` | `llm.module` | 설정에 따라 구현을 고른다. 켜졌으면 시작 로그에 경고 | WP-21 |
| `api` | 저장된 굴림의 읽기 검사 | `sides`가 없어도 통과 | |
| 뿌리 | `docker-compose.yml`, `.env.example`, README | `web` 서비스, 포트, 변수 | WP-22 |
| 뿌리 | `scripts/` | `check-deps`와 `check-rules`를 `web`까지. `check-bundle`, `check-coverage-excludes`를 더한다 | WP-20, 22 |
| 뿌리 | `eslint.config.js` | `web`의 가져오기 규칙과 금지 규칙, React 훅의 규칙 | WP-19, 23 |
| 뿌리 | `.github/workflows/ci.yml` | `verify` 뒤에 브라우저 테스트 단계 | WP-22 |
| 뿌리 | `package.json` | `dev`, `e2e`, `verify`의 차례 | WP-22 |

---

## 5. 환경 변수

| 변수 | 읽는 곳 | 뜻 | 기본값 |
|---|---|---|---|
| `API_ORIGIN` | 웹 서버 (`next.config.ts` 또는 넘기는 자리) | API 서버의 주소. 브라우저로 내려가지 않는다 | `http://localhost:3001` |
| `PORT` | 웹 서버 | 듣는 포트 | 3000 |
| `NODE_ENV` | 웹 서버 | 정책의 갈래(개발, 운영) | |
| `DEV_FAKE_LLM` | API 서버 | 대본 가짜를 쓴다. 운영에서는 켤 수 없다 | `false` |
| `APP_ORIGIN` | API 서버 (기존) | 기본값을 `http://localhost:3000`으로 고친다 | |
| `TRUST_PROXY_HOPS` | API 서버 (기존) | Compose와 브라우저 테스트에서는 1 | 0 |

웹 서버가 읽는 변수에 비밀값은 없다 (WEB-NFR-49).

---

## 6. 열려 있는 것

설계에서 정하지 못한 것은 없다. 아래는 코드 생성의 첫머리에서 확인해야 닫히는 것이다.

| 무엇 | 막혀 있는 까닭 | 닫히면 바뀌는 곳 |
|---|---|---|
| 넘기는 자리가 rewrites인가 경로 처리기인가 | V-1, V-2의 확인 | `next.config.ts`, `app/api/[...path]/route.ts`의 유무 |
| `proxy.ts`라는 이름 | Next.js 16의 문서로 확인 | 파일 이름 |
| 접근성 검사 규칙을 코드 검사에 넣는가 | V-6 | `eslint.config.js` |
| CI에서 입체 주사위가 실제로 도는가 | V-5 | 브라우저 테스트의 범위 |
