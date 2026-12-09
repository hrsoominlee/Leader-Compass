# 밸류체인별 스킬·에이전트 구성 (2026-12-09)

전제: Leader Compass는 독자 B2B SaaS(리더 앱 + HR 웹, 어떤 진단이든 입력, AI 코칭, 90일 행동 수정)입니다. 소프트웨어 서비스 회사의 밸류체인 전체(주요 활동 10단계, 지원 활동 4단계)에 에이전트를 하나씩 두고, 총괄 `orchestrator`가 지휘합니다.

## 1. 단계·에이전트·스킬·모델

에이전트 정의 파일의 `skills:` 항목에 스킬을 적어, 에이전트가 시작할 때 해당 스킬 내용을 미리 읽고 일하게 했습니다.

| 구분 | 단계 | 에이전트 | 스킬 | 모델 |
|---|---|---|---|---|
| 총괄 | 지휘·검토 | orchestrator | (전문 에이전트 호출) | Opus |
| 주요 | 상품 기획 | product-manager | doc-coauthoring | Opus |
| 주요 | UX/UI 디자인 | ux-designer | frontend-design | Opus |
| 주요 | 개발(화면) | frontend-developer | frontend-design | Sonnet |
| 주요 | 개발(서버) | backend-developer | xlsx, pdf | Opus |
| 주요 | 개발(AI) | ai-engineer | claude-api | Opus |
| 주요 | QA·테스트 | qa-tester | webapp-testing | Sonnet |
| 주요 | 배포·운영 | devops-engineer | 없음(맞는 공식 스킬 없음) | Opus |
| 주요 | 마케팅 | marketer | pptx, docx, theme-factory | Sonnet |
| 주요 | 영업 | sales | pptx, docx, xlsx | Sonnet |
| 주요 | 온보딩·지원 | customer-success | docx, pdf | Sonnet |
| 지원 | 코칭 방법론 | coaching-methodologist | doc-coauthoring | Opus |
| 지원 | 법무·개인정보·보안 | legal-privacy-security | docx, pdf | Opus |
| 지원 | 재무·과금 | finance-billing | xlsx | Opus |
| 지원 | 데이터·효과 측정 | data-analyst | xlsx | Sonnet |

모델 기준
- Sonnet: 기획서·시안·기준이 이미 정해진 뒤 그대로 만들거나 확인하는 일(화면 구현, 테스트, 문구·자료 작성, 설명서, 집계).
- Opus: 정답이 정해져 있지 않고 잘못 판단하면 되돌리기 어려운 일(기획·우선순위, 디자인 방향, 회사별 데이터 분리·권한, AI 프롬프트, 방법론, 법무·보안, 돈 계산, 운영 구성, 총괄 검토).

보안 스캔용 Anthropic 공식 플러그인 `claude-security`(anthropics/claude-plugins-official)는 라이선스가 "All rights reserved"이고 플러그인 전용 훅에 의존해 저장소에 복사하지 않았습니다. 쓰려면 Claude Code에서 `/plugin install claude-security@claude-plugins-official`로 설치합니다.

## 2. 스킬 출처

- 저장소: [anthropics/skills](https://github.com/anthropics/skills) (Anthropic 공식, 별 약 19.8만 개)
- 받은 스킬 9개: frontend-design, webapp-testing, claude-api, pptx, docx, doc-coauthoring, xlsx, pdf, theme-factory
- 받은 커밋: `c82f95bc9d46711013adb11f692bcd915f559ce0` (2026-12-04)
- 라이선스: 9개 중 8개 폴더에 Apache 2.0 `LICENSE.txt` 포함. `doc-coauthoring`은 폴더에 라이선스 파일이 없고, 저장소 README가 Apache 2.0이라고 밝힙니다.
- 설치 위치: `.claude/skills/<이름>/` (원본 그대로, 수정 없음)
- 다른 출처(개인·커뮤니티 스킬)는 받지 않았습니다.

## 3. 안전성 검토 결과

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
