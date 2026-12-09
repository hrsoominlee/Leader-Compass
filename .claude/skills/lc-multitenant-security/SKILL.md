---
name: lc-multitenant-security
description: B2B 멀티테넌트 SaaS 서버 보안 설계 기준. 회사별 데이터 분리(orgId), 권한 확인, 인증·세션, 팀원 익명 링크, 비밀값, 파일 업로드, 감사 로그를 설계하거나 코드에서 점검할 때 쓴다.
---

# 멀티테넌트 보안 기준

## 1. 회사별 데이터 분리

- 원칙: 모든 업무 테이블은 `orgId`를 갖고, 모든 조회·수정·삭제는 서버에서 세션의 `orgId`로 거릅니다. 클라이언트가 보낸 `orgId`를 믿지 않습니다.
- ID로 한 건을 찾을 때도 `where: { id, orgId }`로 찾습니다. `findUnique({ id })` 후 비교하는 방식은 빠뜨리기 쉬우니 공통 함수로 감쌉니다.
- 두 번째 방어선으로 PostgreSQL 행 수준 보안(RLS)이나 Prisma 확장(쿼리마다 orgId 자동 추가)을 검토합니다.
- 점검: `grep`으로 Prisma 호출을 모두 찾아 orgId 조건이 없는 곳을 표로 만듭니다.

## 2. 권한

- 역할: HR 관리자, HR, 리더, 팀원(링크). 서버 액션마다 역할 확인을 첫 줄에 둡니다.
- 리더는 자기 데이터만, HR은 자기 회사 집단 데이터만. HR이 리더 개인 코칭 대화를 보는 경로가 없어야 합니다.
- 팀원 응답 원문은 어떤 역할에도 반환하지 않고, 집계만 익명 기준 이상에서 반환합니다.

## 3. 인증·세션·링크

- 비밀번호는 bcrypt/argon2 등 느린 해시. 로그인 시도 횟수 제한.
- 세션 쿠키: HttpOnly, Secure, SameSite=Lax 이상, 만료 설정.
- 초대·응답 링크 토큰: 128비트 이상 무작위, 만료일, 1회 사용 또는 범위 제한. 토큰으로 다른 회사 데이터에 닿지 않게.

## 4. OWASP Top 10에서 이 제품에 중요한 것

- 접근 통제 실패(IDOR): 1절·2절.
- 인젝션: Prisma 원시 쿼리(`$queryRawUnsafe`) 금지.
- 보안 설정 오류: 오류 메시지에 스택·쿼리 노출 금지.
- 취약한 구성요소: `npm audit` 결과 확인.
- SSRF·파일 업로드: 진단 파일은 확장자·크기 제한, 서버에서 내용으로 형식 확인, 수식(엑셀 `=` 시작 셀) 내보내기 시 이스케이프.

## 5. 비밀값과 로그

- 비밀값은 환경변수로만, `.env.example`에는 이름만. 커밋 기록에 비밀값이 있었으면 즉시 교체.
- 로그에 비밀번호, 토큰, 팀원 응답, AI 프롬프트 원문을 남기지 않습니다.
- 감사 로그: 누가 언제 어떤 회사의 무엇을 바꿨는지(배포, 업로드, 삭제, 권한 변경)를 남깁니다. 개인정보 보호법 안전조치의 접근 기록 보관과 연결됩니다.

## 6. 보고 형식

| 위치(파일:줄) | 문제 | 공격 시나리오 한 줄 | 위험도 | 고치는 방법 |

## 출처

- OWASP Top 10. https://owasp.org/Top10/
- OWASP Application Security Verification Standard. https://owasp.org/www-project-application-security-verification-standard/
- PostgreSQL Row Security Policies. https://www.postgresql.org/docs/current/ddl-rowsecurity.html
