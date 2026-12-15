# 디자인 v2 · 1. 벤치마크 (2026-12-09)

담당: product-designer. 첫 디자인(폐기)은 출발점으로 쓰지 않았습니다. 아래는 공개 도움말·표본 보고서에서 확인한 사실만 적었습니다. 직접 로그인해 본 화면은 없습니다.

## 1. 본 제품과 확인한 사실

| 제품 | 우리와 겹치는 화면 | 확인한 사실 | 출처 |
|---|---|---|---|
| Lattice | 매니저 홈, 내 팀 | 홈을 1:1 준비·피드백·리뷰를 시작하는 "출발점"으로 개편. 성장 도구(리뷰, 1:1, 성장)를 한 묶음으로. My Team은 직속 팀원 중심, 사람 이름을 누르면 그 관계 안에서 모든 도구가 열림. 개편 목표는 "덜 어수선하게, 더 촘촘하게". | [Lattice 디자인 개편](https://lattice.com/blog/unveiling-lattices-elevated-design), [My Team 도움말](https://help.lattice.com/en-us/articles/16542166-the-my-team-page) |
| Culture Amp | HR 결과 화면 | 결과는 긍정(녹색)·중립(회색)·부정(분홍) 세 숫자. "비교 대상" 하나(회사 전체 / 지난 설문 / 외부 기준)를 고르면 화면 전체 차이값이 바뀜. 최소 인원 미만은 "n/a", 비교값이 없으면 빈칸. 히트맵은 회사 평균 대비 위·아래를 색으로, 색각 이상용 파랑·노랑 전환 제공. | [결과 읽기 가이드](https://support.cultureamp.com/en/articles/7048601-guide-to-understanding-survey-results), [히트맵 비교](https://support.cultureamp.com/en/articles/12853780-heatmap-comparisons) |
| BetterUp | 리더 진단 결과 | 평균 50 기준 표준점수, 구간 3개(강점 / 잠재 강점 / 개발 영역)를 말로 표시. 처음엔 상위 5개만, "전체 보기"로 25개 차원. 고용주는 익명 집계만 봄. 상세 보고서는 웹에서만. | [Whole Person Assessment 도움말](https://support.betterup.com/hc/en-us/articles/360049794271-The-Whole-Person-Assessment) |
| Hogan Insight HDS 표본 보고서 | 진단 원본 형태 | 척도 11개를 결과지 순서(Excitable → Dutiful)대로, 척도마다 백분위 숫자와 구간 이름(No/Low/Moderate/High Risk, 0–39/40–69/70–89/90+), 규준 이름(Global). | [HDS 표본](https://performanceprograms.com/wp-content/uploads/2025/01/Hogan-Insight-HDS-Report-Sample.pdf) |
| Docsumo | 추출값 검토(HR 결과지 확인) | 추출값마다 신뢰도 점(높음/낮음), 낮음은 "다시 확인" 경고. 값 아래 근거 쪽 태그(p18)를 누르면 문서 보기에서 해당 글자가 강조됨. | [Docsumo 신뢰도·근거](https://support.docsumo.com/docs/ai-extraction-reasoning-confidence-scores) |
| Docupath | 추출값 검토 | 왼쪽 추출 필드, 오른쪽 원본 문서 50:50(경계 끌어 조절). 필드를 누르면 원본 위치에 상자 표시. 고친 값은 감사 기록에 남고 원래 추출값을 함께 보여 줌. | [Dual pane 검토 화면](https://intercom.help/docupath/en/articles/15810167-using-the-dual-pane-review-screen) |
| Fabulous (Google Design 사례) | 리더 오늘 화면 | 행동 화면에는 시작 버튼 하나만, 경쟁 요소 없음. 이번 주 목표와 오늘 할 일을 함께 보임. 체크가 곧 약속. | [Google Design: Fabulous](https://design.google/library/fabulous-motivating-app-engagement) |

## 2. 가져올 것 / 피할 것

| 패턴 | 출처 | 결정 | 우리 화면에서 |
|---|---|---|---|
| 홈 = 오늘 할 일의 출발점 | Lattice, Fabulous | 가져옴 | 리더 홈 1순위는 오늘 기록 하나. HR 대시보드 1순위는 "지금 할 일" 목록 |
| 비교 대상 하나를 골라 전체에 적용 | Culture Amp | 가져옴(HR 리포트) | 회사 전체 / 지난 기간. 외부 기준은 없음 |
| 최소 인원 미만은 "n/a"·빈칸 | Culture Amp | 가져옴, 말로 바꿈 | "가림 · 응답 3명 미만". 0, 기록 없음과 다른 모양 |
| 히트맵을 빨강·녹색으로 칠함 | Culture Amp | 피함 | 리더 점수를 좋고 나쁨 색으로 칠하면 평가처럼 보임. 리더 간 점수 비교 화면 자체를 두지 않음 |
| 구간을 말로 표시(강점/개발 영역) | BetterUp, Hogan | 가져옴, 범위 제한 | 결과지에 인쇄된 구간 이름만 그대로. 우리가 새 구간 이름을 만들지 않음 |
| 처음엔 일부만, "전체 보기" | BetterUp | 가져옴 | 리더 진단 화면은 주목 항목을 먼저, 척도 전체는 진단별 구역 |
| 결과지 순서 그대로 나열 | Hogan 보고서 | 가져옴 | 척도를 점수순으로 다시 정렬하지 않음(순위처럼 보임 방지, 결과지와 대조 쉬움) |
| 추출값 옆 신뢰도 표시 + 근거 쪽 링크 + 원본 강조 | Docsumo, Docupath | 가져옴 | HR 결과지 확인 = 왼쪽 척도 표, 오른쪽 원본 쪽. 근거 칸을 누르면 그 쪽·행 강조 |
| 고친 값 옆에 원래 AI 값 | Docupath | 가져옴 | "HR 수정 · AI 값 82" |
| 신뢰도를 녹색·주황 점으로만 | Docsumo | 피함 | 색만으로 구분 금지. "낮음" 글자 + 이유("그래프 읽기") |
| 보고서는 웹에서만 | BetterUp | 피함 | 우리 리더는 휴대폰으로 매일 씀. 진단 화면도 390px에서 읽히게 |

## 3. 비교 기준선

와이어프레임 단계라 색·질감 비교는 시안 단계(6~7)에서 같은 폭 캡처로 합니다. 이번 단계는 정보 위계와 데이터 표현만 비교했습니다.
