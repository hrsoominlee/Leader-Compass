# 실제 접속 주소 만들기 · 배포 계획

작성: devops-engineer · 2026-12-09
목표: 수민님이 직접 로그인해 써 볼 수 있는 주소(`https://…vercel.app`)를 가장 빨리, 수민님 손을 가장 적게 써서 만듭니다.
범위: 시험 단계(가상 회사·가상 사람만). 실제 고객 데이터를 넣기 전 할 일은 8절에 따로 적었습니다.

## 1. 추천안

**Vercel(앱, 서울 실행) + Supabase(DB, 서울 리전)를 Vercel 화면 안에서 한 번에 만들기 + Anthropic API.** 메일(Resend)은 이번에 연결하지 않습니다.

이유
1. 수민님이 복사·붙여넣기할 비밀값이 **Anthropic 키 하나뿐**입니다. Supabase를 Vercel Marketplace에서 만들면 DB 접속 주소가 Vercel 프로젝트에 자동으로 들어갑니다. Supabase를 따로 가입해 접속 주소를 복사하고 그 안의 `[YOUR-PASSWORD]`를 바꾸는 작업이 빠집니다.
2. 가입은 둘 다 "GitHub로 계속"으로 끝납니다. 이 저장소를 Vercel에 연결해 두면 이후에는 main에 병합할 때마다 자동으로 다시 배포되고, 수민님이 따로 할 일은 없습니다.
3. 기획 기록의 기술 방향(Vercel + Supabase 서울)과 같아서 나중에 옮길 필요가 없습니다. 앱 실행 위치도 서울(`icn1`)로 맞춥니다.
4. 시험 단계 비용은 0원입니다(Anthropic 사용료만 실제로 쓴 만큼, 7절).
5. 메일 없이도 됩니다. 앱이 메일 키가 없으면 초대 링크를 HR 화면 "보낸 메일"에 쌓아 두기 때문에, 시험 계정을 비밀번호 전달 없이 만들 수 있습니다(5절).

GitHub에 이미 넣으신 `ANTHROPIC_API_KEY` secret은 Vercel이 읽을 수 없습니다(GitHub Actions 전용). 그래서 Vercel에 한 번 더 넣어야 하고, 키 원문은 처음 만들 때 한 번만 보이므로 보관해 두신 키가 없으면 새 키를 만듭니다. GitHub secret은 나중에 자동 확인(e2e)용으로 그대로 둡니다.

## 2. 대안 비교

| | A. 추천: Vercel + Supabase(Vercel 안에서 생성) | B. Vercel + Supabase 직접 가입 | C. Railway(앱과 DB를 한 곳에서) |
|---|---|---|---|
| 수민님이 붙여넣을 비밀값 | 1개(Anthropic 키) | 3개(Anthropic 키, DB 주소 2개, 주소 안 비밀번호 직접 교체) | 1개(Anthropic 키) |
| 가입하는 곳 | Vercel 1곳(GitHub 로그인) | Vercel, Supabase 2곳 | Railway 1곳(GitHub 로그인) |
| DB·서버 위치 | 서울(DB) + 서울(앱 실행 `icn1`) | 서울 + 서울 | **싱가포르가 가장 가까움**(서울 없음) |
| 무료 범위 | Vercel Hobby 무료, Supabase Free 무료 | 같음 | 체험 크레딧 $5 1회, 이후 Hobby 월 $5 |
| 예상 시간(수민님) | 약 30분 | 약 45분 | 약 30분 |
| 나중에 실제 고객 | 그대로 유료 전환(Vercel Pro, Supabase Pro) | 같음 | 서울 리전이 없어 결국 옮겨야 함 |
| 불확실한 점 | Vercel 안 Supabase 만들기 화면에 "Seoul"이 있는지, 자동으로 넣어 주는 DB 주소가 Prisma와 맞는지(제가 코드로 맞춤, 3절) | 없음(가장 많이 쓰는 방식) | 체험 크레딧이 끝나면 카드 등록 필요 |

결론: A로 시작합니다. A의 화면에 Seoul이 없거나 자동 연결이 맞지 않으면 그 자리에서 B로 바꿉니다(6절 "막히면"). Render는 무료 DB가 30일 뒤 만료되고 무료 앱이 15분 쉬면 깨어나는 데 1분쯤 걸려 시험용으로도 불편해 뺐습니다.

## 3. 제가(Claude) 할 일

수민님 단계 전에 (2026-12-09 완료, 브랜치 `claude/project-thread-imjnti`, PR #2에 포함)

| 바꾼 것 | 왜 |
|---|---|
| `app/vercel.json`: `"regions": ["icn1"]`, `"buildCommand": "npm run vercel-build"` | 앱 실행 위치를 서울로(기본은 미국 워싱턴, Hobby는 1개 리전까지). Next.js 프로젝트는 기본으로 `build` 스크립트를 쓰므로 빌드 명령을 직접 지정 |
| `app/package.json` `vercel-build` → `app/deploy/vercel-build.mjs`: `prisma generate` → 운영 배포(`VERCEL_ENV=production`)일 때만 `prisma migrate deploy` → `next build` | DB 표를 배포 때 자동으로 만들고, 미리보기 배포는 운영 DB를 건드리지 않음. 로컬 `npm run build`는 그대로 |
| `app/src/lib/db-url.mjs`(새 파일)를 앱(`lib/db.ts`)과 빌드가 함께 씀. 앱: `POSTGRES_PRISMA_URL`(코드가 `pgbouncer=true&connection_limit=1`을 보탬) → 없으면 `DATABASE_URL`. 마이그레이션: `POSTGRES_URL_NON_POOLING` → `DIRECT_URL` → `DATABASE_URL`. `schema.prisma`는 `url = env("DATABASE_URL")` 그대로(빌드가 고른 주소를 넘김) | Supabase 연결이 넣는 이름이 `DATABASE_URL`이 아니고, 자동 주소에 `pgbouncer=true`가 없어 Prisma가 실패한 사례가 있음. 로컬은 `DATABASE_URL` 하나로 그대로 동작. 6절 B(직접 가입)의 `DATABASE_URL`+`DIRECT_URL`도 받음 |
| `appUrl()`(`lib/mail.ts`): `APP_URL` → `https://` + `VERCEL_PROJECT_PRODUCTION_URL` → `VERCEL_URL` → `http://localhost:3000` | `APP_URL`을 넣는 단계를 없앰. 초대 링크가 운영 주소로 만들어짐 |
| `app/.env.example`, `app/README.md` 배포 절 | 위 변수 설명 |

확인: `tsc`, `build` 통과. Supabase 연결 방식 흉내(`DATABASE_URL`을 틀린 값으로, `POSTGRES_PRISMA_URL`·`POSTGRES_URL_NON_POOLING`만 실제 값으로 두고 `VERCEL_ENV=production npm run vercel-build` → 서버 실행 → e2e)에서 e2e 64개 통과, 평소 방식(`DATABASE_URL`)으로도 64개 통과.

근거(2026-12-09 확인)
- Supabase 공식 문서: Vercel Marketplace 연결이 넣는 변수는 `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_USER`, `POSTGRES_HOST`, `POSTGRES_POOLER_HOST`, `POSTGRES_PASSWORD`, `POSTGRES_DATABASE`, `SUPABASE_*` 등 15개. Prisma용은 트랜잭션 풀러(6543)에 `pgbouncer=true`를 붙인 형태라고 안내.
- Vercel 커뮤니티 사례: 자동으로 들어온 `POSTGRES_PRISMA_URL`이 `?sslmode=require&supa=base-pooler.x`로 끝나 `pgbouncer=true`가 없었고 Prisma 연결이 실패. 변수는 연결이 관리해 직접 고칠 수 없음 → 코드에서 보탬.
- Prisma 문서: Supabase 트랜잭션 풀러에는 `pgbouncer=true`, 서버리스에는 `connection_limit=1`부터 시작 권장.

수민님 단계 뒤
- GitHub에 Vercel이 남기는 배포 상태를 `gh api`로 읽어 성공·실패와 주소를 확인합니다(이 세션은 GitHub Actions 경로는 막혀 있지만 커밋 상태·배포 기록은 읽을 수 있습니다).
- 빌드가 실패하면 로그 내용을 수민님께 받아(Vercel 화면의 빨간 줄 복사) 고칩니다.
- 이 세션은 `vercel.app` 주소로 직접 접속이 막혀 있습니다(프록시 차단 확인함). 그래서 실제 화면 확인은 ① 수민님이 9절 확인 목록을 눌러 보거나 ② 환경 설정에서 `*.vercel.app` 접속을 허용해 주시면 제가 `BASE=<주소> npm run e2e`로 처음부터 끝까지 돌립니다. ②는 선택입니다.

## 4. 수민님이 할 일 (8단계, 약 30분)

비밀값(키)은 **Vercel 입력칸에만** 붙여 넣고, 채팅에는 절대 붙이지 않습니다. 이 저장소는 공개(public)라서 채팅·파일·로그에 남은 값은 누구나 볼 수 있다고 생각해 주세요. `APP_URL`, DB 주소는 넣지 않으셔도 됩니다(코드가 알아서 찾음).

| # | 열 링크 | 누를 것 · 넣을 값 | 시간 |
|---|---|---|---|
| 1 | https://vercel.com/signup | (안내드린 대로) **Hobby** → 이름 → **Continue with GitHub** → **Authorize Vercel**. 이미 하셨으면 건너뜀 | 3분 |
| 2 | https://github.com/hrsoominlee/Leader-Compass/pull/2 | 제가 "올렸습니다"라고 말씀드린 뒤에 열어 맨 아래 초록 **Merge pull request** → **Confirm merge**. (앱과 배포 설정이 main에 들어가야 Vercel이 씁니다) | 1분 |
| 3 | https://vercel.com/marketplace/supabase | **Install** → 요금제 **Free** → 이름 `leader-compass-db` → 지역(Region)에서 **Seoul**(Northeast Asia, `ap-northeast-2`) → **Create**. Seoul이 목록에 없으면 멈추고 저에게 알려 주세요(6절 B로 바꿈) | 5분 |
| 4 | https://platform.claude.com/keys/api-keys | **Create key** → 이름 `leader-compass-vercel` → 만들기 → 보이는 `sk-ant-…` 값을 **Copy**(이 창은 닫지 말고 5번으로). 이미 보관해 둔 키가 있으면 그 값을 써도 됩니다 | 2분 |
| 5 | https://vercel.com/new | 목록에서 `Leader-Compass` 옆 **Import** → **Root Directory** 옆 **Edit** → `app` 선택 → **Continue** → **Environment Variables** 펼치기 → Key 칸에 `ANTHROPIC_API_KEY`, Value 칸에 4번에서 복사한 값 붙여넣기 → **Deploy**. 첫 배포는 DB가 아직 안 붙어 "DB 주소가 없습니다"로 실패합니다. 정상입니다 | 5분 |
| 6 | 방금 만든 프로젝트 화면 위쪽 **Storage** 탭 | **Connect Database** → `leader-compass-db` 선택 → **Connect**(환경 체크와 이름 앞붙임(prefix) 칸은 기본값 그대로) → 위쪽 **Deployments** 탭 → 맨 위 줄 오른쪽 **⋯** → **Redeploy** → **Redeploy** | 5분 |
| 7 | 프로젝트 **Overview** 탭 | 2~3분 뒤 "Ready"가 되면 **Domains** 아래 주소(`https://leader-compass-….vercel.app`)를 눌러 열기. 이 주소는 채팅에 붙여 주셔도 됩니다(비밀값 아님) | 2분 |
| 8 | `<주소>/signup` | 5절대로 시험 계정 만들기 | 7분 |

선택(권장, 1분): https://platform.claude.com 의 **Settings → Limits**에서 월 사용 한도를 예: $20로 정해 두면, 주소를 아는 누군가가 가입해 AI를 많이 써도 그 이상 청구되지 않습니다.

## 5. 시험 계정 만들기 (비밀번호를 채팅에 남기지 않는 방법)

원칙: 비밀번호는 **수민님이 화면에서 직접 정하고**, 저는 모릅니다. 시드 스크립트가 비밀번호를 만들어 로그나 채팅에 찍는 방식은 쓰지 않습니다(저장소가 공개라 GitHub Actions 로그도 공개).

1. HR 계정: `<주소>/signup` → 회사 이름 `가상회사 한빛솔루션`(가상), 담당자 이름 아무거나, 업무용 이메일은 수민님 이메일, 비밀번호는 수민님이 정한 8자 이상 → **가입하고 시작하기**. 이 계정이 HR입니다.
2. 리더 계정: HR 화면 왼쪽 **리더** → 이름 `김가상`, 이메일 `leader1@example.com`(가짜 주소여도 됨, 메일이 실제로 나가지 않음), 직책 아무거나 → **등록하고 초대 메일 보내기**.
3. 초대 링크: 왼쪽 **보낸 메일** → 방금 생긴 초대 메일의 링크 복사.
4. 브라우저 **시크릿 창**(크롬: Ctrl+Shift+N, 맥 ⌘+Shift+N)을 열고 링크 붙여넣기 → 리더 비밀번호 정하기 → **시작하기**. 이제 일반 창은 HR, 시크릿 창은 리더로 동시에 써 볼 수 있습니다.
5. 팀원 응답이 필요한 설문은 "보낸 메일"에 쌓인 팀원 링크(`/r/…`)를 시크릿 창에서 3개 이상 열어 답하면 결과가 열립니다.

선택(나중에, 원하시면): 리더 여러 명과 진단 결과가 미리 채워진 가상 데이터를 원하시면, 제가 "가상 데이터 채우기" GitHub Actions(수동 실행, 입력값: 수민님 HR 이메일)를 만듭니다. 수민님 회사에 가상 리더·진단만 추가하고 비밀번호는 만들지 않으며(초대 링크는 "보낸 메일"에 쌓임), 로그에 아무 값도 찍지 않습니다. 이 방법은 GitHub secret `DATABASE_URL`을 한 번 더 넣어야 해서(Vercel **Storage** → DB → **.env.local** 탭의 `POSTGRES_URL_NON_POOLING` 값) 기본 계획에서는 뺐습니다.

## 6. 막히면

| 상황 | 할 일 |
|---|---|
| 3번에 Seoul이 없음 | 3번을 건너뛰고 B로: https://supabase.com/dashboard 에서 **Continue with GitHub** → **New project** → Region **Northeast Asia (Seoul)**, Database Password는 **Generate a password** 후 **Copy**해 메모장에 → **Create new project** → 위쪽 **Connect** → "Transaction pooler" 주소와 "Session pooler" 주소를 각각 복사, `[YOUR-PASSWORD]` 자리에 메모장 비밀번호를 넣어 → Vercel 프로젝트 **Settings → Environment Variables**에 `DATABASE_URL`(Transaction pooler 주소 끝에 `?pgbouncer=true&connection_limit=1`), `DIRECT_URL`(Session pooler 주소)로 넣고 **Redeploy**. 약 15분 더. (제 코드 변경이 두 방식 모두 받도록 만듭니다) |
| 빌드가 빨간색(Failed) | 실패한 배포를 눌러 **Building** 로그 마지막 빨간 줄 몇 줄을 복사해 채팅에 붙여 주세요. 키 값(`sk-ant-`, `postgres://`)이 섞여 있으면 그 부분은 지우고 붙여 주세요 |
| 주소가 열리는데 로그인 뒤 오류 | 시각과 누른 버튼을 알려 주세요. 저는 Vercel 화면 **Logs**의 같은 시각 줄을 받아 봅니다(Hobby는 1시간치만 보관하므로 바로 알려 주세요) |
| 일주일 뒤 접속이 안 됨 | Supabase Free는 7일 동안 거의 안 쓰면 쉬게 됩니다. 메일로 알림이 옵니다. Vercel **Storage** → DB → **Open in Supabase** → **Resume project** |

## 7. 비용 (2026-12 공식 문서 기준)

| 서비스 | 요금제 | 무료 한도 | 이번 시험에서 |
|---|---|---|---|
| Vercel | Hobby $0 | 함수 호출 월 100만 회, Active CPU 월 4시간, 전송 100GB, 함수 최대 300초 | 한도 안. 넘으면 30일 정지(요금 청구 없음) |
| Supabase(Vercel 경유) | Free $0 | DB 500MB, 프로젝트 2개, 이그레스 5GB, **자동 백업 없음**, 7일 미사용 시 일시정지 | 한도 안. 청구는 Vercel로 옴(Free면 0원) |
| Anthropic API | 쓴 만큼 | 없음 | 시험 몇 사람·며칠이면 몇 달러 수준으로 예상(모델 `claude-sonnet-5-5`). 4절 월 한도로 상한 |
| Resend | 연결 안 함 | – | 0원 |

실제 고객을 받기 전 예상(참고): Vercel Pro 월 $20(Hobby는 개인·비상업 용도로 안내되므로 상용 전 전환, 약관에서 확인 필요), Supabase Pro 월 $25(매일 백업 7일 보관). 합계 월 약 $45 + Anthropic 사용료.

## 8. 위험과 되돌리기

| 위험 | 정도 | 막는 방법 · 되돌리기 |
|---|---|---|
| 회원가입이 열려 있어 주소를 아는 누구나 가입해 AI를 씀 | 중 | Anthropic 월 한도(4절). 필요하면 가입 코드(`SIGNUP_CODE` 환경변수)를 제가 추가 |
| 비밀값 노출(공개 저장소) | 높음 | 키는 Vercel 입력칸에만. 새면 https://platform.claude.com/keys/api-keys 에서 그 키 **Delete** 후 새 키를 Vercel **Settings → Environment Variables**에 바꿔 넣고 **Redeploy** |
| 새 배포가 화면을 망가뜨림 | 중 | Vercel **Deployments** → 이전 "Ready" 배포의 **⋯** → **Instant Rollback**(1분). DB 표 변경(마이그레이션)은 되돌아가지 않으므로, 열 삭제·이름 변경 마이그레이션은 배포 전에 저에게 확인받습니다 |
| 마이그레이션 실패로 배포 실패 | 낮음 | 배포가 실패하면 이전 배포가 그대로 서비스됩니다. 제가 고쳐 다시 올림 |
| 시험 DB 백업 없음(Free) | 낮음(가상 데이터) | 실제 고객 전 Supabase Pro 전환, 분기 1회 복구 시험 |
| 개인정보: Anthropic(미국)으로 진단·대화가 감, Vercel(미국 회사) 경유 | 실제 고객 전 높음 | 시험 단계는 가상 데이터만. 실제 고객 전: 처리방침의 국외 이전·위탁 항목(Anthropic, Vercel, Supabase, 나중에 Resend), 업체별 DPA·보관 기간 확인(`docs/legal/2026-12-09-retro-privacy-security.md` H1, 5절) |
| 전부 내리고 싶음 | – | Vercel 프로젝트 **Settings → General** 맨 아래 **Delete Project**, Storage의 DB도 **Delete**. 주소와 데이터가 사라지고 비용 0원 |

데이터 위치(시험 단계)

| 무엇 | 어디 |
|---|---|
| DB(회사·리더·응답) | Supabase 서울(ap-northeast-2) |
| 앱 서버 실행 | Vercel 서울(`icn1`) |
| 정적 파일·접속 기록 | Vercel 전 세계 CDN(미국 회사) |
| AI 처리 | Anthropic(미국) |

## 9. 배포 후 확인 목록

수민님(브라우저로, 약 10분)
- [ ] 주소 첫 화면이 열리고 `/signup`에서 가입됨
- [ ] HR: 리더 등록 → "보낸 메일"에 초대 링크가 생기고, 링크 주소가 `localhost`가 아니라 `…vercel.app`으로 시작함
- [ ] 시크릿 창 리더: 초대 링크로 비밀번호 정하기 → 동의 화면 → 홈
- [ ] 리더 **AI 코칭**에서 한 줄 보내면 AI 답이 옴("연결 전" 안내가 뜨면 4·5번 키 문제)
- [ ] HR **AI로 맞춤 문항 만들기**가 문항을 만들어 줌
- [ ] 로그아웃 후 다시 로그인됨

제가(코드·기록으로)
- [ ] GitHub 배포 상태가 Production 성공
- [ ] 첫 배포 로그에 마이그레이션 8개 적용(`20261209064530_init` ~ `20261209100000_retro_privacy`)
- [ ] (`*.vercel.app` 접속 허용 시) `BASE=<주소> npm run e2e` 통과. e2e가 만드는 회사는 가상이며 테스트 뒤 남는다는 점을 기록
- [ ] `docs/work/2026-12-09-real-app.md` 다음 할 일 1번 갱신, 주소와 날짜 기록(비밀값 없이)

나중에(이번 범위 밖): 팀 펄스 자동 발송 cron(`sendDuePulses`, Vercel Cron 하루 1회), Resend 연결과 발신 도메인, 오류 알림, 가동 확인, 처리방침 페이지.

## 출처

- Vercel Hobby 요금제·한도: https://vercel.com/docs/plans/hobby
- Vercel 공정 사용 기준: https://vercel.com/docs/limits/fair-use-guidelines
- Vercel 함수 리전 설정(Hobby 1개, 기본 iad1): https://vercel.com/docs/functions/configuring-functions/region
- Vercel Marketplace 저장소(생성 시 리전 선택, 환경변수 자동 주입): https://vercel.com/docs/marketplace-storage
- Vercel Marketplace Supabase: https://vercel.com/marketplace/supabase , https://supabase.com/docs/guides/integrations/vercel-marketplace
- 자동 주입 주소와 Prisma 문제 사례: https://community.vercel.com/t/supabase-integration-env-variables-are-not-correct-using-prisma/4097
- Supabase가 넣는 변수 목록(15개): https://supabase.com/docs/guides/integrations/vercel-marketplace
- Vercel 시스템 환경변수(`VERCEL_ENV`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`): https://vercel.com/docs/environment-variables/system-environment-variables
- Vercel 빌드 명령(Next.js는 `build` 스크립트, `vercel.json`의 `buildCommand`로 바꿈): https://vercel.com/docs/builds/configure-a-build
- Supabase 요금(Free 500MB, 백업 없음, Pro $25): https://supabase.com/pricing
- Supabase 일시정지: https://supabase.com/docs/guides/platform/free-project-pausing
- Supabase 접속 방식(풀러 IPv4, 서버리스는 transaction pooler): https://supabase.com/docs/guides/database/connecting/connecting-to-postgres
- Prisma + Supabase(`pgbouncer=true`, directUrl): https://www.prisma.io/docs/orm/v6/overview/databases/supabase
- Railway 요금·리전: https://docs.railway.com/pricing/plans , https://docs.railway.com/deployments/regions
- Render 무료 한도: https://render.com/docs/free
- Anthropic API 키 만들기: https://platform.claude.com/docs/en/get-api-key
