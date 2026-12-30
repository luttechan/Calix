import { scholarLocale, tx } from "../labels";
import { useMemo, useState } from "react";
import { PenLine, Trash2, Plus, ArrowRight } from "lucide-react";
import {
  Panel,
  Row,
  Field,
  Btn,
  FileBtn,
  Dialog,
  InfoBox,
  IconBtn,
  Method,
  CSV,
  Grid,
  Pick,
  useCell,
  useLab,
} from "../kit";
import { readText } from "../io";
import {
  type Document,
  checkCorpus,
  parseCorpusCSV,
  documentsFromRows,
  examples,
  splitCite,
  validDocs,
} from "./corpus";
export function useDocuments() {
  return useCell<Document[]>("docs", examples, validDocs);
}
const newDoc = (): Document => ({
  title: "",
  group: "A",
  source: "",
  body: "",
  id: crypto.randomUUID(),
});
type Table = ReturnType<typeof parseCorpusCSV> & { filename: string };
function Editor({
  item,
  close,
  save,
  issue,
}: {
  item: Document;
  issue: string;
  close: () => void;
  save: (item: Document) => void;
}) {
  const [d, p] = useState(item);
  const set = (v: Partial<Document>) => p({ ...d, ...v });
  const cite = splitCite(d.body);
  const edit = (s: string) => {
    const result = splitCite(s);
    if (!d.body && !d.source && result.source)
      set({
        body: result.text,
        source: result.source,
        title: d.title || result.title,
      });
    else set({ body: s });
  };
  return (
    <Dialog
      title={tx("말뭉치 문서")}
      close={close}
      wide
      actions={
        <>
          <Btn onClick={close}>{tx("취소")}</Btn>
          <Btn
            look="primary"
            disabled={!d.body.trim() || !d.title.trim() || !d.group.trim()}
            onClick={() =>
              save({ ...d, title: d.title.trim(), group: d.group.trim() })
            }
          >
            {tx("저장")}
          </Btn>
        </>
      }
    >
      {issue && <InfoBox error>{issue}</InfoBox>}
      <Row>
        <Field
          label={tx("문서 이름")}
          value={d.title}
          maxLength={240}
          set={(s) => set({ title: s })}
        />
        <Field
          label={tx("집단")}
          value={d.group}
          maxLength={120}
          set={(s) => set({ group: s })}
        />
      </Row>
      <Field
        label={tx("출처")}
        value={d.source}
        set={(s) => set({ source: s })}
        placeholder={tx("파일명, 쪽수, 조사 일시 등")}
      />
      <Field
        label={tx("본문")}
        value={d.body}
        set={edit}
        area={11}
        help={tx("줄 단위로 문맥을 구분합니다. Interpreter에서 ‘출처와 함께 복사’한 문장은 파일명과 쪽수를 자동으로 분리합니다.")}
      />
      {cite.source && (
        <Btn
          onClick={() =>
            set({
              body: cite.text,
              title: d.title || cite.title,
              source: cite.source,
            })
          }
        >
          {tx("마지막 줄을 출처로 이동")}
        </Btn>
      )}
    </Dialog>
  );
}
export default function Library() {
  const [docs, set] = useDocuments(),
    { route } = useLab();
  const [enc, setEnc] = useCell("encoding", "utf-8");
  const [q, filter] = useState("");
  const [item, edit] = useState<Document | null>(null),
    [removing, ask] = useState<Document | null>(null);
  const [table, select] = useState<Table | null>(null);
  const [fileBatch, batch] = useState<Document[] | null>(null);
  const [group, code] = useState("A");
  const demo = useMemo(() => docs.length > 0 && docs.every(d =>
    examples.some(ex => d.id === ex.id && d.body === ex.body &&
      d.title === ex.title && d.group === ex.group && d.source === ex.source)
  ), [docs]);
  const tableRows = table?.rows, column = table?.mapping.body;
  const withText = useMemo(() => {
    if (!tableRows || column === undefined) return 0;
    return tableRows.reduce((n, row) => n + Number(!!row[+column]?.trim()), 0);
  }, [tableRows, column]);
  const [issue, problem] = useState("");
  function commit(next: Document[]) {
    try {
      checkCorpus(next);
      set(next);
      batch(null);
      select(null);
      problem("");
      filter("");
      edit(null);
      ask(null);
    } catch (e) {
      problem(e instanceof Error ? e.message : tx("자료를 확인하세요."));
    }
  }
  const shown = useMemo(() => {
    if (!q) return docs;
    const query = q.toLowerCase();
    return docs.filter(d => [d.title, d.group, d.source, d.body].some(v =>
      v.toLowerCase().includes(query)));
  }, [q, docs]);
  async function load(files: File[]) {
    if (
      files.length > 500 ||
      files.reduce((n, f) => n + f.size, 0) > 16 * 1024 * 1024
    )
      throw Error(tx("한 번에 파일 500개, 총 16 MiB까지 지원합니다."));
    const input: Document[] = [];
    for (const f of files) {
      const text = await readText(f, 12, enc);
      if (!text.trim()) continue;
      input.push({
        id: crypto.randomUUID(),
        body: text,
        source: f.name,
        group: group || "A",
        title: f.name.replace(/\.[^.]+$/, ""),
      });
    }
    if (!input.length) throw Error(tx("본문이 비어 있습니다."));
    checkCorpus(input);
    batch(input);
  }
  function fromTable() {
    if (!table) return;
    try {
      const next = documentsFromRows(table.filename, table.rows, table.mapping);
      checkCorpus(next);
      batch(next);
      select(null);
      problem("");
    } catch (e) {
      problem((e as Error).message);
    }
  }
  const rows = docs.map((d) => [d.title, d.group, d.body, d.source]);
  return (
    <div className="stack">
      <Panel
        title={tx("연구 자료")}
        sub={
          demo
            ? tx("예제 문서 {0}개 / 첫 자료를 등록하면 예제를 교체합니다.", docs.length)
            : undefined
        }
        actions={
          <>
            <CSV
              name="corpus"
              rows={[[tx("문서"), tx("집단"), tx("본문"), tx("출처")], ...rows]}
            />
            <Btn
              icon={<Plus />}
              look="primary"
              onClick={() => {
                problem("");
                edit({ ...newDoc(), group });
              }}
            >
              {tx("문서 추가")}
            </Btn>
          </>
        }
      >
        <Row className="bottom">
          <Pick
            label={tx("인코딩")}
            value={enc}
            items={[
              ["utf-8", "UTF-8"],
              ["euc-kr", tx("한국어 CP949")],
              ["shift_jis", tx("일본어 Shift JIS")],
              ["gb18030", tx("중국어 GB18030")],
              ["windows-1252", tx("서유럽 Windows")],
              ["utf-16le", "UTF-16 LE"],
            ]}
            set={setEnc}
          />
          <Field label={tx("TXT 집단")} value={group} set={code} maxLength={120} />
          <FileBtn accept=".txt,.md,.text" multiple onFiles={load}>
            {tx("TXT 여러 개")}
          </FileBtn>
          <FileBtn
            accept=".csv,.tsv"
            onFiles={async ([f]) => {
              problem("");
              select({
                ...parseCorpusCSV(await readText(f, 12, enc)),
                filename: f.name,
              });
            }}
          >
            CSV / TSV
          </FileBtn>
        </Row>
        <Row className="between">
          <input
            aria-label={tx("문서 찾기")}
            style={{ maxWidth: 300 }}
            value={q}
            placeholder={tx("제목, 집단, 원문 검색")}
            onChange={(e) => filter(e.target.value)}
          />
          <small>
            {tx("문서 {0}개 / 전체 {1}개", shown.length.toLocaleString(scholarLocale()), docs.length.toLocaleString(scholarLocale()))}
          </small>
        </Row>
        <Grid
          label={tx("문서 목록")}
          head={[tx("문서"), tx("집단"), tx("원문 미리보기"), tx("출처"), ""]}
          rows={shown.map((d) => [
            <b>{d.title}</b>,
            d.group,
            d.body.slice(0, 90),
            d.source,
            <Row className="tight">
              <IconBtn
                label={tx("{0} 편집", d.title)}
                onClick={(e) => {
                  e.stopPropagation();
                  edit(d);
                }}
              >
                <PenLine />
              </IconBtn>
              <IconBtn
                label={tx("{0} 삭제", d.title)}
                onClick={(e) => {
                  e.stopPropagation();
                  ask(d);
                }}
              >
                <Trash2 />
              </IconBtn>
            </Row>,
          ])}
          pageSize={9}
          onRow={(i) => edit(shown[i])}
        />
        <Row className="end">
          <Btn
            icon={<ArrowRight />}
            onClick={() => route("linguistics", "corpus")}
          >
            {tx("말뭉치 분석")}
          </Btn>
        </Row>
      </Panel>
      <Method title={tx("자료를 정리하는 방법")}>
        <p>
          {tx("TXT는 파일별로, 표는 본문이 있는 행별로 문서를 구분합니다. 줄이 바뀌면 새 문맥으로 집계합니다. 원문과 주석은 현재 프로젝트에 저장합니다.")}
        </p>
        <p>
          {tx("Aurora 논문 목록(CSV)은 인용 구절, 발행 연도, 출처를 우선 사용합니다. Interpreter 단어장(TSV)은 예문별로 문서를 나누고 표제어별로 묶습니다.")}
        </p>
        <p>
          {tx("집단은 학년, 화자, 시기처럼 연구 질문에 맞게 지정합니다. 문서별 빈도를 비교할 때는 문서 단위를 일정하게 맞추세요.")}
        </p>
      </Method>
      {item && (
        <Editor
          item={item}
          issue={issue}
          close={() => {
            problem("");
            edit(null);
          }}
          save={(d) =>
            commit(
              docs.some((x) => x.id === d.id)
                ? docs.map((x) => (x.id === d.id ? d : x))
                : demo
                  ? [d]
                  : [...docs, d],
            )
          }
        />
      )}
      {table && (
        <Dialog
          wide
          title={tx("표의 열 지정")}
          close={() => select(null)}
          actions={
            <>
              <Btn onClick={() => select(null)}>{tx("취소")}</Btn>
              <Btn
                look="primary"
                onClick={fromTable}
                disabled={!withText}
              >
                {tx("미리보기")}
              </Btn>
            </>
          }
        >
          {table.detail && <b>{table.detail}</b>}
          <p>
            {table.filename} / {tx("총 {0}행 / 본문 {1}개", table.rows.length.toLocaleString(scholarLocale()), withText.toLocaleString(scholarLocale()))}
          </p>
          <div className="grid-2">
            {(["body", "title", "group", "source"] as const).map((k, i) => (
              <Pick
                key={k}
                label={[tx("본문 (필수)"), tx("문서 이름"), tx("집단"), tx("출처")][i]}
                value={table.mapping[k]}
                set={(v) =>
                  select({ ...table, mapping: { ...table.mapping, [k]: v } })
                }
                items={[
                  ...(k === "body" ? [] : [["-1", tx("자동")] as const]),
                  ...table.head.map(
                    (h, i) => [String(i), h || String(i + 1)] as const,
                  ),
                ]}
              />
            ))}
          </div>
          <Grid
            head={table.head}
            rows={table.rows
              .slice(0, 4)
              .map((r) => r.map((c) => c.slice(0, 90)))}
          />
          {table.detail && (
            <small>{tx("빈 본문 제외")}</small>
          )}
          {issue && <InfoBox error>{issue}</InfoBox>}
        </Dialog>
      )}
      {fileBatch && (
        <Dialog
          title={tx("자료 가져오기")}
          close={() => batch(null)}
          actions={
            <>
              <Btn onClick={() => batch(null)}>{tx("취소")}</Btn>
              {!demo && (
                <Btn look="danger" onClick={() => commit(fileBatch)}>
                  {tx("현재 자료 교체")}
                </Btn>
              )}
              <Btn
                look="primary"
                onClick={() =>
                  commit(demo ? fileBatch : [...docs, ...fileBatch])
                }
              >
                {demo ? tx("예제 대신 사용") : tx("문서 추가")}
              </Btn>
            </>
          }
        >
          <p>
            {tx("문서 {0}개 / {1}자", fileBatch.length.toLocaleString(scholarLocale()),
              fileBatch.reduce((n, d) => n + d.body.length, 0).toLocaleString(scholarLocale()))}
          </p>
          <Grid
            pageSize={4}
            head={[tx("문서"), tx("집단"), tx("본문"), tx("출처")]}
            rows={fileBatch.map((d) => [
              d.title.slice(0, 100),
              d.group.slice(0, 100),
              d.body.slice(0, 260),
              d.source.slice(0, 200),
            ])}
          />
          {!demo && docs.length > 0 && (
            <small>
              {tx("교체 시 기존 문서 {0}개가 프로젝트에서 삭제됩니다. 기존 용례는 보존합니다.", docs.length)} {tx("되돌릴 수 없습니다.")}
            </small>
          )}
          {issue && <InfoBox error>{issue}</InfoBox>}
        </Dialog>
      )}
      {removing && (
        <Dialog
          title={tx("문서를 삭제할까요?")}
          close={() => ask(null)}
          actions={
            <>
              <Btn onClick={() => ask(null)}>{tx("취소")}</Btn>
              <Btn
                look="danger"
                onClick={() =>
                  commit(
                    docs.length > 1
                      ? docs.filter((d) => d.id !== removing.id)
                      : [{ ...newDoc(), title: tx("새 문서") }],
                  )
                }
              >
                {tx("삭제")}
              </Btn>
            </>
          }
        >
          <b>{removing.title}</b>
          <p>{tx("기존 용례는 보존합니다.")} {tx("되돌릴 수 없습니다.")}</p>
        </Dialog>
      )}
      {issue && !item && !table && !fileBatch && (
        <InfoBox error>{issue}</InfoBox>
      )}
    </div>
  );
}
