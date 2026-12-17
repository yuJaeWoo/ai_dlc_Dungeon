# 성능 테스트 안내

## 범위

이 서비스의 기준 부하는 사용자 수십 명, 동시에 처리되는 턴 몇 개다 (API-NFR-15). 한 턴의 시간은 사실상 LLM 호출의 시간이다 (API-NFR-6). 그래서 부하를 거는 도구(k6 등)로 하는 테스트는 만들지 않았고, 아래의 목표를 손으로 재는 방법만 적는다.

**아래 가운데 자동 검사가 지키는 것은 묶음 크기와 연출의 상한뿐이다. 나머지는 아직 재지 않았다.**

## 목표

| 번호 | 목표 | 확인하는 방법 | 상태 |
|---|---|---|---|
| WEB-NFR-9 | 첫 스크립트: 시작 200KB, 플레이 300KB, 주사위 250KB (압축) | `pnpm check:bundle` (CI가 돌린다) | 통과: 157.6 / 190.7 / 134.0KB |
| WEB-NFR-8 | 한 턴의 굴림 연출은 6초를 넘지 않는다 | 단위 테스트 (굴림 계획의 상한) | 통과 |
| WEB-NFR-1 | 시작 화면이 로컬에서 2초 안에 읽힌다 | 아래 1번 | 재지 않음 |
| API-NFR-4 | LLM을 부르지 않는 요청은 로컬에서 300ms 안 | 아래 2번 | 재지 않음 |
| API-NFR-1 | 행동 뒤 굴림과 상태까지 대체로 15초, 서술의 첫 조각까지 5초 (목표일 뿐 보장하지 않는다) | 아래 3번. 실제 LLM이 필요하다 | 재지 않음 |
| API-NFR-2, WEB-NFR-57 | LLM 호출은 90초에 끊고, 웹 서버는 120초까지 요청을 끊지 않는다 | `api`의 테스트(시간 제한), 코드 생성 때 70초 요청으로 넘기기를 확인 | 확인됨 |

## 1. 시작 화면

운영 빌드로 띄운다.

```bash
pnpm build && pnpm build:web
```

```bash
PORT=3001 TRUST_PROXY_HOPS=1 DEV_FIXED_USER=false pnpm --filter @aidlc-dungeon/api start
```

```bash
pnpm --filter @aidlc-dungeon/web start
```

Chrome 개발자 도구의 Lighthouse(성능, 데스크톱)로 http://localhost:3000 을 잰다. 기대: 가장 큰 내용이 그려지는 시간(LCP) 2초 이하.

## 2. LLM을 부르지 않는 요청

```bash
curl -s -o /dev/null -w "%{time_total}\n" http://localhost:3000/api/health
```

로그인한 브라우저의 개발자 도구 네트워크 탭에서 `/api/sessions`, `/api/characters`, `/api/sessions/{id}`의 시간을 본다. 기대: 300ms 이하.

## 3. 한 턴의 시간

실제 키로 몇 턴을 진행하고 API 서버의 로그에서 턴마다 남는 시간(판정, 서술의 첫 조각, 전체)을 본다. 값이 목표를 크게 넘으면 모델의 선택(`LLM_ADJUDICATOR_MODEL`, `LLM_NARRATOR_MODEL`)과 맥락의 크기를 본다.

## 부하가 늘면

API 서버는 프로세스 하나와 SQLite 파일 하나로 돈다. 여러 개로 늘리려면 데이터베이스와 세션별 잠금을 먼저 바꿔야 한다 (U2의 NFR 설계에 적혀 있다). 지금 범위 밖이다.
