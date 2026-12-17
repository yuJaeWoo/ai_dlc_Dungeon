# 컴포넌트 의존 관계 (Component Dependency)

## 1. 의존 관계 표

행의 컴포넌트가 열의 컴포넌트를 사용하면 ●로 표시한다.

| 사용하는 쪽 \ 사용되는 쪽 | A1 인증 | A2 자격 증명 | A3 캐릭터 | A4 세션 | A5 GM | A6 엔진 | A7 콘텐츠 | A8 저장 | shared |
|---|---|---|---|---|---|---|---|---|---|
| **web** |   |   |   |   |   |   |   |   | ● |
| **A1 인증** |   |   |   |   |   |   |   | ● | ● |
| **A2 자격 증명** | ● |   |   |   | ● |   |   | ● | ● |
| **A3 캐릭터** | ● |   |   |   |   | ● | ● | ● | ● |
| **A4 세션** | ● | ● | ● |   | ● | ● | ● | ● | ● |
| **A5 GM** |   |   |   |   |   |   |   |   | ● |
| **A6 엔진** |   |   |   |   |   |   |   |   | ● |
| **A7 콘텐츠** |   |   |   |   |   |   |   |   | ● |
| **A8 저장** |   |   |   |   |   |   |   |   | ● |

- **web**은 API 서버의 모듈을 직접 참조하지 않는다. REST와 SSE로만 통신하고, 타입만 `shared`에서 가져온다.
- **A2 자격 증명**이 A5 GM을 쓰는 것은 키의 유효성을 확인하기 위해서다(`LlmClient.verifyKey`).
- **A5 GM**은 맥락을 조립할 때 세션과 콘텐츠의 **데이터**를 인자로 받는다. 세션 모듈이나 콘텐츠 모듈을 호출하지 않는다.
- **A6 엔진**, **A7 콘텐츠**, **A8 저장**은 다른 업무 모듈에 의존하지 않는다.
- 순환 의존은 없다.

## 2. 의존 방향의 규칙

| 규칙 | 이유 |
|---|---|
| A6 엔진은 어떤 모듈에도 의존하지 않는다 | LLM과 데이터베이스 없이 단위 테스트할 수 있어야 한다 (NFR-7.2) |
| A5 GM은 A6 엔진과 A8 저장에 의존하지 않는다 | AI는 상태를 직접 바꾸거나 저장할 수 없다 (FR-4.2) |
| LLM을 부르는 코드는 A5 GM 안에만 있다 | 키의 사용처와 지시문 구성을 한곳에서 관리한다 (NFR-5.2, NFR-5.4) |
| 흐름의 조율은 A4 세션에만 있다 | 판단(A5)과 계산(A6)이 서로를 모른 채 조율자를 통해서만 만난다 |
| 숨겨야 할 정보는 `shared`의 웹용 타입에 없다 | 난이도, 룰 근거, 시나리오의 숨겨진 내용이 브라우저로 내려가지 않는다 (FR-2.5) |

## 3. 통신 방식

| 구간 | 방식 | 내용 |
|---|---|---|
| web → api | REST | 로그인 상태 조회, 키 관리, 캐릭터, 세션 목록과 조회 |
| web → api | 요청 하나에 SSE 응답 | 세션 시작, 행동 제안, 서술 재개. 응답은 `TurnEvent`의 흐름이다 |
| api → 소셜 로그인 제공자 | 표준 로그인 절차 | 사용자 신원 확인 |
| api → Claude API | HTTPS | 판정은 구조화된 출력, 서술은 스트리밍 |
| api → 데이터베이스 | 데이터베이스 연결 | 저장과 조회 |
| api 내부 모듈 사이 | 프로세스 안의 직접 호출 | 모듈의 공개 서비스를 통해서만 |

## 4. 구성 도식

```mermaid
flowchart LR
    Player(["Player"])

    subgraph WEB["web"]
        Screens["Screens W1-W6"]
        ApiClient["ApiClient W7"]
    end

    subgraph API["api"]
        Auth["A1 Auth"]
        Cred["A2 Credential"]
        Char["A3 Character"]
        Sess["A4 Session"]
        Gm["A5 GM"]
        Eng["A6 Engine"]
        Cont["A7 Content"]
        Pers["A8 Persistence"]
    end

    Shared["shared types"]
    Files["content files"]
    Db[("Database")]
    Social["Social login provider"]
    Claude["Claude API"]

    Player --> Screens
    Screens --> ApiClient
    ApiClient -->|"REST and SSE"| Auth
    ApiClient -->|"REST and SSE"| Cred
    ApiClient -->|"REST and SSE"| Char
    ApiClient -->|"REST and SSE"| Sess

    Sess --> Auth
    Sess --> Cred
    Sess --> Char
    Sess --> Gm
    Sess --> Eng
    Sess --> Cont
    Sess --> Pers
    Char --> Auth
    Char --> Eng
    Char --> Cont
    Char --> Pers
    Cred --> Auth
    Cred --> Gm
    Cred --> Pers
    Auth --> Pers

    Auth --> Social
    Gm --> Claude
    Cont --> Files
    Pers --> Db

    WEB -.-> Shared
    API -.-> Shared
```

### 텍스트 대체 표현

```text
Player -> web (화면 W1-W6 -> ApiClient W7) -> [REST, SSE] -> api

api 내부
  A4 Session    -> A1 Auth, A2 Credential, A3 Character, A5 GM, A6 Engine, A7 Content, A8 Persistence
  A3 Character  -> A1 Auth, A6 Engine, A7 Content, A8 Persistence
  A2 Credential -> A1 Auth, A5 GM, A8 Persistence
  A1 Auth       -> A8 Persistence
  A5 GM, A6 Engine, A7 Content, A8 Persistence -> 다른 업무 모듈에 의존하지 않음

api 외부
  A1 Auth        -> 소셜 로그인 제공자
  A5 GM          -> Claude API
  A7 Content     -> content 파일
  A8 Persistence -> 데이터베이스

web 과 api 는 shared 의 타입을 함께 쓴다
```

## 5. 한 턴의 데이터 흐름

```mermaid
sequenceDiagram
    participant W as web
    participant S as A4 Session
    participant C as A2 Credential
    participant G as A5 GM
    participant E as A6 Engine
    participant P as A8 Persistence
    participant L as Claude API

    W->>S: sendAction(sessionId, text)
    S->>P: load session and acquire turn lock
    S->>C: resolveKey(user)
    S->>G: build context and adjudicate
    G->>L: structured request
    L-->>G: Ruling
    G-->>S: Ruling
    S->>E: resolve(state, ruling)
    E-->>S: ResolvedRuling with rolls and next state
    S->>P: commitResolved(record, next state)
    S-->>W: event roll
    S->>G: narrateTurn(resolved)
    G->>L: streaming request
    L-->>G: text chunks
    G-->>S: text chunks
    S-->>W: event narration_delta
    S->>P: attachNarration(turnId, narration)
    S-->>W: event state_updated
    S-->>W: event turn_completed
    S->>P: release turn lock
```

### 텍스트 대체 표현

```text
 1. web      -> Session     : 행동 제안 (세션 ID, 문장)
 2. Session  -> Persistence : 세션을 읽고 턴 잠금을 얻는다
 3. Session  -> Credential  : 사용할 API 키를 결정한다
 4. Session  -> GM          : 맥락을 조립하고 판정을 요청한다
 5. GM       -> Claude API  : 구조화된 출력 요청
 6. GM       -> Session     : 판정 (Ruling)
 7. Session  -> Engine      : 판정을 검증하고 주사위를 굴리고 새 상태를 만든다
 8. Session  -> Persistence : 턴 기록과 새 상태를 한 번에 저장한다 (확정)
 9. Session  -> web         : roll 이벤트
10. Session  -> GM          : 확정된 결과의 서술을 요청한다
11. GM       -> Claude API  : 스트리밍 요청
12. Session  -> web         : narration_delta 이벤트 (여러 번)
13. Session  -> Persistence : 서술을 턴 기록에 붙인다 (마무리)
14. Session  -> web         : state_updated, turn_completed 이벤트
15. Session  -> Persistence : 턴 잠금을 푼다
```

8번이 끝나기 전에 실패하면 아무것도 저장되지 않는다. 8번 뒤에 실패하면 결과는 확정된 채로 남고 서술만 다시 받는다.

## 6. 숨겨야 할 정보의 경계

| 정보 | 있는 곳 | 브라우저로 내려가는가 |
|---|---|---|
| GM 지시문, 룰 발췌본 본문 | A5 GM, A7 콘텐츠 | 아니오 |
| 시나리오의 숨겨진 내용 | A7 콘텐츠 | 아니오 |
| 판정의 내부 근거와 난이도 | A4 세션, A8 저장 (턴 기록) | 아니오 |
| 주사위 눈, 수정치, 합계 | `PublicRoll` | 예 |
| 캐릭터 시트, 인벤토리 | `PlayerVisibleState` | 예 |
| GM의 서술 | `narration_delta` | 예 |
| 플레이어의 API 키 | A2 자격 증명 | 가려진 형태로만 |
