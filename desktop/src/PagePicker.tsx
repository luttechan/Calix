import { useLayoutEffect, useRef, useState } from "react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";
import { t } from "./i18n";
import { pageNumber } from "./quickFind";

// Only explicit page changes should move the viewport. Filtering and refreshes
// can also change the page, but must leave the active field alone.
export function usePagedList(page: number, setPage: (index: number) => void) {
  const list = useRef<HTMLDivElement>(null);
  const move = useRef(false);
  useLayoutEffect(() => {
    if (!move.current) return;
    move.current = false;
    const element = list.current;
    if (!element) return;
    element.scrollTop = 0;
    const viewport = element.closest("dialog, main")?.getBoundingClientRect();
    const top = element.getBoundingClientRect().top;
    if (viewport && (top < viewport.top || top > viewport.bottom - 90))
      element.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
    element.focus({ preventScroll: true });
  }, [page]);
  const go = (next: number) => {
    if (next - 1 === page) return;
    move.current = true;
    setPage(next - 1);
  };
  return { list, go };
}

type Props = {
  page: number; pages: number; label: string; disabled?: boolean;
  onChange: (next: number) => void;
};

export function PagePicker({ page, pages, label, disabled, onChange }: Props) {
  const [input, setInput] = useState<string>();
  const go = (next: number) => {
    setInput(undefined);
    if (!disabled && page !== next && next >= 1 && next <= pages) onChange(next);
  };
  const button = (next: number, title: string, Icon: typeof ChevronLeft) =>
    <button type="button" className="icon-button" aria-label={title} title={title}
      disabled={disabled || page === next || next < 1 || next > pages}
      onClick={() => go(next)}><Icon size={16} aria-hidden="true" /></button>;

  return <nav className="calix-pager" aria-label={label}>
    {pages > 5 && button(1, t("첫 페이지"), ChevronFirst)}
    {button(page - 1, t("이전 페이지"), ChevronLeft)}
    {pages === 1 ? <span>1 / 1</span> : <>
      <input type="text" inputMode="numeric" autoComplete="off" maxLength={Math.max(3, String(pages).length)}
        aria-label={t("페이지 번호")} title={t("페이지 번호")} disabled={disabled}
        value={input ?? String(page)} style={{ width: (Math.max(2, String(pages).length) + 2) + "ch" }}
        onChange={event => setInput(event.currentTarget.value)}
        onFocus={event => event.currentTarget.select()}
        onBlur={event => {
          if (input !== undefined && !event.relatedTarget) go(pageNumber(input, page, pages));
          else setInput(undefined);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape" && input !== undefined) {
            event.preventDefault();
            event.stopPropagation();
            setInput(undefined);
          } else if (event.key === "Enter") {
            event.preventDefault();
            go(pageNumber(event.currentTarget.value, page, pages));
            event.currentTarget.select();
          } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            go(page + (event.key === "ArrowUp" ? 1 : -1));
          }
        }} />
      <span>/ {pages}</span>
    </>}
    {button(page + 1, t("다음 페이지"), ChevronRight)}
    {pages > 5 && button(pages, t("마지막 페이지"), ChevronLast)}
  </nav>;
}
