import { useEffect, useRef, useState } from "react";
import { ArrowUpRight,ArrowDownToLine,Images,Check, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { readDisplay, restoreDisplay } from "./cloudDisplay";
import { CloudAppLock, type LockChallenge } from "./CloudAppLock";
import { CloudEmailVerification } from "./CloudEmailVerification";
import { CloudConsent } from "./CloudConsent";
import { Modal, useCalix } from "./App";
import { CloudEmblem, cloudSignal } from "./CloudShortcut";
import { rpc, stopEngine } from "./bridge";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { AccountActions, type AccountPreview, type AccountTool } from "./AccountActions";
import { useLanguage } from "./i18n";
import "./calix-cloud.css";

type View = LockChallenge & {
  switchProfile?:boolean; upgradeAvailable?:boolean; review?:AccountPreview; imported?:boolean;
  photoCount?:number; photoWaiting?:number;
  mobileKey?:string; mobileQR?:string[]; mobileBytes?:number; mobileConflicts?:number;
  merged?:boolean; retry?: boolean;
  sizes?: {raw:number; encrypted:number; body:number; fits:boolean};
  mobileStyle?:Partial<Record<"frame"|"title"|"nameplate"|"profile"|"orchard",{before:string;after:string}>>;
  display?:Record<string,string>;
  pendingEmail?:string; resendAfter?:number;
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

// A browser callback can arrive while the user is in another menu. Only the
// engine has the signup verifier. Passing a link never initiates a sync.
const mailListeners = new Set<(result: View | null) => void>();
export async function acceptMailLink(code: unknown): Promise<"signedIn"|"failed"|"ignored"> {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(code)) return "ignored";
  if (activeOperation) await activeOperation.catch(() => {});
  if (activeOperation) return "ignored";
  let outcome: "signedIn"|"failed"|"ignored" = "ignored";
  const run = async () => {
    const first = await rpc<View>("cloud.emailReturn", {code});
    if (first.state !== "busy") return;
    mailListeners.forEach(update => update(null));
    const result = await settled(first).catch(():View => ({state:"ready", error:"mailReturn"}));
    if (result.state === "signedIn" && result.email) outcome = "signedIn";
    else if (result.error) outcome = "failed";
    mailListeners.forEach(update => update(result));
  };
  try {
    activeOperation = run();
    await activeOperation;
    return outcome;
  } finally {
    activeOperation = undefined;
  }
}

type CloudParams=Record<string,string|string[]|boolean>;
function CalendarDelivery({context,busy,send,view}:{context:string;busy:boolean;send:(params:CloudParams)=>void;view:View}) {
  const language=useLanguage();
  const local=(ko:string,en:string,ja:string,cn:string,tw:string)=>({ko,en,ja,"zh-Hans":cn,"zh-Hant":tw})[language];
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date());
  const [day,setDay]=useState(today);
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [rows,setRows]=useState<{id:string;thumb:string}[]|null>(null);
  const [issue,setIssue]=useState(false);
  useEffect(()=>{
    setRows(null);setIssue(false);setSelected([]);
    if(!open || !day || !context || busy)return;
    let live=true;
    void rpc<Record<string,{id:string;thumb:string}[]>>("album.month",{day,context}).then(result=>{
      if(live)setRows(result[day]||[]);
    }).catch(()=>{if(live)setIssue(true);});
    return ()=>{live=false;};
  },[day,context,open,busy]);
  return <div className="cloud-box cloud-album">
    <div className="cloud-album-head"><div>
    <strong><Images size={18} aria-hidden="true"/>{local("캘린더 사진","Calendar photos","カレンダー写真","日历照片","行事曆照片")}</strong>
    <p>{local("받은 기기에 저장되면 서버에서 삭제됩니다. 미수신 사진은 7일 후 만료됩니다.",
      "Removed from the server on receipt. Unclaimed photos expire in 7 days.",
      "受信端末に保存後、サーバーから削除。未受信の写真は7日で失効します。","接收保存后即从服务器删除，未接收照片 7 天后失效。","接收儲存後即從伺服器刪除，未接收照片 7 天後失效。")}</p></div>
    <div className="cloud-actions">
      <button type="button" className="secondary" disabled={busy} onClick={()=>send({mode:"receive",context})}>
        <ArrowDownToLine size={16} aria-hidden="true"/>{local("iPhone에서 받기","Receive from iPhone","iPhoneから受信","从 iPhone 接收","從 iPhone 接收")}</button>
      <button type="button" className="secondary" disabled={busy} aria-expanded={open} onClick={()=>setOpen(!open)}>
        {open?local("접기","Close","閉じる","收起","收合"):local("사진 선택","Select photo","写真を選択","选择照片","選擇照片")}</button>
    </div></div>
    {open&&<div className="cloud-album-row">
      <label>{local("날짜","Date","日付","日期","日期")}
        <input type="date" value={day} max={today} disabled={busy} onChange={e=>{setSelected([]);setRows(null);setDay(e.target.value)}}/></label>
      <div className="cloud-album-photos" aria-busy={busy||(!issue && !!day && !rows)}>
      {issue&&<p role="alert">{local("사진을 불러오지 못했습니다.","Could not load photos.","読込失敗","加载失败","載入失敗")}</p>}
      {rows&&rows.length===0&&<small>{local("이날 첨부한 사진이 없습니다.","No photos for this date.","写真なし","无照片","沒有照片")}</small>}
        {rows?.map((item,i)=><button type="button" key={item.id} aria-pressed={selected.includes(item.id)} disabled={busy}
          onClick={()=>setSelected(ids=>ids.includes(item.id)?ids.filter(key=>key!==item.id):[...ids,item.id])}>
          <img src={item.thumb} alt={day+" / "+(i+1)} width={64} height={64}/>{selected.includes(item.id)&&<Check aria-hidden="true" size={16} strokeWidth={3}/>}</button>)}
      </div>
      <button type="button" className="primary" disabled={busy||!selected.length} onClick={()=>send({mode:"send",day,context,ids:selected})}>
        <ArrowUpRight size={16} aria-hidden="true"/>{local("iPhone에 보내기","Send to iPhone","iPhoneに送信","发送到 iPhone","傳送至 iPhone")} <span className="delivery-count">{selected.length}</span></button>
    </div>}
    {view.state==="photoPartial"&&<span role="status">{local("전송 완료","Sent","送信済み","已发送","已傳送")} {view.photoCount||0} / {local("확인 필요","Unconfirmed","未確認","未确认","尚未確認")} {view.photoWaiting||0}</span>}
    {view.state==="photoSaved"&&<span role="status">{local("수신 완료","Received","受信済み","已接收","已接收")} {view.photoCount||0} / {local("보류","Pending","保留","待接收","待接收")} {view.photoWaiting||0}</span>}
  </div>;
}

type QuickView = { close:()=>void; onRestored:()=>void; devices:()=>void };
export function CloudDialog(props:QuickView) {
  return <Modal title="CalixCloud" className="cloud-dialog" onClose={props.close}
      beforeClose={()=>!activeOperation}>
    <CalixCloud quick={props}/>
  </Modal>;
}

export function CalixCloud({back,quick}:{back?:()=>void; quick?:QuickView} = {}) {
  const emailField = useRef<HTMLInputElement>(null);
  const { mutate, data, refresh, notify, draft, leave } = useCalix();
  const [tool, setTool] = useState<AccountTool|null>(null);
  const [opened, setOpened] = useState(false);
  const [lockJob, setLockJob] = useState<{method: string; params: CloudParams} | null>(null);
  const [withAnki, setWithAnki] = useState(false);
  const [withPosition, setWithPosition] = useState(false);
  const size = (bytes:number) => bytes < 100000
    ? (bytes / 1000).toLocaleString(language,{maximumFractionDigits:1})+" KB"
    : (bytes / 1000000).toLocaleString(language,{maximumFractionDigits:3})+" MB";
  const language = useLanguage();
  const tr = (kr: string, en: string, ja: string, cn: string, tw: string) =>
    ({ ko: kr, en, ja, "zh-Hans": cn, "zh-Hant": tw })[language];
  const mobileTitle = tr("Vesper 동기화","Sync Vesper","Vesper と同期","同步 Vesper","同步 Vesper");
  const [view, setView] = useState<View>({state: "busy"});
  const [form, setForm] = useState<"signup"|"login"|"email"|null>(null);
  const [address, setAddress] = useState("");
  const [sentUntil, setSentUntil] = useState(0);
  const [mailWaiting, setMailWaiting] = useState(false);
  const [mailBusy, setMailBusy] = useState(false);
  const [privacy,setPrivacy] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState("busy");
  const busy = pending || mailBusy || view.state === "busy";
  const logged = !!view.email;
  const signup = form === "signup";
  const challenge = view.state === "localAuth" && !!lockJob;
  const preview = !!view.recoveryKey;
  const legacy = view.state === "legacyKey" || view.state === "unlock";
  const switching = !!view.switchProfile || view.state === "restart";
  const available = !form && !tool && !switching && !legacy && !view.review && !preview && !challenge && view.state !== "disabled";
  const sizes = view.sizes;
  const compact = !!quick;
  useEffect(()=>{
    if (view.state==="busy") return;
    cloudSignal(busy ? "busy" : view.error || switching || legacy ? "attention" : logged ? "online" : "off");
  }, [view.state, view.error, switching, busy, legacy, logged]);
  useEffect(()=>{
    if (compact && (form==="login" || form==="signup")) emailField.current?.focus({preventScroll:true});
  },[compact,form]);
  useEffect(()=>{
    if (compact) return;
    const reload = ()=> {
      if (!activeOperation) { reset(); setView({state:"busy"}); }
    };
    window.addEventListener("calix:cloud-refresh", reload);
    return ()=>window.removeEventListener("calix:cloud-refresh",reload);
  },[compact,view.state,view.email,preview,legacy]);
  const measure = tr("용량 확인","Check size","容量を確認","查看大小","查看大小");
  const login = tr("로그인","Sign in","ログイン","登录","登入");
  const create = tr("계정 만들기","Create account","新規登録","注册","註冊");
  const check = tr("동기화","Sync","同期","同步","同步");
  const cancel = tr("취소","Cancel","キャンセル","取消","取消");
  const keyLabel = tr("복구 키","Recovery key","復旧キー","恢复密钥","復原金鑰");
  const notes: Record<string,string> = {
    importPreview: tr("백업 및 병합 중…","Backing up and merging…","バックアップと統合中…","正在备份和合并…","正在備份和合併…"),
    imported: tr("계정 기록 병합 완료","Records imported.","記録を統合しました。","已合并记录。","已合併紀錄。"),
    restart: tr("다시 시작하는 중…","Restarting…","再起動中…","正在重启…","正在重新啟動…"),
    busy: tr("확인 중…","Checking…","確認中…","正在检查…","檢查中…"),
    merge: tr("기록 병합 중…","Merging records…","記録を統合中…","正在合并记录…","正在合併紀錄…"),
    upload: tr("클라우드에 저장 중…","Saving to the cloud…","クラウドに保存中…","正在保存到云端…","正在儲存到雲端…"),
    download: tr("이 PC에 적용 중…","Updating this PC…","このPCに反映中…","正在更新此电脑…","正在更新此電腦…"),
    recheck: tr("다른 기기의 변경 사항 확인 중…","Checking the other device’s changes…","ほかの端末の変更を再確認中…","正在重新检查其他设备的更改…","正在重新檢查其他裝置的變更…"),
    merged: tr("이 PC와 클라우드의 기록 병합 완료","Records merged and synced.","記録を統合し、同期しました。","记录已合并并同步。","紀錄已合併並同步。"),
    current: tr("동기화할 변경 사항 없음","Up to date.","最新の状態です。","已是最新。","已是最新。"),
    signedIn: tr("이메일 인증 및 로그인 완료","Email verified. Signed in.","認証とログインが完了しました。","验证及登录成功","驗證及登入成功"),
    mailBusy: tr("이메일 인증 확인 중…","Verifying email…","メール認証の確認中…","正在验证邮箱…","正在驗證信箱…"),
    photoSent: tr("전송 대기 중. iPhone에서 사진을 받으세요.","Waiting for iPhone","iPhone の受信待ち","等待 iPhone 接收","等待 iPhone 接收"),
    photoSaved:tr("사진 수신 완료","Received","写真受信完了","已接收照片","已接收照片"),
    mobileSaved: tr("Vesper 전송 완료","Vesper transfer complete","Vesper 転送完了","已传输至 Vesper","已傳輸至 Vesper"),
    uploaded: tr("클라우드 저장 완료","Saved to the cloud.","保存しました。","已上传。","已上傳。"),
    downloaded: tr("이 PC에 적용 완료","Updated this PC.","このPCに反映しました。","已同步到此电脑。","已同步至此電腦。"),
  };
  const errors: Record<string,string> = {
    login: tr("이메일과 비밀번호를 확인하세요.","Check your email and password.","メールとパスワードを確認してください。","请检查邮箱和密码。","請檢查信箱和密碼。"),
    signup: tr("가입 실패. 이메일과 비밀번호를 확인하세요.","Check the address and password.","登録情報を確認してください。","请检查注册信息。","請檢查註冊資訊。"),
    rate: tr("잠시 후 다시 시도하세요.","Try again later.","時間をおいて再試行してください。","请稍后再试。","請稍後再試。"),
    mailRestricted: tr("현재 이 주소로 인증 메일을 보낼 수 없습니다. 운영자에게 문의하세요.","Delivery to this address is restricted. Contact support.","このアドレスへの送信は制限されています。管理者にご連絡ください。","此地址的邮件发送受限，请联系管理员。","此地址的郵件傳送受限，請聯絡管理員。"),
    mailRate: tr("인증 메일 발송 한도에 도달했습니다. 잠시 후 다시 시도하세요.","Email limit reached. Try again later.","送信上限に達しました。時間をおいて再試行してください。","已达邮件发送上限，请稍后重试。","已達郵件傳送上限，請稍後重試。"),
    mail: tr("인증 메일 발송 실패. 잠시 후 다시 시도하세요.","Email delivery is restricted.","認証メールを送れません。","无法发送验证邮件。","無法傳送驗證郵件。"),
    confirm: tr("이메일 인증이 필요합니다.","Verify your email first.","メール認証が必要です。","请先验证邮箱。","請先驗證信箱。"),
    email: tr("이메일 주소를 확인하세요.","Check your email address.","メールアドレスを確認してください。","请检查邮箱地址。","請檢查信箱。"),
    mailReturn: tr("자동 로그인에 실패했습니다. 인증을 마쳤다면 직접 로그인하세요.",
      "Automatic sign-in failed. Sign in manually if you verified your email.",
      "自動ログインに失敗しました。認証済みの場合は手動でログインしてください。",
      "自动登录失败。验证后请手动登录。","自動登入失敗。驗證後請手動登入。"),
    key: tr("복구 키를 확인하세요.","Check the recovery key.","復旧キーを確認してください。","请检查恢复密钥。","請檢查復原金鑰。"),
    expired: tr("다시 로그인하세요.","Sign in again.","再ログインしてください。","请重新登录。","請重新登入。"),
    active: tr("학습 타이머, 시험, 기기 간 전송 종료 후 다시 시도하세요.","Finish timers, exams and transfers first.","タイマー、試験、転送の終了後にお試しください。","请先结束计时、考试和传输。","請先結束計時、考試和傳輸。"),
    network: tr("연결이 끊겼습니다. 동기화 상태를 확인하세요.","Connection interrupted. Check for changes again.","接続が切れました。再度ご確認ください。","连接中断。请重新检查。","連線中斷。請重新檢查。"),
    offlineLogout: tr("이 PC에서 로그아웃 완료","Signed out locally only.","このPCのみログアウトしました。","仅本机退出。","僅本機登出。"),
    conflict: tr("기록 병합 실패. 원본은 변경되지 않았습니다.","Sync stopped to keep both copies safe.","両方の記録を残して同期を中止しました。","合并失败，已保留两份记录。","合併失敗，已保留兩份紀錄。"),
    overlap: tr("두 기기의 수업 시간이 겹칩니다. 시간표를 확인하세요.","Resolve overlapping classes before syncing.","重なる授業を確認してください。","请检查时间冲突的课程。","請檢查時間衝突的課程。"),
    photoPending:tr("기기 저장 완료. 다음 연결 시 서버 삭제를 재시도합니다.","Saved. Server deletion will retry.","保存済み。サーバー削除は再試行します。","已保存，稍后重试服务器删除。","已儲存，稍後重試伺服器刪除。"),
    photoData:tr("받을 사진을 확인하세요.","The photo could not be verified.","写真を確認してください。","请检查照片。","請檢查照片。"),
    photoPair:tr("먼저 Vesper 동기화를 실행하세요.","Sync Vesper first.","先に Vesper と同期してください。","请先同步 Vesper。","請先同步 Vesper。"),
    photoSchema:tr("사진 전송 서버가 준비되지 않았습니다.","Photo transfer is unavailable.","写真転送を利用できません。","照片传输不可用。","照片傳輸無法使用。"),
    readerUnavailable:tr("Interpreter 기록을 확인하지 못했습니다. Interpreter를 열고 다시 동기화하세요.","Open Interpreter and retry sync to check your study records.","Interpreter を開いてから同期を再試行してください。","请先打开 Interpreter 再重试同步。","請先開啟 Interpreter 再重試同步。"),
    photoCodec:tr("사진 변환 실패","Photo conversion failed","写真の変換に失敗","照片转换失败","照片轉換失敗"),
    photoSize:tr("사진 또는 임시 보관함 용량 초과","Photo or queue too large","サイズ超過","超出容量","容量超限"),
    photoLimit: tr("해당 날짜의 사진이 4장을 초과합니다. 빈자리를 확보한 뒤 다시 받으세요.","Combined photos exceed four for one day.","1日の写真が4枚を超えます。","合并后单日照片超过4张。","合併後單日照片超過4張。"),
    vaultMerge: tr("두 기기에서 비밀 일기의 잠금 방식을 앱 비밀번호로 바꾼 뒤 다시 동기화하세요.","Switch both private journals to app passwords before syncing.","両方の秘密日記をアプリパスワードに移行してください。","请先在两台设备上切换到应用密码。","請先在兩台裝置上切換到應用程式密碼。"),
    stale: tr("기록이 변경됐습니다. 변경 내용을 확인하세요.","Records changed. Check again.","記録が変更されました。再確認してください。","记录已更改，请重新检查。","紀錄已變更，請重新檢查。"),
    account: tr("로그인 정보가 바뀌었습니다. 다시 로그인하세요.","Sign in again to verify the account.","もう一度ログインしてください。","请重新登录。","請重新登入。"),
    profileConflict: tr("계정과 로컬 기록의 소유자가 달라 동기화를 중단했습니다.","Account ownership could not be verified.","所有者の確認に失敗しました。","账号与本地记录不匹配。","帳號和本機紀錄不符。"),
    inventoryConflict: tr("두 PC의 사용량이 보유 수량을 초과합니다. 양쪽 기록을 유지했습니다.","Combined spending exceeds the balance. Both copies are intact.","合計使用数が所持数を超えています。両方の記録を保管しました。","合计使用量超出库存，已保留两端记录。","合計使用量超出庫存，已保留兩端紀錄。"),
    mobileWorkspace: tr("연결한 iPhone의 기록을 확인하세요.","Check the linked iPhone workspace.","連携済みの iPhone を確認してください。","请检查已连接的 iPhone。","請檢查連結的 iPhone。"),
    verifyAccount: tr("계정 이메일과 비밀번호를 확인하세요.","Check the email and password.","メールとパスワードを確認してください。","请核对邮箱和密码。","請核對信箱和密碼。"),
    sameAccount: tr("현재 로그인한 계정과 같습니다.","Choose a different account.","別のアカウントを選択してください。","请选择另一个账号。","請選擇另一個帳號。"),
    noSource: tr("가져올 계정에 동기화한 기록이 없습니다.","The source account has no synced records.","取込元に同期済みの記録がありません。","来源账号暂无同步记录。","來源帳號尚無同步紀錄。"),
    syncFirst: tr("먼저 현재 계정을 동기화하세요.","Sync the current account first.","先に現在のアカウントを同期してください。","请先同步当前账号。","請先同步目前帳號。"),
    sourceUpgrade: tr("기존 PC에서 가져올 계정으로 다시 로그인한 뒤 동기화하세요.","Sign in and sync the source account on its original PC.","元のPCで取込元に再ログインし、同期してください。","请在原电脑上重新登录来源账号并同步。","請在原電腦上重新登入來源帳號並同步。"),
    alreadyImported: tr("새로 합칠 기록이 없습니다.","No new records to import.","新しい記録はありません。","没有可合并的新记录。","沒有可合併的新紀錄。"),
    restart: tr("Calix를 닫고 다시 실행하세요.","Close and reopen Calix.","Calix を開き直してください。","请重新打开 Calix。","請重新開啟 Calix。"),
    owner: tr("학교 계정이 일치하지 않습니다.","School accounts do not match.","学校のアカウントが一致しません。","学校账号不匹配。","學校帳號不符。"),
    quota: tr("클라우드 저장 공간 부족","Cloud storage is full.","クラウドの容量が不足しています。","云空间不足。","雲端空間不足。"),
    size: tr("1회 저장 용량 초과","Snapshot too large.","保存サイズを超えています。","记录过大。","紀錄過大。"),
    health: tr("건강 기록 포함. 개인정보 설정에서 민감정보 동의 여부를 확인하세요.","This revision contains health records. Check your privacy settings.","健康記録が含まれます。プライバシー設定で同意内容を確認してください。","此版本包含健康记录。请检查隐私设置。","此版本包含健康紀錄。請檢查隱私設定。"),
    vault: tr("비밀 일기를 복원하려면 이 PC에 앱 비밀번호를 설정하세요.","Set an app password on this PC to restore private journals.","非公開の日記を復元するにはアプリのパスワードを設定してください。","请先在此电脑设置应用密码以恢复私密日记。","請先在此電腦設定應用程式密碼以還原私人日記。"),
    scopes: tr("시간표와 학점 메뉴의 잠금을 풀고 다시 시도하세요.","Unlock Timetable and Grades first.","時間割と成績のロックを解除してください。","请先解锁课表和成绩。","請先解鎖課表和成績。"),
    consent: tr("개인정보 설정에서 클라우드 이용 여부를 선택하세요.","Check cloud access in privacy settings.","プライバシー設定でクラウドの利用を選んでください。","请在隐私设置中选择是否使用云同步。","請在隱私設定中選擇是否使用雲端同步。"),
    invalid: tr("기록 형식을 확인할 수 없어 동기화를 중단했습니다.","Record validation failed.","記録を検証できません。","验证记录失败。","驗證紀錄失敗。"),
    mobileKey: tr("이전 PC의 iPhone 연결 키를 입력하세요.","Enter the previous PC’s iPhone key.","以前のキーを入力","输入原连接密钥","輸入原連線密鑰"),
    schema: tr("클라우드 설정과 앱 버전을 확인하세요.","Check cloud settings and app version.","設定とバージョンを確認してください。","请检查设置和版本。","請檢查設定和版本。"),
    display: tr("기록 복원 완료. 화면 설정 적용 실패","Records restored. Display settings could not be applied.","記録を復元しましたが、表示設定を適用できませんでした。","记录已恢复，无法应用显示设置。","紀錄已復原，無法套用顯示設定。"),
    local: tr("작업을 마치지 못했습니다. 앱 잠금과 저장 공간을 확인하세요.","Check the app lock and free space.","ロックと空き容量を確認してください。","请检查应用锁和存储空间。","請檢查應用程式鎖和儲存空間。"),
  };
  useEffect(()=>{
    const changed = () => { setView({state:"busy"});setTool(null);setLockJob(null); };
    window.addEventListener("calix:cloud-privacy",changed);
    return ()=>window.removeEventListener("calix:cloud-privacy",changed);
  },[]);
  function showMail(next: View) {
    if (next.pendingEmail) setAddress(next.pendingEmail);
    setSentUntil(Date.now() + (next.resendAfter ?? 0));
    setMailWaiting(next.state === "verify");
    setForm("email");
    setView(next);
  }

  useEffect(() => {
    const update = (result: View | null) => {
      setMailBusy(!result);
      if (result?.state === "signedIn" && result.email) {
        setForm(null);
        setMailWaiting(false);
        setAddress("");
        setView(result);
      } else if (result?.error) {
        setView({...result, error: result.error === "network" ? "mailReturn" : result.error});
      }
    };
    mailListeners.add(update);
    return () => { mailListeners.delete(update); };
  }, []);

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
        if (back && !opened && next.state==="disabled") {setOpened(true);setPrivacy(true);setView(next);}
        else if (["upload","download","merge","unlock","importPreview"].includes(next.state)) resetToReady(next);
        else if ((back || compact) && !form && next.state==="ready" && !next.email) {setOpened(true);setForm("login");setView(next);}
        else if (next.state === "verify") showMail(next);
        else setView(next);
      } catch {
        if (live) setView({state:"ready", error:"local"});
      }
    })();
    return () => {live=false;};
  }, [view.state]);

  function resetToReady(next: View) {
    setView({state:"ready",email:next.email,switchProfile:next.switchProfile,upgradeAvailable:next.upgradeAvailable});
  }

  async function restart() {
    setPhase("restart");
    try {
      if (isTauri()) {await stopEngine(false);await invoke("restart_app");}
      else window.location.reload();
    } catch { setView({state:"restart",email:view.email,error:"restart"}); }
  }

  async function send(method: string, params: CloudParams = {}, localPassword?: string) {
    if (busy || activeOperation) return;
    setPending(true);
    setConfirm("");
    // Only retain the requested action. The device password is never part of a sync payload.
    const hold = (result: View) => {
      if (result.state !== "localAuth") return false;
      const resume = ["photos","mobile","measure","switchProfile","prepareImport","prepareConnect"].includes(method);
      const prepare = method==="importAccount" || view.review ? "prepareImport" : method==="connectAccount" ? "prepareConnect" : "check";
      setTool(null);
      setLockJob(resume ? {method, params} : {method:prepare, params:{}});
      setView(result);
      return true;
    };
    const run = async () => {
      if (localPassword !== undefined ||
          (data.security?.configured && ["check","measure","mobile","photos","prepareImport","prepareConnect","switchProfile"].includes(method))) {
        setPhase("busy");
        const authorization = await rpc<View>("cloud.authorize", localPassword === undefined ? {} : {
          password:localPassword, protectedSections:view.protectedSections,
        });
        if (hold(authorization)) return;
        if (authorization.state !== "authorized") {
          setLockJob(null);
          setView(authorization);
          return;
        }
      }
      if (method==="prepareImport" || method==="prepareConnect") {
        setLockJob(null);
        resetToReady(view);
        setTool(method==="prepareImport"?"import":"connect");
        return;
      }
      if (method==="switchProfile" || (compact && (method==="check" || method==="importAccount"))) {
        await draft.current?.();
        await leave.current?.();
      }
      const include = ["check","unlock","apply","measure","importAccount","connectAccount"].includes(method);
      let step = method;
      let payload = params;
      let retried = false;
      // One plan can take check → merge on the server → local apply.
      // Allow one replan if a second device committed in the meantime.
      for (let pass=0;pass<8;pass++) {
        setPhase(step==="apply" ? proposal.state : retried ? "recheck" : "busy");
        const capture = include && step!=="connectAccount";
        const audio = (capture || step==="mobile") ? await rpc<string>("practice.audioKey",{context:data.plannerContext}).catch(async () => {
          // Never continue an old click after a profile change, even on the same PC.
          await refresh();
          notify(errors.stale, true);
          throw Error("stale");
        }) : "";
        const args = step==="photos" ? {...payload,confirm:true}
          : step==="mobile" ? {...payload,confirm:true,positions:withPosition,decks:withAnki,display:readDisplay(audio)}
          : capture ? {...payload, display:readDisplay(audio), recordsOnly:true, reconcile:true} : payload;
        const incoming = step==="apply" && proposal.state==="download";
        const next = await settled(incoming
          ? await mutate("cloud.apply",{...args,display:readDisplay(audio)},{inlineError:true}) as View
          : await rpc<View>("cloud."+step,args));
        if (hold(next)) return;
        if (next.state==="restart") {setLockJob(null);setView(next);await restart();return;}
        if (next.state==="connected" || next.state==="keyBound") {
          setTool(null);step="check";payload={};continue;
        }
        if (next.retry && !retried && !incoming && next.error==="stale") {
          retried=true;
          step="check";
          payload={};
          continue;
        }
        if (next.state==="downloaded") {
          if (next.display) {
            try { restoreDisplay(next.display,audio); }
            catch { next.error="display"; }
          }
          quick?.onRestored();
        }
        if (next.token && !next.recoveryKey && !next.error &&
            ["upload","download","merge"].includes(next.state)) {
          proposal=next;
          payload={token:next.token};
          step="apply";
          continue;
        }
        if (next.state==="mobileSaved") {
          if (next.mobileStyle) {
            try {
              for (const slot of ["title","frame","nameplate","orchard","profile"] as const) {
                const key="calix-focus-"+slot, pick=next.mobileStyle[slot];
                if (!pick) continue;
                const now=localStorage.getItem(key) ?? "";
                if (now!==pick.before && now!==pick.after) { next.mobileConflicts=(next.mobileConflicts??0)+1; continue; }
                localStorage.setItem(key,pick.after);
              }
              window.dispatchEvent(new Event("calix:mobile-wardrobe"));
            } catch { next.error="display"; }
          }
          await refresh().catch(()=>{});
        }
        if(next.state==="photoSaved"||next.state==="photoSent") await refresh().catch(()=>{});
        setLockJob(null);
        if (next.state==="connectNeeded") setTool("connect");
        else if (!next.email || next.error!=="verifyAccount") setTool(null);
        setView(next);
        if (next.state === "verify" || next.error === "confirm") {
          showMail(next);
        } else if (!next.error) {
          setForm(compact && !next.email && next.state!=="disabled" ? "login" : null);
          setAddress("");
        }
        return;
      }
      throw Error("stale");
    };
    let proposal = view;
    try {
      activeOperation = run();
      await activeOperation;
    } catch (err) {
      setLockJob(null);
      setView({email:view.email,state:"ready",switchProfile:view.switchProfile,upgradeAvailable:view.upgradeAvailable,error:err instanceof Error?err.message:"local"});
    } finally {
      activeOperation=undefined;
      setPending(false);
    }
  }
  function leaveMail(target: "login"|"signup"|null) {
    if (busy) return;
    void rpc("cloud.cancelEmail").catch(() => {});
    setMailWaiting(false);
    setSentUntil(0);
    setView({state:"ready"});
    setForm(target);
    if (target !== "login") setAddress("");
  }
  function reset() {
    setMailWaiting(false);
    setSentUntil(0);
    setLockJob(null);
    setForm(null);
    setAddress("");
    setConfirm("");
    if (view.review || preview || legacy) void rpc("cloud.cancelPreview").catch(()=>{});
    setTool(null);
    resetToReady(view);
  }
  return <section className="glass settings-panel cloud-panel" aria-label="Calix Account" aria-busy={busy}>
    <div className="cloud-head">
      <span className="cloud-icon"><CloudEmblem size={compact ? 33 : 28}/></span>
      <div><h3>{compact ? logged ? "Calix Account" : signup ? create : form==="login" ? login : "CalixCloud" : "Calix Account"}</h3>
        <span>{view.email || tr("클라우드 동기화","Cloud sync","クラウド同期","云同步","雲端同步")}</span>
      </div>
      <div className="cloud-actions">
        {view.state === "disabled" ? <button className="primary" onClick={()=>setPrivacy(true)}>{tr("클라우드 설정","Cloud settings","クラウド設定","云端设置","雲端設定")}</button> : !logged && !form && !challenge && <>
          <button disabled={busy} onClick={() => setForm("signup")}>{create}</button>
          <button className="primary" disabled={busy} onClick={() => setForm("login")}>{login}</button>
        </>}
        {logged && !tool && !challenge && !view.review && view.state!=="restart" && view.state!=="disabled" && <>
          <button disabled={busy} onClick={() => void send("logout")}>{tr("로그아웃","Sign out","ログアウト","退出","登出")}</button>
          {available && <button className="primary" disabled={busy} onClick={() => void send("check")}><RefreshCw size={15}/>{check}</button>}
        </>}
      </div>
    </div>
    {!compact && !switching && !tool && !view.review && form!=="email" && <p className="cloud-scope"><ShieldCheck size={16}/>
      {tr("학업과 연구 기록, 일기, 과수원, 소꿉집, 화면 설정을 동기화합니다. 건강 기록은 별도 동의가 필요합니다. 사진, 음원, 문서 원본은 제외합니다.",
        "Sync study and research records, journals, orchard, rooms and preferences. Health data requires consent. Photos, audio and source files stay on this device.",
        "学習・研究記録、日記、果樹園、部屋、画面設定を同期します。健康記録は別途同意が必要です。写真、音声、文書ファイルは対象外です。",
        "同步学业和研究记录、日记、果园、小屋和显示设置。健康记录需要另行授权。照片、音频和原始文件不参与同步。",
        "同步學業與研究紀錄、日記、果園、小屋和顯示設定。健康紀錄需另行授權。照片、音訊和原始檔案不參與同步。")}
    </p>}
    {!compact && view.state!=="disabled" && !switching && !tool && !view.review && form!=="email" && <div className="cloud-actions">
      <button className="cloud-change" disabled={busy} onClick={()=>setPrivacy(true)}>{tr("개인정보 설정","Privacy settings","プライバシー設定","隐私设置","隱私設定")}</button>
      {available && !back && <button className="cloud-change" disabled={busy} onClick={()=>void send("measure")}>{measure}</button>}
    </div>}
    {logged && view.state!=="disabled" && !challenge && !preview && !legacy && (!back || switching) &&
      <AccountActions email={view.email!} tool={tool} busy={busy} review={view.review} switching={switching}
        restarting={view.state==="restart"} upgrade={!!view.upgradeAvailable} close={reset} restart={()=>void restart()}
        act={(method,params)=>void send(method,params)} apply={()=>void send("apply",{token:view.token!,confirmImport:true})}/>}
    {!compact && logged && !back && available && <div className="cloud-box">
      <strong>Calix Vesper</strong>
      <label><input type="checkbox" checked={withAnki} disabled={busy} onChange={e=>setWithAnki(e.currentTarget.checked)}/> {tr("Anki 덱 이름과 복습 수 포함","Include Anki deck names and review counts","Anki のデッキ名と復習件数を含める","包含 Anki 牌组名称和复习数量","包含 Anki 牌組名稱和複習數量")}</label>
      <label><input type="checkbox" checked={withPosition} disabled={busy} onChange={e=>setWithPosition(e.currentTarget.checked)}/> {tr("PDF 읽기 위치 포함 (문서 식별자와 진도)","Include PDF progress and document IDs","PDF の識別子と読書位置を含める","包含 PDF 标识和阅读进度","包含 PDF 識別碼和閱讀進度")}</label>
      <span>{tr("일정, 학점, 일반 일기, 학기 기록, 연구 노트와 학습 자료를 iPhone과 교환합니다. 사진은 아래에서 따로 전송하며 음원, 원본 파일, 비밀 일기는 제외합니다.",
        "Exchange academic records, journals and research notes with iPhone. No media, files or private journals.",
        "学習記録・成績・日記・研究ノートを同期。画像・添付・秘密日記を除外。","同步学习、成绩、日记与研究笔记，不含附件与私密日记。","同步學習、成績、日記與研究筆記，不含附件與私密日記。")}</span>
      {view.error==="mobileKey" && <input type="password" autoComplete="off" maxLength={43} value={confirm} aria-label="iPhone" onChange={e=>setConfirm(e.target.value)}/>}
      {view.mobileKey && view.mobileQR && <div style={{display:"flex",flexWrap:"wrap",gap:18,alignItems:"center"}}>
        <svg width="184" height="184" role="img" aria-label="Vesper QR" viewBox={`-4 -4 ${view.mobileQR.length+8} ${view.mobileQR.length+8}`} shapeRendering="crispEdges">
          <rect x="-4" y="-4" width="100%" height="100%" fill="white"/>
          <path fill="black" d={view.mobileQR.map((row,y)=>Array.from(row,(bit,x)=>bit==="1"?`M${x} ${y}h1v1h-1z`:"").join("")).join("")}/>
        </svg>
        <div style={{flex:"1 1 220px"}}><strong>{size(view.mobileBytes||0)}</strong>
          <p>{tr("iPhone에서 CalixCloud를 열고 연결 키를 스캔하세요.","Scan in CalixCloud on iPhone.","iPhone で読み取る","请在 iPhone 扫描","請在 iPhone 掃描")}</p>
          <details><summary>{tr("연결 키","Connection key","キー","连接密钥","連線密鑰")}</summary>
          <input readOnly className="cloud-key" value={view.mobileKey} onFocus={e=>e.target.select()}/></details>
          {!!view.mobileConflicts && <p role="alert">{tr("충돌","Conflicts","競合","冲突","衝突")} {view.mobileConflicts}</p>}
          <button className="cloud-change" onClick={reset}>{tr("닫기","Close","閉じる","关闭","關閉")}</button>
        </div></div>}
      <button className="secondary" disabled={busy || (view.error==="mobileKey" && confirm.length!==43)}
        onClick={()=>void send("mobile",view.error==="mobileKey"?{mobileKey:confirm}:{})}>{mobileTitle}</button>
    </div>}
    {!compact && logged && !back && data.plannerContext && available && <CalendarDelivery busy={busy} context={data.plannerContext} view={view} send={job=>void send("photos",job)}/>}
    {sizes && !view.review && !back && (!compact || !sizes.fits) && <div className="cloud-sizes" aria-live="polite">
      <div>{tr("원본 데이터","Original data","元データ","原始数据","原始資料")}<strong>{size(sizes.raw)}</strong></div>
      <div>{tr("압축 및 암호화","Encrypted","圧縮と暗号化","压缩加密","壓縮加密")}<strong>{size(sizes.encrypted)}</strong></div>
      <div>{tr("전송 데이터","Transfer payload","転送データ","传输数据","傳輸資料")}<strong>{size(sizes.body)}</strong></div>
    </div>}
    {privacy && <CloudConsent onDone={()=>{reset();setPrivacy(false);setView({state:"busy"});}}/>}
    {!logged && form==="email" && <CloudEmailVerification email={address} busy={busy} sentUntil={sentUntil}
      waiting={mailWaiting} onEmail={setAddress}
      onChangeAddress={()=>leaveMail("signup")}
      onResend={email=>void send("resendEmail",{email})}
      onLogin={()=>leaveMail("login")} onCancel={()=>leaveMail(null)}/>}
    {!logged && (form==="login" || form==="signup") && <form key={form} className="cloud-box" onSubmit={e=>{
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
        <label>{compact && !signup ? tr("아이디 (이메일)","Email address","メールアドレス","邮箱地址","信箱地址") : tr("이메일","Email","メール","邮箱","信箱")}<input name="email" ref={emailField} required type="email" autoCapitalize="none" spellCheck={false} maxLength={254} autoComplete={signup?"email":"username"} disabled={busy}
          value={address} onChange={e=>setAddress(e.currentTarget.value)}/></label>
        <label>{tr("비밀번호","Password","パスワード","密码","密碼")}
          <input name="password" required type="password" minLength={signup?6:1} maxLength={512} disabled={busy}
            placeholder={signup?tr("6자 이상, 72바이트 이내","6+ characters, up to 72 bytes","6文字以上、72バイトまで","至少6位，最多72字节","至少6位，最多72位元組"):""}
            autoComplete={signup?"new-password":"current-password"}/></label>
      </div>
      {signup && <span>{tr("15자 이상 권장. 다른 계정과 같은 비밀번호는 피하세요.","Use a unique password of 15 or more characters.","使い回さない15文字以上のパスワードを推奨します。","建议使用至少15位的独立密码。","建議使用至少15位的獨立密碼。")}</span>}
      <div className="cloud-lock-actions">
        <button className="cloud-change" type="button" disabled={busy}
          onClick={()=>{setView({state:"ready"});setForm("email");}}>
          {tr("인증 메일 재전송","Resend email","認証メールを再送","重新发送验证邮件","重新寄送認證信")}
        </button>
        <div className="cloud-actions"><button type="button" className={compact?"cloud-change":""} disabled={busy} onClick={()=>{
            if (!compact) return reset();
            setView({state:"ready"});setForm(signup?"login":"signup");
          }}>{compact ? signup ? login : create : cancel}</button>
          <button className="primary" disabled={busy} type="submit">{signup?create:login}</button></div>
      </div>
    </form>}
    {challenge && lockJob && <CloudAppLock challenge={view} pending={busy} cancel={cancel}
      action={lockJob.method === "measure" ? measure : lockJob.method === "mobile" ? mobileTitle :
        lockJob.method === "photos" ? tr("사진 전송","Transfer photos","写真転送","传输照片","傳輸照片") : check}
      onCancel={reset}
      onVerify={secret=>void send(lockJob.method,lockJob.params,secret)} />}
    {legacy && <form className="cloud-box" onSubmit={e=>{
      e.preventDefault();void send("unlock",{key:confirm});
    }}>
      <strong>{tr("이전 버전의 동기화 기록","Earlier sync data","旧バージョンの同期記録","旧版同步记录","舊版同步紀錄")}</strong>
      <span>{tr("기존 PC에서 최신 버전으로 다시 로그인하고 한 번 동기화하세요.","Sign in again and sync once on the original PC with the new version.","元のPCで最新版に再ログインし、一度同期してください。","请在原电脑上用新版重新登录并同步一次。","請在原電腦上用新版重新登入並同步一次。")}</span>
      <details className="cloud-backup-link" open={view.error==="key"?true:undefined}>
      <summary>{tr("보관 중인 복구 키 사용","Use a saved recovery key","保存した復旧キーを使用","使用已保存的恢复密钥","使用已儲存的復原金鑰")}</summary>
      <label>{tr("처음 저장한 PC에서 받은 복구 키","Recovery key from the first PC","最初のPCの復旧キー","首台电脑的恢复密钥","首台電腦的復原金鑰")}
        <input type="password" disabled={busy} autoComplete="off" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
      <div className="cloud-actions"><button type="button" disabled={busy} onClick={reset}>{cancel}</button>
        <button className="primary" disabled={busy||confirm.trim().length!==43}><KeyRound size={16}/>{check}</button></div>
      </details>
      <div className="cloud-actions"><button type="button" disabled={busy} onClick={reset}>{tr("닫기","Close","閉じる","关闭","關閉")}</button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>void send("check")}>{check}</button></div>
    </form>}
    {preview && <div className="cloud-box">
      <strong>{tr("첫 동기화","First sync","初回の同期","首次同步","首次同步")}</strong>
      {view.recoveryKey && <>
        <label>{keyLabel}<input className="cloud-key" readOnly onFocus={e=>e.target.select()} value={view.recoveryKey}/></label>
        <label>{tr("다른 PC에서 복원할 때 필요합니다. 창을 닫으면 다시 확인할 수 없습니다. 복구 키를 따로 보관한 후 마지막 6자를 입력하세요.",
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
      {mailBusy ? notes.mailBusy : busy ? (notes[phase] || notes.busy) : view.error ? <span className="danger">{errors[view.error]||errors.local}</span> : view.review ? null : notes[view.imported ? "imported" : view.merged ? "merged" : view.state]}
      {!busy && !view.error && !preview && !view.review && view.savedAt && <small>{tr("서버 저장 시각","Cloud save","クラウド保存","云端保存","雲端儲存")} {new Date(view.savedAt).toLocaleString(language)}</small>}
      {view.backup && <details className="cloud-backup-path"><summary>{tr("백업 위치","Backup location","バックアップ先","备份位置","備份位置")}</summary><small>{view.backup}</small></details>}
    </div>
    {quick && logged && available && <button type="button" className="cloud-change cloud-more" disabled={busy} onClick={quick.devices}>
      {tr("기기 연동 설정","Device settings","端末連携の設定","设备同步设置","裝置同步設定")}<ArrowUpRight size={14}/></button>}
    {back && !switching && <button type="button" className="cloud-change" disabled={busy} onClick={back}>
      {tr("프로필 설정으로","Set up profile","プロフィール設定へ","设置个人资料","設定個人資料")}</button>}
  </section>;
}
