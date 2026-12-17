import { inviteState, INVITE_EXPIRED, INVITE_UNKNOWN } from "@/lib/invite";
import { acceptInvite } from "../../actions";

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params; const { e } = await searchParams;
  const st = await inviteState(token);
  if (st.kind !== "ok") return <div className="auth"><div className="card"><h1>{st.kind === "expired" ? "초대 링크 사용 기간이 지났습니다" : "쓸 수 없는 초대 링크입니다"}</h1><p className="sub">{st.kind === "expired" ? INVITE_EXPIRED : INVITE_UNKNOWN}</p><p className="sub"><a href="/login">로그인 화면으로 가기</a></p></div></div>;
  const u = st.user;
  return (
    <div className="auth">
      <div className="brand"><i />Leader Compass</div>
      <div className="card">
        <h1>{u.name}님, 환영합니다</h1>
        <p className="sub">{u.org.name}에서 초대했습니다. 비밀번호를 정하면 바로 시작합니다.</p>
        <form action={acceptInvite}>
          <input type="hidden" name="token" value={u.inviteToken ?? ""} />
          <label>이메일</label>
          <input type="email" value={u.email} disabled />
          <label htmlFor="password">비밀번호 (8자 이상)</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
          {e && <p className="err">{e}</p>}
          <button className="btn full" style={{ marginTop: 16 }}>시작하기</button>
        </form>
      </div>
    </div>
  );
}
