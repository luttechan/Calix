import { localTimestamp } from "../dateEra";
import { tx } from "./labels";
import { useState } from "react";
import { Columns2 } from "lucide-react";
import { Btn, Pick, Row } from "./kit";
import type { Note } from "./model";

const compact = (s: string) => s.trim().replace(/\s*\n+\s*/g, " / ");
const trimPreview = (s: string) => {
  const a = compact(s);
  return a.length <= 180
    ? a
    : a.slice(0, 176).replace(/[\ud800-\udbff]$/, "") + " …";
};
export function describe(main: HTMLElement) {
  const lines: string[] = [];
  const put = (label: string, v: string) => {
    if (label && v) lines.push(label + " = " + trimPreview(v));
  };
  for (const el of main.querySelectorAll<HTMLElement>("[data-record]")) {
    if (el.dataset.record === "metrics") {
      for (const cell of el.children) {
        const label = cell.querySelector("span")?.textContent;
        const value = cell.querySelector("strong")?.textContent;
        if (label && value) put(label, value);
      }
    } else {
      const content = compact(el.dataset.summary ?? el.innerText);
      if (content) lines.push(content);
    }
  }
  for (const el of main.querySelectorAll<HTMLElement>(".seg[aria-label]")) {
    const active = el.querySelector('[aria-pressed="true"]');
    if (active) put(el.getAttribute("aria-label")!, active.textContent || "");
  }
  for (const el of main.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >("input:not([type=file]),textarea,select")) {
    if (el instanceof HTMLInputElement && el.type === "checkbox") {
      const label = el.closest("label.check")?.textContent?.trim();
      if (label) put(label, el.checked ? tx("선택") : tx("해제"));
      continue;
    }
    const label = el.getAttribute("aria-label");
    if (!label) continue;
    const value =
      el instanceof HTMLSelectElement
        ? el.selectedOptions.item(0)?.textContent || ""
        : el.value;
    if (value)
      put(
        label +
          (el.closest(".wrapped-input")?.querySelector("small")?.textContent
            ? " (" +
              el.closest(".wrapped-input")!.querySelector("small")!
                .textContent +
              ")"
            : ""),
        value,
      );
  }
  const full = lines.join("\n");
  return full.length <= 8000
    ? full
    : full.slice(0, 7900).replace(/[\ud800-\udbff]$/, "") +
        ("\n" + tx("… 나머지 설정은 복원본에서 확인하세요."));
}

function lineDiff(a: string, b: string) {
  const other = new Map<string, number>();
  for (const line of b.split("\n")) other.set(line, (other.get(line) || 0) + 1);
  return a.split("\n").filter((row) => {
    const n = other.get(row) || 0;
    if (n) other.set(row, n - 1);
    return !n;
  });
}
export function NoteBody({
  current,
  all,
  index,
}: {
  current: Note;
  all: Note[];
  index: number;
}) {
  const [open, toggle] = useState(false);
  const [selected, select] = useState("");
  const candidates = all
    .slice(index + 1)
    .filter((q) => q.tool === current.tool && q.tab === current.tab);
  const active = candidates.find((q) => q.id === selected) ?? candidates[0];
  if (!active) return <pre>{current.summary}</pre>;
  const visible = open && active;
  const previous = visible ? lineDiff(active.summary, current.summary) : [];
  const now = visible ? lineDiff(current.summary, active.summary) : [];
  return (
    <>
      <Row className="bottom">
        <Btn
          icon={<Columns2 />}
          look={open ? "tone" : "subtle"}
          onClick={() => toggle(!open)}
        >
          {open ? tx("기록 전체 보기") : tx("이전 기록과 비교")}
        </Btn>
        {visible && (
          <Pick
            label={tx("비교할 기록")}
            items={candidates.map((c) => [
              c.id,
              "#" +
                (all.length - all.indexOf(c)) +
                "  " +
                localTimestamp(c.at),
            ])}
            value={active.id}
            set={select}
          />
        )}
      </Row>
      {!visible ? (
        <pre>{current.summary}</pre>
      ) : (
        <div className="compare-notes">
          <small>{tx("요약 변경분")}</small>
          {!previous.length && !now.length ? (
            <p>{tx("두 기록의 요약이 같습니다.")}</p>
          ) : (
            <div className="grid-2">
              <div>
                <b>{tx("이전 기록")}</b>
                <pre>{previous.join("\n") || "—"}</pre>
              </div>
              <div>
                <b>{tx("선택한 기록")}</b>
                <pre>{now.join("\n") || "—"}</pre>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
