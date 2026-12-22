import { ArrowRight, CloudDownload, Files, ShieldCheck, UserRoundCheck } from "lucide-react";
import { useLanguage } from "./i18n";

export type AccountTool = "connect" | "import";
export type AccountPreview = {
  email: string;
  revision: number;
  before: Counts;
  incoming: Counts;
  after: Counts;
};
type Counts = Record<"events"|"sessions"|"journals"|"research"|"items"|"patterns"|"tickets"|"boxes",number>;
type Props = {
  email: string;
  tool: AccountTool | null;
  review?: AccountPreview;
  switching: boolean;
  restarting: boolean;
  upgrade: boolean;
  busy: boolean;
  close: () => void;
  act: (action: string, data?: Record<string,string|boolean>) => void;
  apply: () => void;
  restart: () => void;
};

export function AccountActions({email, tool, review, switching, restarting, upgrade, busy,
                                close, act, apply, restart}: Props) {
  const language = useLanguage();
  const t = (ko:string,en:string,ja:string,cn:string,tw:string) =>
    ({ko,en,ja,"zh-Hans":cn,"zh-Hant":tw})[language];
  const cancel = t("취소","Cancel","キャンセル","取消","取消");
  const merge = t("다른 계정의 기록 합치기","Import from another account","ほかのアカウントの記録を統合","合并其他账号记录","合併其他帳號紀錄");
  const connect = t("다른 PC에서 이어 쓰기","Use on other PCs","ほかのPCと連携","连接其他电脑","連接其他電腦");
  if (restarting || switching) {
    return <div className="cloud-box account-switch">
      <strong><UserRoundCheck size={18}/>{t("계정 전환","Switch account","アカウント切替","切换账号","切換帳號")}</strong>
      <span>{restarting ?
        t("다시 시작하면 선택한 계정이 열립니다.","Restart to open the selected account.","再起動すると選択したアカウントが開きます。","重启后将打开所选账号。","重新啟動後將開啟所選帳號。") :
        t("이 PC의 기존 기록은 이전 계정에 따로 보관합니다. 전환하면 Calix가 다시 시작됩니다.",
          "Records stay with the previous account on this PC. Calix will restart.",
          "このPCの記録は元のアカウントに保管されます。Calix を再起動します。",
          "原记录保留在这台电脑的原账号下。切换后将重启 Calix。","原紀錄保存在此電腦原帳號下。切換後將重新啟動 Calix。")}</span>
      <div className="cloud-actions">
        <button type="button" className="primary" disabled={busy}
          onClick={()=>restarting ? restart() : act("switchProfile",{confirm:true})}>
          {restarting ? t("다시 시작","Restart","再起動","重启","重新啟動") :
            t("전환하고 다시 시작","Switch and restart","切り替えて再起動","切换并重启","切換並重新啟動")}<ArrowRight size={16}/>
        </button>
      </div>
    </div>;
  }
  if (review) {
    const rows: [keyof Counts,string][] = [
      ["events", t("일정","Events","予定","日程","行程")],
      ["sessions", t("집중 기록","Study sessions","集中記録","专注记录","專注紀錄")],
      ["journals", t("일기","Journals","日記","日记","日記")],
      ["research", t("연구 기록","Research entries","研究記録","研究记录","研究紀錄")],
      ["items",t("보유 아이템 종류","Unique items","アイテムの種類","物品种类","物品種類")],
      ["patterns",t("합성 도안","Patterns","合成図案","合成图纸","合成圖紙")],
      ["tickets",t("이름 변경권","Rename tickets","名前変更券","改名券","改名券")],
      ["boxes",t("달빛 상자","Moonlight boxes","月光の箱","月光宝箱","月光寶箱")],
    ];
    return <section className="cloud-box account-merge">
      <strong><Files size={18}/>{t("병합 미리보기","Preview merge","統合プレビュー","合并预览","合併預覽")}</strong>
      <div className="account-route">
        <bdi>{review.email}</bdi><ArrowRight size={17} aria-hidden="true"/><bdi>{email}</bdi>
      </div>
      <table>
        <thead><tr>
          <th scope="col">{t("항목","Records","項目","项目","項目")}</th>
          <th scope="col">{t("현재","Current","現在","当前","目前")}</th>
          <th scope="col">{t("가져올 계정","Source","取込元","来源","來源")}</th>
          <th scope="col">{t("병합 후","Merged","統合後","合并后","合併後")}</th>
        </tr></thead>
        <tbody>{rows.map(([field,title])=><tr key={field}><th scope="row">{title}</th>
          {(["before","incoming","after"] as const).map(col=><td key={col}>{review[col][field].toLocaleString(language)}</td>)}
        </tr>)}</tbody>
      </table>
      <span>{t("마지막 동기화 기록을 합치기 전에 이 PC에 백업합니다. 가져올 계정의 원본과 현재 화면 설정은 유지합니다.",
        "Uses the last sync of each account. A backup is saved here. The source account and current display preferences stay unchanged.",
        "各アカウントの最終同期時点の記録です。統合前にこのPCにバックアップし、取込元と現在の表示設定は変更しません。",
        "以各账号最近同步的记录为准。合并前在本机备份，保留来源账号和当前显示设置。",
        "以各帳號最近同步的紀錄為準。合併前將在本機備份，保留來源帳號和目前顯示設定。")}</span>
      <div className="cloud-actions">
        <button type="button" disabled={busy} onClick={close}>{cancel}</button>
        <button type="button" className="primary" disabled={busy} onClick={apply}>
          {t("이 계정에 합치기","Merge into this account","このアカウントに統合","合并到当前账号","合併到此帳號")}
        </button>
      </div>
    </section>;
  }
  if (tool) {
    const merging = tool==="import";
    return <form className="cloud-box account-merge" key={tool} onSubmit={event=>{
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(input=>{input.value="";});
      const password = String(values.get("password"));
      if (merging) act("importAccount",{password,sourceEmail:String(values.get("sourceEmail")).trim(),sourcePassword:String(values.get("sourcePassword"))});
      else act("connectAccount",{password});
    }}>
      <strong><ShieldCheck size={18}/>{merging ? merge : connect}</strong>
      {merging && <span>{t("두 계정을 확인한 뒤 병합할 기록을 미리 봅니다.","Verify both accounts to preview changes.",
        "両方のアカウントを確認して、変更をプレビューします。","验证两个账号后预览合并结果。","驗證兩個帳號後預覽合併結果。")}</span>}
      <label>{t("현재 계정 비밀번호","Current account password","現在のパスワード","当前账号密码","目前帳號密碼")} ({email})
        <input name="password" type="password" autoComplete="section-current current-password" required maxLength={512} disabled={busy}/></label>
      {merging && <div className="cloud-fields">
        <label>{t("가져올 계정 이메일","Source email","取込元メールアドレス","来源账号邮箱","來源帳號信箱")}
          <input name="sourceEmail" type="email" required autoComplete="section-source username" maxLength={254} disabled={busy}/></label>
        <label>{t("가져올 계정 비밀번호","Source password","取込元パスワード","来源账号密码","來源帳號密碼")}
          <input name="sourcePassword" type="password" autoComplete="section-source current-password" required maxLength={512} disabled={busy}/></label>
      </div>}
      <div className="cloud-actions">
        <button type="button" disabled={busy} onClick={close}>{cancel}</button>
        <button type="submit" className="primary" disabled={busy}>
          {merging ? t("병합 미리보기","Preview merge","統合プレビュー","合并预览","合併預覽")
                   : t("확인 후 동기화","Verify and sync","確認して同期","验证并同步","驗證並同步")}
        </button>
      </div>
    </form>;
  }
  return <div className="account-tools">
    {upgrade && <div className="account-connect">
      <span>{t("다른 PC에서도 쓰려면 이 계정의 비밀번호를 한 번 확인하세요.",
        "Confirm your password once to sync on another PC.","ほかのPCとの同期には一度パスワードの確認が必要です。",
        "请确认一次密码，以便在其他电脑上同步。","請確認一次密碼，以便在其他電腦上同步。")}</span>
      <button type="button" className="secondary" disabled={busy} onClick={()=>act("prepareConnect")}>{connect}</button>
    </div>}
    <button type="button" className="cloud-change" disabled={busy} onClick={()=>act("prepareImport")}><CloudDownload size={16}/>{merge}</button>
  </div>;
}
