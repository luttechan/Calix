import { useEffect, useId, useRef, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { useLanguage } from "./i18n";
import { PinKeypad, pinLength, validPin } from "./PinKeypad";
import { useCredentialFocus } from "./useCredentialFocus";

export type LockChallenge = {
  credentialMode?: "password" | "legacy" | "pin4" | "pin6";
  retryAfter?: number;
  rejected?: boolean;
};

export function CloudAppLock({ challenge, action, pending, cancel, onCancel, onVerify }: {
  challenge: LockChallenge;
  action: string;
  pending: boolean;
  cancel: string;
  onCancel: () => void;
  onVerify: (secret: string) => void;
}) {
  const language = useLanguage();
  const tr = (ko: string, en: string, ja: string, cn: string, tw: string) =>
    ({ko, en, ja, "zh-Hans":cn, "zh-Hant":tw})[language];
  const input = useRef<HTMLInputElement>(null);
  const help = useId();
  const digits = pinLength(challenge.credentialMode);
  const [value, setValue] = useState("");
  const [remaining, setRemaining] = useState(challenge.retryAfter || 0);
  useEffect(() => {
    const seconds = challenge.retryAfter || 0;
    setRemaining(seconds);
    if (!seconds) return;
    const until = Date.now() + seconds * 1000;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(left);
      if (!left) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [challenge]);
  const blocked = pending || remaining > 0;
  const canSend = !blocked && !!value && validPin(challenge.credentialMode, value);
  const showError = !!challenge.rejected && !blocked && !value && !challenge.retryAfter;
  useCredentialFocus(input, !digits && !blocked, !!challenge.rejected);
  const label = digits
    ? tr("앱 잠금 PIN", "App PIN", "アプリの PIN", "应用锁 PIN", "應用程式鎖 PIN")
    : tr("앱 잠금 비밀번호", "App password", "アプリのパスワード", "应用锁密码", "應用程式鎖密碼");
  const hint = digits
    ? tr("이 PC에서 설정한 "+digits+"자리 PIN", digits+"-digit PIN on this PC", "この PC の "+digits+" 桁の PIN", "本机 "+digits+" 位 PIN", "本機 "+digits+" 位 PIN")
    : tr("이 PC에서 Calix를 열 때 쓰는 비밀번호", "The password used to unlock Calix on this PC", "この PC で Calix のロックを解除するパスワード", "用于在本机解锁 Calix 的密码", "用於在本機解鎖 Calix 的密碼");
  const invalid = digits
    ? tr("PIN이 일치하지 않습니다.", "Incorrect PIN.", "PIN が違います。", "PIN 不正确。", "PIN 不正確。")
    : tr("앱 잠금 비밀번호가 일치하지 않습니다.", "Incorrect app password.", "アプリのパスワードが違います。", "应用锁密码不正确。", "應用程式鎖密碼不正確。");
  return <form className="cloud-box cloud-app-lock" autoComplete="off" onSubmit={event => {
    event.preventDefault();
    if (!canSend) return;
    setValue("");
    onVerify(value);
  }} onKeyDown={event => {
    if (event.key === "Escape" && !pending && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }}>
    {digits ? <PinKeypad label={label} length={digits} value={value} onChange={setValue}
      pending={blocked} invalid={showError} describedBy={help} autoFocus /> :
    <label><span><LockKeyhole size={16} aria-hidden="true"/>{label}</span>
      <input ref={input} type="password" required autoComplete="off"
        aria-invalid={showError || undefined} aria-describedby={help} disabled={blocked}
        maxLength={1024} autoCapitalize="none" spellCheck={false}
        value={value} onChange={e => setValue(e.currentTarget.value)}/>
    </label>}
    <div className="cloud-lock-actions">
      <span id={help} role="status" className={showError ? "danger" : undefined}>
        {remaining ? tr(remaining+"초 후 다시 시도하세요.", "Try again in "+remaining+"s.", remaining+" 秒後に再試行してください。", remaining+" 秒后重试。", remaining+" 秒後重試。") : showError ? invalid : hint}
      </span>
      <div className="cloud-actions">
        <button type="button" disabled={pending} onClick={onCancel}>{cancel}</button>
        <button className="primary" type="submit" disabled={!canSend}>{action}</button>
      </div>
    </div>
  </form>;
}
