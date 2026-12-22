# 실행 계획 (Execution Plan)

## 상세 분석 요약

### 변경 영향 평가 (Change Impact Assessment)
- **User-facing changes**: Yes. 로그인, API 키 등록, 캐릭터 생성, 채팅 플레이, 상태 패널, 이어 하기까지 화면 전체가 신규다 (US-1 ~ US-15).
- **Structural changes**: Yes. 웹 클라이언트, API 서버, 데이터베이스, LLM 연동으로 이루어진 구조를 처음부터 세운다 (NFR-2.1).
- **Data model changes**: Yes. 사용자, 캐릭터, 세션, 대화 기록, 게임 상태(시트·인벤토리·세계 상태), 판정 내부 기록의 모델이 새로 필요하다 (FR-4.1, FR-2.7, FR-7.3).
- **API changes**: Yes. 웹과 API 서버 사이의 계약 전체가 신규이며, GM 응답 스트리밍이 포함된다 (NFR-1.4).
- **NFR impact**: Yes. 판정 일관성(NFR-4), 지시문 덮어쓰기 방어와 API 키 보호(NFR-5), 호출 비용(NFR-6)이 설계에 직접 영향을 준다.

### 위험 평가 (Risk Assessment)
- **Risk Level**: Medium
- **Rollback Complexity**: Easy. 그린필드이고 로컬 실행이 목표라 되돌릴 운영 시스템이 없다.
- **Testing Complexity**: Complex. AI GM의 응답은 매번 달라지므로, 판정 유형·상태 변화·내부 기록처럼 결정적으로 확인할 수 있는 부분과 사람이 확인해야 하는 부분을 나누어야 한다.

### 주요 위험 요소

| 위험 | 내용 | 다루는 단계 |
|---|---|---|
| 판정 품질 | AI가 룰을 잘못 읽거나 같은 상황에서 판정이 흔들릴 수 있다 (FR-3.2, NFR-4.2) | Application Design, Functional Design |
| 서술과 상태의 불일치 | AI의 서술과 코드가 반영한 상태가 어긋날 수 있다 (FR-4.2) | Application Design, Functional Design |
| 긴 대화의 맥락 유지 | 대화가 길어지면 과거 사실을 놓칠 수 있다 (미결 사항 O-3) | Application Design |
| 지시문 덮어쓰기 | 플레이어 입력으로 상태나 지시문을 조작하려는 시도 (NFR-5.4, US-10) | NFR Requirements, NFR Design |
| API 키 취급 | 방문자의 키를 어디에 두고 어떻게 전달할지 (미결 사항 O-1) | NFR Requirements |
| 전투 범위 | SRD에서 어디까지 발췌할지에 따라 작업량이 크게 달라진다 (미결 사항 O-2, US-13) | Functional Design |

---

## 워크플로 시각화

```mermaid
flowchart TD
    Start(["User Request"])

    subgraph INCEPTION["INCEPTION PHASE"]
        WD["Workspace Detection<br/><b>COMPLETED</b>"]
        RE["Reverse Engineering<br/><b>SKIP</b>"]
        RA["Requirements Analysis<br/><b>COMPLETED</b>"]
        US["User Stories<br/><b>COMPLETED</b>"]
        WP["Workflow Planning<br/><b>IN PROGRESS</b>"]
        AD["Application Design<br/><b>EXECUTE</b>"]
        UG["Units Generation<br/><b>EXECUTE</b>"]
    end

    subgraph CONSTRUCTION["CONSTRUCTION PHASE"]
        FD["Functional Design<br/><b>EXECUTE</b>"]
        NFRA["NFR Requirements<br/><b>EXECUTE</b>"]
        NFRD["NFR Design<br/><b>EXECUTE</b>"]
        ID["Infrastructure Design<br/><b>SKIP</b>"]
        CG["Code Generation<br/><b>EXECUTE</b>"]
        BT["Build and Test<br/><b>EXECUTE</b>"]
    end

    subgraph OPERATIONS["OPERATIONS PHASE"]
        OPS["Operations<br/><b>PLACEHOLDER</b>"]
    end

    Start --> WD
    WD --> RA
    RA --> US
    US --> WP
    WP --> AD
    AD --> UG
    UG --> FD
    FD --> NFRA
    NFRA --> NFRD
    NFRD --> CG
    CG -.->|Next Unit| FD
    CG --> BT
    BT -.-> OPS
    BT --> End(["Complete"])

    style WD fill:#4CAF50,stroke:#1B5E20,stroke-width:3px,color:#fff
    style RA fill:#4CAF50,stroke:#1B5E20,stroke-width:3px,color:#fff
    style US fill:#4CAF50,stroke:#1B5E20,stroke-width:3px,color:#fff
    style WP fill:#4CAF50,stroke:#1B5E20,stroke-width:3px,color:#fff
    style CG fill:#4CAF50,stroke:#1B5E20,stroke-width:3px,color:#fff
    style BT fill:#4CAF50,stroke:#1B5E20,stroke-width:3px,color:#fff
    style AD fill:#FFA726,stroke:#E65100,stroke-width:3px,stroke-dasharray: 5 5,color:#000
    style UG fill:#FFA726,stroke:#E65100,stroke-width:3px,stroke-dasharray: 5 5,color:#000
    style FD fill:#FFA726,stroke:#E65100,stroke-width:3px,stroke-dasharray: 5 5,color:#000
    style NFRA fill:#FFA726,stroke:#E65100,stroke-width:3px,stroke-dasharray: 5 5,color:#000
    style NFRD fill:#FFA726,stroke:#E65100,stroke-width:3px,stroke-dasharray: 5 5,color:#000
    style RE fill:#BDBDBD,stroke:#424242,stroke-width:2px,stroke-dasharray: 5 5,color:#000
    style ID fill:#BDBDBD,stroke:#424242,stroke-width:2px,stroke-dasharray: 5 5,color:#000
    style OPS fill:#BDBDBD,stroke:#424242,stroke-width:2px,stroke-dasharray: 5 5,color:#000
    style INCEPTION fill:#BBDEFB,stroke:#1565C0,stroke-width:3px,color:#000
    style CONSTRUCTION fill:#C8E6C9,stroke:#2E7D32,stroke-width:3px,color:#000
    style OPERATIONS fill:#FFF59D,stroke:#F57F17,stroke-width:3px,color:#000
    style Start fill:#CE93D8,stroke:#6A1B9A,stroke-width:3px,color:#000
    style End fill:#CE93D8,stroke:#6A1B9A,stroke-width:3px,color:#000

    linkStyle default stroke:#333,stroke-width:2px
```

### 텍스트 대체 표현

```text
INCEPTION PHASE
  1. Workspace Detection     COMPLETED
  2. Reverse Engineering     SKIP (그린필드)
  3. Requirements Analysis   COMPLETED
  4. User Stories            COMPLETED
  5. Workflow Planning       IN PROGRESS
  6. Application Design      EXECUTE
  7. Units Generation        EXECUTE

CONSTRUCTION PHASE (단위마다 8~11을 반복)
  8. Functional Design       EXECUTE
  9. NFR Requirements        EXECUTE
 10. NFR Design              EXECUTE
     Infrastructure Design   SKIP
 11. Code Generation         EXECUTE
 12. Build and Test          EXECUTE (모든 단위가 끝난 뒤)

OPERATIONS PHASE
     Operations              PLACEHOLDER
```

---

## 실행할 단계

### 🔵 INCEPTION PHASE
- [x] Workspace Detection (COMPLETED)
- [x] Reverse Engineering (SKIPPED: 그린필드)
- [x] Requirements Analysis (COMPLETED)
- [x] User Stories (COMPLETED)
- [x] Execution Plan (IN PROGRESS)
- [ ] Application Design - EXECUTE
  - **Rationale**: 시스템 전체가 신규여서 컴포넌트 경계를 먼저 정해야 한다. 특히 "AI는 판단과 서술, 코드는 굴림·계산·상태 반영"(FR-2.4, FR-4.2)이라는 역할 분담을 한 턴의 처리 흐름으로 구체화해야 하고, 긴 대화의 맥락 유지 방식(O-3)도 여기서 정한다. 룰과 시나리오를 데이터로 두어 이후 "메이커" 기능을 막지 않는 구조(requirements.md 4장)도 이 단계의 몫이다.
- [ ] Units Generation - EXECUTE
  - **Rationale**: 웹, API, 데이터 모델, LLM 연동이 모두 새로 필요하고 스토리가 15개다. 한 번에 설계하고 구현하기에는 크므로 작업 단위로 나누어, 단위마다 설계와 코드를 끝내고 다음으로 넘어간다. 핵심 판정 루프를 앞 단위에 두어 MVP 성공 기준을 일찍 확인할 수 있게 한다.

### 🟢 CONSTRUCTION PHASE
- [ ] Functional Design - EXECUTE (단위별)
  - **Rationale**: 데이터 모델과 업무 규칙이 모두 신규다. 판정 결과의 구조, 상태 변경 규칙, SRD 발췌 범위와 전투 규칙의 경계(O-2), 캐릭터 생성 규칙을 상세히 정해야 한다.
- [ ] NFR Requirements - EXECUTE (단위별)
  - **Rationale**: 기술 스택의 세부(데이터베이스 종류, 버전, 소셜 로그인 제공자)가 정해지지 않았고(NFR-2.2, 가정 A-3), API 키 저장 위치(O-1), 지시문 덮어쓰기 방어(NFR-5.4), 스트리밍(가정 A-2), 호출 비용(NFR-6)을 요구사항으로 확정해야 한다. DevOps Engineer와 Security Engineer 페르소나가 주로 자문하는 단계다.
- [ ] NFR Design - EXECUTE (단위별)
  - **Rationale**: NFR Requirements에서 정한 내용을 구체적인 패턴으로 옮겨야 한다. 턴 처리가 실패했을 때 상태가 절반만 바뀌지 않게 하는 방식(US-5, US-14), 플레이어 입력과 지시문을 분리하는 방식, 변하지 않는 입력을 재사용하는 방식이 여기에 해당한다.
- [ ] Infrastructure Design - SKIP
  - **Rationale**: 로컬에서 Docker Compose로 실행하는 것이 목표이고 배포는 나중에 결정한다(NFR-3.1, Q20=C). 매핑할 클라우드 자원이 없다. Docker Compose 구성은 Code Generation에서 다룬다. 공개 배포(Epic 10)를 시작할 때 이 단계를 실행한다.
- [ ] Code Generation - EXECUTE (ALWAYS, 단위별)
  - **Rationale**: 구현 계획 수립과 코드 생성이 필요하다.
- [ ] Build and Test - EXECUTE (ALWAYS)
  - **Rationale**: 빌드, 테스트, 검증이 필요하다. AI 판정은 결정적으로 확인할 수 있는 기준(판정 유형, 상태 변화, 내부 기록)과 사람이 플레이하며 확인할 기준을 나누어 지침을 만든다.

### 🟡 OPERATIONS PHASE
- [ ] Operations - PLACEHOLDER
  - **Rationale**: 향후 배포와 모니터링 워크플로를 위한 자리다.

---

## 단계별 상세 수준

| 단계 | 수준 | 이유 |
|---|---|---|
| Application Design | Standard | 컴포넌트 수는 많지 않지만 한 턴의 처리 흐름과 AI/코드 경계를 분명히 그려야 한다 |
| Units Generation | Standard | 혼자 진행하므로 단위 수는 적게 유지한다 |
| Functional Design | 판정과 상태를 다루는 단위는 Comprehensive, 나머지는 Standard | 판정 루프가 제품의 핵심이고 위험이 가장 크다 |
| NFR Requirements / NFR Design | Standard | 확장 규칙(보안, 복원력)은 꺼 두었으므로 기능상 필요한 범위로 한정한다 |
| Code Generation | Standard | |
| Build and Test | Standard | 성능 테스트는 로컬 데모 범위에서 필요한 만큼만 둔다 |

---

## 확장 설정과 페르소나 참여

| 확장 | 적용 | 이후 단계에서의 동작 |
|---|---|---|
| Security Baseline | 아니오 | 적용하지 않는다. 기능상 필요한 보안 요구(NFR-5)는 일반 요구사항으로 다룬다 |
| Resiliency Baseline | 아니오 | 적용하지 않는다 |
| Property-Based Testing | 아니오 | 적용하지 않는다 |
| Persona Proxy | 예 | 아래 표에 따라 질문 파일에 자문 블록을 붙인다 |

| 단계 | Product Owner | Software Architect | DevOps Engineer | Security Engineer |
|---|---|---|---|---|
| Application Design | - | 주 | - | - |
| Units Generation | 보조 | 주 | 보조 | - |
| Functional Design | 보조 | 보조 | - | 보조 |
| NFR Requirements | - | 보조 | 주 | 주 |
| NFR Design | - | 주 | 주 | 주 |
| Code Generation (계획) | - | 보조 | 보조 | 보조 |
| Build and Test | - | - | 보조 | 보조 |

Backend Engineer, Frontend Engineer, QA Engineer 페르소나는 켜지 않았으므로 Functional Design과 Build and Test에서 해당 영역의 자문은 붙지 않는다.

---

## 예상 규모

- **전체 단계**: 13개 (Operations 자리 포함)
- **완료**: 4개 (Workspace Detection, Requirements Analysis, User Stories, 그리고 지금의 Workflow Planning)
- **건너뜀**: 2개 (Reverse Engineering, Infrastructure Design)
- **남은 실행 단계**: 7종 (Application Design, Units Generation, 단위별 Functional Design·NFR Requirements·NFR Design·Code Generation, 그리고 Build and Test)
- **소요 시간**: 단위 수가 정해지지 않아 지금은 어림할 수 없다. Units Generation이 끝나면 "단위 수 × 4단계"로 남은 승인 횟수를 셀 수 있다.

---

## 성공 기준

- **Primary Goal**: "자유 제안 → GM 판정 → 결과" 루프가 설득력 있게 동작하고, 샘플 시나리오 하나를 처음부터 끝까지 플레이할 수 있다 (requirements.md 1.2).
- **Key Deliverables**:
  - 로컬에서 Docker Compose 명령 하나로 실행되는 웹 애플리케이션
  - D&D 5판 SRD 핵심 발췌 룰 문서(한국어)와 샘플 시나리오 데이터 1개
  - US-1부터 US-15까지의 인수 기준을 만족하는 구현
  - 빌드와 테스트 지침
- **Quality Gates**:
  - 주사위, 수치 증감, 상태 반영 코드에 단위 테스트가 있고 통과한다 (NFR-7.2)
  - 판정 스토리의 결정적 기준(판정 유형, 상태 변화, 내부 기록)이 자동으로 확인된다
  - GM의 서술과 실제 상태가 어긋나지 않는다 (US-8 기준 6, US-11 기준 3)
  - 지시문 덮어쓰기 시도가 상태를 바꾸지 못한다 (US-10)
  - 사람이 샘플 시나리오를 끝까지 플레이해 20~30분 안팎에 결말에 도달한다 (US-15)

---

## 변경 기록: Units Generation 결과 반영

Units Generation에서 정한 내용에 따라 위 계획의 일부를 아래와 같이 고친다. 위 본문은 승인 당시의 기록으로 남겨 둔다.

### 단위와 진행 순서

기술 계층별로 3개 단위로 나눈다(단위 분해 계획 Q1=B). 차례로 진행한다.

| 순서 | 단위 | 내용 |
|---|---|---|
| 1 | U1 `core` | 공유 타입과 게임 엔진 |
| 2 | U2 `api` | API 서버 전체와 콘텐츠 |
| 3 | U3 `web` | 웹 클라이언트 전체 |

### 단위별 Construction 단계

| 단계 | U1 `core` | U2 `api` | U3 `web` |
|---|---|---|---|
| Functional Design | 실행 (Comprehensive) | 실행 (Comprehensive) | 실행 (Standard) |
| NFR Requirements | 실행: 공통 기반 | 실행: 데이터베이스, LLM, 로그인, API 키 보관, 지시문 덮어쓰기 방어 | 실행: 스트림 수신, 모바일 대응 |
| NFR Design | 실행 | 실행 | 실행 |
| Infrastructure Design | 건너뜀 | 건너뜀 | 건너뜀 |
| Code Generation | 실행 | 실행 | 실행 |

NFR 단계는 세 단위 모두 실행하되, 각 계층이 처음 등장하는 단위에서 그 계층의 항목만 정한다(Q4=B, FQ3=B). 같은 결정을 단위마다 되풀이하지 않는다.

### 본문에서 달라지는 부분

- "단계별 상세 수준" 표의 Functional Design: "판정과 상태를 다루는 단위는 Comprehensive"는 U1과 U2에 해당한다.
- "예상 규모": 남은 승인은 단위 3개 × 4단계(Code Generation은 계획과 결과로 승인이 두 번) + Build and Test로, 대략 16회다. 질문 파일에 답하는 횟수는 여기에 포함하지 않았다.
- 판정 루프를 앞 단위에 둔다는 본문의 설명은 "U2 안에서 판정 루프를 먼저 만든다"로 바뀐다(FQ1=B). 브라우저에서 플레이할 수 있는 시점은 U3가 끝난 뒤다.
- 패키지 관리자는 pnpm이다(Q5=B).
