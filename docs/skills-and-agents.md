# 밸류체인별 스킬·에이전트 구성 (2026-12-09)

기준 문서: [수익화 밸류체인 분석: 시나리오 A·B](https://claude.ai/artifact/KjobNMDBqfhcoWQNbu4VCA)

## 1. 지금 실행할 수 있는 단계

총괄 `orchestrator`가 요청을 아래 5개 에이전트에 나눠 맡기고 결과를 검토합니다(규칙: `.claude/agents/orchestrator.md`).

외부 자료(Korn Ferry 결과 양식, 계약, 결정자) 없이 수민님이 지금 진행할 수 있는 단계만 골랐습니다.

| 밸류체인 단계 | 지금 할 일 | 에이전트 | 스킬 |
|---|---|---|---|
| 제품 개발 | 데모 화면 추가(진단 무관 입력, 90일 종료 리포트, 첫 진입 흐름), 브라우저 확인 | `demo-builder` | frontend-design, webapp-testing, pdf, xlsx |
| AI 코칭 | 프롬프트를 진단 무관 구조(강점·개발 영역·리스크·JD)로 변경, API 이전 설계 | `coaching-prompt-engineer` | claude-api |
| 마케팅·영업 | Korn Ferry 제안서, Korn Ferry Coach와 겹치지 않는 지점 정리 | `proposal-writer` | pptx, docx, doc-coauthoring |
| 보안·법무 | 보안 심사 답변서, AI 실행 환경 구성 설명서, 개인정보 처리 흐름표 초안 | `compliance-drafter` | docx, pdf |
| 효과 측정 | 팀 펄스 문항, HR 리포트 지표 정의, 집계 엑셀 | `impact-analyst` | xlsx |

지금 진행할 수 없는 단계: 진단 데이터 실연동(결과 양식 없음), 영업 실행(결정자 미정), 과금·코드 소유권(계약 미정), 인프라·영업 채널(시나리오 B 전환 후).

## 2. 스킬 출처

- 저장소: [anthropics/skills](https://github.com/anthropics/skills) (Anthropic 공식, 별 약 19.8만 개)
- 받은 커밋: `c82f95bc9d46711013adb11f692bcd915f559ce0` (2026-12-04)
- 라이선스: 8개 중 7개 폴더에 Apache 2.0 `LICENSE.txt` 포함. `doc-coauthoring`은 폴더에 라이선스 파일이 없고, 저장소 README가 Apache 2.0이라고 밝힙니다.
- 설치 위치: `.claude/skills/<이름>/` (원본 그대로, 수정 없음)
- 다른 출처(개인·커뮤니티 스킬)는 받지 않았습니다.

## 3. 안전성 검토 결과

검토 대상: 8개 스킬, 파일 310개(코드 파일 py·js·mjs 약 1만 2천 줄, docx·xlsx의 `scripts/office`는 pptx와 같은 파일이라 diff로 동일함을 확인).

| 점검 항목 | 결과 |
|---|---|
| 외부 전송 | 코드에서 외부로 보내는 곳은 claude-api의 진단 스크립트 2개(`latency_probe.py`, `drop_block_probe.py`)뿐이며 대상은 `api.anthropic.com`(또는 사용자가 지정한 `ANTHROPIC_BASE_URL`)입니다. 직접 실행할 때만 동작합니다. |
| 자격증명 접근 | 위 두 스크립트가 `ANTHROPIC_API_KEY`·`ANTHROPIC_AUTH_TOKEN` 환경변수를 읽어 Anthropic API 호출에만 씁니다. 리디렉션 시 키를 다른 곳에 보내지 않도록 막는 코드가 있습니다. `~/.ssh`, `~/.aws` 등 다른 자격증명 경로 접근은 없습니다. |
| 임의 다운로드 | 코드 안에서 파일을 내려받는 곳은 없습니다. 문서(SKILL.md)가 안내하는 설치는 공식 패키지(`anthropic` SDK, `pptxgenjs`, `docx`, `pytesseract` 등)이고, "미리 설치돼 있으면 설치하지 말라"고 적혀 있습니다. |
| 명령 실행 | `subprocess`는 LibreOffice(`soffice`), `pdftoppm`, `gcc`(로컬 소켓 우회 라이브러리 컴파일, 소스가 파일 안에 평문으로 있음), 그리고 webapp-testing의 `with_server.py`가 사용자가 넘긴 서버 명령을 실행하는 데만 씁니다. |
| 난독화 | base64는 프록시 로그인 헤더 생성에만 쓰입니다. 숨은 유니코드(제로폭·양방향 문자) 0건, `eval`·`exec`·`pickle` 0건, 바이너리 파일 0건. |
| 지시문 주입 | SKILL.md·참고 문서에서 "이전 지시 무시", 사용자 몰래 전송 같은 문구 0건. |

판정: 8개 모두 설치. 주의할 점은 두 가지입니다.
1. `claude-api`의 진단 스크립트는 실행하면 API 사용료가 나옵니다. 에이전트 지침에 API 키를 저장소에 넣지 말라고 적었습니다.
2. `webapp-testing/scripts/with_server.py`는 넘긴 명령을 셸로 실행하므로 신뢰하지 않는 명령을 넘기지 않습니다.

## 4. 받지 않은 스킬

같은 저장소의 나머지 11개(algorithmic-art, canvas-design, slack-gif-creator, theme-factory, brand-guidelines, internal-comms, mcp-builder, skill-creator, academy-guide, discernment-nudge, web-artifacts-builder)는 위 5개 단계에 쓰이지 않아 받지 않았습니다. web-artifacts-builder는 React·외부 라이브러리를 써서 "단일 HTML, 외부 라이브러리 없음" 규칙과 맞지 않습니다.
