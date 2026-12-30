import { datePrinter } from "./dateEra";
import { Clock3, Cloud } from "lucide-react";
import { inlineText, t, useLanguage, type Language } from "./i18n";

export function localCloudTime(value: string | undefined, language: Language) {
  if (!value) return "";
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return "";
  return datePrinter({
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }, language === "ar" ? "ar-u-nu-latn" : language).format(instant);
}

export type SyncTimes = { syncedAt?: string; savedAt?: string };

export function CloudSyncTimes({ syncedAt, savedAt }: SyncTimes) {
  const language = useLanguage();
  const local = localCloudTime(syncedAt, language);
  const remote = localCloudTime(savedAt, language);
  const cloudLabel = inlineText(language, "클라우드 저장", "Cloud save", "クラウド保存", "云端保存", "雲端儲存");

  return <dl className="cloud-sync-times">
    <div>
      <dt><Clock3 size={14} aria-hidden="true"/>{t("마지막 동기화")}</dt>
      <dd>{local ? <time dateTime={syncedAt}>{local}</time> : t("기록 없음")}</dd>
    </div>
    {remote && <div>
      <dt><Cloud size={14} aria-hidden="true"/>{cloudLabel}</dt>
      <dd><time dateTime={savedAt}>{remote}</time></dd>
    </div>}
  </dl>;
}
