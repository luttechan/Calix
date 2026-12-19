import { useState } from "react";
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
      title="말뭉치 문서"
      close={close}
      wide
      actions={
        <>
          <Btn onClick={close}>취소</Btn>
          <Btn
            look="primary"
            disabled={!d.body.trim() || !d.title.trim() || !d.group.trim()}
            onClick={() =>
              save({ ...d, title: d.title.trim(), group: d.group.trim() })
            }
          >
            저장
          </Btn>
        </>
      }
    >
      {issue && <InfoBox error>{issue}</InfoBox>}
      <Row>
        <Field
          label="문서 이름"
          value={d.title}
          maxLength={240}
          set={(s) => set({ title: s })}
        />
        <Field
          label="집단"
          value={d.group}
          maxLength={120}
          set={(s) => set({ group: s })}
        />
      </Row>
      <Field
        label="출처"
        value={d.source}
        set={(s) => set({ source: s })}
        placeholder="파일명, 쪽수, 조사 일시 등"
      />
      <Field
        label="본문"
        value={d.body}
        set={edit}
        area={11}
        help="줄 단위로 문맥을 구분합니다. Interpreter에서 ‘출처와 함께 복사’한 문장은 파일명과 쪽수를 자동으로 분리합니다."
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
          마지막 줄을 출처로 이동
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
  const demo =
    docs.length > 0 &&
    docs.every((d) =>
      examples.some((ex) => JSON.stringify(d) === JSON.stringify(ex)),
    );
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
      problem(e instanceof Error ? e.message : "자료를 확인하세요.");
    }
  }
  const shown = docs.filter(
    (d) =>
      !q ||
      [d.title, d.group, d.source, d.body].some((v) =>
        v.toLowerCase().includes(q.toLowerCase()),
      ),
  );
  async function load(files: File[]) {
    if (
      files.length > 500 ||
      files.reduce((n, f) => n + f.size, 0) > 16 * 1024 * 1024
    )
      throw Error("한 번에 파일 500개, 총 16 MiB까지 읽을 수 있습니다.");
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
    if (!input.length) throw Error("본문이 비어 있습니다.");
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
        title="연구 자료"
        sub={
          demo
            ? `예제 문서 ${docs.length}개 / 첫 자료를 등록하면 예제를 교체합니다.`
            : undefined
        }
        actions={
          <>
            <CSV
              name="corpus"
              rows={[["문서", "집단", "본문", "출처"], ...rows]}
            />
            <Btn
              icon={<Plus />}
              look="primary"
              onClick={() => {
                problem("");
                edit({ ...newDoc(), group });
              }}
            >
              문서 추가
            </Btn>
          </>
        }
      >
        <Row className="bottom">
          <Pick
            label="인코딩"
            value={enc}
            items={[
              ["utf-8", "UTF-8"],
              ["euc-kr", "한국어 CP949"],
              ["shift_jis", "일본어 Shift JIS"],
              ["gb18030", "중국어 GB18030"],
              ["windows-1252", "서유럽 Windows"],
              ["utf-16le", "UTF-16 LE"],
            ]}
            set={setEnc}
          />
          <Field label="TXT 집단" value={group} set={code} maxLength={120} />
          <FileBtn accept=".txt,.md,.text" multiple onFiles={load}>
            TXT 여러 개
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
            aria-label="문서 찾기"
            style={{ maxWidth: 300 }}
            value={q}
            placeholder="제목, 집단, 원문 검색"
            onChange={(e) => filter(e.target.value)}
          />
          <small>
            {shown.length.toLocaleString()}개 / 전체{" "}
            {docs.length.toLocaleString()}개
          </small>
        </Row>
        <Grid
          label="문서 목록"
          head={["문서", "집단", "원문 미리보기", "출처", ""]}
          rows={shown.map((d) => [
            <b>{d.title}</b>,
            d.group,
            d.body.slice(0, 90),
            d.source,
            <Row className="tight">
              <IconBtn
                label={d.title + " 편집"}
                onClick={(e) => {
                  e.stopPropagation();
                  edit(d);
                }}
              >
                <PenLine />
              </IconBtn>
              <IconBtn
                label={d.title + " 삭제"}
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
            말뭉치 분석
          </Btn>
        </Row>
      </Panel>
      <Method title="자료를 정리하는 방법">
        <p>
          TXT는 파일별로, 표는 본문이 있는 행별로 문서를 구분합니다. 줄이 바뀌면 새 문맥으로 집계합니다. 원문과 주석은 현재 프로젝트에 저장합니다.
        </p>
        <p>
          Aurora 논문 목록(CSV)은 인용 구절, 발행 연도, 출처를 우선 사용합니다. Interpreter 단어장(TSV)은 예문별로 문서를 나누고 표제어별로 묶습니다.
        </p>
        <p>
          집단은 학년, 화자, 시기처럼 연구 질문에 맞게 지정합니다. 문서별 빈도를
          비교할 때는 문서 단위를 일정하게 맞추세요.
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
          title="표의 열 지정"
          close={() => select(null)}
          actions={
            <>
              <Btn onClick={() => select(null)}>취소</Btn>
              <Btn
                look="primary"
                onClick={fromTable}
                disabled={
                  !table.rows.some((r) => r[+table.mapping.body]?.trim())
                }
              >
                미리보기
              </Btn>
            </>
          }
        >
          {table.detail && <b>{table.detail}</b>}
          <p>
            {table.filename} / {table.rows.length.toLocaleString()}행 중 본문{" "}
            {table.rows
              .filter((r) => r[+table.mapping.body]?.trim())
              .length.toLocaleString()}
            개
          </p>
          <div className="grid-2">
            {(["body", "title", "group", "source"] as const).map((k, i) => (
              <Pick
                key={k}
                label={["본문 (필수)", "문서 이름", "집단", "출처"][i]}
                value={table.mapping[k]}
                set={(v) =>
                  select({ ...table, mapping: { ...table.mapping, [k]: v } })
                }
                items={[
                  ...(k === "body" ? [] : [["-1", "자동"] as const]),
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
            <small>
              선택한 본문 열에 내용이 있는 행만 가져옵니다.
            </small>
          )}
          {issue && <InfoBox error>{issue}</InfoBox>}
        </Dialog>
      )}
      {fileBatch && (
        <Dialog
          title="자료 가져오기"
          close={() => batch(null)}
          actions={
            <>
              <Btn onClick={() => batch(null)}>취소</Btn>
              {!demo && (
                <Btn look="danger" onClick={() => commit(fileBatch)}>
                  현재 자료 교체
                </Btn>
              )}
              <Btn
                look="primary"
                onClick={() =>
                  commit(demo ? fileBatch : [...docs, ...fileBatch])
                }
              >
                {demo ? "예제 대신 사용" : "문서 추가"}
              </Btn>
            </>
          }
        >
          <p>
            {fileBatch.length.toLocaleString()}개 문서 /{" "}
            {fileBatch.reduce((n, d) => n + d.body.length, 0).toLocaleString()}
            자
          </p>
          <Grid
            pageSize={4}
            head={["문서", "집단", "본문", "출처"]}
            rows={fileBatch.map((d) => [
              d.title.slice(0, 100),
              d.group.slice(0, 100),
              d.body.slice(0, 260),
              d.source.slice(0, 200),
            ])}
          />
          {!demo && (
            <small>
              교체하면 이전 문서 {docs.length}개는 프로젝트에서 삭제됩니다. 기존 용례는 보존합니다.
            </small>
          )}
          {issue && <InfoBox error>{issue}</InfoBox>}
        </Dialog>
      )}
      {removing && (
        <Dialog
          title="문서를 삭제할까요?"
          close={() => ask(null)}
          actions={
            <>
              <Btn onClick={() => ask(null)}>취소</Btn>
              <Btn
                look="danger"
                onClick={() =>
                  commit(
                    docs.length > 1
                      ? docs.filter((d) => d.id !== removing.id)
                      : [{ ...newDoc(), title: "새 문서" }],
                  )
                }
              >
                삭제
              </Btn>
            </>
          }
        >
          <b>{removing.title}</b>
          <p>기존 용례는 보존합니다.</p>
        </Dialog>
      )}
      {issue && !item && !table && !fileBatch && (
        <InfoBox error>{issue}</InfoBox>
      )}
    </div>
  );
}
