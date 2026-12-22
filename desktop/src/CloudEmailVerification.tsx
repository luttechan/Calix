import { useEffect, useRef, useState } from "react";
import { MailCheck } from "lucide-react";
import { useLanguage } from "./i18n";

export function CloudEmailVerification({email, busy, sentUntil, onEmail, onVerify, onResend, onLogin}: {
  email: string;
  busy: boolean;
  sentUntil: number;
  onEmail: (email: string) => void;
  onVerify: (email: string, otp: string) => void;
  onResend: (email: string) => void;
  onLogin: () => void;
}) {
  const language = useLanguage();
  const tr = (ko: string, en: string, ja: string, cn: string, tw: string) =>
    ({ko, en, ja, "zh-Hans":cn, "zh-Hant":tw})[language];
  const [value,setValue] = useState("");
  const [,setNow] = useState(Date.now);
  const emailField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (sentUntil <= Date.now()) return;
    const timer = window.setInterval(()=>{
      const time = Date.now();
      setNow(time);
      if (time >= sentUntil) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  },[sentUntil]);
  // A resend may finish long after this form first opened.
  const wait = Math.max(0,Math.ceil((sentUntil - Date.now())/1000));
  const unit = tr("초","s","秒","秒","秒");
  return <form className="cloud-box cloud-email-confirm" onSubmit={event=>{
    event.preventDefault();
    if (!busy && value.trim() && email.trim()) {
      onVerify(email.trim(),value.trim());
      setValue("");
    }
  }}>
    <strong><MailCheck size={18} aria-hidden="true"/>{tr("이메일 인증","Verify email","メール認証","邮箱验证","電子郵件驗證")}</strong>
    <p>{tr("메일에서 인증을 마쳤다면 바로 로그인하세요. 링크가 열리지 않으면 메일의 인증 버튼 주소를 복사해 아래에 붙여 넣으세요.",
      "Already verified? Sign in. If the link won’t open, copy the link address from the email and paste it below.",
      "認証済みの場合はログインしてください。リンクが開かない場合は、メールの認証リンクをコピーして下に貼り付けてください。",
      "验证完成后即可登录。若打不开链接，请复制邮件中验证按钮的链接并粘贴到下方。",
      "驗證完成後即可登入。若無法開啟連結，請複製信中驗證按鈕的連結並貼到下方。")}</p>
    <div className="cloud-fields">
      <label>{tr("이메일","Email","メール","邮箱","電子郵件")}
        <input ref={emailField} type="email" autoComplete="email" required maxLength={254} disabled={busy}
          value={email} onChange={e=>{onEmail(e.currentTarget.value);setValue("");}}/>
      </label>
      <label>{tr("인증 코드 또는 메일의 인증 링크","Code or confirmation link","認証コードまたは認証リンク","验证码或验证链接","驗證碼或驗證連結")}
        <input type="password" required maxLength={4096} disabled={busy} autoComplete="one-time-code"
          autoCapitalize="none" spellCheck={false} value={value} onChange={e=>setValue(e.currentTarget.value)}/>
      </label>
    </div>
    <div className="cloud-lock-actions">
      <button type="button" className="cloud-change" disabled={busy || wait>0 || !email.trim()} onClick={()=>{
        if (emailField.current?.reportValidity()) { setValue(""); onResend(email.trim()); }
      }}>{tr("인증 메일 재전송","Resend email","認証メールを再送","重新发送","重新寄送")}{wait>0 ? " ("+wait+unit+")" : ""}</button>
      <div className="cloud-actions">
        <button type="button" disabled={busy} onClick={onLogin}>{tr("로그인하기","Sign in","ログイン","登录","登入")}</button>
        <button className="primary" disabled={busy || !value.trim() || !email.trim()} type="submit">
          {tr("인증하기","Verify","認証","验证","驗證")}
        </button>
      </div>
    </div>
  </form>;
}
