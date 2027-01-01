import { Undo2, X } from "lucide-react";
import { t } from "./i18n";
import type { WorkStore } from "./useWorkPay";

export function WorkFeedback({ store }: { store: WorkStore }) {
  const { previous, busy, intent } = store;
  if (!previous || intent) return null;
  return (
    <div role="status" className="work-feedback">
      <span>{t(previous.label, [previous.before.length])}</span>
      <button type="button" disabled={busy} onClick={() => void store.undo()}>
        <Undo2 size={15} />
        {t("실행 취소")}
      </button>
      <button type="button" className="icon-button" onClick={store.dismiss} aria-label={t("닫기")}>
        <X size={15} />
      </button>
    </div>
  );
}
