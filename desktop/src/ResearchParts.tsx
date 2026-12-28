import { useState, type ReactNode } from "react";
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  CircleCheck,
  Edit3,
  Pin,
  PinOff,
  Play,
  Trash2,
} from "lucide-react";
import { t } from "./i18n";
import { useDesk } from "./researchController";
import { percent, phases, statusName, studyLink, type Entry } from "./researchData";

export function Small({
  label,
  children,
  onClick,
  active,
  disabled = false,
  className = "",
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={"lab-small " + className}
      title={t(label)}
      aria-label={t(label)}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export function Meter({ value, total, label }: { value: number; total: number; label: string }) {
  const n = percent(value, total);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={n}
      className="lab-meter"
    >
      <span style={{ width: n + "%" }} />
    </div>
  );
}
export function Empty({
  title,
  hint,
  children,
  art = false,
}: {
  title: string;
  hint?: string;
  children?: ReactNode;
  art?: boolean;
}) {
  return (
    <div className={"lab-empty" + (art ? " with-art" : "")}>
      {art && <BookArt />}
      <strong>{t(title)}</strong>
      {hint && <p>{t(hint)}</p>}
      {children && <div className="lab-line">{children}</div>}
    </div>
  );
}
export function BookArt() {
  return (
    <svg
      className="lab-art"
      viewBox="0 0 240 138"
      fill="none"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g fill="currentColor">
        <ellipse cx="120" cy="121" rx="100" ry="6" opacity=".09" />
        <path d="M32 119H208M15 119H24M216 119H224" stroke="currentColor" opacity=".5" />
        <circle cx="58" cy="29" r="2" />
        <circle cx="140" cy="14" r="1.5" />
        <circle cx="206" cy="68" r="2" />
        <path d="M28 52q6 0 6-8q0 8 6 8q-6 0-6 8q0-8-6-8M188 27q7 0 7-9q0 9 7 9q-7 0-7 9q0-9-7-9" />
      </g>
      <g stroke="#394c67" strokeWidth="1.7">
        <path d="M74 36h26l9 9h58q5 0 5 6v61H65V44q0-8 9-8Z" fill="#7fb6cf" />
        <g transform="rotate(-10 112 72)">
          <rect x="74" y="28" width="78" height="80" rx="4" fill="#c4def9" />
          <path d="M82 36h61" stroke="#739fca" />
        </g>
        <g transform="rotate(9 154 65)">
          <path d="M99 20H152L169 36V95H99Z" fill="#fffbeb" />
          <path d="M152 20V36H169" fill="#efc381" />
          <path d="M110 34h31m-31 8h22" stroke="#557595" strokeWidth="2.5" />
          <path d="M110 51h49m-49 6h35m-35 6h49" stroke="#a8b3c8" />
        </g>
        <path d="M55 58h38l10 9h79l-5 45q-.5 6-6 6H70q-6 0-7-6z" fill="#89d8c5" />
        <path d="M62 65h29l10 9h73" stroke="#caffea" strokeWidth="3" />
        <rect x="75" y="83" width="41" height="18" rx="3" fill="#fff9eb" />
        <path d="M81 89h27m-27 6h15" stroke="#90a4bb" />
        <circle cx="168" cy="87" r="19" fill="#556680" />
        <circle cx="168" cy="87" r="14.5" fill="#d7f6ff" />
        <path d="M159 87q0-7 8-8" stroke="white" strokeWidth="3" />
        <path d="M181 101l15 15" strokeWidth="8" />
        <path d="M181 101l15 15" stroke="#ffbd83" strokeWidth="4.5" />
      </g>
    </svg>
  );
}
export function PinButton({ entry }: { entry: Entry }) {
  const { update, busy } = useDesk();
  const Icon = entry.pinned ? PinOff : Pin;
  return (
    <Small
      active={entry.pinned}
      label={entry.pinned ? "고정 해제" : "고정"}
      disabled={busy}
      onClick={() => void update(entry, { pinned: !entry.pinned })}
    >
      <Icon size={15} />
    </Small>
  );
}
export function Status({ entry }: { entry: Entry }) {
  const { update, busy } = useDesk();
  return (
    <div className="lab-phase" role="group" aria-label={t("상태")}>
      {phases.map((status) => (
        <button
          type="button"
          key={status}
          disabled={busy || entry.archived}
          aria-pressed={status === entry.status}
          onClick={() => {
            if (status !== entry.status)
              void update(entry, {
                status,
                ...(entry.kind === "paper" && status === "done" && entry.target
                  ? { current: entry.target }
                  : {}),
              });
          }}
        >
          {status === "done" && <CircleCheck size={13} />}
          {statusName(entry.kind, status)}
        </button>
      ))}
    </div>
  );
}
export function EntryActions({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const { update, busy, edit, confirmDelete, plan, study, projects } = useDesk();
  if (entry.archived)
    return (
      <div className="lab-line">
        <button type="button" disabled={busy} onClick={() => void update(entry, { archived: false })}>
          <ArchiveRestore size={15} />
          {t("복원")}
        </button>
        <Small label="삭제" disabled={busy} onClick={() => confirmDelete(entry)}>
          <Trash2 size={15} />
        </Small>
      </div>
    );
  return (
    <div className="lab-line lab-actions">
      <button type="button" disabled={busy} onClick={() => edit(entry)}>
        <Edit3 size={14} />
        {t("편집")}
      </button>
      {!compact && <PinButton entry={entry} />}
      <Small label="플래너에 추가" onClick={() => plan(entry)}>
        <CalendarPlus size={16} />
      </Small>
      <Small label="학습 타이머로 이동" onClick={() => study({...studyLink(entry, projects.get(entry.project)), id:entry.id})}>
        <Play size={15} />
      </Small>
      <Small label="보관함으로 이동" disabled={busy} onClick={() => void update(entry, { archived: true })}>
        <Archive size={15} />
      </Small>
    </div>
  );
}
export function Topics({ tags, select }: { tags: string[]; select?: (tag: string) => void }) {
  if (!tags.length) return null;
  return (
    <div className="lab-tags">
      {tags.map((tag) =>
        select ? (
          <button type="button" key={tag} onClick={() => select(tag)}>
            #{tag}
          </button>
        ) : (
          <span key={tag}>#{tag}</span>
        ),
      )}
    </div>
  );
}
export function More({
  items,
  step = 10,
  render,
}: {
  items: Entry[];
  step?: number;
  render: (entry: Entry) => ReactNode;
}) {
  const [size, setSize] = useState(step);
  return (
    <>
      {items.slice(0, size).map(render)}
      {items.length > size && (
        <button className="lab-more" type="button" onClick={() => setSize((n) => n + step)}>
          {t("더 보기")} ({items.length - size})
        </button>
      )}
    </>
  );
}
