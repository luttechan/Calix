import { tx } from "../labels";
import { useState, useMemo, useRef } from "react";
import { Undo2, Download, ImageDown, CodeXml } from "lucide-react";
import {
  Panel,
  Row,
  Field,
  Btn,
  FileBtn,
  Dialog,
  InfoBox,
  IconBtn,
  Metrics,
  Method,
  Grid,
  Pick,
  Check,
  useCell,
  DataTable,
  Pager,
  Copy,
} from "../kit";
import { readText, download, saveVector, copy, report } from "../io";
import { attempt } from "../math/numeric";
import {
  changeTree,
  draft,
  forest,
  treeLayout,
  surface,
  compareWords,
  parseTree,
  serialize,
  widthFor,
  type Branch,
} from "./trees";
import {
  parseConllu,
  serializeUD,
  updateUD,
  dependencySummary,
  lanes,
  example,
  head,
  upos,
  type Sentence,
  type Word,
} from "./conllu";
import { EdgeSearch } from "./EdgeSearch";
import { splitCite } from "./corpus";
function Picture({
  tree,
  edit,
  align,
  fit,
  refPic,
}: {
  tree: Branch;
  edit: (n: Branch, path: number[]) => void;
  align: boolean;
  fit: boolean;
  refPic: React.RefObject<SVGSVGElement | null>;
}) {
  const { width, height, nodes, links } = treeLayout(tree, align);
  return (
    <div className="tree-paper">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        ref={refPic}
        viewBox={`0 0 ${width} ${height}`}
        width={fit ? "100%" : width}
        height={fit ? undefined : height}
        style={{ maxWidth: fit ? width : undefined }}
        role="img"
        aria-label={tx("통사 수형도")}
      >
        <g
          fontFamily="Segoe UI, Malgun Gothic, sans-serif"
          fontSize={15}
          textAnchor="middle"
        >
          {links.map(([x, y, x2, y2], i) => (
            <path
              key={i}
              d={`M${x} ${y}L${x2} ${y2}`}
              fill="none"
              stroke="#6e829f"
              strokeWidth="1.6"
            />
          ))}
          {nodes.map(({ n, path, x, y, w, wordY }, i) => (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={tx("{0} 마디 편집 {1}", n.label, n.word || "")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") edit(n, path);
              }}
              onClick={() => edit(n, path)}
              style={{ cursor: "pointer" }}
            >
              {n.word !== undefined && (
                <>
                  <line
                    x1={x}
                    x2={x}
                    y1={y + 12}
                    y2={wordY - 16}
                    stroke="#8191a7"
                    strokeWidth={1.3}
                  />
                  <text x={x} y={wordY} fontWeight="600" fill="#172c4b">
                    {n.word}
                  </text>
                </>
              )}
              <rect
                x={x - w / 2}
                width={w}
                y={y - 13}
                height={26}
                rx={7}
                fill={
                  i === 0
                    ? "#3e43a1"
                    : n.word === undefined
                      ? "#eae8ff"
                      : "#eef4f9"
                }
              />
              <text
                x={x}
                y={y + 5}
                fill={
                  !i ? "white" : n.word === undefined ? "#4f40a2" : "#24587e"
                }
                fontWeight="650"
              >
                {n.label}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
const baseSentence = "The student read a book.";
const initial = {
  src: baseSentence,
  raw: "(S (NP (DET The) (N student))\n   (VP (V read) (NP (DET a) (N book)))\n   (PUNC .))",
  origin: "manual",
};
export function Constituency() {
  const [text, set] = useCell("treeText", baseSentence),
    [cite, ref] = useCell("treeCitation", "");
  const [data, save] = useCell("tree", initial);
  const [align, toggle] = useCell("alignTree", true),
    [fit, change] = useCell("fitTree", false);
  const [saved, stack] = useState<(typeof initial)[]>([]);
  const [edit, mark] = useState<{
    label: string;
    word?: string;
    path: number[];
  } | null>(null);
  const [issue, warn] = useState("");
  const tree = useMemo(() => attempt(() => parseTree(data.raw)), [data.raw]);
  const pic = useRef<SVGSVGElement>(null);
  const dirty = data.src !== text;
  const leafText = tree.ok ? surface(tree.value) : "";
  const mismatch = tree.ok && !compareWords(leafText, text);
  function update(next: typeof data) {
    stack((s) => [data, ...s.slice(0, 24)]);
    save(next);
    warn("");
  }
  function auto() {
    try {
      update({ src: text, raw: draft(text), origin: "draft" });
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function rewrite(s: string) {
    update({ src: text, origin: "manual", raw: s });
  }
  function undo() {
    if (saved.length) {
      save(saved[0]);
      stack(saved.slice(1));
      warn("");
    }
  }
  return (
    <div className="stack">
      <Panel
        title={tx("분석 문장")}
        actions={
          <>
            <FileBtn
              accept=".txt,.mrg,.tree"
              onFiles={async ([f]) => {
                const root = parseTree(await readText(f, 1));
                rewrite(serialize(root));
              }}
            >
              {tx("괄호식 열기")}
            </FileBtn>
            <Btn look="primary" onClick={auto}>
              {tx("수형도 초안")}
            </Btn>
          </>
        }
      >
        <Row className="bottom">
          <Field
            label={tx("문장")}
            area={2}
            value={text}
            set={(s) => {
              const c = splitCite(s);
              set(c.text);
              if (c.source) ref(c.source);
            }}
            style={{ flex: 3 }}
          />
          <Field label={tx("출처")} value={cite} set={ref} style={{ flex: 1 }} />
        </Row>
        {issue && <InfoBox error>{issue}</InfoBox>}
        {mismatch && (
          <Row>
            <small>{tx("현재 수형도의 단어열이 입력 문장과 다릅니다.")}</small>
            <Btn
              look="tone"
              onClick={() => {
                set(leafText);
                save({ ...data, src: leafText });
                warn("");
              }}
            >
              {tx("말단 단어로 문장 채우기")}
            </Btn>
          </Row>
        )}
        {dirty && !mismatch && (
          <InfoBox>{tx("입력 문장 변경. 수형도 갱신 필요.")}</InfoBox>
        )}
      </Panel>
      <Panel
        title={tx("구성 성분 구조")}
        sub={
          data.origin === "draft"
            ? tx("규칙 기반 분석 초안. 마디 선택 시 범주와 단어 수정")
            : tx("마디를 눌러 범주와 단어를 편집합니다.")
        }
        actions={
          <>
            <Check label={tx("말단 정렬")} checked={align} set={toggle} />
            <Check label={tx("폭 맞춤")} checked={fit} set={change} />
            <Btn
              disabled={!tree.ok}
              icon={<ImageDown />}
              onClick={() =>
                saveVector(pic.current!, "constituents").catch(report)
              }
            >
              PNG
            </Btn>
            <Btn
              disabled={!tree.ok}
              onClick={() =>
                saveVector(pic.current!, "constituents", "svg").catch(report)
              }
            >
              SVG
            </Btn>
            <Btn
              disabled={!tree.ok}
              icon={<CodeXml />}
              onClick={() => tree.ok && copy(forest(tree.value))}
            >
              LaTeX
            </Btn>
          </>
        }
      >
        {tree.ok ? (
          <Picture
            tree={tree.value}
            refPic={pic}
            edit={(n, path) => mark({ label: n.label, word: n.word, path })}
            fit={fit}
            align={align}
          />
        ) : (
          <InfoBox error>{tree.error}</InfoBox>
        )}
      </Panel>
      <Panel
        title={tx("괄호식")}
        actions={
          <>
            <IconBtn
              disabled={!saved.length}
              label={tx("이전 편집으로")}
              onClick={undo}
            >
              <Undo2 />
            </IconBtn>
            <Btn
              disabled={!tree.ok}
              onClick={() => tree.ok && rewrite(serialize(tree.value))}
            >
              {tx("들여쓰기")}
            </Btn>
            <Copy value={data.raw} />
            <Btn
              icon={<Download />}
              onClick={() => void download("syntax", "txt", data.raw)}
            >
              TXT
            </Btn>
          </>
        }
      >
        <Field
          label={tx("구조 편집")}
          area={5}
          mono
          value={data.raw}
          set={rewrite}
          help={tx("(범주 단어) 또는 (범주 (하위 범주 단어) …) 형식입니다. 괄호가 들어간 단어는 큰따옴표로 묶으세요.")}
        />
        <small data-record="tree">
          {(mismatch ? tx("수형도 말단 단어 (원문 확인)") : tx("수형도 말단 단어")) +
            " = " +
            leafText}
          {data.origin === "draft" ? (" " + tx("/ 미교정 초안")) : ""}
        </small>
      </Panel>
      <Method title={tx("분석 방법")}>
        <p>
          {tx("영어, 한국어, 일본어 구구조 규칙으로 분석한 초안입니다. 생략, 중의성, 구 경계와 품사는 검토가 필요합니다. 괄호식에는 다른 언어의 범주명도 사용할 수 있습니다.")}
        </p>
        <p>
          {tx("LaTeX 조각은 forest 패키지용입니다. 한글 문서에는 한글 글꼴 설정이 필요합니다.")}
        </p>
      </Method>
      {edit && tree.ok && (
        <Dialog
          title={tx("마디 편집")}
          close={() => mark(null)}
          actions={
            <>
              <Btn onClick={() => mark(null)}>{tx("취소")}</Btn>
              <Btn
                look="primary"
                disabled={
                  !edit.label.trim() ||
                  (edit.word !== undefined && !edit.word.trim())
                }
                onClick={() => {
                  rewrite(
                    serialize(
                      changeTree(
                        tree.value,
                        edit.path,
                        edit.label.trim(),
                        edit.word,
                      ),
                    ),
                  );
                  mark(null);
                }}
              >
                {tx("적용")}
              </Btn>
            </>
          }
        >
          <Field
            label={tx("범주")}
            value={edit.label}
            set={(label) => mark({ ...edit, label })}
            maxLength={140}
          />
          {edit.word !== undefined && (
            <Field
              label={tx("말단")}
              value={edit.word}
              set={(word) => mark({ ...edit, word })}
              maxLength={140}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}
function Arcs({
  sentence,
  edit,
  refPic,
}: {
  sentence: Sentence;
  edit: (w: Word) => void;
  refPic: React.RefObject<SVGSVGElement | null>;
}) {
  const words = sentence.words,
    arcs = lanes(words);
  let x = 20;
  const pos = words.map((w) => {
    const width = Math.max(108, widthFor(w.form) + 33, widthFor(w.rel) + 38);
    x += width;
    return x - width / 2;
  });
  const y = 86 + 42 * Math.max(0, ...arcs.map((a) => a.i)),
    h = y + 94,
    width = x + 20;
  const root = pos[words.findIndex((w) => w.head === 0)];
  return (
    <div className="tree-paper">
      <svg
        ref={refPic}
        role="img"
        aria-label={tx("의존 구조")}
        width={width}
        height={h}
        viewBox={`0 0 ${width} ${h}`}
      >
        <g
          fontSize={14}
          fontFamily="Segoe UI, Malgun Gothic, sans-serif"
          textAnchor="middle"
          fill="#334566"
        >
          <text x={root} y="19" fontSize="13" fill="#6753bb" fontWeight="700">
            ROOT
          </text>
          <line
            x1={root}
            x2={root}
            y1={24}
            y2={y - 7}
            stroke="#665aba"
            strokeDasharray="4 3"
          />
          <path d={`M${root - 4} ${y - 10}l4 8 4 -8Z`} fill="#665aba" />
          {arcs.map(({ w, i }) => {
            const sign = Math.sign(w.id - w.head),
              start = pos[w.head - 1] + sign * (11 + (i % 4) * 4),
              end = pos[w.id - 1],
              top = y - 33 - 42 * i,
              middle = (start + end) / 2;
            return (
              <g key={w.id}>
                <path
                  d={`M${start} ${y - 2}V${top + 12}q0 -12 ${sign * 12} -12H${end - sign * 12}q${sign * 12} 0 ${sign * 12} 12V${y - 8}`}
                  stroke="#7388af"
                  fill="none"
                  strokeWidth="1.6"
                />
                <path d={`M${end - 4} ${y - 11}l4 9 4 -9Z`} fill="#425984" />
                <rect
                  x={middle - widthFor(w.rel) / 2 - 5}
                  y={top - 16}
                  width={widthFor(w.rel) + 10}
                  height={19}
                  fill="white"
                />
                <text x={middle} y={top - 2} fontWeight="580">
                  {w.rel}
                </text>
              </g>
            );
          })}
          {words.map((w, i) => (
            <g
              role="button"
              tabIndex={0}
              key={w.id}
              aria-label={tx("{0} 편집", w.form)}
              style={{ cursor: "pointer" }}
              onClick={() => edit(w)}
              onKeyDown={(e) => {
                if (e.key === "Enter") edit(w);
              }}
            >
              <rect
                x={pos[i] - widthFor(w.form) / 2 - 10}
                y={y}
                width={widthFor(w.form) + 20}
                height={30}
                rx={6}
                fill="#f0edff"
              />
              <text
                x={pos[i]}
                y={y + 21}
                fontSize="16"
                fontWeight="bold"
                fill="#342d7d"
              >
                {w.form}
              </text>
              <text x={pos[i]} y={y + 49}>
                {w.pos}
              </text>
              <text x={pos[i]} y={y + 69} fill="#637b93" fontSize="12">
                {w.id}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
function EditWord({
  word,
  s,
  save,
  close,
}: {
  word: Word;
  s: Sentence;
  save: (c: { [n: number]: string }) => void;
  close: () => void;
}) {
  const [cs, set] = useState([...s.rows[word.row]]);
  const patch = (i: number, t: string) =>
    set(cs.map((v, k) => (k === i ? t : v)));
  return (
    <Dialog
      title={word.id + "　" + word.form}
      close={close}
      actions={
        <>
          <Btn onClick={close}>{tx("취소")}</Btn>
          <Btn
            look="primary"
            disabled={cs.some((s) => !s.trim() || /[\r\n\t]/.test(s))}
            onClick={() => save(Object.fromEntries(cs.map((v, i) => [i, v])))}
          >
            {tx("적용")}
          </Btn>
        </>
      }
    >
      <div className="fields">
        {cs.map((val, i) =>
          !i ? null : i === 3 ? (
            <Pick
              key={i}
              label="UPOS"
              value={val}
              set={(s) => patch(i, s)}
              items={upos}
            />
          ) : i === 6 ? (
            <Pick
              key={i}
              label="HEAD"
              value={val}
              set={(s) => patch(i, s)}
              items={[
                ["0", "0 ROOT"],
                ...s.words
                  .filter((w) => w.id !== word.id)
                  .map((w) => [String(w.id), w.id + " " + w.form] as const),
              ]}
            />
          ) : (
            <Field
              key={i}
              label={head[i]}
              value={val}
              set={(s) => patch(i, s)}
            />
          ),
        )}
      </div>
      <small>
        {tx("지배소와 의존 관계는 함께 지정하세요. FORM을 수정한 경우 원자료의 # text도 확인하세요.")}
      </small>
    </Dialog>
  );
}
export function Dependencies() {
  const [raw, set] = useCell("ud", example),
    [index, to] = useCell("udNumber", 0);
  const [previous, before] = useState(""),
    [editing, edit] = useState<Word | null>(null),
    [filter, find] = useState("");
  const [skip, toggle] = useCell("udSkipPunct", true);
  const [code, see] = useState(false);
  const pic = useRef<SVGSVGElement>(null);
  const calc = useMemo(() => attempt(() => parseConllu(raw)), [raw]);
  function write(s: string) {
    before(raw);
    set(s);
    edit(null);
  }
  if (!calc.ok)
    return (
      <Panel title="CoNLL-U">
        <InfoBox error>{calc.error}</InfoBox>
        <Field area={6} mono label={tx("자료")} value={raw} set={set} />
        <Btn onClick={() => set(previous || example)}>{tx("이전본 열기")}</Btn>
      </Panel>
    );
  const list = calc.value,
    k = Math.max(0, Math.min(list.length - 1, Math.floor(index))),
    s = list[k];
  const info = dependencySummary(list, skip);
  const valid = !s.errors.length;
  const ok = valid && s.words.length <= 140;
  const firstIssue = list.findIndex((z) => z.errors.length > 0);
  const matched = filter
    ? list
        .map((q, i) => ({ q, i }))
        .filter(({ q }) => q.text.includes(filter) || q.id.includes(filter))
    : [];
  return (
    <div className="stack">
      <Panel
        title="Universal Dependencies"
        actions={
          <>
            <IconBtn
              label={tx("이전 편집으로")}
              disabled={!previous}
              onClick={() => write(previous)}
            >
              <Undo2 />
            </IconBtn>
            <FileBtn
              accept=".conllu,.txt,.tsv"
              onFiles={async ([f]) => {
                const body = await readText(f, 9);
                parseConllu(body);
                write(body);
                to(0);
                find("");
              }}
            >
              {tx("CoNLL-U 열기")}
            </FileBtn>
            <Btn
              onClick={() =>
                void download("treebank", "conllu", serializeUD(list))
              }
              icon={<Download />}
              disabled={!!info.skipped}
            >
              {tx("저장")}
            </Btn>
          </>
        }
      >
        <Row className="between">
          <input
            aria-label={tx("문장 찾기")}
            value={filter}
            style={{ maxWidth: 320 }}
            placeholder={tx("문장 또는 sent_id")}
            onChange={(e) => find(e.target.value)}
          />
          <Pager page={k} count={list.length} set={to} />
        </Row>
        {filter && (
          <Grid
            head={[tx("번호"), "ID", tx("문장")]}
            pageSize={5}
            rows={matched.map(({ q, i }) => [i + 1, q.id, q.text])}
            onRow={(i) => {
              to(matched[i].i);
              find("");
            }}
          />
        )}
        {firstIssue >= 0 && (
          <Row>
            <Btn onClick={() => to(firstIssue)}>{tx("첫 오류로")}</Btn>
            <small>{tx("오류 문장 {0}개를 통계에서 제외했습니다.", info.skipped)}</small>
          </Row>
        )}
        <div data-record="ud">
          <small>sent_id　{s.id}</small>
          <h3>{s.text}</h3>
        </div>
        {valid ? (
          ok ? (
            <Arcs sentence={s} edit={edit} refPic={pic} />
          ) : (
            <InfoBox>{tx("140개 단어를 넘는 문장은 표로 확인하세요.")}</InfoBox>
          )
        ) : (
          <InfoBox error>{s.errors.join(" / ")}</InfoBox>
        )}
        <Row className="between">
          <Row>
            <Btn onClick={() => see(!code)}>
              {code ? tx("원자료 접기") : tx("원자료 편집")}
            </Btn>
            <Btn
              icon={<ImageDown />}
              disabled={!ok}
              onClick={() =>
                saveVector(pic.current!, "dependencies").catch(report)
              }
            >
              PNG
            </Btn>
            <Btn
              disabled={!ok}
              onClick={() =>
                saveVector(pic.current!, "dependencies", "svg").catch(report)
              }
            >
              SVG
            </Btn>
          </Row>
        </Row>
        {code && (
          <Field
            label={tx("CoNLL-U 전체 원자료")}
            mono
            area={9}
            value={raw}
            set={set}
          />
        )}
        <Grid
          label={tx("의존 관계 표")}
          head={head}
          rows={s.words.map((w) => s.rows[w.row])}
          onRow={(i) => edit(s.words[i])}
        />
      </Panel>
      <Metrics
        rows={[
          [tx("포함 문장"), list.length - info.skipped],
          [tx("의존 관계"), info.n],
          [tx("평균 의존 거리"), info.distance ?? "—"],
        ]}
      />
      <Check
        label={tx("문장부호(PUNCT)를 의존어 집계에서 제외")}
        checked={skip}
        set={toggle}
      />
      <EdgeSearch
        list={list}
        skip={skip}
        go={(idx) => {
          to(idx);
          find("");
          requestAnimationFrame(() =>
            document
              .querySelector('[data-record="ud"]')
              ?.scrollIntoView({ block: "center" }),
          );
        }}
      />
      <DataTable
        title={tx("관계별 의존 거리")}
        name="dependencies"
        head={[tx("관계"), tx("건수"), tx("평균 거리"), tx("선행 의존어"), tx("후행 의존어")]}
        rows={info.rows}
        expand
      />
      <Method title={tx("주석 형식과 통계")}>
        <p>
          {tx("UTF-8, 탭 구분 10열 기준입니다. 기본 의존 트리의 번호, 지배소 범위, 단일 루트, 순환, UPOS 등을 확인합니다. 언어별 규약과 강화 의존 그래프 전체를 검증하지는 않습니다.")}
        </p>
        <p>
          {tx("문장 주석, 다단어 토큰과 빈 노드는 저장할 때 유지합니다. 거리는 기본 트리의 정수 ID 차의 절댓값입니다. 문장부호를 제외해도 원래 번호는 유지하며 루트 간선은 세지 않습니다.")}
        </p>
      </Method>
      {editing && (
        <EditWord
          word={editing}
          s={s}
          close={() => edit(null)}
          save={(c) => write(updateUD(list, k, editing.row, c))}
        />
      )}
    </div>
  );
}
