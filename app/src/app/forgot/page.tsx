import Link from "next/link";
import { mailReady } from "@/lib/mail";
import { forgot } from "../actions";

export default async function Forgot({ searchParams }: { searchParams: Promise<{ sent?: string; e?: string }> }) {
  const { sent, e } = await searchParams;
  return (
    <div className="auth">
      <div className="brand"><i />Leader Compass</div>
      <div className="card">
        <h1>비밀번호 재설정</h1>
        {sent ? (
          <p className="sub" style={{ marginTop: 8 }}>가입된 이메일이면 재설정 링크를 보냈습니다. 메일함을 확인해 주세요.{!mailReady() && " (메일 발송이 아직 설정되지 않았다면 HR 담당자에게 초대 링크 재발송을 요청해 주세요.)"}</p>
        ) : (
          <form action={forgot}>
            <label htmlFor="email">가입한 이메일</label>
            <input id="email" name="email" type="email" required />
            {e && <p className="err">{e}</p>}
            <button className="btn full" style={{ marginTop: 16 }}>재설정 링크 받기</button>
          </form>
        )}
      </div>
      <p className="mute"><Link href="/login">로그인으로 돌아가기</Link></p>
    </div>
  );
}
