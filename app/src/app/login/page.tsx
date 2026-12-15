import Link from "next/link";
import { login } from "../actions";

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="auth">
      <div className="brand"><i />Leader Compass</div>
      <div className="card">
        <h1>로그인</h1>
        <form action={login}>
          <label htmlFor="email">이메일</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
          <label htmlFor="password">비밀번호</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" />
          {e && <p className="err">{e}</p>}
          <button className="btn full" style={{ marginTop: 16 }}>로그인</button>
        </form>
      </div>
      <p className="mute"><Link href="/forgot">비밀번호를 잊으셨나요?</Link></p>
      <p className="mute" style={{ marginTop: 6 }}>회사 HR 담당자이신가요? <Link href="/signup">회사 가입하기</Link></p>
    </div>
  );
}
