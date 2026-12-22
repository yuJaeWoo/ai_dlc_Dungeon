# 통합 테스트 안내

## 목적

단위들이 함께 맞게 도는지 본다. 경계는 셋이다.

| 경계 | 무엇이 보는가 | 돌리는 명령 |
|---|---|---|
| `shared` ↔ `engine` ↔ `api` | `api`의 통합 테스트 (`api/test/integration/`) | `pnpm test` |
| `api` ↔ 데이터베이스, LLM, 카카오 | 같은 테스트. 임시 SQLite 파일, 가짜 LLM, 가짜 카카오 | `pnpm test` |
| `web` ↔ `api` (브라우저 → 웹 서버 → API 서버) | 브라우저 테스트 (`web/e2e/`) | `pnpm e2e` |
| `api` ↔ 실제 LLM | 예시 대화 묶음 (`api/evals/`) | 아래 4번. **아직 돌리지 않았다** |

## 1. API의 통합 테스트

```bash
pnpm --filter @aidlc-dungeon/api test
```

따로 띄울 것이 없다. 테스트가 NestJS 서버를 메모리에 띄우고 임시 SQLite 파일에 마이그레이션을 적용한다. 끝나면 지운다.

반드시 들어 있는 시나리오 (API-NFR-56):

- 한 턴의 처음부터 끝까지: 판정 → 엔진의 검사와 적용 → 저장 → 서술의 스트림
- 판정이 규칙에 맞지 않을 때 한 번 다시 묻고, 그래도 안 되면 아무것도 남기지 않는다
- 같은 세션에 동시에 온 두 행동 가운데 하나만 처리된다
- 서술이 끊긴 뒤 다시 받기
- 남의 세션과 캐릭터에 닿지 못한다, 출처(`Origin`) 검사, 요청 수 제한
- 키의 암호화 저장과 삭제

## 2. 화면과 API를 잇는 테스트

`e2e-test-instructions.md`에 있다. 화면이 실제 API 서버와 주고받는 것(SSE 포함)을 본다.

## 3. 방문자의 주소가 닿는가 (web → api)

브라우저 테스트 `web/e2e/proxy.spec.ts`가 본다. 웹 서버가 `/api` 요청의 경로와 쿼리를 그대로 넘기고, 방문자가 꾸며 보낸 `X-Forwarded-For`를 버리는지다. API 서버의 요청 수 제한이 이 주소에 기댄다.

## 4. 실제 LLM과의 통합 (돈이 든다)

GM이 지시문대로 판정하고 쓰는지는 실제 LLM을 불러야 알 수 있다. 예시 대화 21개가 이것을 본다.

먼저 대화 수와 어림한 값만 본다 (아무것도 부르지 않는다).

```bash
ANTHROPIC_API_KEY=sk-ant-... pnpm --filter @aidlc-dungeon/api eval
```

실제로 돌린다. 키의 주인에게 값이 청구된다.

```bash
ANTHROPIC_API_KEY=sk-ant-... EVAL_CONFIRM=yes pnpm --filter @aidlc-dungeon/api eval
```

- 결과는 `api/evals/results/`에 남는다.
- **이 묶음은 아직 한 번도 돌리지 않았다.** 처음 돌리면 판정 출력의 스키마를 실제 API가 받는지도 함께 드러난다.
- API의 규칙 23개(`A-ADJ-*`, `A-NAR-*` 등)는 이 묶음만 확인한다. 돌리기 전에는 이 규칙들이 확인되지 않은 것이다.

## 5. 실제 카카오 로그인 (사람이 한다)

1. 카카오 개발자 콘솔에 앱을 등록한다 (README "카카오 앱 등록").
2. `.env`에 `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`을 넣고 `DEV_FIXED_USER=false`로 둔다.
3. `pnpm dev`로 띄우고 http://localhost:3000 에서 로그인한다.
4. 기대: 카카오에서 돌아오면 홈 화면이 뜨고 닉네임이 보인다. 로그아웃하면 시작 화면으로 간다.

**아직 해 보지 않았다.**

## 6. Docker Compose로 함께 띄우기 (사람이 한다)

```bash
cp .env.example .env
```

```bash
docker compose up --build
```

- 기대: http://localhost:3000 이 뜨고 `curl http://localhost:3000/api/health`가 `{"status":"ok",...}`로 답한다. API 서버의 포트는 바깥에서 닿지 않는다.
- 내리기: `docker compose down` (데이터까지 지우려면 `-v`).

**아직 해 보지 않았다.**
