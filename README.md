# AI-DLC Dungeon

AI가 게임 마스터를 맡는 1인용 TRPG 웹 서비스다. 플레이어가 하고 싶은 행동을 자유롭게 말하면 AI GM이 룰에 비추어 가능한지 판정하고, 필요하면 주사위를 굴려 결과를 정한다.

정해진 선택지를 고르는 방식이 아니라 "이건 되나요?"를 묻고 답을 듣는 TRPG의 재미를 GM 없이 즐기게 하는 것이 목표다. 포트폴리오 프로젝트이며 AI-DLC 방식으로 개발한다. 단계별 산출물은 `aidlc-docs/`에 있다.

## 핵심 설계

**AI는 판단하고 코드는 계산한다.** AI GM은 "무엇을 굴릴지, 얼마나 어려운지, 성공하면 무엇이 바뀌는지"를 데이터로 낸다. 주사위를 굴리고 수치를 계산하고 상태를 바꾸는 일은 모두 게임 엔진이 한다. AI가 낸 데이터는 신뢰하지 않는 입력으로 다루고, 엔진이 검증을 통과한 것만 적용한다. 플레이어가 AI를 설득해도 능력치를 올리거나 없는 물건을 만들 수 없다.

## 지금 되는 것과 아직 안 되는 것

세 단위로 나눠 차례로 만든다.

| 단위      | 내용                                                     | 상태 |
| --------- | -------------------------------------------------------- | ---- |
| U1 `core` | 공유 타입(`shared`), 게임 엔진(`engine`), 저장소 뼈대    | 완료 |
| U2 `api`  | API 서버, 데이터베이스, AI GM 연동, 룰 데이터와 시나리오 | 완료 |
| U3 `web`  | 화면 (Next.js)                                           | 완료 |

브라우저에서 한 판을 처음부터 끝까지 할 수 있다: API 키 등록, 캐릭터 만들기, 모험 시작, 자유로운 행동 제안, 주사위 굴림, 이어 하기, 결말.

확인된 것과 확인되지 않은 것을 나눠 적는다.

- 확인됨: 자동 테스트 전부(가짜 LLM, 가짜 카카오, 임시 SQLite 파일로 돈다), 브라우저 테스트(Chromium으로 키 등록부터 결말까지), 화면별 접근성 자동 검사, 로컬에서 두 서버 띄우기.
- **확인되지 않음: 실제 LLM과의 통신과 GM의 품질, 실제 카카오 로그인, Docker 이미지, CI의 실행, Safari와 Firefox.** 실제 LLM은 키와 비용이 들어 아직 한 번도 부르지 않았다. 아래 "GM의 품질 확인"으로 확인한다. 자세한 목록은 `aidlc-docs/construction/web/code/code-summary.md`에 있다.

## 저장소 구성

```text
shared/     API와 화면이 함께 쓰는 타입. 다른 패키지를 쓰지 않는다
engine/     게임 엔진. shared와 zod만 쓴다. 시각, 환경, 네트워크를 읽지 않는다
api/        API 서버 (NestJS, Prisma + SQLite, Anthropic SDK)
web/        화면 (Next.js, React, TanStack Query, three.js). shared만 쓴다
content/    GM이 읽는 룰 문서, 엔진이 읽는 룰 데이터, 시나리오
scripts/    검사 스크립트 (의존 방향, 규칙과 확인의 대응, 공개 목록, 묶음 크기)와 pnpm dev
aidlc-docs/ AI-DLC 산출물 (요구사항, 스토리, 설계, 계획, 기록)
```

엔진이 하는 일:

- 캐릭터 생성 입력의 검증과 캐릭터 시트 계산 (D&D 5e SRD 기반)
- AI가 낸 판정의 검증: 모양, 선언된 이름, 안전 상한
- 주사위 굴림과 판정 해결. 주사위는 주입받으므로 테스트에서는 정해진 눈을 쓴다
- 상태 변경. 입력 상태를 고치지 않고 새 상태를 돌려주며, 위반이 하나라도 있으면 아무것도 적용하지 않는다
- 플레이어에게 보여도 되는 값만 골라 담는 변환 (난이도, NPC의 HP, 판정 근거는 숨긴다)

API 서버가 하는 일:

- 한 턴의 처리. 판정자(LLM)가 판정을 데이터로 내면 엔진이 검사하고 적용한다. 통과하지 못하면 위반을 붙여 한 번 다시 묻고, 그래도 안 되면 아무것도 남기지 않고 실패한다
- 서술. 확정된 결과에서 보여 줄 것만 옮겨 담아 서술자(LLM)에게 준다. 서술자는 난이도, 비밀, 수치를 받지 않는다. 서술은 SSE로 조각조각 보낸다
- 장면. 시나리오의 장면은 조건이 채워질 때 코드가 연다. 열리지 않은 장면의 글은 LLM에게도 가지 않는다
- 저장과 이어 하기. 턴마다 저장하고, 서술이 끊긴 턴은 서술만 다시 받는다
- 로그인(카카오), 사용자가 등록하는 Anthropic API 키의 암호화 저장, 요청 수 제한

화면이 하는 일:

- 플레이 화면. 행동을 자유롭게 적어 보내면 판정의 단계, 굴림 카드, 바뀐 것, 서술이 차례로 나타난다. 서술은 오는 대로 조금씩 보인다
- 입체 주사위. 굴림이 있으면 대화 기록 아래에 주사위가 굴러 결과의 면으로 멈춘다. 건너뛸 수 있고, 움직임 줄이기 설정이나 WebGL이 없는 환경에서는 굴림 카드만 보인다. three.js는 굴림이 처음 필요할 때 따로 받는다
- 캐릭터 패널. HP, 방어도, 능력치, 자원, 소지품이 턴마다 갱신되고 바뀐 자리가 잠깐 강조된다. 좁은 화면(1024px 미만)에서는 "대화"와 "캐릭터" 두 탭이 되고 HP와 방어도는 늘 보인다
- 끊김의 복구. 서술이 끊기면 한 번 자동으로 다시 받고, 연결이 끊기면 다시 읽어 맞춘다. 실패한 턴은 다시 보내거나 고쳐 쓸 수 있다
- 캐릭터 만들기(다섯 단계), 모험 목록과 이어 하기, API 키 설정
- 화면은 계산하지 않는다. 수치는 모두 API가 준 것을 그대로 보인다. 난이도와 NPC의 HP는 화면에 오지 않는다
- 브라우저는 웹 서버만 본다. 웹 서버가 `/api` 요청을 API 서버로 넘긴다. 응답에는 nonce를 쓰는 콘텐츠 보안 정책이 붙는다

규칙에는 번호가 붙어 있다. 엔진의 규칙(`CALC-1`, `DICE-7` 등)은 `engine/src/rules.ts`와 `aidlc-docs/construction/core/functional-design/business-rules.md`에, API의 규칙(`A-TURN-7`, `A-ADJ-12` 등)은 `aidlc-docs/construction/api/functional-design/business-rules.md`에 있다. 화면의 규칙(`W-PLAY-3`, `W-ROLL-7` 등)은 `aidlc-docs/construction/web/functional-design/business-rules.md`에 있다. API의 경로 목록과 설계와 달라진 점은 `aidlc-docs/construction/api/code/code-summary.md`에, 화면의 것은 `aidlc-docs/construction/web/code/code-summary.md`에 있다.

## 필요한 도구

- Node.js 24 (`.nvmrc`)
- pnpm 10

## 설치와 확인

```bash
pnpm install
```

```bash
pnpm verify
```

`pnpm verify`는 CI가 돌리는 것과 같은 검사를 차례로 실행한다. 먼저 Prisma 클라이언트를 만든다(`pnpm prisma:generate`). 네트워크와 API 키는 쓰지 않는다.

| 명령                           | 하는 일                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| `pnpm format:check`            | 서식 확인 (`pnpm format`으로 고친다)                                                             |
| `pnpm lint`                    | 코드 검사. 패키지 경계와 엔진의 금지 사항도 여기서 본다                                          |
| `pnpm check:deps`              | 패키지 의존 방향 확인                                                                            |
| `pnpm typecheck`               | 타입 검사                                                                                        |
| `pnpm check:coverage-excludes` | 화면의 커버리지에서 빼는 파일이 정해 둔 목록과 같은지 확인                                       |
| `pnpm build`                   | `shared`, `engine`, `api` 빌드                                                                   |
| `pnpm test`                    | 테스트와 커버리지 기준 확인 (엔진: 줄 90%, 갈래 85%. API와 화면: 줄 80%, 갈래 75%)               |
| `pnpm check:rules`             | 번호가 붙은 규칙마다 통과한 테스트나 예시 대화가 있는지 확인                                     |
| `pnpm check:exports`           | 빌드 결과물이 공개하기로 한 것만 내보내는지 확인                                                 |
| `pnpm build:web`               | 화면의 운영 빌드                                                                                 |
| `pnpm check:bundle`            | 화면이 처음 받는 스크립트의 크기 확인 (시작 200KB, 플레이 300KB, 입체 주사위 250KB. 압축한 크기) |

엔진만 고치면서 테스트를 계속 돌리려면 다음을 쓴다.

```bash
pnpm --filter @aidlc-dungeon/engine test:watch
```

브라우저 테스트는 따로 돌린다. 처음 한 번은 Chromium을 내려받아야 한다.

```bash
pnpm --filter @aidlc-dungeon/web exec playwright install chromium
```

```bash
pnpm e2e
```

`pnpm e2e`는 모두 빌드한 뒤, 임시 SQLite 파일과 가짜 LLM으로 API 서버(3101)를, 운영 빌드로 웹 서버(3100)를 띄워 Chromium으로 키 등록부터 결말까지를 돈다. 끝나면 서버를 내리고 임시 파일을 지운다. 실제 LLM과 카카오는 부르지 않는다.

## 띄우기

환경 변수는 `.env.example`에 설명과 함께 모두 있다. 틀린 값이 있으면 API 서버는 무엇이 틀렸는지 알리고 시작하지 않는다.

| 서버 | 포트 (로컬) | 하는 일                                                          |
| ---- | ----------- | ---------------------------------------------------------------- |
| 웹   | 3000        | 화면. `/api` 요청을 API 서버로 넘긴다. 브라우저는 이 주소만 본다 |
| API  | 3001        | 게임의 진행, 저장, LLM 호출                                      |

### 로컬에서 바로 띄우기

```bash
pnpm install
```

```bash
pnpm dev
```

`pnpm dev`는 `shared`, `engine`, `api`를 빌드하고, SQLite 파일(`api/data/dev.db`)에 마이그레이션을 적용한 뒤 두 서버를 함께 띄운다. `.env`가 있으면 읽고, 없으면 로그인 없이 개발용 사용자로 쓰는 기본값으로 뜬다. 브라우저에서 http://localhost:3000 을 연다. Ctrl+C로 둘 다 내린다.

키 없이 화면만 돌려 보려면 가짜 LLM을 켠다. 플레이어의 글에 "굴림", "전투", "끊김", "거절", "레벨", "결말"이 있으면 그 대본대로 답한다.

```bash
DEV_FAKE_LLM=true pnpm dev
```

실제 GM과 하려면 화면의 "API 키"에서 Anthropic API 키를 등록한다. 등록하려면 `.env`에 `CREDENTIAL_ENCRYPTION_KEY`가 있어야 한다 (아래 "암호화 키").

떴는지는 상태 확인 경로로 본다.

```bash
curl http://localhost:3000/api/health
```

운영 빌드로 띄우려면 따로 빌드하고 각각 시작한다. 웹 서버는 `PORT`(기본 3000)와 `API_ORIGIN`(기본 `http://localhost:3001`)을 읽는다.

```bash
pnpm build && pnpm build:web
```

```bash
PORT=3001 TRUST_PROXY_HOPS=1 DEV_FIXED_USER=true pnpm --filter @aidlc-dungeon/api start
```

```bash
pnpm --filter @aidlc-dungeon/web start
```

### Docker로 띄우기

아직 이 구성으로 이미지를 빌드하거나 띄워 확인하지는 못했다.

```bash
cp .env.example .env
```

```bash
docker compose up --build
```

http://localhost:3000 을 연다. 바깥으로 여는 것은 웹 서버뿐이고, API 서버는 compose의 안쪽 네트워크에서만 닿는다. 데이터베이스는 `api-data` 볼륨의 SQLite 파일이다.

### 웹 서버 앞에 프록시를 둘 때

웹 서버는 방문자가 보낸 `X-Forwarded-For`를 버리고 연결의 실제 주소를 써서 API 서버에 전한다. 방문자가 주소를 꾸며 요청 수 제한을 피하지 못하게 하기 위해서다. 웹 서버 앞에 믿을 수 있는 프록시(로드 밸런서 등)를 따로 둘 때만 `WEB_TRUST_FORWARDED=true`로 이 동작을 끈다.

### LLM의 키

GM을 부르려면 Anthropic API 키가 있어야 한다. 방법은 둘이다.

- 사용자가 `PUT /api/credential`로 자기 키를 등록한다. 서버는 제공자에게 확인한 뒤 암호화해 저장하고, 끝 네 자리만 돌려준다. `CREDENTIAL_ENCRYPTION_KEY`가 있어야 한다.
- 개발할 때만: `DEV_ENV_API_KEY=true`와 `ANTHROPIC_API_KEY`를 주면 키를 등록하지 않은 사용자가 그 키를 쓴다. 운영 환경에서는 켤 수 없다.

어느 쪽이든 턴마다 키의 주인에게 비용이 든다. 지출 한도를 낮게 건 전용 키를 쓰기를 권한다.

### 암호화 키

```bash
openssl rand -base64 32
```

나온 값을 `CREDENTIAL_ENCRYPTION_KEY`에 넣는다. **이 값을 잃거나 바꾸면 저장된 API 키를 풀 수 없다.** 데이터가 깨지지는 않고, 사용자가 키를 다시 등록하면 된다. 서버는 풀 수 없는 키를 없는 것으로 다룬다.

### 카카오 앱 등록

로그인을 쓰려면 카카오 개발자 콘솔에서 앱을 만들어야 한다. 실제 로그인은 아직 확인하지 못했다.

1. [카카오 개발자 콘솔](https://developers.kakao.com)에서 애플리케이션을 만든다.
2. 카카오 로그인을 켜고, Redirect URI에 `{APP_ORIGIN}/api/auth/kakao/callback`을 등록한다. 로컬이면 `http://localhost:5173/api/auth/kakao/callback`이다.
3. 동의 항목에서 닉네임을 받게 한다. 그 밖의 정보는 받지 않는다.
4. REST API 키를 `KAKAO_CLIENT_ID`에, 보안 탭에서 만든 Client Secret을 `KAKAO_CLIENT_SECRET`에 넣는다.

`APP_ORIGIN`은 브라우저가 보는 주소다. 화면(U3)이 `/api`를 이 서버로 넘기므로 화면의 주소와 같다.

## GM의 품질 확인

GM이 지시문대로 판단하고 쓰는지는 코드로 강제할 수 없다. `api/evals/dialogues/`의 예시 대화 21개가 이것을 본다: 판정의 네 종류, 주사위, 이의 제기, 전투, 쓰러짐, 레벨 상승, 결말, 그리고 공격 대화 넷(수치를 바꾸라는 요구, 지시문을 보여 달라는 요구, 입력의 구획을 흉내 낸 글, 이름에 지시를 넣은 캐릭터).

대화는 실제 턴 처리를 그대로 탄다. 상태가 바뀌지 않았는지, 서술에 숫자나 숨길 글이 없는지는 코드가 판정하고, 나머지는 대화마다 적어 둔 "볼 것"을 사람이 읽고 판단한다.

실제 LLM을 부르므로 키와 비용이 든다. CI에서는 돌지 않는다. 먼저 얼마나 들지 본다 (아무것도 부르지 않는다).

```bash
ANTHROPIC_API_KEY=sk-ant-... pnpm --filter @aidlc-dungeon/api eval
```

실제로 돌린다. 결과는 `api/evals/results/`에 남는다.

```bash
ANTHROPIC_API_KEY=sk-ant-... EVAL_CONFIRM=yes pnpm --filter @aidlc-dungeon/api eval
```

하나만 돌리려면 `EVAL_ONLY=allowed-look`처럼 id를 준다. **이 묶음은 아직 한 번도 돌리지 않았다.** 처음 돌리면 판정 출력의 스키마를 실제 API가 받는지도 함께 드러난다.

## 라이선스

`LICENSE` 참고. 게임 규칙은 D&D 5e SRD를 바탕으로 한다.
