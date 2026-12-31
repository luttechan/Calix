import { useEffect, useState } from "react";
import { MailOpen, Send } from "lucide-react";
import { inlineText, useLanguage } from "./i18n";

type Props = {
  email: string;
  waiting: boolean;
  busy: boolean;
  sentUntil: number;
  onEmail: (email: string) => void;
  onChangeAddress: () => void;
  onResend: (email: string) => void;
  onLogin: () => void;
  onCancel: () => void;
};

export function CloudEmailVerification({
  email, waiting, busy, sentUntil, onEmail, onChangeAddress, onResend, onLogin, onCancel
}: Props) {
  const language = useLanguage();
  const tr = (ko:string, en:string, ja:string, cn:string, tw:string) =>
    inlineText(language, ko, en, ja, cn, tw);
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    if (sentUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= sentUntil) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sentUntil]);
  const wait = Math.max(0, Math.ceil((sentUntil - Date.now()) / 1000));
  const resend = tr("인증 메일 재전송","Resend email","認証メールを再送","重新发送","重新寄送");
  const cancel = tr("취소","Cancel","キャンセル","取消","取消");
  const login = tr("로그인","Sign in","ログイン","登录","登入");

  if (!waiting) return <form className="cloud-box cloud-account-form cloud-email-confirm" onSubmit={e => {
    e.preventDefault();
    if (!busy && !wait && email.trim()) onResend(email.trim());
  }}>
    <label>{tr("가입한 이메일","Account email","登録メールアドレス","注册邮箱","註冊信箱")}
      <input name="email" type="email" required autoComplete="email" maxLength={254}
        disabled={busy} value={email} onChange={e => onEmail(e.currentTarget.value)} />
    </label>
    <div className="cloud-lock-actions">
      <button className="cloud-change" type="button" disabled={busy} onClick={onLogin}>{login}</button>
      <div className="cloud-actions">
        <button type="button" disabled={busy} onClick={onCancel}>{cancel}</button>
        <button type="submit" className="primary" disabled={busy || wait>0 || !email.trim()}>
          <Send size={15} aria-hidden="true"/>{resend}{wait>0 && " (" + wait + "s)"}
        </button>
      </div>
    </div>
  </form>;

  return <div className="cloud-box cloud-email-confirm">
    <div className="cloud-mail-instruction">
      <span className="cloud-mail-symbol" aria-hidden="true"><MailOpen size={22}/></span>
      <div>
        <strong role="status">{tr("이메일 인증 대기 중","Check your email","メール認証待ち","等待邮箱验证","等待信箱驗證")}</strong>
        <div className="cloud-mail-address">
          <bdi dir="ltr">{email}</bdi>
          <button type="button" className="cloud-change" disabled={busy} onClick={onChangeAddress}>
            {tr("주소 변경","Change email","アドレス変更","更改邮箱","更改信箱")}
          </button>
        </div>
        <p>{tr("이 PC에서 인증 메일의 링크를 열고 ‘Calix 열기’를 선택하면 자동으로 로그인됩니다.",
          "Open the email link on this PC and choose Open Calix to sign in automatically.",
          "このPCでメールの認証リンクを開き、Calixを開くと自動でログインします。",
          "在此电脑上打开邮件的验证链接，选择打开 Calix 即可自动登录。",
          "在這台電腦開啟信中的驗證連結，選擇開啟 Calix 即可自動登入。")}</p>
      </div>
    </div>
    <div className="cloud-mail-footer">
      <button className="cloud-change" type="button" disabled={busy || wait>0}
        onClick={() => onResend(email)}>
        {resend}{wait>0 && <span className="cloud-mail-count">{wait}{tr("초","s","秒","秒","秒")}</span>}
      </button>
      <div className="cloud-actions">
        <button type="button" disabled={busy} onClick={onCancel}>{cancel}</button>
        <button type="button" disabled={busy} onClick={onLogin}>
          {tr("직접 로그인","Sign in manually","手動でログイン","手动登录","手動登入")}
        </button>
      </div>
    </div>
  </div>;
}
