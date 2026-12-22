# 빌드 안내

## 필요한 것

- **Node.js** 24 (`.nvmrc`), **pnpm** 10.30.2 (`package.json`의 `packageManager`)
- 운영 체제: macOS, Linux. 디스크 2GB쯤 (의존성, Playwright의 Chromium 포함)
- 빌드와 자동 테스트에는 환경 변수, API 키, 네트워크(설치 뒤)가 필요 없다
- 띄울 때 읽는 변수는 `.env.example`에 설명과 함께 모두 있다

## 빌드 순서

### 1. 의존성 설치

```bash
pnpm install --frozen-lockfile
```

### 2. Prisma 클라이언트 만들기

```bash
pnpm prisma:generate
```

### 3. 모두 빌드

```bash
pnpm build
```

```bash
pnpm build:web
```

`pnpm build`는 `shared` → `engine` → `api`를 차례로 빌드한다 (`tsc`). `pnpm build:web`은 화면의 운영 빌드다 (`next build`, standalone 출력). `web`은 빌드된 `shared`를 쓰므로 이 차례를 지킨다.

### 4. 빌드가 되었는지 보기

| 결과물 | 위치 |
|---|---|
| 공유 타입 | `shared/dist/` |
| 게임 엔진 | `engine/dist/` |
| API 서버 | `api/dist/main.js` |
| 웹 서버 | `web/.next/standalone/web/server.js`, 정적 파일 `web/.next/static/` |

- `next build`의 끝에 화면 11개가 모두 `ƒ (Dynamic)`으로 나온다. 응답마다 nonce를 붙이기 때문에 미리 그려 두는 화면이 없는 것이 맞다.
- `pnpm check:bundle`이 화면별 스크립트 크기를 알려 준다 (기준: 시작 200KB, 플레이 300KB, 입체 주사위 250KB. 압축한 크기).

### 한 번에 하기

```bash
pnpm verify
```

서식, 코드 검사, 의존 방향, 타입 검사, 빌드, 테스트, 규칙 대응, 공개 목록, 화면 빌드, 묶음 크기를 차례로 돌린다. CI가 돌리는 것과 같다.

## Docker 이미지

```bash
docker compose build
```

`api/Dockerfile`과 `web/Dockerfile`을 저장소의 뿌리를 맥락으로 빌드한다. **이 구성으로는 아직 한 번도 빌드하지 못했다** (작업한 컴퓨터의 Docker가 떠 있지 않았다). 두 Dockerfile의 설치 명령이 잠금 파일과 맞는 것만 따로 확인했다.

## 문제가 생기면

| 증상 | 까닭과 해결 |
|---|---|
| `web`의 타입 검사나 빌드가 `@aidlc-dungeon/shared`를 찾지 못한다 | `shared`가 빌드되지 않았다. `pnpm build`를 먼저 돌린다 |
| `api`가 `generated/prisma`를 찾지 못한다 | `pnpm prisma:generate`를 돌린다 |
| `better-sqlite3`의 설치가 실패한다 | 맞는 미리 빌드된 파일이 없어 직접 빌드하려는 것이다. Python 3과 C++ 빌드 도구가 필요하다 |
| `check:bundle`이 "운영 빌드가 없다"고 한다 | `pnpm build:web`을 먼저 돌린다 |
| `check:rules`가 "테스트 결과가 없다"고 한다 | `pnpm test`를 먼저 돌린다 (결과 파일을 읽는다) |
