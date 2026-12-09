---
name: lc-hr-saas-ux
description: HR SaaS UX/UI 전문 기준. 리더 모바일 앱과 HR 관리자 웹의 화면 흐름, 사용성 휴리스틱, 접근성(WCAG 2.2, KWCAG), 민감 데이터 표시, 빈 화면·오류·권한 상태 설계를 만들거나 점검할 때 쓴다. design-critique, accessibility-review, ux-copy 스킬과 함께 쓴다.
---

# HR SaaS UX 기준

## 1. 사용자별 맥락

| 사용자 | 기기 | 사용 빈도 | 설계 기준 |
|---|---|---|---|
| 리더 | 휴대폰(390px) | 매일 1분 기록, 주 1회 점검 | 홈에서 오늘 할 일 1개, 기록은 탭 2번 이내 |
| HR | 데스크톱(1280px) | 도입 초기 집중, 이후 주 1회 | 대시보드에서 "지금 할 일"과 진행률, 표·필터·내보내기 |
| 팀원 | 휴대폰, 로그인 없음 | 분기 1회 5분 | 첫 화면에 익명 보장 문구, 문항 수·소요 시간 표시 |

## 2. 사용성 휴리스틱(Nielsen 10) 중 이 제품에서 자주 깨지는 것

- 시스템 상태 보이기: 설문 배포 후 "응답 n/m명, 익명 기준까지 k명" 표시.
- 실제 세계 언어: 진단·심리 용어 대신 행동 언어. 내부 용어(org, token) 노출 금지.
- 오류 예방: 배포·삭제·마감처럼 되돌릴 수 없는 동작은 확인 단계와 대상 수를 보여 줌.
- 인식이 기억보다: 90일 중 지금 몇 일째, 어느 단계인지 항상 표시.

## 3. 민감 데이터 표시 원칙

- 팀원 개별 응답은 어떤 화면에도 없습니다. 익명 기준 미만이면 숫자 대신 "응답 3명 이상부터 볼 수 있습니다".
- HR 화면에서 리더 개인 코칭 대화는 보이지 않습니다(설정에 따라 요약만).
- 진단 점수는 순위·등급처럼 보이지 않게 합니다(빨강=나쁨 같은 평가 색을 피하고, 영역별 강점·개발 영역으로 표시).
- "육성 전용" 문구는 HR 업로드 화면과 리더 첫 진입 화면에 둡니다.

## 4. 상태 설계 점검표

각 화면마다 5가지 상태를 그립니다: 처음(빈 화면, 다음 행동 버튼 포함), 불러오는 중, 정상, 오류(원인과 해결 방법), 권한 없음.

## 5. 접근성

- WCAG 2.2 AA 기준: 글자 대비 4.5:1 이상, 터치 대상 24×24px 이상(권장 44px), 색만으로 정보 전달 금지, 키보드로 모든 기능 사용.
- 한국 공공·대기업 고객은 KWCAG 2.2 준수를 요구할 수 있으니 같은 기준으로 점검합니다.

## 6. 문구

- 존댓말, 한 문장 한 정보, 버튼은 동사로 끝냄("설문 보내기").
- 숫자는 단위와 기준을 함께("주간 성공률 4/5일").

## 7. 우수 제품의 정보 구조에서 가져올 것

- 홈은 "할 일 출발점": 오늘·이번 주에 할 일만 위에 두고, 나머지 기능은 한 번 눌러 갈 수 있는 곳에 둡니다(Lattice 홈 개편: 1:1 준비, 피드백, 리뷰를 홈에서 시작).
- 사람 중심 묶음: 매니저 화면은 "내 팀" 단위로, 팀원별 진행과 추이, 제안 행동을 한곳에(Lattice My Team).
- 성장 도구 묶음: 리더의 진단, 성장 계획, 기록을 "내 성장" 한곳에 모읍니다(Lattice Performance Toolkit의 묶음 방식).
- 결과 화면은 비교 기준을 고를 수 있게(회사 전체, 지난 측정, 규준), 최소 인원 미만은 "n/a"로(Culture Amp 결과 화면).
- 코칭 앱은 대화 입구를 항상 한 번에 닿는 곳(탭)에 두되, 홈의 주인공은 오늘 행동입니다.

## 출처

- Nielsen, J. 10 Usability Heuristics for User Interface Design. Nielsen Norman Group. https://www.nngroup.com/articles/ten-usability-heuristics/
- W3C. Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/
- 한국형 웹 콘텐츠 접근성 지침 2.2(KWCAG 2.2), 국가표준 KS X OT0003.
- Lattice. Unveiling Lattice's Elevated Design. https://lattice.com/blog/unveiling-lattices-elevated-design
- Culture Amp. Guide to understanding survey results. https://support.cultureamp.com/en/articles/7048601-guide-to-understanding-survey-results
