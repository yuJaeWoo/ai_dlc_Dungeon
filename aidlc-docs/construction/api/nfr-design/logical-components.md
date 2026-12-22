# U2 `api` 논리 구성 요소 (Logical Components)

U2의 구성 요소와 그 배치다. 패턴은 [nfr-design-patterns.md](nfr-design-patterns.md)에 있다.

application-design의 구성 요소(A1 Auth, A2 Credential, A3 Character, A4 Session, A5 GM, A7 Content, A8 Persistence)와 서비스(S1~S5)를 그대로 따르고, NFR을 받기 위해 생기는 것을 더했다.

---

## 1. 전체 배치

```text
                          브라우저 (U3)
                               │  같은 주소의 /api
                               ▼
 ┌──────────────────────────── api ────────────────────────────────┐
 │  입구:  요청 수 제한 → 출처 검사 → 로그인 가드 → 입력 검사 파이프     │
 │         오류 변환 필터 · 요청 로그                                  │
 │                                                                  │
 │  컨트롤러:  Auth · Credential · Character · Scenario · Session · Health │
 │                                                                  │
 │  서비스:   AuthService · CredentialService · CharacterService       │
 │           SessionService · TurnService                            │
 │                                                                  │
 │  GM:      Adjudicator · Narrator · ContextBuilder · SceneTracker   │
 │                                                                  │
 │  경계:    LlmClient · KakaoClient · Clock · IdGenerator · KeyCipher │
 │           ContentStore · 저장소들 (Prisma)                         │
 └──────────────────────────────────────────────────────────────────┘
        │                │                 │                │
        ▼                ▼                 ▼                ▼
   Claude API        카카오 로그인        SQLite 파일        content/ 파일
   (방문자의 키)                       (볼륨)             (이미지에 포함)

   패키지:  shared (타입) · engine (검증, 계산, 주사위, 화면용 변환)
```

의존의 방향은 위에서 아래로만 흐른다. 서비스와 GM은 경계의 인터페이스만 알고 구현을 모른다.

---

## 2. 모듈

| 모듈 | 구성 요소 | 내보내는 것 |
|---|---|---|
| `ConfigModule` | `AppConfig` (얼린 설정 값), 설정 스키마 | `AppConfig` |
| `PersistenceModule` | `PrismaService`, 저장소 일곱 개, `TransactionRunner` | 저장소의 인터페이스 |
| `ContentModule` | `ContentLoader`, `ContentStore`, 시나리오 형식 검사 | `ContentStore` |
| `AuthModule` | `AuthController`, `AuthService`, `KakaoClient`, `SessionGuard`, `OriginGuard`, `DevUserGuard` | 가드, 현재 사용자를 꺼내는 데코레이터 |
| `CredentialModule` | `CredentialController`, `CredentialService`, `KeyCipher` | `CredentialService` |
| `LlmModule` | `LlmClient` (`AnthropicLlmClient`), 실패의 분류 | `LlmClient` |
| `GmModule` | `Adjudicator`, `Narrator`, `ContextBuilder`, `SceneTracker`, 지시문, 판정 스키마 | `Adjudicator`, `Narrator`, `SceneTracker` |
| `CharacterModule` | `CharacterController`, `CharacterService` | `CharacterService` |
| `SessionModule` | `SessionController`, `ScenarioController`, `SessionService`, `TurnService`, `TurnLock`, `TurnEventStream` | |
| `HealthModule` | `HealthController` | |
| `CommonModule` | `Clock`, `IdGenerator`, 입력 검사 파이프, 오류 변환 필터, 로그 설정 | 위 전부 |

**모듈 사이의 의존** (화살표는 "쓴다"):

```text
SessionModule ──> GmModule ──> LlmModule
      │              │
      │              └──> ContentModule
      ├──> CharacterModule
      ├──> CredentialModule
      └──> ContentModule

CharacterModule ──> ContentModule
AuthModule, CredentialModule, CharacterModule, SessionModule, ContentModule ──> PersistenceModule
모든 모듈 ──> ConfigModule, CommonModule
```

순환은 없다. `GmModule`은 저장소와 키를 모른다. 받은 값으로 LLM을 부르고 결과를 돌려줄 뿐이다.

---

## 3. 구성 요소

### 3.1 입구

| 구성 요소 | 하는 일 | 패턴 |
|---|---|---|
| 요청 수 제한 | 주소별, 사용자별로 센다. 넘으면 `rate_limited` | AP-17 |
| `OriginGuard` | 상태를 바꾸는 요청의 `Origin`을 대조한다 | AP-14 |
| `SessionGuard` | 쿠키에서 로그인 상태를 찾아 현재 사용자를 요청에 붙인다. 없으면 `unauthenticated` | AP-14 |
| `DevUserGuard` | 개발용 고정 사용자를 붙인다. 설정으로 켰을 때 `SessionGuard` 대신 쓰인다 | AP-21 |
| 입력 검사 파이프 | 본문, 쿼리, 경로의 값을 Zod 스키마로 검사한다 | AP-18 |
| 오류 변환 필터 | 모든 예외를 `ApiError`로 바꾼다. 알려진 업무 오류는 그 코드와 한국어 안내로, 모르는 예외는 `internal`로. 세부는 로그에만 남긴다 | API-NFR-41c, 59 |

가드는 전역으로 걸고, 로그인이 필요 없는 경로(캐릭터 선택지, 시나리오 목록, 로그인 시작과 돌아오기, 상태 확인)만 표시해 뺀다. 새 경로는 기본으로 보호된다.

### 3.2 서비스

| 구성 요소 | 하는 일 | 쓰는 것 |
|---|---|---|
| `AuthService` (S4) | 로그인의 시작과 돌아오기, 사용자의 생성, 서버 세션의 생성과 삭제, 만료된 세션의 정리 | `KakaoClient`, 사용자와 세션 저장소, `Clock`, `IdGenerator` |
| `CredentialService` (S5) | 키의 등록(확인 뒤 암호화), 상태 조회, 삭제, `withKey` | `KeyCipher`, `LlmClient.verifyKey`, 키 저장소, `AppConfig` |
| `CharacterService` (S3) | 선택지 만들기, 캐릭터 만들기(엔진의 검증과 계산), 목록과 상세, 모험 밖의 주문 고르기 | 엔진, `ContentStore`, 캐릭터 저장소 |
| `SessionService` (S2) | 세션 시작(첫 장면의 서술 뒤 한 번에 저장), 목록, 열기, 삭제, 모험 중의 주문 고르기 | 엔진, `Narrator`, `ContentStore`, `CredentialService`, `TurnLock`, 저장소 |
| `TurnService` (S1) | 턴 처리와 서술 다시 받기. 흐름은 3.4절 | `TurnLock`, `Adjudicator`, `Narrator`, `SceneTracker`, 엔진, `CredentialService`, `TransactionRunner`, 저장소 |

### 3.3 GM

| 구성 요소 | 하는 일 |
|---|---|
| `ContextBuilder` (A5c) | 판정자용과 서술자용의 `LlmRequest`를 만든다. 순수 함수다. 시각과 난수를 쓰지 않는다 (AP-9, 11, 12, 13) |
| `Adjudicator` (A5a) | `ContextBuilder`의 요청으로 `LlmClient.adjudicate`를 부르고, 응답의 모양을 검사해 `AdjudicatorOutput` 또는 위반을 돌려준다. 엔진은 부르지 않는다 |
| `Narrator` (A5b) | `NarrationBrief`를 만들고 `LlmClient.narrate`를 불러 조각을 넘긴다. 첫 장면의 서술도 맡는다 |
| `SceneTracker` | 상태에서 열린 장면을 계산하고, 판정이 닫힌 장면의 이름을 썼는지 검사한다. 순수 함수다 (A-SCENE) |
| 지시문 | 판정자용과 서술자용의 글. 코드와 함께 저장소에 둔다. 콘텐츠 묶음에 들어가지 않는다 |
| 판정 스키마 | LLM용 JSON Schema와 API의 Zod 스키마 (AP-8) |
| `NarrationBriefBuilder` | 확정된 판정에서 서술자에게 줄 결과를 옮겨 담는다. NPC의 HP를 상태 말로, 굴림을 결과와 아슬아슬함으로 바꾼다. 순수 함수다 |

재요청의 반복(위반 뒤 한 번 더)은 `TurnService`가 맡는다. 판정이 통과했는지는 엔진까지 가야 알 수 있기 때문이다.

### 3.4 `TurnService`의 흐름과 구성 요소

```text
submitAction(userId, sessionId, text, signal, emit)
  │
  ├─ sessions.findOwned                                   AP-16
  ├─ 검사: 진행 중, 끊긴 서술 없음
  ├─ TurnLock.acquire                                     AP-1
  │    try {
  ├─ ContentStore.get(session.contentVersionId)           AP-20
  ├─ emit(turn_started), emit(stage: adjudicating)        AP-4
  ├─ 두 번까지:
  │    ├─ CredentialService.withKey → Adjudicator.adjudicate(ctx, signal)   AP-15, AP-3
  │    ├─ SceneTracker.checkNames
  │    └─ engine.resolveRuling(state, ruling, { scenario, rules, dice })
  │         통과하면 나간다. 아니면 위반을 붙여 다시 (emit stage: retrying)
  ├─ signal이 취소됐으면 여기서 끝낸다 (저장 없음)          AP-3
  ├─ SceneTracker.reveal(nextState)
  ├─ TransactionRunner.run: 턴 넣기, 세션 갱신, (결말이면) 캐릭터 갱신     AP-2
  ├─ emit(roll...), emit(state_updated)
  ├─ emit(stage: narrating)
  ├─ CredentialService.withKey → Narrator.narrate(...)  — 취소 신호 없음    AP-3
  │    조각마다 emit(narration_delta). 보내기 실패는 무시한다
  ├─ turns.attachNarration
  ├─ emit(turn_completed)
  │    } catch → 실패의 종류로 바꿔 emit(turn_failed)       AP-5
  │    finally {
  ├─ TurnLock.release
  └─ 턴 요약 로그                                         AP-22
       }
```

| 구성 요소 | 하는 일 |
|---|---|
| `TurnLock` | 잡기, 풀기, "내 잠금으로 갱신한다"의 조건 만들기 (AP-1) |
| `TransactionRunner` | 함수 하나를 트랜잭션 안에서 실행한다. 서비스는 Prisma의 트랜잭션 객체를 직접 다루지 않는다 |
| `TurnEventStream` | `emit`을 SSE 응답에 잇는다. 헤더, 주기적인 주석 줄, 연결이 끊겼을 때의 취소 신호를 맡는다 (AP-3, AP-4) |
| `TurnLogger` | 단계별 시간과 호출별 사용량을 모아 끝날 때 한 줄로 쓴다 (AP-22) |

`resumeNarration`은 같은 뼈대에서 판정과 확정을 뺀 것이다. 잠금을 잡고, 저장된 턴 기록으로 서술자를 부르고, 서술을 붙인다.

### 3.5 경계

| 인터페이스 | 실제 구현 | 테스트용 구현 |
|---|---|---|
| `LlmClient` | `AnthropicLlmClient` (`@anthropic-ai/sdk`) | `FakeLlmClient` (정해 둔 응답, 받은 요청의 기록) |
| `KakaoClient` | `HttpKakaoClient` (요청 세 가지: 인가 주소 만들기, 코드를 토큰으로, 사용자 정보) | `FakeKakaoClient` |
| `Clock` | 시스템 시계 | 손으로 돌리는 시계 |
| `IdGenerator` | 암호학적 난수 | 차례로 나오는 값 |
| `KeyCipher` | AES-256-GCM (AP-15) | 같은 구현을 고정된 키로 |
| `ContentStore` | 파일을 읽고 데이터베이스에 묶음을 둔다 | 엔진의 테스트 자료로 만든 묶음 |
| 저장소 일곱 개 | Prisma | 통합 테스트는 실제 구현과 임시 파일, 규칙 테스트는 메모리 구현 |
| `Dice` (엔진) | `createCryptoDice` | `createFixedDice` |

저장소: `UserRepository`, `AuthSessionRepository`, `CredentialRepository`, `CharacterRepository`, `ContentVersionRepository`, `SessionRepository`, `TurnRepository`.

메모리 구현과 실제 구현이 같은 동작을 하는지는 같은 테스트 묶음을 두 구현에 돌려 확인한다(저장소의 계약 테스트).

---

## 4. 폴더

```text
api/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── main.ts                  시작과 종료 (AP-21)
│   ├── app.module.ts
│   ├── config/                  설정 스키마, AppConfig
│   ├── common/                  Clock, IdGenerator, 파이프, 필터, 로그 설정, 오류 종류
│   ├── persistence/             PrismaService, 저장소, TransactionRunner, JSON 열의 스키마
│   ├── content/                 ContentLoader, ContentStore, 시나리오 형식과 검사, 식별자 계산
│   ├── auth/                    컨트롤러, 서비스, 가드, KakaoClient
│   ├── credential/              컨트롤러, 서비스, KeyCipher
│   ├── llm/                     LlmClient, AnthropicLlmClient, 실패의 분류
│   ├── gm/
│   │   ├── prompts/             판정자와 서술자의 지시문
│   │   ├── schema/              LLM용 판정 스키마, API의 모양 검사
│   │   ├── context/             ContextBuilder, 지난 턴 줄이기, 직렬화
│   │   ├── adjudicator.ts
│   │   ├── narrator.ts
│   │   ├── narration-brief.ts
│   │   └── scene-tracker.ts
│   ├── character/
│   ├── session/                 컨트롤러, SessionService, TurnService, TurnLock, TurnEventStream
│   └── health/
├── test/
│   ├── fakes/                   FakeLlmClient, FakeKakaoClient, 메모리 저장소, 시계
│   ├── helpers/                 임시 데이터베이스, 테스트용 서버, SSE 읽기
│   ├── unit/                    규칙 테스트
│   └── integration/             통합 테스트
├── evals/
│   ├── dialogues/               예시 대화 (YAML)
│   └── run.ts                   실행 명령 (AP-24)
└── package.json

content/
├── rules/
│   ├── rule-text.md
│   └── rules-data.yaml
└── scenarios/
    └── abandoned-mill.yaml
```

unit-of-work.md가 정한 폴더(`auth`, `credential`, `character`, `session`, `gm`, `content`, `persistence`, `test`)에 `config`, `common`, `llm`, `health`, `evals`가 더해졌다.

**가져오기의 규칙** (ESLint로 지킨다, AP-25):

| 폴더 | 가져올 수 없는 것 |
|---|---|
| `gm/`, `session/`, `character/` | `@anthropic-ai/sdk`, `@prisma/client` |
| `gm/context/`, `gm/scene-tracker.ts`, `gm/narration-brief.ts` | NestJS, 저장소, 시계, 난수 (순수 함수다) |
| `config/`를 뺀 전부 | `process.env` |
| `src/` 전부 | `shared`와 `engine`의 내부 경로 (공개된 입구만) |

---

## 5. U1에 더해지는 것

`shared`와 `engine`의 변경은 기능 설계에서 정했다(domain-entities.md 7장, business-rules.md 12장). NFR 설계에서 더해지는 것은 `shared`의 타입뿐이다.

| 무엇 | 왜 |
|---|---|
| `TurnEvent`에 `stage` 이벤트 | AP-4 |
| `TurnFailureReason`에 `gm_declined` | AP-5 |
| `ApiErrorCode`에 `rate_limited` | AP-17 |

루트의 스크립트에 더해지는 것: `check:deps`에 `api`의 허용 목록, `check:rules`에 `A-` 번호, `verify`에 Prisma 클라이언트의 생성과 `api`의 빌드와 테스트.

---

## 6. 실행 구성

```text
docker compose up
   └── api      Node.js 24 이미지. 시작하며 마이그레이션과 콘텐츠 읽기를 한다
                볼륨: SQLite 파일
                환경 변수: tech-stack-decisions.md 3장
                상태 확인: /api/health
   (web은 U3에서 더한다. /api를 api 서비스로 넘긴다)
```

로컬에서 Docker 없이도 실행할 수 있다. 데이터베이스가 파일이므로 `pnpm` 명령 하나로 서버가 뜬다.

---

## 7. 코드 생성으로 넘기는 것

코드 생성의 첫 단계에서 확인할 것(tech-stack-decisions.md 5장)에 이 설계에서 생긴 것을 더한다.

| 확인할 것 | 다를 때의 길 |
|---|---|
| NestJS 12가 ESM으로 빌드되고 Vitest에서 도는가 | `api`만 CommonJS로 (AP-25) |
| 구조화된 출력이 판정의 구분 합집합을 받는가 | 평평하게 푼 스키마와 변환 (AP-8) |
| 조건이 붙은 유일 색인을 Prisma로 쓸 수 있는가 | 마이그레이션에 SQL로 (AP-19) |
| 서술자의 입력이 재사용의 최소 크기를 넘는가 | 넘지 않으면 재사용 없이 간다 (AP-9) |
| 글자 수로 어림한 분량이 실제 토큰 수와 얼마나 다른가 | 계수를 맞춘다 (AP-13) |
| 깊이 `medium`과 `low`에서 응답 시간이 목표 안에 드는가 | 설정값을 조정하고 목표를 고친다 (AP-6) |
