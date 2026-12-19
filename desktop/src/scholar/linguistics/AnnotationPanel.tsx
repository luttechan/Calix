import { useState } from "react";
import { Plus, Trash2, ArrowUpRight, Check } from "lucide-react";
import {
  Panel,
  Row,
  Field,
  Btn,
  Seg,
  FileBtn,
  Dialog,
  IconBtn,
  Metrics,
  Empty,
  Method,
  CSV,
  Grid,
  Pick,
  Result,
  useFields,
  useCell,
  useLab,
} from "../kit";
import { alertUser, readText } from "../io";
import {
  agreement,
  importEntries,
  asRow,
  validEntries,
  fields,
  type Entry,
} from "./annotation";
const blank = (): Entry => ({
  id: crypto.randomUUID(),
  from: -1,
  to: -1,
  doc: "",
  left: "",
  right: "",
  source: "",
  target: "",
  context: "",
  comment: "",
});
export function useEntries() {
  return useCell<Entry[]>("entries", [], validEntries);
}
export function Editor({
  item,
  close,
  remove,
  save,
}: {
  item: Entry;
  close: () => void;
  remove?: () => void;
  save: (v: Entry) => void;
}) {
  const [e, p] = useState(item),
    [confirm, toggle] = useState(false);
  const set = (v: Partial<Entry>) => p({ ...e, ...v });
  return (
    <Dialog
      title="용례 주석"
      close={close}
      actions={
        <>
          {remove && (
            <Btn
              icon={<Trash2 />}
              look={confirm ? "danger" : "subtle"}
              onClick={() => (confirm ? remove() : toggle(true))}
            >
              {confirm ? "삭제 확인" : "삭제"}
            </Btn>
          )}
          <div className="spacer" />
          <Btn onClick={close}>취소</Btn>
          <Btn
            icon={<Check />}
            look="primary"
            onClick={() => save(e)}
            disabled={
              ![e.context, e.target, e.left, e.right].some((s) => s.trim())
            }
          >
            저장
          </Btn>
        </>
      }
    >
      <Field label="출처" value={e.source} set={(s) => set({ source: s })} />
      <Field
        label="원문"
        value={e.context}
        area={4}
        readOnly={!!e.doc}
        set={(s) => set({ context: s })}
      />
      <Field
        label="대상"
        value={e.target}
        readOnly={!!e.doc}
        set={(s) => set({ target: s })}
      />
      {e.doc && (
        <small>
          원문 오프셋 {e.from} – {e.to} (UTF-16)
        </small>
      )}
      <Row>
        <Field label="주석 A" value={e.left} set={(s) => set({ left: s })} />
        <Field label="주석 B" value={e.right} set={(s) => set({ right: s })} />
      </Row>
      <Field
        label="메모"
        value={e.comment}
        area={2}
        set={(s) => set({ comment: s })}
      />
    </Dialog>
  );
}
export function insertEntry(rows: Entry[], v: Entry) {
  const index = rows.findIndex((e) => e.id === v.id);
  if (index < 0 && rows.length >= 5000) {
    alertUser("한 프로젝트에는 주석을 5,000개까지 보관합니다.", true);
    return rows;
  }
  return index < 0 ? [v, ...rows] : rows.map((e, i) => (i === index ? v : e));
}
export default function Annotation() {
  const [data, save] = useEntries();
  const [selected, edit] = useState<Entry | null>(null);
  const [view, v] = useState("all");
  const [w, set] = useFields("agreement", { weight: "none", order: "" });
  const [filter, find] = useState("");
  const { route } = useLab();
  const shown = data.filter(
    (e) =>
      (view === "all" ||
        (view === "diff"
          ? e.left.trim() && e.right.trim() && e.left.trim() !== e.right.trim()
          : !e.left.trim() || !e.right.trim())) &&
      (!filter ||
        asRow(e).join(" ").toLowerCase().includes(filter.toLowerCase())),
  );
  const [imported, pending] = useState<Entry[]>([]);
  return (
    <div className="stack">
      <Panel
        title={"주석 자료  " + data.length}
        actions={
          <>
            <FileBtn
              accept=".tsv,.csv"
              onFiles={async ([f]) =>
                pending(importEntries(await readText(f, 6)))
              }
            >
              주석 가져오기
            </FileBtn>
            <CSV name="annotation" rows={[fields, ...data.map(asRow)]}>
              전체 CSV
            </CSV>
            <Btn icon={<Plus />} look="primary" onClick={() => edit(blank())}>
              용례 추가
            </Btn>
          </>
        }
      >
        <Row>
          <Seg
            label="주석 보기"
            items={[
              ["all", "전체"],
              ["diff", "불일치"],
              ["pending", "미완료"],
            ]}
            value={view}
            set={v}
          />
          <input
            aria-label="용례 필터"
            style={{ maxWidth: 310 }}
            placeholder="원문, 범주 또는 메모 찾기"
            value={filter}
            onChange={(e) => find(e.target.value)}
          />
        </Row>
        {data.length ? (
          <Grid
            label="주석"
            head={["출처", "대상", "원문", "주석 A", "주석 B", ""]}
            rows={shown.map((e) => [
              e.source,
              e.target,
              e.context.slice(0, 130),
              e.left,
              e.right,
              e.context ? (
                <IconBtn
                  label="통사 수형도로 열기"
                  onClick={(event) => {
                    event.stopPropagation();
                    route("linguistics", "tree", {
                      "linguistics.treeText": e.context,
                      "linguistics.treeCitation": e.source,
                    });
                  }}
                >
                  <ArrowUpRight />
                </IconBtn>
              ) : null,
            ])}
            onRow={(i) => edit(shown[i])}
            pageSize={8}
          />
        ) : (
          <Empty>
            말뭉치의 용례를 클릭하거나 주석 A, 주석 B 열이 있는 표를 불러오세요.
          </Empty>
        )}
      </Panel>
      <Panel
        title="주석자 간 일치도"
        actions={
          <Pick
            compact
            label="가중치"
            items={[
              ["none", "명목척도"],
              ["linear", "선형 가중"],
              ["squared", "제곱 가중"],
            ]}
            value={w.weight}
            set={(v) => set("weight", v)}
          />
        }
      >
        {w.weight !== "none" && (
          <Field
            label="범주 순서"
            placeholder="낮음, 중간, 높음"
            value={w.order}
            set={(v) => set("order", v)}
          />
        )}
        {!data.length || !data.some((e) => e.left.trim() && e.right.trim()) ? (
          <Empty>두 주석자가 모두 분류한 항목이 필요합니다.</Empty>
        ) : (
          <Result calc={() => agreement(data, w.weight, w.order)}>
            {(r) => (
              <>
                <Metrics
                  rows={[
                    ["코언의 κ", r.kappa ?? "정의 불가"],
                    ["단순 일치율", 100 * r.agreement, "%"],
                    ["관측 일치도", r.po],
                    ["기대 일치도", r.pe],
                    ["비교 쌍", r.n],
                    ["미완료", r.skipped],
                  ]}
                />
                <Grid
                  label="주석 교차표"
                  head={["A ＼ B", ...r.labels, "합계"]}
                  rows={[
                    ...r.mat.map((row, i) => [r.labels[i], ...row, r.left[i]]),
                    ["합계", ...r.right, r.n],
                  ]}
                />
                <CSV
                  name="agreement"
                  rows={[
                    ["A / B", ...r.labels, "합계"],
                    ...r.mat.map((row, i) => [r.labels[i], ...row, r.left[i]]),
                    ["합계", ...r.right, r.n],
                  ]}
                >
                  교차표
                </CSV>
              </>
            )}
          </Result>
        )}
      </Panel>
      <Method title="주석 처리 기준">
        <p>
          빈칸이 있는 쌍은 제외하고 범주 양끝의 공백만 지웁니다. 원자료의
          대소문자는 구분합니다. 기대 일치도가 1이면 κ를 정의할 수 없습니다.
          가중 κ에는 지정한 순서의 범주 간 거리를 씁니다.
        </p>
        <p>
          같은 항목 ID는 기존 용례와 연결하고 ID가 없으면 새 용례로 등록합니다. 주석 열 이름은 ‘주석 A’, ‘주석 B’ 또는 ‘A’, ‘B’입니다.
        </p>
      </Method>
      {selected && (
        <Editor
          key={selected.id}
          item={selected}
          close={() => edit(null)}
          save={(x) => {
            save(insertEntry(data, x));
            edit(null);
          }}
          remove={
            data.some((e) => e.id === selected.id)
              ? () => {
                  save(data.filter((e) => e.id !== selected.id));
                  edit(null);
                }
              : undefined
          }
        />
      )}
      {!!imported.length && (
        <Dialog
          title="주석 가져오기"
          close={() => pending([])}
          actions={
            <>
              <Btn onClick={() => pending([])}>취소</Btn>
              <Btn
                look="primary"
                onClick={() => {
                  const m = new Map(data.map((e) => [e.id, e]));
                  for (const item of imported) m.set(item.id, item);
                  if (m.size > 5000) {
                    alertUser("5,000개를 초과합니다.", true);
                    return;
                  }
                  save([...m.values()]);
                  pending([]);
                }}
              >
                가져오기
              </Btn>
            </>
          }
        >
          <p>
            표에 {imported.length}개가 있습니다. 이 중 ID가 같은{" "}
            {imported.filter((x) => data.some((e) => e.id === x.id)).length}개는
            새 내용으로 바뀝니다.
          </p>
        </Dialog>
      )}
    </div>
  );
}
