import {
  forwardRef,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { t } from "./i18n";

type Props = {
  label: string;
  fieldId?: string;
  placeholder?: string;
  value: string;
  maxLength: number;
  items: readonly string[];
  setValue: (value: string) => void;
  // Spreadsheet cells commit on selection, unlike regular text fields.
  commit?: (value: string, focus?: boolean) => void;
  cancel?: () => void;
};

const key = (s: string) => s.normalize("NFC").trim().toLocaleLowerCase();

// Keep focus on the text input, including while choosing a suggestion in a modal.
export const SuggestField = forwardRef<HTMLInputElement, Props>(
  function SuggestField(
    {
      label,
      fieldId,
      placeholder,
      value,
      maxLength,
      items,
      setValue,
      commit,
      cancel,
    },
    ref,
  ) {
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const popup = useRef<HTMLDivElement>(null);
    const atFocus = useRef(value);
    useImperativeHandle(ref, () => input.current!, []);
    const [visible, show] = useState(false);
    const [active, select] = useState(-1);
    const placePopup = useRef<(() => void) | undefined>(undefined);
    const query = visible && atFocus.current !== value ? key(value) : "";
    const matches = useMemo(() => {
      if (!visible) return [];
      return [...new Set(items)].filter(s => s.trim() && s.length <= maxLength &&
        (!query || key(s).includes(query)));
    }, [visible, items, maxLength, query]);
    const open = visible && matches.length > 0;
    const activeId =
      open && matches[active] !== undefined ? id + "-" + active : undefined;
    const dismiss = () => {
      show(false);
      select(-1);
    };
    const reveal = () => {
      atFocus.current = value;
      show(true);
      select(-1);
    };
    const pick = (choice: string) => {
      dismiss();
      atFocus.current = choice;
      if (commit) commit(choice, true);
      else {
        setValue(choice);
        input.current?.focus({ preventScroll: true });
      }
    };

    useLayoutEffect(() => {
      const list = popup.current,
        field = input.current;
      if (!open || !field || !list) return;
      let last: DOMRect | undefined;
      let lastCount = -1;
      let viewportWidth = 0, viewportHeight = 0;
      const place = () => {
        const r = field.getBoundingClientRect();
        const count = list.childElementCount;
        if (count === lastCount && last && r.left === last.left && r.top === last.top &&
            r.width === last.width && r.height === last.height &&
            viewportWidth === window.innerWidth && viewportHeight === window.innerHeight) return;
        last = r;
        lastCount = count;
        viewportWidth = window.innerWidth;
        viewportHeight = window.innerHeight;
        const gutter = 10,
          gap = 6;
        const width = Math.min(
          window.innerWidth - 2 * gutter,
          Math.max(r.width, Math.min(328, window.innerWidth * 0.45)),
        );
        const below = window.innerHeight - r.bottom - gutter - gap;
        const above = r.top - gutter - gap;
        const up =
          below < Math.min(220, count * 38 + 14) && above > below;
        list.style.width = width + "px";
        list.style.maxHeight =
          Math.max(0, Math.min(304, up ? above : below)) + "px";
        list.style.left =
          Math.max(
            gutter,
            Math.min(r.left, window.innerWidth - gutter - width),
          ) + "px";
        list.style.top = up ? "auto" : r.bottom + gap + "px";
        list.style.bottom = up
          ? window.innerHeight - r.top + gap + "px"
          : "auto";
      };
      place();
      if (list.showPopover && !list.matches(":popover-open"))
        list.showPopover();
      placePopup.current = place;
      // Observe geometry changes, following only finite entrance transitions
      // frame by frame. A stationary list should not keep the compositor busy.
      const controller = new AbortController();
      const options = { capture: true, signal: controller.signal };
      const anchors: HTMLElement[] = [];
      for (let el: HTMLElement | null = field; el; el = el.parentElement) anchors.push(el);
      let frame = 0;
      const follow = () => {
        frame = 0;
        place();
        if (anchors.some(el => el.getAnimations().some(a => a.playState === "running" &&
          a.effect?.getTiming().iterations !== Infinity))) frame = requestAnimationFrame(follow);
      };
      const track = (event?: Event) => {
        if (!frame && event?.target !== list) frame = requestAnimationFrame(follow);
      };
      const observer = new ResizeObserver(() => track());
      for (const node of anchors) {
        observer.observe(node);
        node.addEventListener("animationstart", event => { if (event.target === node) track(); }, options);
        node.addEventListener("transitionrun", event => { if (event.target === node) track(); }, options);
      }
      window.addEventListener("scroll", track, options);
      window.addEventListener("resize", track, options);
      track();
      return () => {
        placePopup.current = undefined;
        controller.abort();
        observer.disconnect();
        cancelAnimationFrame(frame);
        if (list.hidePopover && list.matches(":popover-open"))
          list.hidePopover();
      };
    }, [open]);
    // Changing the number of matches may flip placement but must not close
    // the popover, replay its entrance transition or reset the active item.
    useLayoutEffect(() => { placePopup.current?.(); }, [matches.length]);
    useLayoutEffect(() => { if (popup.current) popup.current.scrollTop = 0; }, [query]);
    useLayoutEffect(() => {
      const list = popup.current;
      const row = list?.children[active] as HTMLElement | undefined;
      if (!list || !row) return;
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (
        row.offsetTop + row.offsetHeight >
        list.scrollTop + list.clientHeight
      )
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }, [active]);

    function keys(e: KeyboardEvent<HTMLInputElement>) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      if (e.key === "Escape" && (open || cancel)) {
        e.preventDefault();
        e.stopPropagation();
        if (open) dismiss();
        else cancel?.();
      } else if (e.key === "Enter" && (open || commit)) {
        if (e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (activeId) pick(matches[active]);
        else if (commit) commit(value, true);
        else dismiss();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!matches.length && visible) return;
        e.preventDefault();
        if (!open) reveal();
        const n = open
          ? matches.length
          : new Set(items.filter((s) => s.trim() && s.length <= maxLength))
              .size;
        if (n)
          select(
            e.key === "ArrowDown"
              ? (active + 1) % n
              : active <= 0
                ? n - 1
                : active - 1,
          );
      }
    }

    return (
      <div className="suggest-field" data-open={open || undefined}>
        <input
          id={fieldId}
          type="text"
          ref={input}
          placeholder={placeholder}
          value={value}
          maxLength={maxLength}
          autoComplete="off"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-activedescendant={activeId}
          title={value || undefined}
          onFocus={reveal}
          onClick={() => {
            if (!visible) reveal();
          }}
          onChange={(e) => {
            setValue(e.target.value);
            show(true);
            select(-1);
          }}
          onKeyDown={keys}
          onBlur={() => {
            dismiss();
            commit?.(value);
          }}
        />
        {items.length > 0 && (
          <button
            className="suggest-toggle"
            type="button"
            tabIndex={-1}
            aria-label={t("{0} 제안", [label])}
            aria-haspopup="listbox"
            aria-expanded={open}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              input.current?.focus({ preventScroll: true });
              if (open) dismiss();
              else reveal();
            }}
          >
            <ChevronDown size={15} />
          </button>
        )}
        {open && (
          <div
            ref={popup}
            id={id}
            role="listbox"
            aria-label={t("{0} 제안", [label])}
            popover="manual"
            className="cell-suggestions suggest-popup"
            onMouseDown={(e) => e.preventDefault()}
          >
            {matches.map((item, index) => (
              <div
                key={item}
                role="option"
                id={id + "-" + index}
                aria-selected={value === item}
                data-active={active === index || undefined}
                onPointerMove={() => {
                  if (active !== index) select(index);
                }}
                onClick={() => pick(item)}
              >
                <span>{item}</span>
                {value === item && <Check size={15} aria-hidden="true" />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  },
);
