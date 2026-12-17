# 요구사항 확인 질문 (Requirements Verification Questions)

TRPG 메이커의 요구사항을 구체화하기 위한 질문입니다.
각 질문의 `[Answer]:` 뒤에 선택지 알파벳을 적어 주세요.
맞는 선택지가 없으면 마지막 선택지(Other)를 고르고 `[Answer]:` 뒤에 내용을 적어 주세요.
알파벳 뒤에 보충 설명을 덧붙여도 됩니다.

---

# Part 1. 서비스 컨셉

## Question 1

게임마스터(GM) 역할은 누가 맡습니까?

A) AI(LLM)가 GM을 전담한다. 사람 GM은 없다

B) 사람 GM이 진행하고, 시스템은 룰 확인과 판정을 보조한다

C) 두 모드를 모두 지원한다 (AI GM 모드 / 사람 GM 보조 모드)

D) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 2

"메이커"라는 이름이 뜻하는 범위는 어디까지입니까?

A) 세션 진행기: 준비된 룰과 시나리오로 플레이하는 것이 전부다

B) 시나리오 제작 포함: 사용자가 시나리오(배경, NPC, 장면 등)를 직접 만들고 그것으로 플레이한다

C) 룰북 제작까지 포함: 사용자가 룰 자체도 정의하거나 올리고, 시나리오도 만든다

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 3

한 세션의 플레이어 구성은 어떻게 됩니까?

A) 솔로 플레이만: 플레이어 1명과 GM

B) 멀티 플레이: 여러 명이 같은 세션에 실시간으로 참여한다

C) 솔로를 먼저 만들고, 멀티는 이후 확장으로 둔다

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 4

(멀티 플레이를 고려한다면) 플레이어들은 어떤 환경에서 모입니까?

A) 온라인 원격: 각자 자기 기기로 접속한다

B) 같은 자리, 기기 하나를 함께 본다

C) 같은 자리, 각자 자기 기기로 접속한다

D) 해당 없음 (솔로 플레이만)

E) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 5

플레이어와 GM은 어떤 방식으로 상호작용합니까?

A) 텍스트 채팅만: 플레이어가 행동을 글로 쓰고 GM이 글로 답한다

B) 텍스트 채팅 + 상태 패널: 채팅 옆에 캐릭터 시트, 인벤토리, 주사위 결과 등을 보여 준다

C) 텍스트 채팅 + 상태 패널 + 맵/토큰 같은 시각 요소

D) Other (please describe after [Answer]: tag below)

[Answer]: A

---

# Part 2. 판정 시스템 (핵심 기능)

## Question 6

플레이어가 행동을 제안했을 때 GM의 판정은 어떤 형태입니까?

A) 가능/불가능만 판단해 서술로 답한다 (주사위 없음)

B) 가능 여부를 판단하고, 가능하면 난이도를 정해 주사위 굴림으로 성공/실패를 가린다

C) 가능 / 조건부 가능("이렇게 하면 된다") / 불가능의 세 갈래로 답하고, 필요하면 주사위 굴림을 요구한다

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 7

주사위 굴림, 수치 계산, 상태 변경은 누가 처리합니까?

A) 전부 AI가 서술 안에서 처리한다 (구현은 단순하지만 계산 오류나 일관성 문제가 생길 수 있다)

B) AI는 "무엇을 굴릴지, 난이도는 얼마인지"만 정하고, 실제 굴림과 계산, 상태 반영은 코드(룰 엔진)가 한다

C) Other (please describe after [Answer]: tag below)

[Answer]: B

## Question 8

GM이 판정할 때 근거를 플레이어에게 보여 줍니까?

A) 보여 준다: 어떤 룰 조항이나 상황 때문에 그런 판정이 나왔는지 함께 표시한다

B) 요청할 때만 보여 준다 ("왜 안 돼요?"라고 물으면 설명)

C) 보여 주지 않는다: 몰입을 위해 서술만 한다

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 9

플레이어가 판정에 이의를 제기하거나 설득할 수 있습니까?

A) 가능하다: 플레이어가 근거를 대면 GM이 재검토해서 판정을 바꿀 수 있다

B) 불가능하다: 판정은 한 번으로 확정된다

C) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 10

어떤 룰 시스템 위에서 동작합니까?

A) 이 서비스용으로 만든 가벼운 자체 룰 하나 (능력치 몇 개 + 주사위 판정 정도)

B) 공개된 기존 룰을 사용한다 (예: D&D 5e SRD처럼 공개 라이선스로 풀린 룰)

C) 룰북을 문서로 올리면 그 룰에 맞춰 판정하는 범용 구조

D) Other (please describe after [Answer]: tag below)

[Answer]: B

## Question 11

시스템이 추적해야 하는 게임 상태는 어디까지입니까?

A) 대화 기록만: 상태는 AI가 맥락에서 기억한다

B) 캐릭터 시트(능력치, HP 등)와 인벤토리

C) 캐릭터 시트, 인벤토리에 더해 세계 상태(위치, NPC 관계, 진행된 사건, 퀘스트)

D) Other (please describe after [Answer]: tag below)

[Answer]: C

---

# Part 3. 콘텐츠와 세션

## Question 12

플레이할 시나리오는 어디에서 옵니까?

A) 개발자가 미리 넣어 둔 샘플 시나리오

B) 사용자가 직접 작성한다

C) AI가 주제나 설정을 받아 생성한다

D) 샘플 시나리오로 시작하고, 사용자 작성이나 AI 생성은 이후 확장으로 둔다

E) Other (please describe after [Answer]: tag below)

[Answer]: D

## Question 13

캐릭터는 어떻게 만듭니까?

A) 미리 만들어진 캐릭터 중에서 고른다

B) 플레이어가 직접 만든다 (이름, 능력치 배분 등)

C) 플레이어가 컨셉을 말하면 AI가 캐릭터 시트를 만들어 준다

D) Other (please describe after [Answer]: tag below)

[Answer]: B

## Question 14

세션은 얼마나 이어집니까?

A) 단발 세션: 한 번 앉아서 끝낸다. 저장 없음

B) 저장하고 이어 하기: 한 시나리오를 여러 번에 나눠 플레이한다

C) 캠페인: 여러 시나리오에 걸쳐 캐릭터와 세계가 이어진다

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 15

서비스 언어는 무엇입니까?

A) 한국어만

B) 영어만

C) 한국어와 영어 모두

D) Other (please describe after [Answer]: tag below)

[Answer]: A

---

# Part 4. 기술과 운영

## Question 16

어떤 플랫폼으로 제공합니까?

A) 웹 애플리케이션 (데스크톱 브라우저 중심)

B) 웹 애플리케이션 (모바일 화면까지 대응)

C) 모바일 앱

D) Other (please describe after [Answer]: tag below)

[Answer]: B

## Question 17

사용자 계정은 어떻게 다룹니까?

A) 계정 없음: 누구나 바로 플레이한다 (멀티라면 링크나 방 코드로 참여)

B) 간단한 로그인 (이메일/비밀번호)

C) 소셜 로그인 (Google, GitHub 등)

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 18

AI GM에 사용할 LLM은 무엇입니까?

A) Claude API (Anthropic 직접)

B) Amazon Bedrock을 통한 Claude

C) OpenAI API

D) 아직 정하지 않았다: 추천에 맡긴다

E) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 19

기술 스택에 선호가 있습니까?

A) 해커톤(caremanager)과 같은 구성: Next.js(웹) + NestJS(API) + DB, Docker Compose

B) Next.js 하나로 프런트와 API를 함께 구성한다 (단순한 구조)

C) 선호 없음: 요구사항에 맞춰 추천받는다

D) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 20

어디에서 실행되는 것을 목표로 합니까?

A) 로컬 실행만: 데모는 내 컴퓨터에서 보여 준다

B) 공개 URL로 배포한다: 포트폴리오를 보는 사람이 직접 써 볼 수 있다

C) 로컬에서 완성한 뒤 배포는 나중에 결정한다

D) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 21

(공개 배포를 고려한다면) LLM 호출 비용은 어떻게 통제합니까?

A) 방문자가 자기 API 키를 입력해서 쓴다

B) 내 키를 쓰되 사용량 제한을 둔다 (세션당 턴 수, 일일 한도 등)

C) 해당 없음 (로컬 실행만)

D) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 22

포트폴리오로서 이 프로젝트의 첫 완성(MVP) 기준은 무엇입니까?

A) 시나리오 하나를 처음부터 끝까지 플레이할 수 있고, "자유 제안 → GM 판정 → 결과" 루프가 설득력 있게 동작한다

B) A에 더해 멀티 플레이가 동작한다

C) A에 더해 시나리오 제작 도구가 동작한다

D) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 23

플레이어가 게임과 무관하거나 부적절한 행동을 제안하면 GM은 어떻게 대응합니까?

A) 게임 세계 안의 GM으로서 자연스럽게 거절하고 이야기로 되돌린다

B) 특별히 다루지 않는다: 모델의 기본 동작에 맡긴다

C) Other (please describe after [Answer]: tag below)

[Answer]: A

---

# Part 5. AI-DLC 확장 선택 (Extensions)

아래 네 질문은 AI-DLC 확장 규칙을 켤지 정하는 질문입니다.

## Question 24: Security Extensions

이 프로젝트에 보안 확장 규칙을 적용합니까?

A) 예: 모든 SECURITY 규칙을 차단(blocking) 제약으로 강제한다 (운영 수준 애플리케이션에 권장)

B) 아니오: SECURITY 규칙을 모두 건너뛴다 (PoC, 프로토타입, 실험적 프로젝트에 적합)

X) Other (please describe after [Answer]: tag below)

[Answer]: B

## Question 25: Resiliency Extensions

이 프로젝트에 복원력(resiliency) 기준선을 적용합니까?

**이 확장이 하는 일.** 켜면 AWS Well-Architected Framework(신뢰성 원칙)에서 가져온 **설계 단계의 방향성 모범 사례**가 적용됩니다. 요구사항, 설계, 코드가 장애 허용, 고가용성, 관측 가능성, 복구 가능성을 향하도록 이끕니다.

**이 확장이 하지 않는 일.** 켠다고 해서 워크로드가 운영 준비 상태가 되는 것은 아니며, 가용성이나 RTO, RPO 목표를 보증하지도 않습니다. 복원력 결정의 **출발점**일 뿐, 정식 AWS Well-Architected Review를 대신하지 않습니다.

A) 예: 복원력 기준선을 방향성 모범 사례이자 설계 단계 지침으로 적용한다 (비즈니스 핵심 워크로드에 권장)

B) 아니오: 복원력 기준선을 건너뛴다 (신뢰성보다 빠른 반복이 중요한 PoC, 프로토타입, 실험적 프로젝트에 적합)

X) Other (please describe after [Answer]: tag below)

[Answer]: B

## Question 26: Property-Based Testing Extension

이 프로젝트에 속성 기반 테스트(PBT) 규칙을 적용합니까?

A) 예: 모든 PBT 규칙을 차단 제약으로 강제한다 (비즈니스 로직, 데이터 변환, 직렬화, 상태 있는 컴포넌트가 있는 프로젝트에 권장)

B) 부분 적용: 순수 함수와 직렬화 왕복(round-trip)에만 PBT 규칙을 강제한다 (알고리즘 복잡도가 제한적인 프로젝트에 적합)

C) 아니오: PBT 규칙을 모두 건너뛴다 (단순 CRUD, UI 전용, 비즈니스 로직이 거의 없는 얇은 통합 계층에 적합)

X) Other (please describe after [Answer]: tag below)

[Answer]: C

## Question 27: Persona Proxy (Absent-Role Advisory)

팀에 없거나 부족한 전문 역할이 있습니까? 고른 역할마다 AI 페르소나가 워크플로 전반에서 해당 영역 질문에 자문 블록(추천 답 + 근거 + 확신도)을 덧붙입니다. 모든 질문의 최종 답은 언제나 직접 정하며, 페르소나가 답을 대신 채우지 않습니다.

해당하는 것을 모두 고르세요 (예: "C, F"):

A) Product Owner: 비즈니스와 사용자를 대표한다. 비즈니스 목표, 성공 기준, 사용자 시나리오, 사용자 여정, 스토리 인수 기준

B) Software Architect: 시스템 수준 구조를 담당한다. 컴포넌트 경계, 시스템 분해, 설계 패턴, 위험과 변경 영향 평가

C) Backend Engineer: 서버 측 구현을 담당한다. 도메인 모델, 비즈니스 규칙, 데이터 흐름, 오류 처리, API와 리포지토리 계층

D) Frontend Engineer: 클라이언트 측 구현을 담당한다. UI 컴포넌트 구조, 상태 관리, 폼 처리, 백엔드 API 연동 (구현 판단만 해당. 사용자 여정 질문은 Product Owner 몫)

E) DevOps Engineer: 인프라와 배포를 담당한다. 클라우드 서비스 선택, 컴퓨트/스토리지/네트워킹, CI/CD, 배포 전략, 모니터링과 관측 가능성

F) Security Engineer: 보안 태세를 담당한다. 암호화, 인증/인가, 최소 권한, 입력 검증, 컴플라이언스와 위협 모델링

G) QA Engineer: 품질 전략을 담당한다. 단위/통합/E2E/성능/계약 테스트 전략, 인수 기준의 테스트 가능성, 엣지 케이스 커버리지

H) 없음: 모든 역할이 충분히 갖춰져 있다. 페르소나를 활성화하지 않는다

X) Other (please describe after [Answer]: tag below)

[Answer]: A, B, E, F
