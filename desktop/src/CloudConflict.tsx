import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Cloud, Monitor, RefreshCw } from "lucide-react";
import { inlineText, useLanguage } from "./i18n";
import { CloudSyncTimes, type SyncTimes } from "./CloudSyncTimes";

type Counts = {
  seconds: number;
  sessions: number;
  classes: number;
  events: number;
  items: number;
  boxes: number;
  entries?: number;
  shifts?: number;
};
export type SyncChoice = { reason: string; pc: Counts; cloud: Counts | null };
type Direction = "download" | "upload";

type Props = SyncTimes & {
  choice?: SyncChoice;
  busy: boolean;
  cancel: () => void;
  retry: () => void;
  apply: (direction: Direction) => void;
};

export function CloudConflict({ choice, busy, syncedAt, savedAt, cancel, retry, apply }: Props) {
  const [direction, select] = useState<Direction | null>(null);
  const language = useLanguage();
  const t = (ko: string, en: string, ja: string, cn: string, tw: string) =>
    inlineText(language, ko, en, ja, cn, tw);
  const download = t("CalixCloud에서 내려받기", "Download from CalixCloud", "CalixCloudからダウンロード",
    "从 CalixCloud 下载", "從 CalixCloud 下載");
  const upload = t("CalixCloud로 업로드 하기", "Upload to CalixCloud", "CalixCloudにアップロード",
    "上传至 CalixCloud", "上傳至 CalixCloud");
  const reason: Record<string, string> = {
    financeConflict: t("같은 가계부 또는 근무 기록을 서로 다르게 수정했습니다.", "A finance or shift record has conflicting edits.",
      "同じ家計簿や勤務の記録に異なる変更があります。", "同一笔账本或工作记录存在不同修改。", "同一筆帳本或工作紀錄有不同修改。"),
    overlap: t("시간표에 겹치는 수업이 있습니다.", "Some classes overlap.", "授業時間が重複しています。", "课程时间重叠。", "課程時間重疊。"),
    inventoryConflict: t("아이템 사용량이 보유 수량을 초과합니다.", "Combined spending exceeds your balance.",
      "使用数の合計が所持数を超えています。", "使用量超过了库存。", "使用量超過庫存。"),
    settingsConflict: t("같은 설정이 서로 다르게 바뀌었습니다.", "The same setting was changed in different ways.",
      "同じ設定に異なる変更があります。", "同一设置有不同的更改。", "同一設定有不同的變更。"),
    semesterConflict: t("학기 설정이 다릅니다.", "The semester settings differ.",
      "学期の設定が異なります。", "学期设置不同。", "學期設定不同。"),
    vaultMerge: t("비밀 일기를 합칠 수 없습니다.", "Private journals cannot be merged.",
      "非公開の日記を統合できません。", "无法合并私密日记。", "無法合併私密日記。"),
    editConflict: t("같은 기록에 서로 다른 수정 사항이 있습니다.", "The same record has different edits.",
      "同じ記録に異なる変更があります。", "同一记录有不同的修改。", "同一筆紀錄有不同的修改。"),
    relinked: t("다른 기기에서 클라우드 기록을 교체했습니다.", "The cloud copy was replaced on another device.",
      "別の端末でクラウドの記録が置き換えられました。", "其他设备替换了云端记录。", "其他裝置已取代雲端紀錄。"),
  };
  const comparable = choice?.cloud != null;
  const time = (v: Counts) => [Math.floor(v.seconds / 3600), Math.floor(v.seconds / 60) % 60, v.seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  const rows: [string, (v: Counts) => string][] = [
    [t("집중 시간", "Focus time", "集中時間", "专注时长", "專注時間"), time],
    [t("수업", "Classes", "授業", "课程", "課程"), v => v.classes.toLocaleString(language)],
    [t("일정", "Events", "予定", "日程", "行程"), v => v.events.toLocaleString(language)],
    [t("보유 상자", "Boxes", "所持ボックス", "持有宝箱", "持有寶箱"), v => v.boxes.toLocaleString(language)],
  ];
  if (choice?.reason === "financeConflict") {
    rows.unshift(
      [t("거래 건수", "Transactions", "取引件数", "交易笔数", "交易筆數"), v => (v.entries ?? 0).toLocaleString(language)],
      [t("근무 건수", "Shifts", "勤務件数", "班次数", "班次數"), v => (v.shifts ?? 0).toLocaleString(language)],
    );
  }
  const message = comparable
    ? reason[choice.reason] ?? t("동기화할 기록을 선택하세요.", "Choose the copy to use.", "使用する記録を選択してください。", "请选择要使用的记录。", "請選擇要使用的紀錄。")
    : t("구버전 기록은 해당 기록이 있는 PC에서 한 번 동기화한 뒤 내려받을 수 있습니다.",
      "Sync once on a PC that still has the old records before downloading them.",
      "旧版の記録があるPCで一度同期するとダウンロードできます。",
      "请先在保留旧版记录的电脑上同步一次，再下载。", "請先在保有舊版紀錄的電腦上同步一次，再下載。");
  const heading = comparable
    ? t("CalixCloud에 있는 데이터가 서로 충돌합니다.", "CalixCloud sync conflict", "CalixCloudのデータが競合しています。",
      "CalixCloud 数据冲突。", "CalixCloud 資料衝突。")
    : t("구버전 저장본", "Earlier cloud copy", "旧バージョンの記録", "旧版存档", "舊版存檔");
  const confirm = !comparable
    ? t("CalixCloud의 구버전 저장본을 이 PC의 기록으로 교체할까요?", "Replace the earlier cloud copy with this PC’s records?",
      "旧版のクラウド記録をこのPCの記録に置き換えますか？", "用此电脑的记录替换旧版云端记录？", "用這台電腦的紀錄取代舊版雲端紀錄？")
    : direction === "download"
      ? t("충돌한 항목은 CalixCloud 기록을 우선할까요?", "Use the cloud version for conflicting items?",
        "競合した項目はクラウドの内容を優先しますか？", "有冲突的项目以云端记录为准？", "有衝突的項目以雲端紀錄為準？")
      : t("충돌한 항목은 이 PC의 기록을 우선할까요?", "Use this PC’s version for conflicting items?",
        "競合した項目はこのPCの内容を優先しますか？", "有冲突的项目以此电脑的记录为准？", "有衝突的項目以這台電腦的紀錄為準？");
  const notice = comparable
    ? t("나머지 기록은 병합합니다. 병합 전 양쪽 기록을 이 PC에 백업합니다.",
      "Other records will be merged. Both copies are backed up on this PC first.",
      "他の記録は統合します。統合前に両方の記録をこのPCにバックアップします。",
      "其他记录将合并。合并前会在此电脑上备份两份记录。", "其他紀錄將合併。合併前會在這台電腦備份雙方紀錄。")
    : t("구버전 기록은 병합할 수 없습니다. 교체 전 이 PC에 백업합니다.",
      "This earlier copy cannot be merged. A backup will be saved on this PC first.",
      "旧版の記録は統合できません。置き換え前にこのPCにバックアップします。",
      "旧版记录无法合并。替换前将自动在此电脑备份。", "舊版紀錄無法合併。取代前會自動在此電腦備份。");
  const action = (way: Direction) => {
    const down = way==="download";
    const Icon = down ? ArrowDownToLine : ArrowUpFromLine;
    return <button type="button" className="sync-route" disabled={busy} onClick={() => select(way)}>
      <Icon size={17} aria-hidden="true"/>{down ? download : upload}
    </button>;
  };
  return <section className="cloud-conflict" aria-label={heading}>
    <div className="sync-lead" role="status">
      <h4>{heading}</h4>
      <p>{message}</p>
    </div>
    {choice && choice.cloud && <table>
      <thead><tr>
        <td></td>
        <th scope="col"><span><Monitor size={14}/>{t("이 PC", "This PC", "このPC", "此电脑", "這台電腦")}</span></th>
        <th scope="col"><span><Cloud size={15}/>CalixCloud</span></th>
      </tr></thead>
      <tbody>{rows.map(([name, value]) =>
        <tr key={name}><th scope="row">{name}</th><td>{value(choice.pc)}</td><td>{value(choice.cloud!)}</td></tr>)}</tbody>
    </table>}
    <CloudSyncTimes syncedAt={syncedAt} savedAt={savedAt}/>
    {direction ? <div className="sync-replace">
      <strong role="alert">{confirm}</strong>
      <p>{notice}</p>
      <div className="cloud-actions">
        <button type="button" disabled={busy} onClick={() => select(null)}>{t("뒤로", "Back", "戻る", "返回", "返回")}</button>
        <button type="button" className="primary" disabled={busy} onClick={() => apply(direction)}>
          {direction==="download" ? t("내려받기", "Download", "ダウンロード", "下载", "下載") : t("업로드", "Upload", "アップロード", "上传", "上傳")}
        </button>
      </div>
    </div> : <div className="sync-routes">
      {comparable ? action("download") : <button type="button" className="sync-route" disabled={busy} onClick={retry}>
        <RefreshCw size={16}/>{t("다시 확인", "Check again", "再確認", "重新检查", "重新檢查")}</button>}
      {choice && action("upload")}
    </div>}
    <button type="button" className="cloud-change sync-cancel" disabled={busy} onClick={cancel}>
      {t("취소", "Cancel", "キャンセル", "取消", "取消")}
    </button>
  </section>;
}
