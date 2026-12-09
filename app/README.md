# Leader Compass 서비스 (실제 앱)

회사(HR)가 가입해 리더를 초대하고, 세 가지 방법(진단 결과 불러오기, AI 맞춤 문항, 직접 만든 문항)으로 리더 데이터를 받아 코칭하는 웹 서비스입니다. 저장소 루트의 HTML 데모는 설계 참고용입니다.

## 구성

- Next.js 15 (App Router, 서버 액션), TypeScript
- PostgreSQL + Prisma (`prisma/schema.prisma`). 모든 업무 데이터는 회사(`Organization`) 단위로 나뉩니다.
- 로그인: 이메일·비밀번호, 세션 쿠키. HR이 리더·HR을 초대하면 초대 링크로 비밀번호를 정합니다.
- 팀원 응답: 로그인 없이 개인 링크(`/r/<token>`). 팀원 응답이 회사 기준(기본 3명) 이상일 때만 결과를 반영하고, 개별 응답은 누구에게도 보여 주지 않습니다.
- AI: Anthropic API(`ANTHROPIC_API_KEY`). 문항 생성, 진단 파일 열 정리, 코칭에 씁니다. 키가 없으면 기본 문항·규칙 기반 정리로 동작하고 코칭은 "연결 전" 안내를 보여 줍니다.
- 메일: Resend(`RESEND_API_KEY`). 키가 없으면 "보낸 메일" 화면에 링크가 쌓이고 HR이 직접 전달할 수 있습니다.

## 화면

| 경로 | 누가 | 내용 |
|---|---|---|
| `/signup`, `/login`, `/invite/[token]` | 모두 | 회사 가입, 로그인, 초대 수락 |
| `/hr` | HR | 대시보드, 세 버튼 |
| `/hr/leaders` | HR | 리더 등록·초대, JD |
| `/hr/import` | HR | 진단 결과 불러오기(엑셀·CSV → 열 정리 → 확인 → 반영) |
| `/hr/surveys` | HR | AI 맞춤 문항·직접 문항 설문 만들기, 팀원 지정, 배포, 마감 |
| `/hr/outbox`, `/hr/settings` | HR | 보낸 메일, 운영 원칙(익명 기준, JD 사용, 대화 기록) |
| `/r/[token]` | 팀원 | 로그인 없는 설문 |
| `/me` … | 리더 | 동의, 홈, 셀프 체크, 내 프로필(결과 합침), 성장 계획, AI 코칭 |

## 로컬 실행

```sh
cp .env.example .env   # DATABASE_URL 등 채우기
npm install
npx prisma migrate deploy
npm run build && npm start
npm run e2e            # 처음부터 끝까지 자동 확인(Playwright)
```

## 배포(예정)

Vercel(앱) + Supabase 서울 리전(PostgreSQL) + Anthropic API + Resend(메일). 필요한 환경변수는 `.env.example`에 있습니다.
