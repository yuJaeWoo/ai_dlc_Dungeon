# U2 `api` 코드 생성 계획 (Code Generation Plan)

**이 문서가 U2 코드 생성의 유일한 기준이다.** 여기에 적힌 단계만, 적힌 순서대로 실행한다. 단계를 마치면 그 자리에서 `[x]`로 표시한다.

---

## 단위의 맥락

| 항목 | 내용 |
|---|---|
| 단위 | U2 `api`: API 서버 전체와 콘텐츠(룰, 샘플 시나리오) |
| 프로젝트 유형 | Greenfield. 여러 단위가 하나로 배포되는 구성 |
| 작업 위치 | `/Users/yujaeu/Documents/aidlc_dungeon` (저장소 루트) |
| 코드가 놓이는 곳 | `api/`, `content/`, 그리고 U1의 `shared/`, `engine/`, `scripts/`, 루트 설정의 수정 |
| 문서가 놓이는 곳 | `aidlc-docs/construction/api/code/` (요약 문서만) |
| 브랜치 | `dev` |
| 앞선 단위에 대한 의존 | U1 `core` (`shared`, `engine`) |
| 이 단위를 쓰는 단위 | U3 `web` (HTTP와 SSE, `shared`의 타입) |
| 소유하는 데이터베이스 엔티티 | User, AuthSession, Credential, Character, ContentVersion, Session, Turn |

### 기준 문서

| 문서 | 쓰임 |
|---|---|
| `construction/api/functional-design/domain-entities.md` | 데이터와 타입의 모양, U1 변경 사항(7장) |
| `construction/api/functional-design/business-rules.md` | 규칙 `A-…`. 테스트가 번호를 참조한다. 엔진 규칙의 변경(12장) |
| `construction/api/functional-design/business-logic-model.md` | 룰 발췌본의 범위, 샘플 시나리오, 흐름, API 목록 |
| `construction/api/nfr-requirements/` | API-NFR-1~61, 도구와 버전, 환경 변수 |
| `construction/api/nfr-design/` | 패턴 AP-1~25, 모듈과 폴더, 가져오기의 규칙 |

### 이 단위가 맡은 스토리

unit-of-work-story-map.md의 U2 열에 적힌 부분이다. 화면이 없으므로 U2에서 완료되는 스토리는 없고, API 수준의 자동 테스트로 확인한다. 해당 단계가 끝나면 표시한다.

- [x] US-1: 로그인, 사용자의 자동 생성, 로그아웃 (Step 27, 28)
- [x] US-2: 캐릭터 만들기와 필드별 오류 (Step 24)
- [x] US-3: 모험 시작, 첫 장면, 실패 시 남지 않음 (Step 19)
- [x] US-4: 행동 제안과 판정의 처리 (Step 17, 20)
- [x] US-5: 거절의 이유와 대안이 서술자에게 전달됨 (Step 16, 20)
- [x] US-6: 조건부 판정의 조건이 전달되고 상태가 바뀌지 않음 (Step 16, 20)
- [x] US-7: 굴림이 확정 뒤에만 보이고 난이도가 숨겨짐 (Step 16, 20)
- [x] US-8: 서술이 조각으로 전달됨, 수치가 서술자에게 가지 않음 (Step 16, 20)
- [x] US-9: 이의 제기가 같은 턴 처리로 기록됨 (Step 20)
- [x] US-10: 게임 밖의 요구가 상태를 바꾸지 않음 (Step 20, 32)
- [x] US-11: 화면용 상태가 확정된 값과 같음 (Step 20)
- [x] US-12: 지난 대화와 사건 기록이 맥락에 들어감 (Step 15)
- [x] US-13: 전투 판정의 처리, 쓰러짐의 지침 전달 (Step 15, 20)
- [x] US-14: 저장과 이어 하기, 서술 다시 받기 (Step 19, 21)
- [x] US-15: 결말, 캐릭터로의 반영, 다시 시작 (Step 20, 22)
- [x] US-16: API 키의 등록, 가림, 삭제 (Step 29)

### 정해 둔 것

| 항목 | 값 |
|---|---|
| 패키지 이름 | `@aidlc-dungeon/api` (비공개) |
| 구현 순서 | 판정 루프 → 캐릭터 → 인증과 API 키 (unit-of-work.md) |
| 테스트 파일의 위치 | `api/test/unit/`, `api/test/integration/` |
| 주석과 메시지의 언어 | 코드의 이름은 영어, 주석과 안내 글은 한국어 |
| 지시문의 언어 | 한국어 |
| 엔진의 테스트용 자료 | SRD 5.2의 구조로 고친다. 방앗간 무대는 그대로 둔다 |

### 실행 중에 하는 일과 하지 않는 일

- 단계마다 코드를 쓴 뒤 그 단계의 테스트를 돌려 통과를 확인한다. 마지막에 `pnpm verify` 전체를 돌린다.
- **패키지 설치**: 패키지 저장소에서 내려받는다 (NestJS, Prisma, better-sqlite3, `@anthropic-ai/sdk`, pino, yaml, supertest와 그 부속).
- **SRD 5.2.1 공식 문서 내려받기**: 룰 문서와 주문 목록을 쓰려면 원문과 대조해야 한다. Wizards of the Coast가 D&D Beyond에 CC-BY-4.0으로 공개한 PDF(`SRD_CC_v5.2.1.pdf`, 수 MB)를 내려받아 읽는다. 저장소에는 넣지 않는다.
- **실제 LLM은 부르지 않는다.** 자동 테스트는 모두 가짜 LLM으로 돈다. 예시 대화 묶음(Step 32)은 실행 명령과 대화 파일까지 만들고, 실제 실행은 하지 않는다. 실행에는 방문자 키와 비용(어림 1~3달러)이 들기 때문에 따로 요청하실 때 한다.
- **카카오에 실제로 로그인하지 않는다.** 로그인은 가짜 카카오로 테스트한다. 실제 확인은 앱을 등록하신 뒤에 할 수 있다.
- 커밋과 푸시는 하지 않는다. 요청하시면 한다.

**실제 LLM 없이 확인할 수 없는 것**: 구조화된 출력이 판정의 모양을 그대로 받는지, 응답 시간, 실제 토큰 수와 비용, 지시문의 품질. 이 넷은 코드 요약 문서에 "확인하지 못함"으로 적고, 스키마는 막혔을 때의 길(평평하게 푼 스키마)로 바꾸기 쉽게 만든다.

---

## 단계

### 먼저 확인할 것

- [x] **Step 1. 빈 서버로 구성 확인**
  - `api/` 패키지를 만든다: NestJS 12, ESM, 모듈 하나, 경로 하나(`/api/health`), `engine`을 불러와 호출하는 코드 한 줄
  - Vitest와 `unplugin-swc`로 테스트 하나가 도는지, TypeScript 컴파일러로 빌드된 결과가 실행되는지 본다
  - 되지 않으면 `api`만 CommonJS로 바꾼다 (AP-25). 결과를 tech-stack-decisions.md 5장에 적는다

- [x] **Step 2. Prisma와 SQLite 확인**
  - Prisma 7, `@prisma/adapter-better-sqlite3`로 임시 파일에 테이블 하나를 만들고 JSON 열을 읽고 쓴다
  - 조건이 붙은 유일 색인, WAL 설정, 조건을 붙인 갱신의 "바뀐 행 수"를 확인한다
  - 다르면 막혔을 때의 길로 바꾸고 문서에 적는다 (문자열 열, 마이그레이션의 SQL)

### U1의 수정: `shared`와 `engine`

- [x] **Step 3. `shared` 타입**
  - 캐릭터: `backgroundBonus`, `subclassName`, `pendingSpellPicks`
  - API: `CharacterOptions`의 확장, `CharacterDetail`, `SpellChoiceOffer`, `ChooseSpellsRequest`, `ScenarioSummary`, `SessionSummary`, `SessionDetail`, `SubmitActionRequest`, `CredentialStatus`, `ApiError`, `ApiErrorCode`
  - 이벤트: `stage` 이벤트, `TurnFailureReason`의 `key_missing`, `ruling_rejected`, `gm_declined`
  - 화면용 시트에 하위 유형과 고를 주문의 수

- [x] **Step 4. `engine`: 룰 데이터의 스키마와 캐릭터 만들기**
  - 배경의 `abilityOptions`, 클래스의 `subclass`, 레벨의 `spellPicks`와 `maxSpellLevel`
  - 규칙 CHAR-3(바뀜), CHAR-11(새로): 배경의 능력치 상승의 검증과 계산
  - 테스트용 자료를 새 구조로 고친다. 테스트를 고치고 더한다

- [x] **Step 5. `engine`: 레벨 상승, 주문 고르기, 캐릭터로 옮기기**
  - `level_up`이 하위 유형과 고를 주문을 다룬다 (OP-12)
  - `chooseSpells`, `spellChoiceOffer` (SPELL-1, 2), `toCarriedCharacter` (CARRY-1)
  - 화면용 변환의 수정 (HIDE-9), `rules.ts`의 번호 추가, 공개 입구와 `check:exports`의 갱신
  - `pnpm verify`가 통과하는지 확인한다 (커버리지 90/85 유지)

### 콘텐츠

- [x] **Step 6. 룰 데이터 (`content/rules/rules-data.yaml`)**
  - 클래스 넷(레벨 1~3, 자원, 하위 유형, 시작 소지품), 배경 넷, 능력치와 기술의 이름
  - 주문: SRD 5.2.1의 마법사와 성직자 소마법, 1레벨, 2레벨 주문 전부. 원문과 대조한다
  - 물건의 표(무기, 갑옷, 도구)

- [x] **Step 7. 룰 문서 (`content/rules/rule-text.md`)**
  - business-logic-model.md 2.1절의 일곱 장. 맨 앞에 SRD 5.2.1의 출처 표기 문구
  - 뺀 것과 바꾼 것을 밝힌다
  - 주문마다 사거리, 지속, 효과를 두세 문장으로. 판정에 필요한 수치는 빠뜨리지 않는다

- [x] **Step 8. 샘플 시나리오 (`content/scenarios/abandoned-mill.yaml`)**
  - business-logic-model.md 3장: 장면 넷, NPC 셋, 표지 다섯, 물건 넷, 레벨 상승 지점 둘, 결말 둘, 쓰러졌을 때의 처리
  - GM용 글(배경, 진행의 원칙, 장면의 설명과 비밀, NPC의 성격과 전투 지침)을 쓴다

### `api`: 기반

- [x] **Step 9. 설정과 공통**
  - `config/`: 환경 변수의 스키마, `AppConfig`, 운영 환경의 금지 조합 (AP-21)
  - `common/`: `Clock`, `IdGenerator`, 입력 검사 파이프, 오류 변환 필터, 업무 오류의 종류, 로그 설정과 가림 (AP-18, AP-22)
  - 테스트: 설정의 검사, 필터의 변환, 가림

- [x] **Step 10. 저장 계층**
  - `prisma/schema.prisma`와 첫 마이그레이션: 테이블 일곱 개, 유일 제약 (AP-19)
  - `persistence/`: `PrismaService`(SQLite 설정), 저장소 일곱 개의 인터페이스와 Prisma 구현, `TransactionRunner`, JSON 열의 스키마
  - `test/fakes/`의 메모리 저장소, `test/helpers/`의 임시 데이터베이스
  - 테스트: 저장소의 계약 테스트를 두 구현에 돌린다. 소유자 조건 (AP-16)

- [x] **Step 11. 콘텐츠 모듈**
  - `content/`: 시나리오 파일의 스키마와 형식 검사, 엔진용 선언 만들기, 식별자 계산, `ContentLoader`, `ContentStore` (AP-20)
  - 테스트: A-CONTENT-1~9. 실제 콘텐츠 파일(Step 6~8)이 검사를 통과하는지도 테스트로 둔다

- [x] **Step 12. LLM 연결**
  - `llm/`: `LlmClient` 인터페이스, `AnthropicLlmClient`(역할별 요청, 스트리밍, 재사용 지점, 사용량), 실패의 분류 (AP-5, 6, 7, 9, 10)
  - `test/fakes/FakeLlmClient`
  - 테스트: 실패의 분류(SDK의 오류 클래스와 종료 사유별), 요청의 모양(모델, 깊이, 지점의 위치). SDK는 가짜 전송으로 바꿔 네트워크 없이 확인한다

### `api`: 판정 루프 (구현 순서 1)

- [x] **Step 13. 장면 추적**
  - `gm/scene-tracker.ts`: 열린 장면의 계산, 쓸 수 있는 이름, 닫힌 장면의 이름 검사
  - 테스트: A-SCENE-1~7

- [x] **Step 14. 판정 스키마와 지시문**
  - `gm/schema/`: LLM용 JSON Schema(필드별 설명), API의 모양 검사 (AP-8)
  - `gm/prompts/`: 판정자와 서술자의 지시문 (A-ADJ-1~20, A-NAR-1~13)
  - 테스트: 두 스키마를 묶는 세 가지 (AP-8)

- [x] **Step 15. 맥락 조립**
  - `gm/context/`: 판정자용과 서술자용 요청 만들기, JSON 직렬화, 지난 턴의 요약과 묶음 단위 줄이기 (AP-9, 11, 12, 13)
  - 테스트: A-CTX-1~10. 같은 입력에서 같은 글이 나온다. 구획을 흉내 낸 글이 값 밖으로 나오지 못한다. 숨길 필드의 표지 글이 서술자용 입력에 없다

- [x] **Step 16. 판정자, 서술자, 서술용 결과**
  - `gm/adjudicator.ts`, `gm/narrator.ts`, `gm/narration-brief.ts`
  - 테스트: A-NAR-2, 3. NPC의 HP가 상태 말로, 굴림이 결과와 아슬아슬함으로 바뀐다. 수치가 서술용 결과에 없다

- [x] **Step 17. 턴 잠금과 턴 처리**
  - `session/`: `TurnLock`, `TurnService.submitAction`, `TurnLogger` (AP-1, 2, 3, 5, 22)
  - 테스트(가짜 저장소, 가짜 LLM): A-TURN-1~17. 재요청, 두 번 거부, 확정 전의 실패가 아무것도 남기지 않음, 서술의 실패가 `resolved`를 남김, 취소의 경계, 결말

- [x] **Step 18. 서술 다시 받기**
  - `TurnService.resumeNarration`
  - 테스트: A-TURN-10, 11, 14

- [x] **Step 19. 세션 서비스**
  - `SessionService`: 시작(첫 장면의 서술 뒤 한 번에 저장), 목록, 열기, 삭제. `ScenarioController`용 목록
  - 테스트: A-SESS-1~11. 구현 순서 1에서는 개발용 고정 사용자와 미리 넣은 캐릭터로 확인한다

- [x] **Step 20. 컨트롤러와 SSE, 통합 테스트**
  - `SessionController`, `ScenarioController`, `TurnEventStream`, `HealthController`, `DevUserGuard` (AP-4)
  - 통합 테스트(임시 SQLite, 가짜 LLM): 세션 시작부터 결말까지의 한 판. 판정의 네 종류, 주사위, 이의 제기, 게임 밖의 요구, 전투, 쓰러짐, 레벨 상승. 이벤트의 순서. 같은 세션에 동시에 온 두 행동 가운데 하나만 처리됨

- [x] **Step 21. 이어 하기의 통합 테스트**
  - 세션을 다시 열었을 때 대화, 굴림, 상태가 그대로다. 서술이 끊긴 턴과 다시 받기. 연결이 끊겼을 때의 두 경우 (AP-3)

- [x] **Step 22. 캐릭터로의 반영**
  - 결말의 확정에서 캐릭터를 갱신한다 (A-CARRY-1~6)
  - 통합 테스트: 결말 뒤의 캐릭터, 같은 캐릭터로 다시 시작(세계는 처음, 캐릭터는 이어짐), 도중에 지운 세션은 남기지 않음

- [x] **Step 23. 서버의 시작과 종료, Docker**
  - `main.ts`: 시작의 순서, 종료 (AP-21)
  - `api/Dockerfile`, `docker-compose.yml`의 `api` 서비스와 볼륨, `.env.example`
  - `docker compose up`으로 서버가 뜨고 상태 확인 경로가 답하는지 확인한다

### `api`: 캐릭터 (구현 순서 2)

- [x] **Step 24. 캐릭터 서비스와 컨트롤러**
  - 선택지, 만들기, 목록, 상세
  - 테스트: A-CHR-1~7. 통합 테스트로 필드별 오류

- [x] **Step 25. 주문 고르기**
  - 세션에서 고르기, 캐릭터에서 고르기
  - 테스트: A-SPELL-1~8

### `api`: 인증과 API 키 (구현 순서 3)

- [x] **Step 26. 키의 암호화**
  - `credential/KeyCipher` (AP-15)
  - 테스트: 왕복, 다른 사용자의 암호문이 풀리지 않음, 변조된 암호문이 거부됨, 판 번호

- [x] **Step 27. 로그인**
  - `auth/`: `KakaoClient`와 가짜 구현, `AuthService`, `AuthController`, `SessionGuard`, `OriginGuard`, 만료된 세션의 정리 (AP-14)
  - 테스트: A-AUTH-1~5. `state`의 대조, 쿠키의 속성, 로그아웃, 만료, 출처 검사

- [x] **Step 28. 가드의 전환과 소유자의 통합 테스트**
  - 가드를 전역으로 걸고 열린 경로만 뺀다. 개발용 고정 사용자는 설정으로 켰을 때만
  - 통합 테스트: 사용자 둘. 한쪽의 모든 자원 경로를 다른 쪽으로 요청하면 전부 `not_found`. 로그인 없이는 `unauthenticated`

- [x] **Step 29. API 키 서비스**
  - `CredentialService`와 컨트롤러, `withKey`, 환경 변수의 키 (A-CRED-1~6)
  - 턴 처리와 세션 시작을 `withKey`에 잇는다
  - 테스트: 확인 뒤 저장, 거부된 키는 저장하지 않음, 가린 형태, 삭제, `key_missing`. 통합 테스트의 모든 로그 출력에 키와 쿠키의 값이 없음

- [x] **Step 30. 요청 수 제한**
  - `@nestjs/throttler` 설정 (AP-17)
  - 테스트: 제한을 넘으면 `rate_limited`, 상태 확인 경로는 빠짐

### 검사와 자동화

- [x] **Step 31. 저장소의 검사 넓히기**
  - `check:deps`에 `api`의 허용 목록, `check:rules`에 `A-` 번호와 예시 대화의 대응 목록
  - ESLint: `api`의 가져오기 규칙 (logical-components.md 4장)
  - `verify`에 Prisma 클라이언트의 생성, `api`의 빌드와 테스트, 커버리지 80/75
  - CI 워크플로의 수정이 필요한지 확인한다

- [x] **Step 32. 예시 대화 묶음**
  - `api/evals/dialogues/`: 대화 약 20개 (AP-24). 판정의 네 종류, 주사위, 이의 제기 둘, 전투, 쓰러짐, 레벨 상승, 결말 둘, 공격 대화 넷
  - `api/evals/run.ts`: 실행 명령, 자동 판정, 결과 표
  - 가짜 LLM으로 실행기 자체가 도는지 테스트한다. **실제 LLM으로는 실행하지 않는다**

- [x] **Step 33. 전체 확인**
  - `pnpm verify` 전체 통과
  - 규칙 번호의 대응: 엔진의 규칙 전부, `A-` 규칙 전부
  - unit-of-work-story-map.md의 U2 열을 테스트와 대조하고 위의 스토리 표시를 마친다

### 문서

- [x] **Step 34. 실행 문서와 요약**
  - `README.md`: 실행 방법, 환경 변수, 카카오 앱 등록, 암호화 키를 만드는 법과 잃었을 때의 결과, 예시 대화 묶음을 돌리는 법
  - `aidlc-docs/construction/api/code/code-summary.md`: 만든 파일, API의 목록, 규칙과 테스트의 대응, 커버리지, 설계와 달라진 점, 확인하지 못한 것, U3이 알아야 할 것
  - 설계 문서 가운데 실제와 달라진 곳을 고친다 (tech-stack-decisions.md 5장, 비용 어림)

---

## 범위 밖

| 항목 | 다루는 곳 |
|---|---|
| 화면, 웹 서버의 `/api` 넘기기 | U3 |
| 키 등록 화면의 비용 안내 문구 (API-NFR-14) | U3 |
| 실제 LLM으로 예시 대화 묶음을 돌리고 지시문을 다듬는 일 | 요청하실 때. 키와 비용이 든다 |
| 실제 카카오 로그인의 확인 | 앱을 등록하신 뒤 |
| 배포 | 정해지지 않음 (NFR-3.1) |
| 암호화 키의 교체 절차 | 만들지 않는다 (판 번호만 둔다) |

---

## 규모

- 단계 34개
- 고치는 U1 파일: `shared` 약 5개, `engine` 소스 약 10개와 테스트 약 8개, 스크립트 3개
- 새로 만드는 파일: `api` 소스 약 70개, 테스트 약 45개, 예시 대화 약 20개, 콘텐츠 3개, 설정 약 8개, 문서 2개
- 가장 큰 단일 작업: 주문 100개 안팎의 데이터와 설명 (Step 6, 7)
- 테스트가 확인하는 규칙: `A-` 규칙 약 125개 가운데 코드로 확인할 수 있는 약 95개. 나머지는 예시 대화의 항목이 맡는다
