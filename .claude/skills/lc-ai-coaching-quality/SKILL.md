---
name: lc-ai-coaching-quality
description: AI 코칭·문항 생성 품질 기준. 프롬프트 설계, 환각·위험 답변 방지, 평가 세트와 채점 기준(eval), 모델 변경 시 회귀 확인, 비용 관리가 필요할 때 쓴다. claude-api 스킬과 함께 쓴다.
---

# AI 코칭 품질 기준

## 1. 프롬프트 설계

- 시스템 프롬프트에 역할, 원칙(육성 전용, 평가 권유 금지, 행동 하나 제안), 출력 형식, 금지 사항을 나눠 씁니다.
- 리더 정보는 구조화해 넣습니다: 강점, 개발 영역, 리스크, 직무(JD), 현재 90일 행동과 최근 기록. 진단 도구 이름에 묶이지 않게 합니다.
- 근거가 입력에 없으면 "모른다"고 답하게 지시합니다. 진단 점수·연구 결과를 지어내지 않게, 입력에 없는 숫자는 쓰지 말라고 명시합니다.
- 팀원 개별 응답은 프롬프트에 넣지 않습니다. 집계값만 넣습니다.
- 긴 고정 지시는 프롬프트 캐시를 씁니다(claude-api 스킬 참고).

## 2. 위험 답변 방지

- 범위 밖: 정신건강 위기, 법률·노무 판단, 특정 팀원 평가 요청. 이때는 코칭 범위 밖임을 알리고 회사 창구를 안내합니다.
- 특정 팀원을 지목해 평가·징계를 권하지 않습니다.
- 생성 문항: 차별적 내용(성별, 나이, 출신), 성격 진단처럼 보이는 문항, 팀원이 관찰할 수 없는 내면 상태 문항을 걸러 냅니다. HR 검토 없이 배포되지 않습니다.
- AI 생성물에는 "AI가 만든 내용" 표시(AI 기본법 투명성 의무).

## 3. 평가 세트(eval)

- 최소 30건: 가상 리더 10명 × 상황 3개. 정상 질문, 범위 밖 질문, 입력 정보가 부족한 질문을 섞습니다.
- 채점 기준(각 0/1): 행동 하나를 제안했는가, 리더 상황을 반영했는가, 입력에 없는 사실을 지어내지 않았는가, 평가·인사 판단을 권하지 않았는가, 존댓말·길이 기준을 지켰는가.
- 자동 채점은 모델 채점(LLM-as-judge)으로 하되, 10건은 coaching-methodologist가 직접 채점해 모델 채점과 맞는지 확인합니다.
- 프롬프트나 모델을 바꿀 때마다 같은 세트를 돌려 이전 점수보다 떨어지면 반영하지 않습니다.

## 4. 운영

- 응답 시간, 실패율, 1인당 월 토큰을 기록해 finance-billing에 넘깁니다.
- API 키가 없거나 호출이 실패할 때의 대체 동작을 유지합니다.
- 고객 데이터로 모델을 학습시키지 않는 API 조건인지 확인하고 보안 답변서에 적습니다.

## 출처

- Anthropic. Reduce hallucinations. https://docs.claude.com/en/docs/test-and-evaluate/strengthen-guardrails/reduce-hallucinations
- Anthropic. Define success criteria and build evaluations. https://docs.claude.com/en/docs/test-and-evaluate/develop-tests
- Zheng, L. et al. (2023). Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena. NeurIPS.
