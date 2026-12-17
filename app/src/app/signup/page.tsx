import Link from "next/link";
import { signup } from "../actions";

export default async function Signup({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="auth">
      <div className="brand"><i />Leader Compass</div>
      <div className="card">
        <h1>회사 가입</h1>
        <p className="sub">HR 관리자 계정을 만들면 리더를 초대하고 진단·설문을 시작할 수 있습니다.</p>
        <form action={signup}>
          <label htmlFor="org">회사 이름</label>
          <input id="org" name="org" type="text" required />
          <label htmlFor="name">담당자 이름</label>
          <input id="name" name="name" type="text" required />
          <label htmlFor="email">업무용 이메일</label>
          <input id="email" name="email" type="email" required />
          <label htmlFor="password">비밀번호 (8자 이상)</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
          {e && <p className="err">{e}</p>}
          <button className="btn full" style={{ marginTop: 16 }}>가입하고 시작하기</button>
        </form>
        <p className="mute" style={{ marginTop: 12 }}>리더는 가입하지 않고 HR이 보낸 초대 링크로 시작합니다.</p>
      </div>
      <p className="mute">이미 계정이 있나요? <Link href="/login">로그인</Link></p>
    </div>
  );
}
