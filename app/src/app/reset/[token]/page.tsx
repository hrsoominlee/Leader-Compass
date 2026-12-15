import { resetPw } from "../../actions";

export default async function Reset({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params; const { e } = await searchParams;
  return (
    <div className="auth">
      <div className="brand"><i />Leader Compass</div>
      <div className="card">
        <h1>새 비밀번호</h1>
        <form action={resetPw}>
          <input type="hidden" name="token" value={token} />
          <label htmlFor="password">새 비밀번호 (8자 이상)</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
          {e && <p className="err">{e}</p>}
          <button className="btn full" style={{ marginTop: 16 }}>바꾸기</button>
        </form>
      </div>
    </div>
  );
}
