# U2 `api` 코드 요약

- 계획: `aidlc-docs/construction/plans/api-code-generation-plan.md` (34단계 모두 완료)
- 확인: 2026-12-16, `pnpm verify` 통과
- 커밋과 푸시는 하지 않았다. CI 워크플로는 푸시된 뒤에야 처음 돈다
- 실제 LLM, 실제 카카오 로그인, Docker 이미지는 확인하지 못했다 (6장)

---

## 1. 확인 결과

| 검사 | 결과 |
|---|---|
| Prisma 클라이언트 생성 (`prisma:generate`) | 통과 |
| 서식 (`format:check`) | 통과 |
| 코드 검사 (`lint`, 경고 0 허용) | 통과 |
| 의존 방향 (`check:deps`) | 통과. `api`의 의존성 14개가 허용 목록과 같다 |
| 타입 검사 (`typecheck`) | 통과 |
| 빌드 (`build`) | 통과 (`shared` → `engine` → `api`) |
| 테스트 (`engine`) | 9개 파일, 173개 모두 통과. 구문 98.55%, 갈래 97.12% |
| 테스트 (`api`) | 18개 파일, 238개 모두 통과 |
| 커버리지 (`api`) | 구문 95.31%, 갈래 89.01%, 함수 97.36%, 줄 96.73% (기준: 80 / 75 / 80 / 80) |
| 규칙과 확인의 대응 (`check:rules`) | 엔진 98개 모두 테스트. `api` 119개 가운데 96개는 테스트, 23개는 예시 대화 |
| 공개 목록 (`check:exports`) | 엔진의 값 24개 |

그 밖에 직접 확인한 것:

- **빌드한 서버를 띄웠다.** `pnpm --filter @aidlc-dungeon/api start`가 빈 SQLite 파일에 마이그레이션을 적용하고 서버를 띄웠다. `/api/health`가 `{"status":"ok","database":true,"content":true}`로 답했고, 개발용 사용자, 시나리오 목록, 출처 검사(Origin 없는 POST → 401), 소유 검사(없는 캐릭터 → 404)가 기대대로 답했다.
- **`api`의 금지 규칙이 실제로 걸린다.** 일부러 어긴 임시 파일로 확인했다: 맥락 조립에서 `@anthropic-ai/sdk`, `@nestjs/common`, `Date`, `Math.random` 쓰기, 업무 코드에서 Prisma 클라이언트 가져오기, `config/` 밖의 `process.env`, 엔진의 내부 경로 가져오기. 임시 파일은 지웠다.
- **예시 대화 묶음의 실행 명령**은 확인 없이 돌리면 대화 수와 어림한 값만 보여 주고 아무것도 부르지 않는다.

테스트는 모두 가짜 LLM, 가짜 카카오, 임시 SQLite 파일로 돈다. 네트워크를 쓰지 않는다.

---

## 2. 만든 것

`api/src` 71개 파일 약 5,600줄, 테스트와 예시 대화 실행기 33개 파일, 예시 대화 21개.

### 콘텐츠 (`content/`)

| 파일 | 내용 |
|---|---|
| `rules/rule-text.md` | GM이 읽는 룰 문서. SRD 5.2 기반, 맨 앞에 출처 표기. 약 6만 8천 자 |
| `rules/rules-data.yaml` | 엔진이 읽는 룰 데이터. 클래스 4, 배경, 주문 108개 |
| `scenarios/abandoned-mill.yaml` | 샘플 시나리오 "버려진 방앗간". 장면 4, 결말 2, 레벨 상승 지점 2 |

### 서버 (`api/src/`)

| 폴더 | 내용 |
|---|---|
| `config/` | 환경 변수를 읽는 유일한 곳. 시작할 때 검사하고 얼린다. 운영 환경의 금지 조합 |
| `common/` | 오류의 모양과 변환 필터, 입력 검사, 시계, id, 정렬된 JSON, 로그(가림), 주사위 공급 |
| `persistence/` | Prisma + SQLite. 저장소 6개. 턴 잠금, 확정의 한 번 저장, JSON 열의 읽기 검사 |
| `content/` | 파일 읽기와 검사, 묶음의 식별자, 시작할 때 저장, 묶음 캐시 |
| `llm/` | `LlmClient` 인터페이스와 Anthropic 구현. 구조화된 출력, 스트림, 실패의 분류 |
| `gm/` | 지시문 2개, 판정 출력의 스키마, 맥락 조립(순수 함수), 장면 추적, 서술용 결과, 화면용 상태 |
| `session/` | 턴 처리(`TurnService`), 세션 서비스, SSE, 턴마다 한 줄의 로그 |
| `character/` | 캐릭터 만들기, 목록, 주문 고르기 |
| `auth/` | 카카오 로그인, 쿠키 세션, 출처 검사, 요청 수 제한 |
| `credential/` | API 키의 암호화(AES-256-GCM), 등록, 가림, 삭제, `withKey` |
| `health/` | 상태 확인 |

### 실행과 검사

| 파일 | 내용 |
|---|---|
| `api/Dockerfile`, `docker-compose.yml`, `.dockerignore` | `api` 서비스 하나와 SQLite 볼륨 |
| `.env.example` | 환경 변수 전부와 설명 |
| `api/prisma/` | 스키마와 첫 마이그레이션 |
| `api/evals/` | 예시 대화 21개, 실행기, 값의 어림, 실행 명령 |
| `scripts/check-deps.mjs`, `check-rules.mjs` | `api`까지 넓혔다 |

---

## 3. API

모든 경로는 `/api` 아래에 있다. 오류는 언제나 `{ code, message, fields? }`다.

| 메서드와 경로 | 하는 일 | 로그인 |
|---|---|---|
| `GET /health` | 데이터베이스와 콘텐츠의 준비 여부 | 불필요 |
| `GET /auth/kakao/start` | 카카오로 보낸다. `state` 쿠키를 둔다 | 불필요 |
| `GET /auth/kakao/callback` | 사용자를 만들거나 찾고 세션 쿠키를 준다 | 불필요 |
| `POST /auth/logout` | 서버 세션을 지운다 | 필요 |
| `GET /me` | 지금 사용자 | 필요 |
| `GET /character-options` | 캐릭터 만들기의 선택지 | 불필요 |
| `GET /characters`, `POST /characters`, `GET /characters/:id` | 캐릭터 | 필요 |
| `POST /characters/:id/spells` | 모험 밖에서 주문 고르기 | 필요 |
| `GET /scenarios` | 시나리오 목록 | 불필요 |
| `GET /sessions`, `POST /sessions`, `GET /sessions/:id`, `DELETE /sessions/:id` | 세션 | 필요 |
| `POST /sessions/:id/turns` | 행동 제안. 응답은 SSE | 필요 |
| `POST /sessions/:id/turns/:turnId/narration` | 끊긴 서술 다시 받기. 응답은 SSE | 필요 |
| `POST /sessions/:id/spells` | 모험 중에 주문 고르기 | 필요 |
| `GET /credential`, `PUT /credential`, `DELETE /credential` | API 키 | 필요 |

SSE 이벤트의 순서: `turn_started → stage(adjudicating) → [stage(retrying)] → roll… → state_updated → stage(narrating) → narration_delta… → turn_completed | turn_failed`. 타입은 `shared`의 `TurnEvent`다.

---

## 4. 규칙, 스토리와 확인의 대응

### 규칙

`pnpm check:rules`가 매번 확인한다. 기능 설계의 business-rules.md 표에서 `A-` 번호를 읽고, 번호마다 통과한 테스트(이름 앞의 `A-TURN-7: …`)나 예시 대화(`covers`)가 있는지 본다.

코드로 강제할 수 없어 예시 대화만이 확인하는 규칙 23개: A-SCENE-4, A-ADJ-2~5, 7~16, 19, 20, A-NAR-5, 6, 7, 9, 10, 13. 모두 "GM이 지시문대로 판단하고 쓰는가"에 관한 것이다. **예시 대화를 실제 LLM으로 돌리지 않았으므로 이 23개는 아직 확인되지 않았다.** 확인할 수단이 마련됐다는 뜻이다.

### 스토리 (unit-of-work-story-map.md의 U2 부분)

| 스토리 | 확인하는 테스트 |
|---|---|
| US-1 로그인 | `auth.test.ts`: A-AUTH-1, A-AUTH-4, AP-14 (시작, 돌아옴, 다시 로그인, `state` 불일치, 로그아웃, 만료) |
| US-2 캐릭터 만들기 | `character.test.ts`: A-CHR-1~7 |
| US-3 모험 시작 | `session.test.ts`: A-SESS-1~5 |
| US-4 행동과 판정 | `playthrough.test.ts` US-4, `turn.test.ts` A-TURN-1~7 |
| US-5 거절 | `playthrough.test.ts` US-5, `narration-brief.test.ts` |
| US-6 조건부 | `playthrough.test.ts` US-6 |
| US-7 굴림 | `turn.test.ts` A-TURN-8, A-TURN-9 (확정 뒤에만, 난이도 없이) |
| US-8 서술 | `turn.test.ts` A-TURN-10~12, `context.test.ts` A-NAR-2, A-NAR-3 |
| US-9 이의 제기 | `playthrough.test.ts` US-9, `turn.test.ts` A-TURN-16 |
| US-10 게임 밖의 요구 | `playthrough.test.ts` US-10, 예시 대화의 공격 대화 넷 |
| US-11 화면용 상태 | `turn.test.ts` A-TURN-9, `playthrough.test.ts` US-14 |
| US-12 맥락 | `context.test.ts` A-CTX-1~10, `session.test.ts` A-TURN-17 |
| US-13 전투와 쓰러짐 | `playthrough.test.ts` US-13 (둘) |
| US-14 저장과 이어 하기 | `playthrough.test.ts` US-14, `turn.test.ts` A-TURN-11, AP-3 |
| US-15 결말과 반영 | `playthrough.test.ts` US-15, A-SESS-6, A-CARRY-1~6 |
| US-16 API 키 | `credential.test.ts`: A-CRED-1~6, `security.test.ts` AP-15 |

화면이 없으므로 U2에서 끝나는 스토리는 없다. 위는 API 수준의 확인이다.

---

## 5. 설계와 달라진 점

만들면서 설계와 다르게 한 것이다. 까닭을 함께 적는다.

### 구성

| 설계 | 실제 | 까닭 |
|---|---|---|
| SWC로 데코레이터의 타입 정보를 만든다 | `tsc`만 쓰고 생성자 인자마다 `@Inject(토큰)`을 적는다 | 도구가 하나 준다. `Reflector`도 같은 방식이다 |
| 메모리 저장소와 저장소 계약 테스트 | 모든 테스트가 임시 SQLite 파일로 돈다 | 충분히 빠르고(전체 6초), 가짜와 진짜가 어긋날 일이 없다 |
| `TransactionRunner`, `TurnRepository` | `SessionRepository`의 메서드(`commitTurn` 등)가 트랜잭션을 안에 둔다 | 한 번에 저장해야 하는 묶음이 메서드 하나와 같다 |
| 마이그레이션을 `main.ts`가 적용 | 시작 명령이 적용한다 (`prisma migrate deploy && node dist/main.js`) | Prisma 7에는 프로그램에서 부르는 마이그레이션 API가 없다 |
| 요청마다 HTTP 로그 (`nestjs-pino`) | 넣지 않았다. 턴마다 한 줄, 시작, 오류만 남긴다 | 요청 로그는 쿠키와 경로의 가림을 따로 챙겨야 한다. 두 패키지는 의존성에서 뺐다 |
| 요청 수 제한 전부를 `@nestjs/throttler`로 | 주소별 전체 제한만 throttler, 경로별 제한(키 등록, 세션 시작, 로그인)은 작은 자체 가드 | 사용자별로 세어야 하고, 시계를 주입해 테스트해야 한다 |

### 동작

| 무엇 | 실제 | 까닭 |
|---|---|---|
| 화면용 상태 | 엔진의 `toPlayerVisible` 결과에서 **아직 열리지 않은 장면의 표지를 한 번 더 걸러 낸다** (`gm/visible-state.ts`) | 엔진은 장면을 모른다. 거르지 않으면 "약초꾼을 찾음" 같은 표지의 이름이 처음부터 보인다. 만들다가 찾은 누출이다 |
| 주소별 요청 수 제한 | 경로와 상관없이 합쳐 센다 | 라이브러리의 기본은 경로마다 따로 세는 것이라 경로를 바꿔 가며 보내면 듣지 않았다. 테스트가 찾았다 |
| 지난 턴의 맥락 | 묶음이 아니라 턴마다 한 줄로 넣는다. 서술을 빼는 것은 묶음 단위 그대로다 | 재사용 지점을 마지막 턴에 둘 수 있다 |
| 세션 시작의 응답 | SSE가 아니라 보통의 JSON이다. 첫 장면의 서술이 다 온 뒤에 답한다 | 실패하면 세션이 남지 않아야 한다(A-SESS-4). 스트림으로 보내다 실패하면 되돌릴 것이 생긴다 |
| 출처 검사의 거절 | `unauthenticated`(401)로 답한다 | 오류 코드를 늘리지 않았다 |
| 카카오의 돌아올 주소 | 환경 변수 없이 `APP_ORIGIN`에서 만든다 | 설정이 하나 준다 |
| 주문 고르기 | 엔진의 `chooseSpells`가 시트에 대해 동작한다. 레벨 상승에서 캔트립은 고르지 않는다 | U1에 더한 것 그대로다 |
| LLM의 거절 처리 | `gm_declined`로 턴을 실패시킨다. 서버 쪽 대체 모델(`fallbacks`)은 켜지 않았다 | 다른 모델이 조용히 판정하는 것보다 실패를 알리는 쪽을 골랐다. 켜는 것은 설정 몇 줄이다 |

### `shared`와 `engine`에 더해진 것

`ApiErrorCode`에 `rate_limited`, `narration_pending`, `nothing_to_resume`, `no_spell_choice`, `character_busy` 등, 대화 기록의 `note` 역할, `Me`, `RegisterCredentialRequest`, `TurnEvent`의 `stage`, `TurnFailureReason`의 `gm_declined`. 엔진의 공개 값은 19개에서 24개가 됐고 규칙은 94개에서 98개가 됐다(CHAR-11, SPELL-1, SPELL-2, CARRY-1). U1의 business-rules.md에는 아직 이 네 규칙의 행이 없다.

---

## 6. 확인하지 못한 것

| 무엇 | 왜 | 확인하려면 |
|---|---|---|
| 실제 LLM과의 통신 | 계획에서 부르지 않기로 했다. 키와 비용이 든다 | 아래의 예시 대화 묶음을 돌린다 |
| 구조화된 출력의 스키마를 실제 API가 받는가 | **2026-12-22에 확인: 받지 않는다** ("compiled grammar is too large"). 구조화된 출력을 빼고 스키마를 지시문의 글로 주도록 바꿨다 (nfr-design-patterns.md AP-8의 끝). 그 뒤 실제 키로 한 턴이 끝까지 돌았다 | 대화 하나만 돌려도 드러난다: `EVAL_ONLY=allowed-look` |
| 지시문의 품질 (규칙 23개) | 위와 같다 | 예시 대화 묶음과 사람의 검토 |
| 실제 토큰 수와 비용 | 토큰을 세는 것도 키가 든다 | 턴 로그의 `usage`를 본다. 룰 문서가 약 6만 8천 자라 어림(3만 토큰)보다 클 수 있다 |
| 실제 카카오 로그인 | 앱 등록이 필요하다 | README의 "카카오 앱 등록" |
| Docker 이미지 | 이 컴퓨터의 Docker 데몬이 꺼져 있었다 | `docker compose up --build` |
| CI | 푸시하지 않았다 | 푸시하면 돈다 |

예시 대화 묶음을 돌리는 법:

```bash
ANTHROPIC_API_KEY=... pnpm --filter @aidlc-dungeon/api eval
```

위는 대화 수와 어림한 값만 보여 준다. `EVAL_CONFIRM=yes`를 붙이면 실제로 돌리고 `api/evals/results/`에 결과를 남긴다. 어림은 캐시가 전혀 듣지 않고 판정이 매번 다시 요청되는 경우로 잡은 위쪽 값이다(21개 대화, 28턴에 약 24달러). 실제로는 훨씬 적을 것이나 재 보지 않았다.

---

## 7. U3이 알아야 할 것

- 타입은 모두 `@aidlc-dungeon/shared`에 있다. 화면은 `engine`을 쓰지 않는다.
- 웹 서버가 `/api`를 API 서버로 넘겨야 한다. 쿠키가 `SameSite=Lax`이고 상태를 바꾸는 요청은 `Origin`이 `APP_ORIGIN`과 같아야 하므로, 브라우저가 보기에 화면과 API가 같은 출처여야 한다.
- 턴의 응답은 `POST`의 SSE다. `EventSource`로는 받을 수 없고 `fetch`의 스트림으로 읽는다. 15초마다 `: ping` 줄이 온다.
- 스트림이 시작되기 전의 오류는 보통의 JSON 오류다(`turn_in_progress`, `session_completed`, `narration_pending`, `invalid_input`). 시작된 뒤의 실패는 `turn_failed` 이벤트이고 `retry`가 다음에 할 일을 알려 준다: `resend_action`(같은 행동을 다시 보낸다), `resume_narration`(서술 다시 받기를 부른다), `fix_key`(키를 고친 뒤 앞의 둘 가운데 맞는 것을 한다).
- 세션 상세의 `pendingTurnId`가 있으면 서술이 끊긴 턴이다. 새 행동을 받지 않으므로 먼저 서술 다시 받기를 불러야 한다.
- 세션 상세와 캐릭터 상세의 `spellChoice`가 있으면 고를 주문이 있다.
- 세션 시작은 첫 장면의 서술이 끝날 때까지(수 초에서 수십 초) 답하지 않는다. 기다리는 표시가 필요하다.
- 키 등록 화면의 비용 안내 문구(API-NFR-14)는 U3이 쓴다.
- 로컬 개발: `DEV_FIXED_USER=true`면 로그인 없이 쓴다. `GET /credential`의 `source`가 `environment`면 서버의 키로 돌아가고 있는 것이다.
