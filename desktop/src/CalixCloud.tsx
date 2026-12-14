import { useEffect, useState } from "react";
import { Cloud, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { downloadCues, stageCues, type CueList } from "./cloudCues";
import { restoreCues } from "./practiceAudio";
import { readDisplay, restoreDisplay } from "./cloudDisplay";
import { CloudConsent } from "./CloudConsent";
import { useCalix } from "./App";
import { rpc } from "./bridge";
import { useLanguage } from "./i18n";
import "./calix-cloud.css";

type View = {
  media?:CueList; merged?:boolean; retry?: boolean;
  sizes?: {raw:number; encrypted:number; body:number; fits:boolean};
  display?:Record<string,string>;
  email?: string; state: string; error?: string; revision?: number; savedAt?: string;
  token?: string; sessions?: number; recoveryKey?: string; backup?: string;
};

// A remounted settings tab must never consume the result of another tab's sync.
let activeOperation: Promise<void> | undefined;

async function settled(view: View): Promise<View> {
  while (view.state === "busy") {
    await new Promise(resolve => window.setTimeout(resolve, 240));
    view = await rpc<View>("cloud.poll");
  }
  return view;
}

export function CalixCloud() {
  const { mutate, data, refresh, notify } = useCalix();
  const [measuring,setMeasuring] = useState(false);
  const size = (bytes:number) => bytes < 100000
    ? (bytes / 1000).toLocaleString(language,{maximumFractionDigits:1})+" KB"
    : (bytes / 1000000).toLocaleString(language,{maximumFractionDigits:3})+" MB";
  const language = useLanguage();
  const tr = (kr: string, en: string, ja: string, cn: string, tw: string) =>
    ({ ko: kr, en, ja, "zh-Hans": cn, "zh-Hant": tw })[language];
  const [view, setView] = useState<View>({state: "busy"});
  const [form, setForm] = useState<"signup"|"login"|null>(null);
  const [privacy,setPrivacy] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState("busy");
  const busy = pending || view.state === "busy";
  const logged = !!view.email;
  const signup = form === "signup";
  const preview = !!view.recoveryKey;
  const sizes = view.sizes;
  const measure = tr("용량 확인","Check size","容量を確認","查看大小","查看大小");
  const login = tr("로그인","Sign in","ログイン","登录","登入");
  const create = tr("계정 만들기","Create account","新規登録","注册","註冊");
  const check = tr("동기화","Sync","同期","同步","同步");
  const cancel = tr("취소","Cancel","キャンセル","取消","取消");
  const keyLabel = tr("복구 키","Recovery key","復旧キー","恢复密钥","復原金鑰");
  const notes: Record<string,string> = {
    busy: tr("확인 중…","Checking…","確認中…","正在检查…","檢查中…"),
    merge: tr("기록 병합 중…","Merging records…","記録を統合中…","正在合并记录…","正在合併紀錄…"),
    upload: tr("클라우드에 저장 중…","Saving to the cloud…","クラウドに保存中…","正在保存到云端…","正在儲存到雲端…"),
    download: tr("이 PC에 적용 중…","Updating this PC…","このPCに反映中…","正在更新此电脑…","正在更新此電腦…"),
    recheck: tr("다른 기기의 변경 사항 확인 중…","Checking the other device’s changes…","ほかの端末の変更を再確認中…","正在重新检查其他设备的更改…","正在重新檢查其他裝置的變更…"),
    merged: tr("이 PC와 클라우드의 기록을 병합했습니다.","Records merged and synced.","記録を統合し、同期しました。","记录已合并并同步。","紀錄已合併並同步。"),
    current: tr("최신 상태입니다.","Up to date.","最新の状態です。","已是最新。","已是最新。"),
    verify: tr("이메일 인증 후 로그인하세요.","Open the link in your email, then sign in.","メールで認証後、ログインしてください。","请通过邮件验证后登录。","請透過電子郵件驗證後登入。"),
    uploaded: tr("클라우드에 저장했습니다.","Saved to the cloud.","保存しました。","已上传。","已上傳。"),
    downloaded: tr("이 PC에 적용했습니다.","Updated this PC.","このPCに反映しました。","已同步到此电脑。","已同步至此電腦。"),
  };
  const errors: Record<string,string> = {
    login: tr("이메일과 비밀번호를 확인하세요.","Check your email and password.","メールとパスワードを確認してください。","请检查邮箱和密码。","請檢查信箱和密碼。"),
    signup: tr("가입 실패. 이메일과 비밀번호를 확인하세요.","Check the address and password.","登録情報を確認してください。","请检查注册信息。","請檢查註冊資訊。"),
    rate: tr("잠시 후 다시 시도하세요.","Try again later.","時間をおいて再試行してください。","请稍后再试。","請稍後再試。"),
    mail: tr("인증 메일 발송에 실패했습니다. 잠시 후 다시 시도하세요.","Email delivery is restricted.","認証メールを送れません。","无法发送验证邮件。","無法傳送驗證郵件。"),
    confirm: notes.verify,
    key: tr("복구 키를 확인하세요.","Check the recovery key.","復旧キーを確認してください。","请检查恢复密钥。","請檢查復原金鑰。"),
    expired: tr("다시 로그인하세요.","Sign in again.","再ログインしてください。","请重新登录。","請重新登入。"),
    active: tr("타이머, 시험, 기기 간 전송이 끝난 뒤 다시 시도하세요.","Finish timers, exams and transfers first.","タイマー、試験、転送の終了後にお試しください。","请先结束计时、考试和传输。","請先結束計時、考試和傳輸。"),
    network: tr("연결이 끊겼습니다. 동기화 상태를 확인하세요.","Connection interrupted. Check for changes again.","接続が切れました。再度ご確認ください。","连接中断。请重新检查。","連線中斷。請重新檢查。"),
    offlineLogout: tr("이 PC에서만 로그아웃했습니다.","Signed out locally only.","このPCのみログアウトしました。","仅本机退出。","僅本機登出。"),
    conflict: tr("기록을 병합하지 못했습니다. 원본은 그대로 남아 있습니다.","Sync stopped to keep both copies safe.","両方の記録を残して同期を中止しました。","合并失败，已保留两份记录。","合併失敗，已保留兩份紀錄。"),
    overlap: tr("두 기기의 수업 시간이 겹칩니다. 시간표를 확인하세요.","Resolve overlapping classes before syncing.","重なる授業を確認してください。","请检查时间冲突的课程。","請檢查時間衝突的課程。"),
    photoLimit: tr("두 기기의 사진을 합치면 하루 한도인 4장을 넘습니다. 사진 수를 줄이세요.","Combined photos exceed four for one day.","1日の写真が4枚を超えます。","合并后单日照片超过4张。","合併後單日照片超過4張。"),
    vaultMerge: tr("두 기기에서 비밀 일기의 잠금 방식을 앱 비밀번호로 바꾼 뒤 다시 동기화하세요.","Switch both private journals to app passwords before syncing.","両方の秘密日記をアプリパスワードに移行してください。","请先在两台设备上切换到应用密码。","請先在兩台裝置上切換到應用程式密碼。"),
    stale: tr("기록이 변경됐습니다. 다시 확인하세요.","Records changed. Check again.","記録が変更されました。再確認してください。","记录已更改，请重新检查。","紀錄已變更，請重新檢查。"),
    account: tr("이 PC의 기록은 다른 Calix 계정에 연결돼 있습니다.","These records belong to another Calix account.","別のCalixアカウントの記録です。","已关联其他 Calix 账号。","已連結其他 Calix 帳號。"),
    owner: tr("학교 계정이 일치하지 않습니다.","School accounts do not match.","学校のアカウントが一致しません。","学校账号不匹配。","學校帳號不符。"),
    quota: tr("클라우드 저장 공간이 부족합니다.","Cloud storage is full.","クラウドの容量が不足しています。","云空间不足。","雲端空間不足。"),
    size: tr("한 번에 저장할 수 있는 용량을 넘었습니다.","Snapshot too large.","保存サイズを超えています。","记录过大。","紀錄過大。"),
    health: tr("건강 기록이 포함되어 있습니다. 개인정보 설정에서 민감정보 동의 여부를 확인하세요.","This revision contains health records. Check your privacy settings.","健康記録が含まれます。プライバシー設定で同意内容を確認してください。","此版本包含健康记录。请检查隐私设置。","此版本包含健康紀錄。請檢查隱私設定。"),
    vault: tr("비밀 일기를 복원하려면 이 PC에 앱 비밀번호를 설정하세요.","Set an app password on this PC to restore private journals.","非公開の日記を復元するにはアプリのパスワードを設定してください。","请先在此电脑设置应用密码以恢复私密日记。","請先在此電腦設定應用程式密碼以還原私人日記。"),
    scopes: tr("시간표와 학점 메뉴의 잠금을 풀고 다시 시도하세요.","Unlock Timetable and Grades first.","時間割と成績のロックを解除してください。","请先解锁课表和成绩。","請先解鎖課表和成績。"),
    protected: tr("앱 잠금 비밀번호를 확인하세요.","Verify the app password.","アプリのパスワードを確認してください。","请验证应用密码。","請驗證應用程式密碼。"),
    consent: tr("개인정보 설정에서 클라우드 이용 여부를 선택하세요.","Check cloud access in privacy settings.","プライバシー設定でクラウドの利用を選んでください。","请在隐私设置中选择是否使用云同步。","請在隱私設定中選擇是否使用雲端同步。"),
    invalid: tr("기록 검증에 실패해 동기화를 중단했습니다.","Record validation failed.","記録を検証できません。","验证记录失败。","驗證紀錄失敗。"),
    schema: tr("클라우드 설정과 앱 버전을 확인하세요.","Check cloud settings and app version.","設定とバージョンを確認してください。","请检查设置和版本。","請檢查設定和版本。"),
    display: tr("기록은 복원됐지만 화면 설정을 적용하지 못했습니다.","Records restored. Display settings could not be applied.","記録を復元しましたが、表示設定を適用できませんでした。","记录已恢复，无法应用显示设置。","紀錄已復原，無法套用顯示設定。"),
    local: tr("작업을 마치지 못했습니다. 앱 잠금과 저장 공간을 확인하세요.","Check the app lock and free space.","ロックと空き容量を確認してください。","请检查应用锁和存储空间。","請檢查應用程式鎖和儲存空間。"),
  };
  useEffect(() => {
    if (view.state !== "busy") return;
    let live = true;
    void (async () => {
      try {
        await activeOperation?.catch(() => {});
        if (!live) return;
        const next = await settled(await rpc<View>("cloud.status"));
        if (!live) return;
        // Preview tokens from an interrupted operation are never replayed.
        if (["upload","download","merge","unlock"].includes(next.state)) resetToReady(next);
        else setView(next);
      } catch {
        if (live) setView({state:"ready", error:"local"});
      }
    })();
    return () => {live=false;};
  }, [view.state]);

  function resetToReady(next: View) {
    setView({state:"ready",email:next.email});
  }

  async function send(method: string, params: Record<string,string> = {}) {
    if (busy || activeOperation) return;
    setPending(true);
    setConfirm("");
    setMeasuring(method==="measure");
    const run = async () => {
      const include = ["check","verify","unlock","apply","measure"].includes(method);
      let step = method;
      let payload = params;
      let retried = false;
      // One plan can take check → merge on the server → local apply.
      // Allow one replan if a second device committed in the meantime.
      for (let pass=0;pass<6;pass++) {
        setPhase(step==="apply" ? proposal.state : retried ? "recheck" : "busy");
        const audio = include ? await rpc<string>("practice.audioKey",{context:data.plannerContext}).catch(async () => {
          // Never continue an old click after a profile change, even on the same PC.
          await refresh();
          notify(errors.stale, true);
          throw Error("stale");
        }) : "";
        const staged = include ? await stageCues(audio) : undefined;
        const args = include ? {...payload, display:readDisplay(audio), stage:staged?.stage, reconcile:true} : payload;
        let undo:(()=>Promise<void>)|undefined;
        try {
          const incoming = step==="apply" && proposal.state==="download";
          if (incoming && proposal.media && staged &&
              (Object.keys(staged.saved).length || Object.keys(proposal.media).length)) {
            await downloadCues(audio,payload.token,proposal.media);
            undo=()=>restoreCues(audio,staged.saved);
          }
          const next = await settled(incoming
            ? await mutate("cloud.apply",{...args,display:readDisplay(audio)},{inlineError:true}) as View
            : await rpc<View>("cloud."+step,args));
          if (next.retry && !retried && !incoming && next.error==="stale") {
            retried=true;
            step="check";
            payload={};
            continue;
          }
          if (next.state==="downloaded") {
            undo=undefined;
            if (next.display) {
              try { restoreDisplay(next.display,audio); }
              catch { next.error="display"; }
            }
          }
          if (next.token && !next.recoveryKey && !next.error &&
              ["upload","download","merge"].includes(next.state)) {
            proposal=next;
            payload={token:next.token};
            step="apply";
            continue;
          }
          setView(next);
          if (!next.error) setForm(null);
          return;
        } finally {
          if (undo) await undo();
        }
      }
      throw Error("stale");
    };
    let proposal = view;
    try {
      activeOperation = run();
      await activeOperation;
    } catch (err) {
      setView({email:view.email,state:"ready",error:err instanceof Error?err.message:"local"});
    } finally {
      activeOperation=undefined;
      setPending(false);
    }
  }
  function reset() {
    setForm(null);
    setConfirm("");
    setView({state:"ready", email:view.email});
  }
  return <section className="glass settings-panel cloud-panel" aria-label="Calix Account" aria-busy={busy}>
    <div className="cloud-head">
      <span className="cloud-icon"><Cloud size={24}/></span>
      <div><h3>Calix Account</h3>
        <span>{view.email || tr("클라우드 동기화","Cloud sync","クラウド同期","云同步","雲端同步")}</span>
      </div>
      <div className="cloud-actions">
        {view.state === "disabled" ? <button className="primary" onClick={()=>setPrivacy(true)}>{tr("클라우드 설정","Cloud settings","クラウド設定","云端设置","雲端設定")}</button> : !logged && !form && view.error!=="protected" && <>
          <button disabled={busy} onClick={() => setForm("signup")}>{create}</button>
          <button className="primary" disabled={busy} onClick={() => setForm("login")}>{login}</button>
        </>}
        {logged && <>
          <button disabled={busy} onClick={() => void send("logout")}>{tr("로그아웃","Sign out","ログアウト","退出","登出")}</button>
          {!preview && view.state !== "unlock" && view.error!=="protected" && <button className="primary" disabled={busy} onClick={() => void send("check")}><RefreshCw size={15}/>{check}</button>}
        </>}
      </div>
    </div>
    <p className="cloud-scope"><ShieldCheck size={16}/>
      {logged ? tr("변경 사항은 양쪽에 반영됩니다. 같은 일기를 두 기기에서 수정한 경우 두 버전 모두 보관합니다.",
        "Changes sync both ways. If both devices edited the same journal entry, both versions are kept.",
        "変更は両方の端末に反映されます。同じ日記を両方で編集した場合は、両方の内容を残します。",
        "更改会双向同步。若在两台设备上修改了同一篇日记，将保留两个版本。",
        "變更會雙向同步。若在兩台裝置上編輯同一篇日記，兩個版本都會保留。")
        : tr("프로필, 학사 정보, 학습 기록, 성적, 일기, 사진, 과수원, 소꿉집, 개인 설정을 암호화해 동기화합니다. 건강 기록은 별도 동의가 있어야 동기화됩니다.",
        "Encrypted profile, courses, study records, grades, journals, photos, orchard, rooms and preferences. Health records require separate consent.",
        "予定、時間割、タスク、集中記録、学習計画、模試、果樹園と部屋を暗号化して手動同期します。",
        "手动加密同步日程、课表、清单、专注、学习计划、模拟考试、果园和小屋。",
        "手動加密同步日程、課表、清單、專注、學習計畫、模擬考試、果園和小屋。")}
    </p>
    {view.state!=="disabled" && <div className="cloud-actions">
      <button className="cloud-change" disabled={busy} onClick={()=>setPrivacy(true)}>{tr("개인정보 설정","Privacy settings","プライバシー設定","隐私设置","隱私設定")}</button>
      {!preview && !form && view.state!=="unlock" && view.error!=="protected" && <button className="cloud-change" disabled={busy} onClick={()=>void send("measure")}>{measure}</button>}
    </div>}
    {sizes && <div className="cloud-sizes" aria-live="polite">
      <div>{tr("원본 데이터","Original data","元データ","原始数据","原始資料")}<strong>{size(sizes.raw)}</strong></div>
      <div>{tr("압축 및 암호화","Encrypted","圧縮と暗号化","压缩加密","壓縮加密")}<strong>{size(sizes.encrypted)}</strong></div>
      <div>{tr("전송 데이터","Transfer payload","転送データ","传输数据","傳輸資料")}<strong>{size(sizes.body)}</strong></div>
    </div>}
    {privacy && <CloudConsent onDone={()=>{reset();setPrivacy(false);setView({state:"busy"});}}/>}
    {!logged && form && <form key={form} className="cloud-box" onSubmit={e=>{
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      const secret = String(values.get("password"));
      if (signup && (Array.from(secret).length < 6 || new TextEncoder().encode(secret).length>72)) {
        setView({state:"ready",error:"signup"}); return;
      }
      e.currentTarget.querySelector<HTMLInputElement>("input[type=password]")!.value="";
      void send(form,{email:String(values.get("email")),password:String(values.get("password"))});
    }}>
      <div className="cloud-fields">
        <label>{tr("이메일","Email","メール","邮箱","信箱")}<input name="email" required type="email" maxLength={254} autoComplete="email" disabled={busy}/></label>
        <label>{tr("비밀번호","Password","パスワード","密码","密碼")}
          <input name="password" required type="password" minLength={signup?6:1} maxLength={512} disabled={busy}
            placeholder={signup?tr("6자 이상, 72바이트 이내","6+ characters, up to 72 bytes","6文字以上、72バイトまで","至少6位，最多72字节","至少6位，最多72位元組"):""}
            autoComplete={signup?"new-password":"current-password"}/></label>
      </div>
      {signup && <span>{tr("15자 이상 권장. 다른 계정과 같은 비밀번호는 피하세요.","Use a unique password of 15 or more characters.","使い回さない15文字以上のパスワードを推奨します。","建议使用至少15位的独立密码。","建議使用至少15位的獨立密碼。")}</span>}
      <div className="cloud-actions"><button type="button" disabled={busy} onClick={reset}>{cancel}</button>
        <button className="primary" disabled={busy} type="submit">{signup?create:login}</button></div>
    </form>}
    {view.error==="protected" && <form className="cloud-box" onSubmit={e=>{
      e.preventDefault();void send(measuring?"measure":"verify",{password:confirm});
    }}>
      <label>{tr("이 PC의 앱 잠금 비밀번호","App password on this PC","このPCのアプリパスワード","本机应用密码","本機應用程式密碼")}
        <input type="password" disabled={busy} autoComplete="off" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      <div className="cloud-actions"><button type="button" disabled={busy} onClick={reset}>{cancel}</button>
        <button className="primary" disabled={busy||!confirm}>{measuring?measure:check}</button></div>
    </form>}
    {view.state==="unlock" && <form className="cloud-box" onSubmit={e=>{
      e.preventDefault();void send("unlock",{key:confirm});
    }}>
      <label>{tr("처음 저장한 PC에서 받은 복구 키","Recovery key from the first PC","最初のPCの復旧キー","首台电脑的恢复密钥","首台電腦的復原金鑰")}
        <input type="password" disabled={busy} autoComplete="off" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      <div className="cloud-actions"><button type="button" disabled={busy} onClick={reset}>{cancel}</button>
        <button className="primary" disabled={busy||confirm.trim().length!==43}><KeyRound size={16}/>{check}</button></div>
    </form>}
    {preview && <div className="cloud-box">
      <strong>{tr("첫 동기화","First sync","初回の同期","首次同步","首次同步")}</strong>
      {view.recoveryKey && <>
        <label>{keyLabel}<input className="cloud-key" readOnly onFocus={e=>e.target.select()} value={view.recoveryKey}/></label>
        <label>{tr("다른 PC에서 복원할 때 필요한 키입니다. 이 화면을 닫으면 다시 볼 수 없습니다. 키를 따로 보관한 뒤 마지막 6자를 입력하세요.",
          "Save this one-time key for other devices. Enter the last 6 characters.",
          "別の端末で必要です。キーを保存し、末尾6文字を入力してください。再表示できません。",
          "请保存此一次性显示的密钥以便在其他设备恢复，并输入最后6位。",
          "請保存此一次性顯示的金鑰以便在其他裝置復原，並輸入最後6位。")}
          <input className="cloud-confirm" type="password" maxLength={6} autoComplete="off" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
      </>}
      <div className="cloud-actions"><button disabled={busy} onClick={reset}>{cancel}</button>
        <button className="primary" disabled={busy || (!!view.recoveryKey && confirm!==view.recoveryKey.slice(-6))}
          onClick={()=>void send("apply",{token:view.token!,confirm})}>
          <RefreshCw size={16}/>{check}
        </button></div>
    </div>}
    <div role="status" aria-live="polite" className="cloud-state">
      {busy ? (notes[phase] || notes.busy) : view.error ? <span className="danger">{errors[view.error]||errors.local}</span> : notes[view.merged ? "merged" : view.state]}
      {!busy && !view.error && !preview && view.savedAt && <small>{tr("서버 저장 시각","Cloud save","クラウド保存","云端保存","雲端儲存")} {new Date(view.savedAt).toLocaleString(language)}</small>}
      {view.backup && <small>{tr("백업 파일","Backup","バックアップ","备份","備份")}　{view.backup}</small>}
    </div>
  </section>;
}
