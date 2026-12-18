import { useMemo, useState } from "react";
import { ArrowUpRight, Download, Network } from "lucide-react";
import { Modal } from "./App";
import { useDesk } from "./researchController";
import { t } from "./i18n";
import {
  counts,
  phases,
  relations,
  relationText,
  statusName,
  type Paper,
  type Criteria,
} from "./researchData";
import { paperText } from "./researchIO";
import { Empty, Meter } from "./ResearchParts";

export function Comparison({
  items,
  done,
  choose,
}: {
  items: Paper[];
  done: () => void;
  choose: (id: string) => void;
}) {
  const { exportText } = useDesk();
  const fields = [
    ["author", "저자"],
    ["year", "발행 연도"],
    ["venue", "학술지"],
    ["question", "연구 질문"],
    ["method", "연구 방법"],
    ["finding", "주요 결과"],
    ["limits", "한계"],
    ["quote", "인용 구절"],
    ["note", "메모"],
  ] as const;
  return (
    <Modal
      title={t("문헌 비교표")}
      className="lab-dialog lab-wide"
      wide
      onClose={done}
      headerActions={
        <button type="button" onClick={() => void exportText("csv", paperText(items, "csv"))}>
          <Download size={14} /> CSV
        </button>
      }
    >
      <div className="lab-matrix" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">
                {t("논문")} {items.length}
              </th>
              {items.map((p) => (
                <th scope="col" key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      done();
                      choose(p.id);
                    }}
                  >
                    {p.title}
                    <ArrowUpRight size={12} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map(([key, label]) => (
              <tr key={key}>
                <th scope="row">{t(label)}</th>
                {items.map((p) => (
                  <td key={p.id}>{p[key] || <span>—</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export function Insights({
  choose,
  center,
  filter,
  done,
}: {
  choose: (id: string) => void;
  center: Paper;
  filter: (patch: Partial<Criteria>) => void;
  done: () => void;
}) {
  const { all } = useDesk();
  const [current, setCurrent] = useState(center);
  const active = useMemo(() => all.filter((p) => !p.archived), [all]);
  const linked = useMemo(() => relations(current, active), [current, active]);
  const tags = useMemo(() => counts(active.flatMap((p) => p.tags)).slice(0, 10), [active]);
  const years = useMemo(
    () =>
      counts(active.map((p) => p.year))
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-10),
    [active],
  );
  const top = linked.slice(0, 8);
  function apply(patch: Partial<Criteria>) {
    done();
    filter(patch);
  }
  const nodes = top.map((edge, index) => {
    const angle = (index / Math.max(1, top.length)) * 2 * Math.PI - Math.PI / 2;
    return { ...edge, x: 50 + 35 * Math.cos(angle), y: 50 + 35 * Math.sin(angle) };
  });
  return (
    <Modal title={t("서재 분석")} className="lab-dialog lab-wide" wide onClose={done}>
      <div className="lab-insights">
        <section>
          <div className="lab-line">
            <h3>
              <Network size={17} />
              {t("연결 지도")}
            </h3>
            <span className="lab-flex" />
            <button
              type="button"
              onClick={() => {
                done();
                choose(current.id);
              }}
            >
              {t("논문 보기")}
              <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="lab-graph">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <ellipse
                cx="50"
                cy="50"
                rx="35"
                ry="35"
                strokeDasharray="1 2"
                strokeWidth=".25"
                stroke="currentColor"
                fill="none"
              />
              {nodes.map((p) => (
                <line
                  key={p.item.id}
                  x1="50"
                  y1="50"
                  x2={p.x}
                  y2={p.y}
                  stroke="currentColor"
                  strokeWidth={p.manual ? ".7" : ".35"}
                />
              ))}
            </svg>
            <button
              type="button"
              className="lab-center"
              title={current.title}
              onClick={() => {
                done();
                choose(current.id);
              }}
            >
              <span>{current.title}</span>
            </button>
            {nodes.map((p) => (
              <button
                type="button"
                key={p.item.id}
                data-linked={p.manual}
                title={p.item.title + " / " + relationText(p)}
                style={{ left: p.x + "%", top: p.y + "%" }}
                onClick={() => setCurrent(p.item)}
              >
                <span>{p.item.title}</span>
                <small>{relationText(p)}</small>
              </button>
            ))}
          </div>
          {linked.length > 0 ? (
            <div className="lab-edges">
              {linked.slice(0, 75).map((p) => (
                <button type="button" key={p.item.id} onClick={() => setCurrent(p.item)}>
                  <span>{p.item.title}</span>
                  <small>{relationText(p)}</small>
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">
              {t("저자, 태그, 연구 과제가 같거나 직접 연결한 논문이 여기에 표시됩니다.")}
            </p>
          )}
          {current.id !== center.id && (
            <button type="button" onClick={() => setCurrent(center)}>
              {t("처음 논문으로")}
            </button>
          )}
        </section>
        <aside>
          <h3>
            {t("독서 현황")} <small>{active.length}</small>
          </h3>
          {phases.map((status) => {
            const amount = active.filter((p) => p.status === status).length;
            return (
              <button
                type="button"
                key={status}
                className="lab-funnel"
                onClick={() => apply({ shelf: status })}
              >
                <span>{statusName("paper", status)}</span>
                <b>{amount}</b>
                <Meter label={statusName("paper", status)} value={amount} total={active.length} />
              </button>
            );
          })}
          <h3>{t("발행 연도")}</h3>
          {years.length ? (
            <div className="lab-hist">
              {years.map(([year, total]) => (
                <button key={year} type="button" title={year + " / " + total} onClick={() => apply({ year })}>
                  <b>{total}</b>
                  <i
                    style={{
                      height: Math.max(3, (total / Math.max(...years.map(([, n]) => n))) * 74) + "px",
                    }}
                  />
                  <small>{year.slice(-2)}</small>
                </button>
              ))}
            </div>
          ) : (
            <small>{t("등록한 발행 연도 없음")}</small>
          )}
          <h3>{t("태그")}</h3>
          {tags.length ? (
            <div className="lab-tags">
              {tags.map(([tag, n]) => (
                <button key={tag} type="button" onClick={() => apply({ tag })}>
                  #{tag} <b>{n}</b>
                </button>
              ))}
            </div>
          ) : (
            <small>{t("등록한 태그 없음")}</small>
          )}
        </aside>
      </div>
    </Modal>
  );
}
