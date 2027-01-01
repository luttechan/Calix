import { useEffect, useMemo, useState } from "react";
import { CheckSquare, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { displayMonth } from "./dateEra";
import { t } from "./i18n";
import type { WorkStore } from "./useWorkPay";
import { shiftsByTag, shiftTags, type Shift } from "./workPay";

export function useCalendarWork(work: WorkStore, month: string, active: boolean) {
  const [editing, edit] = useState(false);
  const [ids, select] = useState<Set<string>>(new Set());
  const [context, change] = useState(month);
  const enabled = editing && active && context === month;
  const monthRows = useMemo(
    () => (active ? (work.data?.shifts.filter((s) => !s.reason && s.day.startsWith(month)) ?? []) : []),
    [active, work.data, month],
  );
  const bands = useMemo(
    () => shiftsByTag(monthRows, new Map(work.data?.jobs.map((job) => [job.id, job]))),
    [monthRows, work.data?.jobs],
  );
  const selected = useMemo(() => monthRows.filter((s) => ids.has(s.id)), [monthRows, ids]);
  const checked = enabled ? ids : new Set<string>();
  const toggle = (rows: Shift[]) => {
    if (!enabled || work.busy || work.intent) return;
    const available = rows.filter((s) => s.day.startsWith(month) && !s.reason);
    select((old) => {
      const add = available.some((s) => !old.has(s.id));
      const next = new Set(old);
      for (const s of available)
        if (add) next.add(s.id);
        else next.delete(s.id);
      return next;
    });
  };
  useEffect(() => {
    edit(false);
    select((prev) => (prev.size ? new Set() : prev));
    change(month);
  }, [month, active, work.generation]);
  useEffect(() => {
    select((prev) => (prev.size ? new Set() : prev));
  }, [work.data?.rev]);
  const launch = (action: "edit" | "remove" | "reset") => {
    const rows = action === "reset" ? monthRows : selected;
    if (!rows.length || !work.data) return;
    work.open({
      kind: "batch",
      day: month + "-01",
      batch: { action, ids: rows.map((s) => s.id), rev: work.data.rev, scope: displayMonth(month) },
    });
  };
  const total = monthRows.length;
  const all = selected.length === total && !!total;
  return {
    enabled,
    checked,
    toggle,
    range: (a: string, b: string) => toggle(monthRows.filter((s) => s.day >= a && s.day <= b)),
    controls: active && (
      <div className="calendar-work-tools" role="group" aria-label={t("근무 관리")}>
        {enabled ? (
          <div className="calendar-work-summary">
            <label>
              <input
                type="checkbox"
                disabled={!total || work.busy}
                checked={all}
                ref={(el) => {
                  if (el) el.indeterminate = !!selected.length && !all;
                }}
                onChange={() => select(new Set(all ? [] : monthRows.map((s) => s.id)))}
              />
              {t("이달 전체")} ({total})
            </label>
            <strong aria-live="polite">{t("{0}건 선택", [selected.length])}</strong>
          </div>
        ) : (
          <span className="work-hint">{t("여러 날짜를 드래그해 근무 기록")}</span>
        )}
        {bands.length > 0 && (
          <div className="work-legend" role="group" aria-label={t("근무 구분")}>
            {bands.map(({ tag, rows }) =>
              enabled ? (
                <button
                  key={tag}
                  type="button"
                  data-duty={tag}
                  disabled={work.busy}
                  aria-pressed={
                    rows.every((row) => checked.has(row.id))
                      ? true
                      : rows.some((row) => checked.has(row.id))
                        ? "mixed"
                        : false
                  }
                  onClick={() => toggle(rows)}
                >
                  {t(shiftTags[tag])} {rows.length}
                </button>
              ) : (
                <span key={tag} data-duty={tag}>
                  {t(shiftTags[tag])} <bdi>{rows.length}</bdi>
                </span>
              ),
            )}
          </div>
        )}
        {enabled ? (
          <>
            <button type="button" disabled={!selected.length || work.busy} onClick={() => launch("edit")}>
              <Pencil size={15} />
              {t("일괄 수정")}
            </button>
            <button
              type="button"
              className="danger"
              disabled={!selected.length || work.busy}
              onClick={() => launch("remove")}
            >
              <Trash2 size={15} />
              {t("선택 삭제")}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={!total || work.busy}
            onClick={() => launch("reset")}
            title={t("이달 근무 초기화")}
          >
            <RotateCcw size={15} />
            {t("초기화")}
          </button>
        )}
        <button
          type="button"
          disabled={(!enabled && !total) || work.busy}
          aria-pressed={enabled}
          onClick={() => {
            edit(!enabled);
            select((prev) => (prev.size ? new Set() : prev));
          }}
        >
          <CheckSquare size={15} />
          {t(enabled ? "수정 마치기" : "수정")}
        </button>
      </div>
    ),
  };
}
