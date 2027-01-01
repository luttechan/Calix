import { scholarLocale, tx, txSuffix } from "./labels";
import React, {
  createContext,
  useContext,
  useRef,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
  type CSSProperties,
  type ComponentType,
} from "react";
import {
  ChevronRight,
  ChevronLeft,
  Download,
  Files,
  Info,
  X,
  AlertCircle,
  ClipboardCopy,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import katex from "katex";
import {
  type Bag,
  type Id,
  type Project,
  type Workspace,
  compatible,
} from "./model";
import { alertUser, report, copy, csv, type Cell } from "./io";
import { ChartNoAxesCombined } from "lucide-react";
import { tableProject } from "./bridge";
import { fmt, attempt } from "./math/numeric";
export interface Tab {
  id: string;
  title: string;
  detail: string;
  advanced?: boolean;
}
export type Tool = { tabs: Tab[]; Panel: ComponentType<{ tab: string }> };
export interface Desk {
  project: Project;
  workspace: Workspace;
  id: Id;
  tab: string;
  dark: boolean;
  create: (p: Project) => void;
  jump: (id: string) => void;
  patch: (fn: (p: Project) => Project) => void;
  route: (tool: Id, tab?: string, values?: Bag) => void;
}
export const Lab = createContext<Desk | null>(null);
export function useLab() {
  return useContext(Lab)!;
}
export function useCell<T>(
  key: string,
  initial: T,
  validate?: (v: unknown) => boolean,
): [T, (x: T | ((p: T) => T)) => void] {
  const { project, patch, id } = useLab();
  const full = id + "." + key;
  const match = (v: unknown) =>
    v !== undefined && (validate ? validate(v) : compatible(initial, v));
  const get = (p: Project) =>
    match(p.data[full]) ? (p.data[full] as T) : initial;
  return [
    get(project),
    (x) =>
      patch((p) => ({
        ...p,
        data: {
          ...p.data,
          [full]: typeof x === "function" ? (x as (p: T) => T)(get(p)) : x,
        },
      })),
  ];
}
export function useFields<T extends Record<string, string>>(
  key: string,
  initial: T,
): [T, (name: keyof T, value: string) => void, (v: Partial<T>) => void] {
  const [fields, set] = useCell<T>(key, initial);
  return [
    fields,
    (name, value) => set((f) => ({ ...f, [name]: value })),
    (values) => set((f) => ({ ...f, ...values })),
  ];
}
export type ActionProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: "primary" | "subtle" | "danger" | "flat" | "tone";
  icon?: ReactNode;
};
export function Btn({
  look,
  icon,
  children,
  className = "",
  ...attrs
}: ActionProps) {
  return (
    <button
      type="button"
      {...attrs}
      className={"btn " + (look || "") + " " + className}
    >
      {icon}
      {children}
    </button>
  );
}
export function IconBtn({
  label,
  children,
  ...props
}: ActionProps & { label: string }) {
  return (
    <Btn
      look="flat"
      title={label}
      aria-label={label}
      {...props}
      className={"icon " + (props.className || "")}
    >
      {children}
    </Btn>
  );
}
export function FileBtn({
  accept,
  multiple,
  onFiles,
  children = tx("파일 열기"),
  icon,
  look,
  disabled,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (f: File[]) => void | Promise<unknown>;
  children?: ReactNode;
  icon?: ReactNode;
  look?: ActionProps["look"];
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null),
    [busy, set] = useState(false);
  return (
    <>
      <input
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        ref={ref}
        onChange={async (e) => {
          const files = [...(e.target.files || [])];
          e.target.value = "";
          if (!files.length) return;
          set(true);
          try {
            await onFiles(files);
          } catch (e) {
            report(e);
          } finally {
            set(false);
          }
        }}
      />
      <Btn
        disabled={disabled || busy}
        look={look}
        icon={icon || <Files />}
        onClick={() => ref.current?.click()}
      >
        {busy ? tx("읽는 중") : children}
      </Btn>
    </>
  );
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
  actions,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  actions?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLInputElement>('input[role="combobox"]')?.focus({ preventScroll: true });
    return () => d.close();
  }, []);
  const [message, notify] = useState({ failure: false, text: "" });
  useEffect(() => {
    let id = 0;
    const show = (e: Event) => {
      const tree = ref.current?.getRootNode();
      if (!(tree instanceof ShadowRoot) || [...tree.querySelectorAll("dialog[open]")].at(-1) !== ref.current)
        return;
      notify((e as CustomEvent).detail);
      clearTimeout(id);
      id = window.setTimeout(() => notify({ failure: false, text: "" }), 4100);
    };
    window.addEventListener("scholar:notice", show);
    return () => {
      window.removeEventListener("scholar:notice", show);
      clearTimeout(id);
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <IconBtn label={tx("닫기")} onClick={close}>
          <X />
        </IconBtn>
      </header>
      <div className="dialog-body">{children}</div>
      {actions && <footer>{actions}</footer>}
      {message.text && (
        <div
          role="status"
          className={"dialog-notice " + (message.failure ? "failed" : "")}
        >
          {message.text}
        </div>
      )}
    </dialog>
  );
}
export function Field({
  label,
  value,
  set,
  unit,
  placeholder,
  area = 0,
  mono = false,
  style,
  maxLength,
  help,
  readOnly = false,
  spellCheck = false,
  onEnter,
  inputRef,
  id,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  unit?: string;
  placeholder?: string;
  area?: number;
  mono?: boolean;
  style?: CSSProperties;
  maxLength?: number;
  help?: string;
  readOnly?: boolean;
  spellCheck?: boolean;
  onEnter?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
  id?: string;
}) {
  const props = {
    id,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(e.target.value),
    className: mono ? "mono" : "",
    placeholder,
    maxLength,
    readOnly,
    spellCheck,
    "aria-label": label,
  };
  return (
    <label className="field" style={style}>
      <span>{label}</span>
      {area ? (
        <textarea rows={area} {...props} />
      ) : (
        <span className="wrapped-input">
          <input
            ref={inputRef}
            {...props}
            onKeyDown={(e) => {
              if (e.key === "Enter" && onEnter && !e.repeat && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault();
                onEnter();
              }
            }}
          />
          {unit && <small>{unit}</small>}
        </span>
      )}
      {help && <small>{help}</small>}
    </label>
  );
}
export function Pick({
  label,
  value,
  set,
  items,
  compact = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  items: readonly (readonly [string, string] | string)[];
  compact?: boolean;
}) {
  return (
    <label className={"field " + (compact ? "compact" : "")}>
      {!compact && <span>{label}</span>}
      <span className="sel">
        <select
          aria-label={label}
          value={value}
          onChange={(e) => set(e.target.value)}
        >
          {items.map((z) =>
            typeof z === "string" ? (
              <option key={z} value={z}>
                {z}
              </option>
            ) : (
              <option key={z[0]} value={z[0]}>
                {z[1]}
              </option>
            ),
          )}
        </select>
        <ChevronDown size={14} />
      </span>
    </label>
  );
}
export function Seg({
  label,
  value,
  items,
  set,
}: {
  label: string;
  value: string;
  items: readonly (readonly [string, string] | string)[];
  set: (v: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="seg">
      {items.map((it) => {
        const [id, s] = typeof it === "string" ? [it, it] : it;
        return (
          <button
            type="button"
            key={id}
            aria-pressed={id === value}
            onClick={() => set(id)}
          >
            {s}
          </button>
        );
      })}
    </div>
  );
}
export function Check({
  label,
  checked,
  set,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  set: (b: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
      />
      {label}
    </label>
  );
}
export function Panel({
  title,
  actions,
  children,
  className = "",
  style,
  sub,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  sub?: string;
}) {
  return (
    <section className={"panel " + className} style={style}>
      {(title || actions) && (
        <header className="panel-head">
          <div>
            <h2>{title}</h2>
            {sub && <small>{sub}</small>}
          </div>
          <div className="row">{actions}</div>
        </header>
      )}
      {children}
    </section>
  );
}
export const Row = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => <div className={"row " + className}>{children}</div>;
export function Split({
  controls,
  children,
  side = 308,
}: {
  controls: ReactNode;
  children: ReactNode;
  side?: number;
}) {
  return (
    <div className="split" style={{ "--side": side + "px" } as CSSProperties}>
      <aside className="stack">{controls}</aside>
      <div className="stack result">{children}</div>
    </div>
  );
}
export function InfoBox({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div
      className={"info " + (error ? "warn" : "")}
      role={error ? "alert" : undefined}
    >
      {error ? <AlertCircle /> : <Info />}
      <span>{children}</span>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function TeX({
  math,
  inline = false,
}: {
  math: string;
  inline?: boolean;
}) {
  const target = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = target.current;
    if (!node) return;
    // Tauri's nonce policy rejects style attributes parsed from HTML strings.
    // KaTeX's DOM renderer sets the individual layout properties directly.
    try {
      katex.render(math, node, {
        displayMode: !inline,
        throwOnError: false,
        trust: false,
        strict: "ignore",
        maxExpand: 300,
        maxSize: 20,
      });
    } catch {
      node.textContent = math;
    }
  }, [math, inline]);
  return <span ref={target} className={inline ? "equation inline" : "equation"} dir="ltr" />;
}
export function Method({
  children,
  title = tx("계산 방법과 한계"),
  open,
}: {
  children: ReactNode;
  title?: string;
  open?: boolean;
}) {
  return (
    <details className="method" open={open}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}
export type Measure = [string, ReactNode, string?];
// Keep ranges, signed values and p-value bounds together even when their
// surrounding labels run right to left. Raw numbers keep their existing metadata.
function numericText(v: ReactNode) {
  return typeof v === "string" && scholarLocale().startsWith("ar") && /^[+−<>=≤≥.\d\s-]/.test(v) && /\d/.test(v) && !/\p{Script=Arabic}/u.test(v);
}

export function Metrics({ rows }: { rows: Measure[] }) {
  return (
    <div className="metrics" data-record="metrics">
      {rows.map(([label, v, unit], i) => (
        <div key={label + i}>
          <span>{label}</span>
          <strong
            data-qty={typeof v === "number" ? "" : undefined}
            dir={numericText(v) ? "ltr" : undefined}
            title={typeof v === "number" ? String(v) : undefined}
          >
            {typeof v === "number" ? fmt(v) : v}
            {unit && <small> {unit}</small>}
          </strong>
        </div>
      ))}
    </div>
  );
}
export function Copy({
  value,
  label = tx("복사"),
}: {
  value: string;
  label?: string;
}) {
  return (
    <IconBtn label={label} onClick={() => void copy(value)}>
      <ClipboardCopy />
    </IconBtn>
  );
}
export function CSV({
  name,
  rows,
  title,
  children = "CSV",
}: {
  name: string;
  rows: Cell[][];
  title?: string;
  children?: ReactNode;
}) {
  return (
    <Btn
      title={title}
      disabled={rows.length < 2}
      icon={<Download />}
      onClick={() => void csv(name, rows)}
    >
      {children}
    </Btn>
  );
}
export function Pager({
  page,
  set,
  count,
}: {
  page: number;
  set: (v: number) => void;
  count: number;
}) {
  return count > 1 ? (
    <Row className="pager">
      <IconBtn
        label={tx("이전 쪽")}
        disabled={page <= 0}
        onClick={() => set(page - 1)}
      >
        <ChevronLeft />
      </IconBtn>
      <span>
        {page + 1} / {count}
      </span>
      <IconBtn
        label={tx("다음 쪽")}
        disabled={page + 1 >= count}
        onClick={() => set(page + 1)}
      >
        <ChevronRight />
      </IconBtn>
    </Row>
  ) : null;
}
export function Grid({
  head,
  rows,
  pageSize = 16,
  label,
  onRow,
  className = "",
}: {
  head: ReactNode[];
  rows: ReactNode[][];
  pageSize?: number;
  label?: string;
  onRow?: (n: number) => void;
  className?: string;
}) {
  const [current, set] = useState(0),
    count = Math.ceil(rows.length / pageSize),
    page = Math.max(0, Math.min(count - 1, current));
  const shown = rows.slice(page * pageSize, page * pageSize + pageSize);
  const numeric = head.map((_, j) =>
    shown.some((r) => typeof r[j] === "number"),
  );
  return (
    <div className={"grid-wrap " + className}>
      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label={label || tx("표")}
      >
        <table aria-label={label}>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} className={numeric[i] ? "numeric-head" : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr
                key={i}
                tabIndex={onRow ? 0 : undefined}
                className={onRow ? "action-row" : ""}
                onClick={() => onRow?.(page * pageSize + i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && e.target === e.currentTarget)
                    onRow?.(page * pageSize + i);
                }}
              >
                {r.map((c, j) => (
                  <td
                    key={j}
                    className={
                      typeof c === "number"
                        ? "quantity"
                        : typeof c === "string" && c.length <= 16
                          ? "short-text"
                          : undefined
                    }
                    dir={numericText(c) ? "ltr" : undefined}
                    title={typeof c === "number" ? String(c) : undefined}
                  >
                    {typeof c === "number"
                      ? fmt(c, head.length > 6 ? 6 : 8)
                      : c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <Empty>{tx("표시할 결과가 없습니다.")}</Empty>}
      <Pager page={page} set={set} count={count} />
    </div>
  );
}
export function Result<T>({
  calc,
  children,
}: {
  calc: () => T;
  children: (x: T) => ReactNode;
}) {
  const r = attempt(calc);
  return r.ok ? <>{children(r.value)}</> : <InfoBox error>{r.error}</InfoBox>;
}
export function Reset({ onClick }: { onClick: () => void }) {
  return (
    <IconBtn
      label={tx("예제 값으로 복원")}
      onClick={() => {
        onClick();
        alertUser(tx("예제 값을 불러왔습니다."));
      }}
    >
      <RotateCcw />
    </IconBtn>
  );
}
export function Fields<K extends string>({
  items,
  fields,
  set,
  columns = 2,
}: {
  items: [K, string, string?, string?][];
  fields: Record<K, string>;
  set: (k: K, v: string) => void;
  columns?: number;
}) {
  return (
    <div
      className="fields"
      style={{ gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))" }}
    >
      {items.map(([k, label, unit, help]) => (
        <Field
          key={k}
          label={label}
          value={fields[k]}
          set={(x) => set(k, x)}
          unit={unit}
          mono
          help={help}
        />
      ))}
    </div>
  );
}
export function ToStats({
  head,
  rows,
  title,
  detail,
}: {
  head: string[];
  rows: Cell[][];
  title: string;
  detail?: string;
}) {
  const { project, id, tab, create } = useLab();
  const [confirm, ask] = useState(false),
    [reason, issue] = useState("");
  if (
    id === "statistics" ||
    !rows.length ||
    !rows.some((r) =>
      r.some((x) => typeof x === "number" && Number.isFinite(x)),
    )
  )
    return null;
  function go() {
    try {
      const p = tableProject(project, id, tab, title, head, rows, detail);
      ask(false);
      create(p);
    } catch (e) {
      issue(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <>
      <IconBtn
        label={tx("새 프로젝트에서 통계 분석")}
        onClick={() => {
          ask(true);
          issue("");
        }}
      >
        <ChartNoAxesCombined />
      </IconBtn>
      {confirm && (
        <Dialog
          title={tx("통계 분석으로 열기")}
          close={() => ask(false)}
          actions={
            <>
              <Btn onClick={() => ask(false)}>{tx("취소")}</Btn>
              <Btn look="primary" onClick={go}>
                {tx("새 프로젝트에서 열기")}
              </Btn>
            </>
          }
        >
          <b>
            {title} / {rows.length.toLocaleString(scholarLocale())}{txSuffix("행,")} {head.length}{txSuffix("열")}
          </b>
          <p>{tx("통계 프로젝트에 표 사본 생성")}</p>
          {detail && <small>{detail}</small>}
          <Grid head={head} rows={rows.slice(0, 4)} />
          {reason && <InfoBox error>{reason}</InfoBox>}
        </Dialog>
      )}
    </>
  );
}
export function DataTable({
  name,
  head,
  rows,
  title = tx("계산 자료"),
  expand = false,
  description,
}: {
  name: string;
  head: string[];
  rows: Cell[][];
  title?: string;
  expand?: boolean;
  description?: string;
}) {
  return (
    <Panel
      title={title}
      actions={
        <>
          <ToStats
            head={head}
            rows={rows}
            title={title === tx("계산 자료") ? name : title}
            detail={description}
          />
          <CSV name={name} rows={[head, ...rows]} />
        </>
      }
      sub={description}
    >
      <details className="data-view" open={expand}>
        <summary>
          {tx("표 보기")} <span>{rows.length.toLocaleString(scholarLocale())}{txSuffix("행")}</span>
        </summary>
        <Grid head={head} rows={rows} label={title} />
      </details>
    </Panel>
  );
}
