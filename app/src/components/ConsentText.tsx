// 리더 이용 안내(동의 화면과 상단 안내 줄에서 같은 문구를 쓴다).
// 문구를 바꾸면 lib/consent.ts의 CONSENT_VERSION을 올린다. 원안: docs/legal/2026-12-09-retro-privacy-security.md 4-1.
type Org = { name: string; minRaters: number; chatLogging: boolean };

export const policyLine = (o: { chatLogging: boolean }) =>
  o.chatLogging ? "육성 전용 · 회사 정책에 따라 코칭 대화가 HR에 기록됩니다" : "육성 전용 · 코칭 대화는 HR에 공유되지 않습니다";

export function ConsentText({ org }: { org: Org }) {
  return (
    <div className="consent">
      <h3>이 앱은 이렇게 씁니다</h3>
      <ul>
        <li>{org.name}에서 준비한 진단 결과와 직무 정보로 리더 육성을 돕습니다.</li>
        <li>결과와 코칭 내용은 <b>육성에만</b> 씁니다. 평가·보상·승진 판단에 쓰지 않습니다.</li>
        <li>팀원 응답은 {org.minRaters}명 이상 모였을 때만, 누가 답했는지 알 수 없게 합쳐서 보여 드립니다.</li>
      </ul>
      <h3>AI 사용</h3>
      <ul>
        <li>진단 결과지 요약과 코칭 답은 AI(Anthropic의 Claude)가 만듭니다. AI가 만든 내용은 틀릴 수 있으니 참고용으로 봐 주세요.</li>
        <li>코칭 대화에 팀원 등 다른 사람의 이름이나 건강·가족 같은 민감한 이야기는 적지 말아 주세요.</li>
      </ul>
      <h3>HR이 볼 수 있는 것</h3>
      <ul>
        <li>진단 요약(HR이 확인한 내용), 지금 연습 중인 행동 이름, 최근 7일 기록 여부</li>
        <li>AI 코칭에 보낸 질문 수(기간별). 질문 내용은 이 숫자와 함께 보이지 않습니다.</li>
        <li>기록 메모, 성공률, 팀원 개별 응답은 HR이 볼 수 없습니다.</li>
      </ul>
      {org.chatLogging
        ? <p className="alert" style={{ marginTop: 8 }}><b>AI 코칭 대화: 회사 정책에 따라 HR이 볼 수 있게 기록됩니다.</b> 회사가 정책을 바꾸면 다시 안내해 드립니다.</p>
        : <p className="policy" style={{ marginTop: 8 }}><b>AI 코칭 대화: HR에 공유되지 않습니다.</b> 회사가 정책을 바꾸면 다시 안내해 드립니다.</p>}
      <h3>개인정보 처리</h3>
      <ul>
        <li>처리하는 정보: 이름, 이메일, 직책, 사번, 직무기술서, 진단 결과 요약, 코칭 대화, 행동 기록</li>
        <li>목적: 리더 육성 코칭과 성장 계획 기록</li>
        <li>국외 이전: 진단 결과지·코칭 대화·직무 정보는 AI 처리를 위해 Anthropic, PBC(미국)로, 이메일 주소는 메일 발송을 위해 Resend(미국)로 이용할 때마다 암호화된 통신으로 보냅니다.</li>
        <li>보관: 서비스를 쓰는 동안 보관하고, 회사 계약이 끝나거나 삭제를 요청하시면 지웁니다.</li>
        <li>동의하지 않으시면 이 앱을 쓸 수 없고, 인사상 불이익은 없습니다. 언제든 {org.name} HR 담당자에게 열람·삭제·동의 철회를 요청할 수 있습니다.</li>
      </ul>
    </div>
  );
}
