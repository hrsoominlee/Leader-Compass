// 리더 동의 문구 버전. 동의 화면 문구(me/layout.tsx)를 바꾸면 이 숫자를 올린다.
// 리더의 User.consentVersion이 이 값과 다르면 앱에 들어올 때 동의 화면을 다시 보여 준다.
// 회사의 대화 기록 정책(chatLogging)이 바뀌면 그 회사 리더의 consentVersion을 0으로 돌려 다시 동의를 받는다(hr/actions.ts saveSettings).
export const CONSENT_VERSION = 3; // 2: 법무 초안(4-1) 문구로 교체(2026-12-09). 3: HR이 보는 것에 코칭 질문 수 추가(2026-12-16, U4)

export const needsConsent = (u: { consentAt: Date | null; consentVersion: number }) => !u.consentAt || u.consentVersion !== CONSENT_VERSION;
