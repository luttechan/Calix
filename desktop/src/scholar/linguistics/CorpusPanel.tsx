import { useRef, useMemo, useEffect, useState, useLayoutEffect } from "react";
import { BookMarked, FileText, BookmarkPlus, Check } from "lucide-react";
import {
  Panel,
  Row,
  Split,
  Field,
  Fields,
  Btn,
  Seg,
  InfoBox,
  Metrics,
  Empty,
  Method,
  CSV,
  Grid,
  Pick,
  useFields,
  useCell,
  useLab,
} from "../kit";
import { ToStats } from "../kit";
import { alertUser, download, type Cell } from "../io";
import { type Document, defaults, type Options, type Output } from "./corpus";
import { type Entry } from "./annotation";
import { Editor, useEntries, insertEntry } from "./AnnotationPanel";
import { useDocuments } from "./Library";

const tasks: [string, string][] = [
  ["kwic", "용례 검색"],
  ["overview", "개요"],
  ["freq", "빈도"],
  ["ngram", "연속어"],
  ["collocation", "연어"],
  ["keyword", "핵심어"],
];
const matchItems: [string, string][] = [
  ["word", "일치"],
  ["contains", "포함"],
  ["prefix", "시작"],
  ["suffix", "끝"],
];
const tokenItems: [string, string][] = [
  ["space", "어절 (양끝 문장부호 제외)"],
  ["raw", "공백 분할 (태그 유지)"],
  ["words", "문자와 숫자"],
  ["grapheme", "글자 단위"],
  ["ko", "한국어 단어 경계"],
  ["ja", "일본어 단어 경계"],
  ["zh", "중국어 단어 경계"],
  ["en", "영어 단어 경계"],
  ["de", "독일어 단어 경계"],
  ["fr", "프랑스어 단어 경계"],
  ["th", "태국어 단어 경계"],
];
function useAnalysis(docs: Document[], options: Options, kind: string) {
  const worker = useRef<Worker | null>(null),
    id = useRef(0);
  const [response, set] = useState<{
    id: number;
    error?: string;
    result?: Output;
  }>({ id: -1 });
  const source = useMemo(
    () => ({
      docs,
      tokenizer: options.tokenizer,
      unicode: options.unicode,
      case: options.case,
      scope: options.scope,
    }),
    [docs, options.tokenizer, options.unicode, options.case, options.scope],
  );
  const previous = useRef<typeof source | null>(null);
  useEffect(() => {
    const w = new Worker(new URL("./corpus.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    w.onmessage = (e) => {
      if (e.data.id === id.current) set(e.data);
    };
    w.onerror = () => {
      set({
        id: id.current,
        error: "말뭉치 분석을 실행할 수 없습니다. 문서 크기를 확인하세요.",
      });
    };
    return () => {
      w.terminate();
      worker.current = null;
      previous.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const seq = ++id.current;
    set((old) => (old.id === -1 ? old : { id: -1 }));
    const t = setTimeout(() => {
      worker.current?.postMessage({
        id: seq,
        docs: source !== previous.current ? docs : undefined,
        options,
        kind,
      });
      previous.current = source;
    }, 110);
    return () => clearTimeout(t);
  }, [source, options, kind]);
  return response.id === id.current ? response : { id: -1 };
}
function Kwic({ r, docs }: { r: Output; docs: Document[] }) {
  const [current, select] = useState<Entry | null>(null);
  const [entries, save] = useEntries();
  const { route } = useLab();
  const sourceMap = new Map(docs.map((d) => [d.id, d]));
  function choose(row: Cell[]) {
    const [left, target, right, title, n, , source, from, to, id] = row;
    const doc = sourceMap.get(String(id));
    if (!doc || doc.body.slice(Number(from), Number(to)) !== target) {
      alertUser("문서가 바뀌었습니다. 다시 검색하세요.", true);
      return;
    }
    const context =
      doc.body.split(/\r\n|\r|\n/)[Number(n) - 1] ||
      String(left) + target + right;
    const existing = entries.find(
      (e) =>
        e.doc === id &&
        e.from === from &&
        e.to === to &&
        e.target === target &&
        e.context === context,
    );
    select(
      existing || {
        id: crypto.randomUUID(),
        context,
        source: String(source || title) + " / " + n + "행",
        from: +from!,
        to: +to!,
        doc: doc.id,
        target: String(target),
        left: "",
        right: "",
        comment: "",
      },
    );
  }
  const saved = new Set(entries.map((e) => [e.doc, e.from, e.to].join(":")));
  return (
    <>
      <Grid
        label="검색한 용례"
        className="kwic-rows"
        head={["왼쪽 문맥", "검색어", "오른쪽 문맥", "문서 / 줄", ""]}
        rows={r.rows.map(([l, s, h, d, n, , src, a, b, id]) => [
          l,
          <mark>{s}</mark>,
          h,
          <small title={String(src)}>
            {d} / {n}
          </small>,
          saved.has([id, a, b].join(":")) ? (
            <Check aria-label="저장됨" size={15} />
          ) : (
            <BookmarkPlus size={15} />
          ),
        ])}
        onRow={(i) => choose(r.rows[i])}
        pageSize={11}
      />
      <Row className="between">
        <small>행 선택 시 원문 조회 및 주석 편집</small>
        <Btn
          onClick={() => route("linguistics", "annotation")}
          icon={<BookMarked />}
        >
          주석 {entries.length}
        </Btn>
      </Row>
      {current && (
        <Editor
          item={current}
          close={() => select(null)}
          save={(v) => {
            save(insertEntry(entries, v));
            select(null);
          }}
        />
      )}
    </>
  );
}
export default function Corpus() {
  const [docs] = useDocuments(),
    { route } = useLab();
  const [f, set, patch] = useFields("corpus", defaults);
  const [type, change] = useCell("analysis", "kwic");
  const kw = type === "kwic",
    coll = type === "collocation",
    stat = type === "overview",
    group = type === "keyword";
  const [pattern, filter] = useCell("pattern", "");
  const groups = useMemo(
    () => Array.from(new Set(docs.map((d) => d.group))),
    [docs],
  );
  const a = groups.includes(f.groupA) ? f.groupA : groups[0],
    b =
      groups.includes(f.groupB) && f.groupB !== a
        ? f.groupB
        : groups.find((g) => g !== a) || "";
  const options = useMemo(
    () => ({
      ...f,
      term: kw || coll ? f.term : pattern,
      groupA: a,
      groupB: b,
      scope: group || !groups.includes(f.scope) ? "" : f.scope,
    }),
    [kw, coll, group, groups, pattern, f, a, b],
  );
  const { error, result: r } = useAnalysis(docs, options, type);
  function query(word: string) {
    patch({ term: word, match: "word" });
    change("kwic");
  }
  const name = tasks.find((z) => z[0] === type)?.[1];
  const [mode, see] = useCell("corpus-view", "table");
  return (
    <Split
      side={295}
      controls={
        <>
          <Panel
            title="분석 단위"
            actions={
              <Btn
                look="tone"
                icon={<FileText />}
                onClick={() => route("linguistics", "library")}
              >
                자료 {docs.length}
              </Btn>
            }
          >
            <Pick
              label="토큰 구분"
              value={f.tokenizer}
              set={(v) => set("tokenizer", v)}
              items={tokenItems}
            />
            <Seg
              label="유니코드 정규화"
              items={[
                ["NFC", "NFC"],
                ["NFKC", "NFKC"],
                ["raw", "원문"],
              ]}
              value={f.unicode}
              set={(v) => set("unicode", v)}
            />
            <Seg
              label="대소문자"
              items={[
                ["fold", "소문자 통일"],
                ["keep", "대소문자 구분"],
              ]}
              value={f.case}
              set={(v) => set("case", v)}
            />
            {group ? (
              <>
                <Pick
                  label="집단 A"
                  items={groups}
                  value={a}
                  set={(v) => set("groupA", v)}
                />
                <Pick
                  label="집단 B"
                  items={groups.filter((g) => g !== a)}
                  value={b}
                  set={(v) => set("groupB", v)}
                />
              </>
            ) : (
              <Pick
                label="집단"
                items={[["", "전체"], ...groups]}
                value={options.scope}
                set={(v) => set("scope", v)}
              />
            )}
          </Panel>
          <Panel title={name + " 조건"}>
            {kw || coll ? (
              <>
                <Field
                  label={coll ? "중심어" : "검색어"}
                  value={f.term}
                  set={(v) => set("term", v)}
                  maxLength={500}
                />
                <Seg
                  label="일치 기준"
                  items={matchItems}
                  value={f.match}
                  set={(v) => set("match", v)}
                />
                <Fields
                  fields={f}
                  set={set}
                  items={[
                    ["left", "왼쪽 토큰"],
                    ["right", "오른쪽 토큰"],
                  ]}
                />
                {kw ? (
                  <Pick
                    label="정렬"
                    value={f.order}
                    set={(v) => set("order", v)}
                    items={[
                      ["natural", "문서 순서"],
                      ["left", "바로 왼쪽 어형"],
                      ["right", "바로 오른쪽 어형"],
                    ]}
                  />
                ) : (
                  <Pick
                    label="정렬"
                    value={f.sort}
                    set={(v) => set("sort", v)}
                    items={["logDice", "PMI", ["count", "공기 횟수"]]}
                  />
                )}
              </>
            ) : stat ? (
              <Field
                label="MATTR 창 길이"
                value={f.window}
                set={(v) => set("window", v)}
                unit="토큰"
              />
            ) : group ? null : (
              <>
                {type === "ngram" && (
                  <Pick
                    label="연속 토큰 수"
                    items={["2", "3", "4", "5", "6", "7", "8"]}
                    value={f.ngram}
                    set={(v) => set("ngram", v)}
                  />
                )}
                <Field
                  label="포함할 문자열"
                  placeholder="전체"
                  value={pattern}
                  set={filter}
                />
              </>
            )}
            {!kw && !stat && (
              <Field
                label={
                  coll
                    ? "최소 공기 횟수"
                    : group
                      ? "최소 합산 빈도"
                      : "최소 빈도"
                }
                value={f.count}
                set={(v) => set("count", v)}
              />
            )}
            {!stat && (
              <Pick
                label="결과 행 한도"
                value={f.limit}
                items={["500", "5000", "15000", "30000"]}
                set={(v) => set("limit", v)}
              />
            )}
          </Panel>
          <Method title="토큰 구분과 경계">
            <p>
              한국어 어절은 공백에서 나누고 양끝의 문장부호를 뺍니다. 조사와
              어미도 포함합니다. 형태소 경계는 미리 분절한 자료를 ‘공백 분할’로
              읽으세요.
            </p>
            <p>
              언어별 단어 경계는 WebView2의 Intl.Segmenter를 사용합니다. 재현할
              때 같은 실행 환경과 설정을 사용하세요. 줄 경계를 넘는 검색은 하지
              않습니다.
            </p>
          </Method>
        </>
      }
    >
      <Panel className="corpus-top">
        <Seg label="말뭉치 분석" items={tasks} value={type} set={change} />
      </Panel>
      {error ? (
        <InfoBox error>{error}</InfoBox>
      ) : r && r.type === type ? (
        <>
          <Metrics rows={r.metrics} />
          <Panel
            title={name}
            sub={
              "문서 " +
              r.docs.toLocaleString() +
              "개 / 토큰 " +
              r.words.toLocaleString() +
              "개 / 어형 " +
              r.types.toLocaleString() +
              "개"
            }
            actions={
              <>
                <ToStats
                  title={name || "말뭉치"}
                  head={r.headers}
                  rows={r.rows}
                  detail={r.meta}
                />
                <CSV name={type} rows={[r.headers, ...r.rows]} />
                <Btn
                  onClick={() =>
                    void download(
                      type + "-settings",
                      "json",
                      JSON.stringify(
                        {
                          kind: type,
                          software: "Calix Scholar 1.0",
                          engine: navigator.userAgent,
                          options,
                          method: r.meta,
                          words: r.words,
                          documents: docs.map(
                            ({ id, title, group, source }) => ({
                              id,
                              title,
                              group,
                              source,
                            }),
                          ),
                          matches: r.total,
                          exported: r.rows.length,
                        },
                        null,
                        2,
                      ),
                    )
                  }
                >
                  조건 저장
                </Btn>
              </>
            }
          >
            {r.total > r.rows.length && (
              <InfoBox>
                전체 {r.total.toLocaleString()}행 중 상위{" "}
                {r.rows.length.toLocaleString()}행까지 표시하고 내보냅니다.
              </InfoBox>
            )}
            {kw ? (
              <Kwic r={r} docs={docs} />
            ) : (
              <>
                {!stat && (
                  <Row className="between">
                    <small>단어를 클릭하면 실제 용례를 엽니다.</small>
                    <Seg
                      label="결과 보기"
                      items={[
                        ["table", "표"],
                        ["chart", "그래프"],
                      ]}
                      value={mode}
                      set={see}
                    />
                  </Row>
                )}
                {!stat && mode === "chart" ? (
                  <div className="frequency-bars">
                    {r.rows.slice(0, 18).map((row, i) => {
                      const c = group
                          ? 6
                          : coll && f.sort !== "count"
                            ? f.sort === "PMI"
                              ? 5
                              : 4
                            : 1,
                        x = Number(row[c]),
                        max = Math.max(
                          1,
                          ...r.rows
                            .slice(0, 18)
                            .map((r) => Math.abs(Number(r[c]))),
                        );
                      return (
                        <button key={i} onClick={() => query(String(row[0]))}>
                          <span>{row[0]}</span>
                          <span>
                            <i
                              style={{
                                width: (Math.abs(x) / max) * 100 + "%",
                                background: x < 0 ? "#c96741" : undefined,
                              }}
                            />
                          </span>
                          <b>{Number(x.toFixed(3))}</b>
                        </button>
                      );
                    })}
                    <small>
                      상위 18개 / {group ? "G²" : coll ? f.sort : "빈도"}
                    </small>
                  </div>
                ) : (
                  <Grid
                    label={name}
                    rows={r.rows}
                    head={r.headers}
                    pageSize={14}
                    onRow={
                      stat ? undefined : (i) => query(String(r.rows[i][0]))
                    }
                  />
                )}
              </>
            )}
          </Panel>
          <Method title="집계 기준" open>
            {r.meta}
          </Method>
        </>
      ) : (
        <div aria-busy="true">
          <Empty>분석 중</Empty>
        </div>
      )}
    </Split>
  );
}
