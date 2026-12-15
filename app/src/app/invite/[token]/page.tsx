import { db } from "@/lib/db";
import { acceptInvite } from "../../actions";

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params; const { e } = await searchParams;
  const u = await db.user.findUnique({ where: { inviteToken: token }, include: { org: true } });
  if (!u || (u.inviteExpires && u.inviteExpires < new Date())) return <div className="auth"><div className="card"><h1>초대 링크가 만료되었습니다</h1><p className="sub">HR 담당자에게 다시 요청해 주세요.</p></div></div>;
  return (
    <div className="auth">
      <div className="brand"><i />Leader Compass</div>
      <div className="card">
        <h1>{u.name}님, 환영합니다</h1>
        <p className="sub">{u.org.name}에서 초대했습니다. 비밀번호를 정하면 바로 시작합니다.</p>
        <form action={acceptInvite}>
          <input type="hidden" name="token" value={token} />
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
