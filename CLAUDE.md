# Leader Compass (가칭) · 프로토타입

리더용 AI 코칭 앱의 클릭 가능한 데모. 리더의 진단 결과와 직무(JD)를 바탕으로 상황별 행동을 코칭하고, 행동 하나를 90일 자기 행동 수정 프로젝트(Watson & Tharp, 『충동과 자기관리』 방식)로 바꾸게 돕는다. HR 관리자 앱(업로드, 알림, 정책)도 같은 화면에 있다.

## 구조

- 단일 HTML 파일(바닐라 JS + CSS, 외부 라이브러리 없음). 길이 때문에 `parts/` 조각으로 나눠 관리한다.
- 빌드: `sh build.sh` → `leadership-coach-demo.html`. 조각 순서가 곧 덮어쓰기 순서다(뒤 파일의 같은 이름 함수가 앞의 것을 대체).

| 파일 | 내용 |
|---|---|
| `parts/p1.html` | `<head>`와 모든 CSS |
| `parts/p2.html` | 화면 골격(데모바, 리더 폰 프레임, HR 화면), 샘플 데이터(DIAG, LEADER, KFLS 등), 상태 `S`와 `SEED()`, `save()`, `toast()` |
| `parts/p3.html` | 리더 화면: 홈, 내 프로필, 역할·상황, 탭 전환 |
| `parts/p3b.html` | 성장 계획 행동 후보(HABITS), 행동 고르기 화면 |
| `parts/p3c.html` | 실행·기록 화면 `growPlan()`: 오늘의 과제, ABC 분석, 90일 달력, 미달 알림 |
| `parts/p3d.html` | Trial(관찰 14일) 화면과 내 패턴 정리 |
| `parts/p3e.html` | 8단계 스테퍼와 단계 화면(목표, 관찰, 패턴·행동 사슬, 계획, 자기 계약, 실행, 재발 대비, 유지), 포인트 보상. `lGrow()` 최종본 |
| `parts/p4.html` | AI 코칭 채팅(실시간 AI + 준비된 답), HR 앱, 시연 순서 안내 |

## 규칙

- 화면 문구는 한국어, 존댓말, 짧게. 사람과 회사는 모두 가상 데이터만 쓴다.
- 진단 도구 해석 가이드나 책의 문장을 그대로 옮기지 않는다. 개념만 앱 문구로 풀어 쓴다.
- 진단 데이터는 육성 전용(평가·인사 결정에 쓰지 않음) 원칙을 화면에 유지한다.
- 상태는 localStorage 키 `lc_demo_v7`에 저장한다. 상태 구조를 바꾸면 키 숫자를 올린다.
- 실시간 AI는 claude.ai 아티팩트 런타임의 `window.claude.use('sample')`을 쓴다. 로컬 파일로 열면 준비된 답 모드로 동작한다.

## 배포

claude.ai 아티팩트로 공개되어 있다.

- slug: `be1e1194-369c-4efb-9c3f-5cdc40a2e99d`
- 제목: `Leader Compass (가칭) · 데모`, 공개 범위 `public`
- 다시 올릴 때: `publish_files`로 `leadership-coach-demo.html`을 `index.html`로 올린다. `shared_live: "public"`, `artifact_title`을 함께 넘기고, `base_version`은 `get_artifact`로 확인한다.
- 아티팩트 도구가 없는 환경이면 빌드와 커밋까지만 하고, 배포는 아티팩트 도구가 있는 세션에서 한다.

## 실제 서비스 (`app/`) — 지금의 주 작업

수민님 목표는 데모가 아니라 실제 기업이 쓰는 서비스다. HTML 클릭 데모는 화면 설계 참고용이다.

- Next.js 15 + PostgreSQL(Prisma) + Anthropic API + Resend. 설명과 실행 방법: `app/README.md`.
- 고친 뒤 `cd app && npx tsc --noEmit && npm run build`, 앱을 띄우고 `npm run e2e`(처음부터 끝까지 자동 확인)를 통과시킨다.
- 데이터 구조를 바꾸면 마이그레이션을 만든다. 이 환경은 대화형이 아니라 `migrate dev`가 안 되므로 `npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <빈 DB> --script > prisma/migrations/<시각>_<이름>/migration.sql` 후 `npx prisma migrate deploy`.
- 모든 조회·수정은 로그인한 사용자의 회사(`orgId`)로 거른다. 팀원 개별 응답은 어느 화면에도 보여 주지 않는다.
- 작업 기록과 다음 할 일: `docs/work/2026-12-09-real-app.md`.

## 서비스 정의 (2026-12-09 수민님 확정)

Leader Compass는 특정 진단 회사와 무관한 독자 서비스다. 고객이 받은 진단이면 무엇이든(호건, MBTI, 콘페리, 버크만, 사내 360 등) 넣고, 진단이 없으면 AI 맞춤 문항이나 HR 제작 문항으로 시작한다. 진단 종류를 기준으로 "시나리오"를 나누지 않는다. 전체 기획 기록은 수민님이 프로젝트 채팅에 붙여 넣은 "Leader Compass (가칭) 기획 기록"이다.

- 진단은 리더별 목록(`Diagnostic`: 이름, 시기, 강점, 개발 영역, 리스크, 주요 내용)으로 쌓는다. AI 요약은 HR이 확인해야 리더에게 보인다. 결과지에 적힌 내용 안에서만 해석하고, 더 받을 진단을 권하지 않는다.
- 클릭 데모(`build-b.sh` → `leader-compass-b.html`, 아티팩트 slug `55dee12b-edbc-4d12-a888-36edb373e7f6`, 공개 범위 `owner`)는 화면 설계 참고용이다. 상태 키 `lc_b_v1`.

## 다음 작업 후보

기획 기록 8장 순서. 상태와 담당은 `docs/work/2026-12-09-real-app.md`.

1. 진단 무관 입력(완료: 결과지 업로드 → AI 요약 → HR 확인, 받은 진단 목록, 진단 문의)
2. HR 성과 리포트: 참여율, 주간 성공률 추이, 90일 전후 팀 펄스
3. 팀 펄스 3문항(완료: HR 웹 "팀 펄스", 팀원 링크, 리더 앱 홈 추이, 성과 리포트 90일 전후 비교)
4. 리더 첫 진입 흐름(동의 → 진단 요약 → 행동 선택, 3분 안)
5. 90일 종료 리포트

## 에이전트 작업 흐름

`.claude/agents/`에 소프트웨어 서비스 밸류체인 14단계 에이전트와 총괄(`orchestrator`) 1개가 있다. 에이전트마다 판단 스킬(공식 직무 스킬 + `lc-` 전용 기준)과 도구 스킬을 붙였다. 단계·스킬·모델 배치와 스킬 검토 기록은 `docs/skills-and-agents.md`.

- 요청이 한 단계 안이면 해당 에이전트에 바로 맡긴다. 담당 표는 `.claude/agents/orchestrator.md` 1절.
- 두 단계 이상에 걸치거나 "알아서 진행해" 같은 요청이면 `orchestrator`에 맡긴다. 총괄을 기본 진입점으로 쓰려면 `claude --agent orchestrator`로 연다.
- 작업 기록은 `docs/work/YYYY-MM-DD-주제.md`에 남기고, 이어서 할 때 먼저 읽는다.
- 실제 배포, 병합, 유료 서비스 가입, 외부 발송은 에이전트가 하지 않고 수민님 확인을 받는다.
