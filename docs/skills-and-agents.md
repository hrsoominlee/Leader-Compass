# 밸류체인별 스킬·에이전트 구성 (2026-12-09)

전제: Leader Compass는 독자 B2B SaaS(리더 앱 + HR 웹, 어떤 진단이든 입력, AI 코칭, 90일 행동 수정)입니다. 소프트웨어 서비스 회사의 밸류체인 전체(주요 활동 10단계, 지원 활동 3단계)에 에이전트를 하나씩 두고, 총괄 `orchestrator`가 지휘합니다.

## 1. 단계·에이전트·스킬·모델

에이전트마다 스킬을 두 종류로 붙였습니다. 정의 파일의 `skills:` 항목에 적힌 스킬은 에이전트가 시작할 때 미리 읽습니다.
- 판단 스킬(뇌): 그 분야 전문가의 기준·틀·점검표. Anthropic 공식 직무 스킬(영문)과 Leader Compass 전용 `lc-` 스킬(한국어, 직접 작성, 출처 표기).
- 도구 스킬(손): 문서·엑셀·PPT·테스트 같은 산출물 제작 도구.

| 단계 | 에이전트 | 판단 스킬 | 도구 스킬 | 모델 |
|---|---|---|---|---|
| 지휘·검토 | orchestrator | (전문 에이전트 호출) | - | Opus |
| 상품 기획 | product-manager | lc-product-judgment, lc-watson-tharp-method, write-spec, roadmap-update, product-brainstorming, synthesize-research, metrics-review | doc-coauthoring | Opus |
| 프로덕트 디자인 | product-designer | lc-design-failure-cases, lc-design-system, lc-hr-saas-ux, lc-score-visualization, lc-watson-tharp-method, design-system, design-critique, accessibility-review, ux-copy, design-handoff, user-research, research-synthesis | frontend-design | Opus |
| 개발(화면) | frontend-developer | lc-design-failure-cases, lc-design-system, lc-score-visualization, lc-hr-saas-ux, accessibility-review, design-handoff, debug | frontend-design | Sonnet |
| 개발(서버) | backend-developer | lc-multitenant-security, architecture, system-design, debug | xlsx, pdf | Opus |
| 개발(AI) | ai-engineer | lc-ai-coaching-quality, lc-watson-tharp-method(성장 계획 화면 안 AI 기능만) | claude-api | Opus |
| QA·테스트 | qa-tester | testing-strategy, debug, lc-multitenant-security, accessibility-review | webapp-testing | Sonnet |
| 배포·운영 | devops-engineer | lc-saas-operations, deploy-checklist, incident-response, runbook, risk-assessment | - | Opus |
| 마케팅 | marketer | lc-b2b-hr-saas-gtm, content-creation, campaign-plan, competitive-brief, seo-audit | pptx, docx, theme-factory | Sonnet |
| 영업 | sales | lc-b2b-hr-saas-gtm, account-research, call-prep, stakeholder-map, handle-objection, create-an-asset, competitive-intelligence | pptx, docx, xlsx | Sonnet |
| 온보딩·지원 | customer-success | lc-b2b-hr-saas-gtm, ticket-triage, draft-response, kb-article, customer-escalation, customer-health | docx, pdf | Sonnet |
| 법무·개인정보·보안 | legal-privacy-security | lc-korea-privacy-ai-law, compliance-check, legal-risk-assessment, review-contract, vendor-check, lc-multitenant-security | docx, pdf | Opus |
| 재무·과금 | finance-billing | lc-saas-unit-economics, variance-analysis | xlsx | Opus |
| 데이터·효과 측정 | data-analyst | lc-leader-impact-measurement, statistical-analysis, analyze, validate-data, sql-queries, data-visualization, metrics-review | xlsx | Sonnet |

모델 기준
- Sonnet: 기획서·시안·기준이 이미 정해진 뒤 그대로 만들거나 확인하는 일(화면 구현, 테스트, 문구·자료 작성, 설명서, 집계).
- Opus: 정답이 정해져 있지 않고 잘못 판단하면 되돌리기 어려운 일(기획·우선순위, 디자인 방향, 회사별 데이터 분리·권한, AI 프롬프트, 법무·보안, 돈 계산, 운영 구성, 총괄 검토).

`lc-` 스킬과 영문 스킬이 다르면 `lc-` 스킬을 따르고, 영문 스킬의 미국 법·제도 예시(GDPR, CCPA, SOX 등)는 한국 기준으로 바꿔 적용하도록 모든 에이전트에 적었습니다.

### Leader Compass 전용 판단 스킬(직접 작성)

2026-12-09: 첫 디자인을 수민님이 실패로 판정해 ux-designer 에이전트를 지우고 product-designer(시니어 프로덕트 디자이너)로 바꿨습니다. 디자인 판단 스킬 3개를 추가했습니다.

공개된 스킬 중 한국 법·HR SaaS·『충동과 자기관리』 기법을 다루는 신뢰할 만한 것이 없어 직접 썼습니다. 각 파일 끝에 근거 자료를 적었습니다.

| 스킬 | 내용 | 주요 근거 |
|---|---|---|
| lc-product-judgment | 사용자 3종, 사용자 스토리·수락 기준, RICE·Kano, 범위 자르기 | Intercom RICE, Kano(1984), Cohn(2004) |
| lc-hr-saas-ux | 사용자별 맥락, 휴리스틱, 민감 데이터 표시, 상태 설계, 접근성, 우수 제품 정보 구조 | NN/g 10 휴리스틱, WCAG 2.2, KWCAG 2.2, Lattice·Culture Amp 공개 자료 |
| lc-design-system | 한국어 타이포 스케일, 간격, 색, 모양, 컴포넌트 목록, 밀도 | W3C klreq, WCAG 2.2, Pretendard, Culture Amp Kaizen |
| lc-score-visualization | 척도 점수·백분위·본인 대 타인·분포·추이 표준 형태, 데이터 색, 없음·가림 표시 | Cleveland & McGill(1984), Few(2012), Hambleton & Zenisky(2013), Culture Amp |
| lc-design-failure-cases | 2026-12-09 폐기한 첫 디자인의 실패 항목과 화면 캡처 10장, 시안 전 점검표 | 수민님 판정, 실제 화면 캡처 |
| lc-multitenant-security | orgId 분리, 권한, 세션·링크 토큰, OWASP, 비밀값·감사 로그 | OWASP Top 10·ASVS, PostgreSQL RLS |
| lc-ai-coaching-quality | 자유 챗봇 원칙, 진단 결과 해석 원칙, 프롬프트 설계, 위험 답변 방지, 평가 세트·채점, 운영 | Anthropic 문서(환각 줄이기, 평가), Zheng 외(2023) |
| lc-saas-operations | SLO, 백업·복구(RPO·RTO), 배포, 장애 등급, 감시 | Google SRE, 개인정보 보호법 제34조 |
| lc-b2b-hr-saas-gtm | 구매 위원회, 포지셔닝, 메시지, 영업 단계, 반론, 경영진 보고 | Dunford(2019), Gartner B2B 구매 여정 |
| lc-watson-tharp-method | 90일 성장 계획의 유일한 방법론(『충동과 자기관리』) 8단계 판단 기준, 단계 안내 문구, 다른 방법론 혼합 금지, 원문 복제 금지(챗봇에는 쓰지 않음) | Watson & Tharp(2014) |
| lc-korea-privacy-ai-law | 역할 구분, 개인정보 보호법 점검표, 국외 이전(제28조의8), AI 기본법 고영향·투명성, ISMS | 법령 해설·생활법령정보·법률신문(2026-12-09 확인) |
| lc-saas-unit-economics | 원가 계산, 매출총이익률·CAC·LTV·회수 기간, 가격 구조 비교 틀 | Skok SaaS Metrics 2.0, Anthropic 요금표 |
| lc-leader-impact-measurement | Kirkpatrick 4수준, 사전·사후 설계, 팀 펄스 문항, 익명, 해석 | Kirkpatrick(2016), Howard(1980), Edmondson(1999) |

법령 내용은 초안 기준이며, 쓰기 전에 국가법령정보센터 원문과 변호사 검토가 필요합니다.

## 2. 스킬 출처

- 저장소: [anthropics/skills](https://github.com/anthropics/skills) (Anthropic 공식, 별 약 19.8만 개)
- 받은 스킬 9개: frontend-design, webapp-testing, claude-api, pptx, docx, doc-coauthoring, xlsx, pdf, theme-factory
- 받은 커밋: `c82f95bc9d46711013adb11f692bcd915f559ce0` (2026-12-04)
- 라이선스: 9개 중 8개 폴더에 Apache 2.0 `LICENSE.txt` 포함. `doc-coauthoring`은 폴더에 라이선스 파일이 없고, 저장소 README가 Apache 2.0이라고 밝힙니다.
- 설치 위치: `.claude/skills/<이름>/` (원본 그대로, 수정 없음)
- 저장소 2: [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) (Anthropic 공식 직무 플러그인, Apache 2.0)
  - 받은 커밋: `ac1fedc80c3113d3e2dee55b7c5a17ff887d0c25` (2026-12-08)
  - 받은 판단 스킬 45개(2026-12-09 디자인 개편 때 design-system, research-synthesis 추가): 기획(write-spec, roadmap-update, product-brainstorming, synthesize-research, metrics-review), 디자인(design-system, research-synthesis, design-critique, accessibility-review, ux-copy, design-handoff, user-research), 개발(architecture, system-design, debug, testing-strategy, deploy-checklist, incident-response), 운영(runbook, risk-assessment), 마케팅(content-creation, campaign-plan, competitive-brief, seo-audit), 영업(account-research, call-prep, handle-objection, create-an-asset, stakeholder-map, competitive-intelligence, customer-health), 고객지원(ticket-triage, draft-response, kb-article, customer-escalation), 법무(compliance-check, legal-risk-assessment, review-contract, vendor-check), 데이터(statistical-analysis, analyze, validate-data, data-visualization, sql-queries), 재무(variance-analysis)
  - 받지 않은 것: engineering/code-review(Claude Code 기본 `/code-review`와 이름이 겹침), 회계 결산 스킬(journal-entry, SOX 등, 이 사업 단계와 무관), 특정 외부 서비스 전용 스킬(Apollo, Zoom 등 partner-built)
  - 원본 그대로 넣었습니다. 일부 스킬이 가리키는 `../../CONNECTORS.md`(연결 도구 안내)는 받지 않았고, 에이전트 지침에 "연결 도구가 없으면 그 단계를 건너뛴다"고 적었습니다.
- 다른 출처(개인·커뮤니티 스킬)는 받지 않았습니다.

## 3. 안전성 검토 결과

knowledge-work-plugins 45개: 모두 SKILL.md 한 파일(마크다운만, 스크립트·바이너리 0개, 약 8,400줄). 숨은 유니코드 0건, 외부 URL 0건, 설치·다운로드 명령 0건, 지시문 주입 문구 0건. frontmatter는 name, description, argument-hint, user-invocable만 있고 hooks·allowed-tools 같은 권한 설정은 없습니다. 판정: 설치.

anthropics/skills:

검토 대상: 9개 스킬, 파일 323개(theme-factory 13개 포함: 마크다운 12개, 예시 PDF 1개. PDF에 JavaScript·자동 실행·외부 링크·첨부 파일 없음)(코드 파일 py·js·mjs 약 1만 2천 줄, docx·xlsx의 `scripts/office`는 pptx와 같은 파일이라 diff로 동일함을 확인).

| 점검 항목 | 결과 |
|---|---|
| 외부 전송 | 코드에서 외부로 보내는 곳은 claude-api의 진단 스크립트 2개(`latency_probe.py`, `drop_block_probe.py`)뿐이며 대상은 `api.anthropic.com`(또는 사용자가 지정한 `ANTHROPIC_BASE_URL`)입니다. 직접 실행할 때만 동작합니다. |
| 자격증명 접근 | 위 두 스크립트가 `ANTHROPIC_API_KEY`·`ANTHROPIC_AUTH_TOKEN` 환경변수를 읽어 Anthropic API 호출에만 씁니다. 리디렉션 시 키를 다른 곳에 보내지 않도록 막는 코드가 있습니다. `~/.ssh`, `~/.aws` 등 다른 자격증명 경로 접근은 없습니다. |
| 임의 다운로드 | 코드 안에서 파일을 내려받는 곳은 없습니다. 문서(SKILL.md)가 안내하는 설치는 공식 패키지(`anthropic` SDK, `pptxgenjs`, `docx`, `pytesseract` 등)이고, "미리 설치돼 있으면 설치하지 말라"고 적혀 있습니다. |
| 명령 실행 | `subprocess`는 LibreOffice(`soffice`), `pdftoppm`, `gcc`(로컬 소켓 우회 라이브러리 컴파일, 소스가 파일 안에 평문으로 있음), 그리고 webapp-testing의 `with_server.py`가 사용자가 넘긴 서버 명령을 실행하는 데만 씁니다. |
| 난독화 | base64는 프록시 로그인 헤더 생성에만 쓰입니다. 숨은 유니코드(제로폭·양방향 문자) 0건, `eval`·`exec`·`pickle` 0건, 바이너리 파일 0건. |
| 지시문 주입 | SKILL.md·참고 문서에서 "이전 지시 무시", 사용자 몰래 전송 같은 문구 0건. |

판정: 9개 모두 설치. 주의할 점은 두 가지입니다.
1. `claude-api`의 진단 스크립트는 실행하면 API 사용료가 나옵니다. 에이전트 지침에 API 키를 저장소에 넣지 말라고 적었습니다.
2. `webapp-testing/scripts/with_server.py`는 넘긴 명령을 셸로 실행하므로 신뢰하지 않는 명령을 넘기지 않습니다.

## 4. 받지 않은 스킬

같은 저장소의 나머지 10개(algorithmic-art, canvas-design, slack-gif-creator, brand-guidelines, internal-comms, mcp-builder, skill-creator, academy-guide, discernment-nudge, web-artifacts-builder)는 위 단계에 쓰이지 않거나(brand-guidelines는 Anthropic 브랜드 전용) 맞지 않아 받지 않았습니다. web-artifacts-builder는 React·외부 라이브러리를 써서 "단일 HTML, 외부 라이브러리 없음" 규칙과 맞지 않습니다.
