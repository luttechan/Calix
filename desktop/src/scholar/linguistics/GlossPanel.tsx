import { tx } from "../labels";
import { useRef, useState, useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Panel,
  Row,
  Field,
  Btn,
  Seg,
  FileBtn,
  Dialog,
  InfoBox,
  IconBtn,
  Metrics,
  Empty,
  Method,
  CSV,
  Grid,
  Pick,
  Check,
  useFields,
  useCell,
  DataTable,
  Copy,
} from "../kit";
import { alertUser, readText } from "../io";
import { attempt } from "../math/numeric";
import {
  alignGloss,
  baseGloss,
  type Gloss,
  tags,
  ipaGroups,
  minimalPairs,
} from "./gloss";
import { splitCite } from "./corpus";
const empty = { source: "", surface: "", seg: "", gloss: "", translation: "" };
const validGloss = (v: any) =>
  Array.isArray(v) &&
  v.length <= 1000 &&
  v.every(
    (x: any) => x && Object.keys(empty).every((k) => typeof x[k] === "string"),
  );
export function Glossing() {
  const [g, set, patch] = useFields("glossInput", baseGloss);
  const [glosses, keep] = useCell<Gloss[]>("glosses", [], validGloss);
  const [question, ask] = useState(-1);
  function add() {
    if (glosses.length >= 1000) {
      alertUser(tx("예문은 프로젝트당 1,000개까지 보관합니다."), true);
      return;
    }
    keep([g, ...glosses]);
    alertUser(tx("예문을 보관했습니다."));
  }
  const aligned = attempt(() => alignGloss(g)),
    ready = aligned.ok && !aligned.value.errors;
  return (
    <div className="stack">
      <Panel
        title={tx("형태소 대역")}
        actions={
          <>
            <Btn onClick={() => patch(empty)}>{tx("입력 비우기")}</Btn>
            <Btn icon={<Plus />} look="primary" disabled={!ready} onClick={add}>
              {tx("예문 보관")}
            </Btn>
          </>
        }
      >
        <Row className="bottom">
          <Field
            label={tx("원문")}
            value={g.surface}
            style={{ flex: 2 }}
            set={(s) => {
              const { text, source } = splitCite(s);
              patch({ surface: text, source: source || g.source });
            }}
          />
          <Field label={tx("출처")} value={g.source} set={(s) => set("source", s)} />
        </Row>
        <div className="grid-2">
          <Field
            label={tx("형태소 분절")}
            value={g.seg}
            set={(s) => set("seg", s)}
            area={2}
          />
          <Field
            label={tx("글로스")}
            value={g.gloss}
            set={(s) => set("gloss", s)}
            area={2}
          />
        </div>
        <Field
          label={tx("번역")}
          value={g.translation}
          set={(s) => set("translation", s)}
        />
      </Panel>
      {!aligned.ok ? (
        <InfoBox error>{aligned.error}</InfoBox>
      ) : (
        <>
          <Panel
            title={tx("정렬 결과")}
            actions={
              <>
                <Copy
                  label={tx("예문 복사")}
                  value={[g.surface, g.seg, g.gloss, g.translation, g.source]
                    .filter(Boolean)
                    .join("\n")}
                />
                <CSV
                  name="gloss"
                  rows={[
                    [tx("어절"), tx("풀이"), tx("검사")],
                    ...aligned.value.rows.map((q) => [
                      q.form,
                      q.meaning,
                      q.issue,
                    ]),
                  ]}
                />
              </>
            }
          >
            {g.surface && <b>{g.surface}</b>}
            <div className="interlinear" data-record="gloss">
              {aligned.value.rows.map((r, i) => (
                <div className={r.issue ? "mistake" : ""} key={i}>
                  <span>{r.form || "—"}</span>
                  <span>{r.meaning || "—"}</span>
                  {r.issue && <small>{r.issue}</small>}
                </div>
              ))}
            </div>
            <p>{g.translation}</p>
            <small>{g.source}</small>
            {aligned.value.errors > 0 ? (
              <InfoBox error>
                {tx("어절 {0}개의 대응을 확인하세요.", aligned.value.errors)}
              </InfoBox>
            ) : (
              <small>
                {tx("{0}어절 / 분절 {1}개", aligned.value.rows.length, aligned.value.morphemes)}
              </small>
            )}
            <Row>
              {aligned.value.abbr.map((x) => (
                <span className="gloss-label" key={x}>
                  <b>{x}</b> {tags[x] ? tx(tags[x]) : tx("사용자 약호")}
                </span>
              ))}
            </Row>
          </Panel>
        </>
      )}
      <Panel
        title={tx("보관한 예문  {0}", glosses.length)}
        actions={
          <CSV
            name="interlinear"
            rows={[
              [tx("원문"), tx("분절"), tx("글로스"), tx("번역"), tx("출처")],
              ...glosses.map((x) => [
                x.surface,
                x.seg,
                x.gloss,
                x.translation,
                x.source,
              ]),
            ]}
          />
        }
      >
        {glosses.length ? (
          <Grid
            pageSize={8}
            head={[tx("원문"), tx("글로스"), tx("출처"), ""]}
            rows={glosses.map((x, i) => [
              x.surface || x.seg,
              x.gloss,
              x.source,
              <Row className="tight">
                <Btn onClick={() => patch(x)}>{tx("열기")}</Btn>
                <IconBtn label={tx("예문 삭제")} onClick={() => ask(i)}>
                  <Trash2 />
                </IconBtn>
              </Row>,
            ])}
          />
        ) : (
          <Empty>{tx("저장한 예문 없음")}</Empty>
        )}
      </Panel>
      <Method title={tx("라이프치히 표기 기준")}>
        <p>
          {tx("공백은 어절, 하이픈(-)은 형태소, 등호(=)는 접어, 물결표(~)는 중첩 경계로 봅니다. 한 형태소에 여러 문법 범주를 표시할 때는 마침표를 사용합니다. 예를 들면 3.SG입니다.")}
        </p>
        <p>
          {tx("이 검사는 분절과 글로스의 경계만 비교합니다. 약호와 분석의 타당성은 연구자가 판단합니다.")}
        </p>
      </Method>
      {question >= 0 && (
        <Dialog
          title={tx("보관한 예문을 삭제할까요?")}
          close={() => ask(-1)}
          actions={
            <>
              <Btn onClick={() => ask(-1)}>{tx("취소")}</Btn>
              <Btn
                look="danger"
                onClick={() => {
                  keep(glosses.filter((_, i) => i !== question));
                  ask(-1);
                }}
              >
                {tx("삭제")}
              </Btn>
            </>
          }
        >
          <p>{glosses[question]?.seg}</p>
          <p>{tx("되돌릴 수 없습니다.")}</p>
        </Dialog>
      )}
    </div>
  );
}
const words = () => tx("단어,전사") +
  "\npin,pɪn\nbin,bɪn\npen,pɛn\nten,tɛn\nsin,sɪn\nsing,sɪŋ\nship,ʃɪp\nsheep,ʃiːp\nchip,t͡ʃɪp";
export function IPA() {
  const [s, change] = useCell("ipa", "t͡ʃɪp"),
    [group, pick] = useCell("ipaGroup", "자음");
  const [raw, set] = useCell("ipaList", words()),
    [stress, toggle] = useCell("stress", false),
    [mode, manual] = useCell("segments", false);
  const [contrast, filter] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const target = useRef<"raw" | "s">("s");
  const list = useRef<HTMLTextAreaElement>(null);
  function symbol(a: string) {
    const isText = target.current === "s",
      field = isText ? ref.current : list.current;
    if (!field) return;
    const v = isText ? s : raw,
      from = field.selectionStart ?? v.length,
      to = field.selectionEnd ?? from;
    (isText ? change : set)(v.slice(0, from) + a + v.slice(to));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(from + a.length, from + a.length);
    });
  }
  const result = useMemo(
    () => attempt(() => minimalPairs(raw, stress, mode)),
    [raw, stress, mode],
  );
  const pairs = result.ok
    ? result.value.results.filter(
        (row) => !contrast || contrast === [row[4], row[5]].sort().join(" ∼ "),
      )
    : [];
  return (
    <div className="stack">
      <Panel
        title={tx("IPA 전사")}
        sub={tx("입력칸이나 단어 목록에 커서를 놓고 발음 기호를 선택하세요.")}
        actions={
          <>
            <Btn onClick={() => change(s.normalize("NFC"))}>NFC</Btn>
            <Btn onClick={() => change(s.normalize("NFD"))}>NFD</Btn>
            <Copy value={s} />
          </>
        }
      >
        <input
          className="ipa-input"
          aria-label={tx("IPA 전사")}
          ref={ref}
          value={s}
          spellCheck={false}
          onFocus={() => (target.current = "s")}
          onChange={(e) => change(e.target.value)}
        />
        <small data-record="ipa">
          {[...s]
            .map(
              (a) =>
                "U+" +
                a.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0"),
            )
            .join("　")}
        </small>
        <Seg
          label={tx("기호 분류")}
          value={group}
          set={pick}
          items={Object.keys(ipaGroups).map(k => [k, tx(k)] as const)}
        />
        <div className="ipa-keys">
          {(ipaGroups[group] || ipaGroups["자음"]).map((a, i) => (
            <button
              key={i}
              onMouseDown={(e) => e.preventDefault()}
              title={[...a]
                .map((x) => "U+" + x.codePointAt(0)?.toString(16).toUpperCase())
                .join(" ")}
              onClick={() => symbol(a)}
            >
              {/^\p{M}/u.test(a) ? "◌" + a : a}
            </button>
          ))}
        </div>
      </Panel>
      <div className="grid-2">
        <Panel
          title={tx("단어 목록")}
          actions={
            <FileBtn
              accept=".csv,.txt,.tsv"
              onFiles={async ([f]) => {
                set(await readText(f, 2));
                filter("");
              }}
            >
              {tx("가져오기")}
            </FileBtn>
          }
        >
          <label className="field">
            <span>{tx("단어, 전사, 뜻 (생략 가능)")}</span>
            <textarea
              rows={8}
              className="ipa-input"
              spellCheck={false}
              ref={list}
              onFocus={() => (target.current = "raw")}
              value={raw}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <Check label={tx("강세와 음절 경계 포함")} checked={stress} set={toggle} />
          <Check label={tx("직접 분절 (공백 기준)")} checked={mode} set={manual} />
        </Panel>
        {result.ok ? (
          <Panel
            title={tx("분절음 분포")}
            actions={
              <CSV
                name="segments"
                rows={[[tx("분절음"), tx("빈도")], ...result.value.inventory]}
              />
            }
          >
            <Metrics
              rows={[
                [tx("단어"), result.value.words.length],
                [tx("분절음"), result.value.inventory.length],
                [tx("대립 후보"), result.value.results.length],
              ]}
            />
            <Grid
              className="ipa-grid"
              head={[tx("분절음"), tx("빈도")]}
              rows={result.value.inventory}
              pageSize={6}
            />
          </Panel>
        ) : (
          <InfoBox error>{result.error}</InfoBox>
        )}
      </div>
      {result.ok && (
        <>
          <Panel
            title={tx("최소대립 후보")}
            actions={
              <>
                <Pick
                  label={tx("대립 쌍")}
                  compact
                  value={contrast}
                  items={[
                    ["", tx("전체")],
                    ...result.value.contrasts.map(
                      ([k, n]) => [k, k + "  (" + n + ")"] as const,
                    ),
                  ]}
                  set={filter}
                />
                <CSV
                  name="minimal-pairs"
                  rows={[
                    [
                      tx("단어 A"),
                      tx("전사 A"),
                      tx("단어 B"),
                      tx("전사 B"),
                      "A",
                      "B",
                      tx("위치"),
                      tx("환경"),
                    ],
                    ...pairs,
                  ]}
                />
              </>
            }
          >
            <Grid
              className="ipa-grid"
              head={[
                tx("단어 A"),
                tx("전사 A"),
                tx("단어 B"),
                tx("전사 B"),
                "A",
                "B",
                tx("위치"),
                tx("환경"),
              ]}
              rows={pairs}
              pageSize={12}
            />
          </Panel>
          <DataTable
            title={tx("분절 확인")}
            name="transcriptions"
            head={[tx("단어"), tx("전사"), tx("분절"), tx("뜻")]}
            rows={result.value.words.map((w) => [
              w.word,
              w.ipa,
              w.tokens.join(" "),
              w.gloss,
            ])}
          />
        </>
      )}
      <Method title={tx("후보 선정 기준")}>
        <p>
          {tx("분절 수가 같고 한 위치에서만 다른 쌍입니다. 결합 부호, 장음, 연결선으로 묶은 파찰음은 앞 분절과 함께 처리합니다. 언어별 음소 체계에 맞춰 분절을 조정한 뒤 의미와 발음 환경을 확인하세요.")}
        </p>
        <p>
          {tx("기호는 Charis 서체로 표시합니다. 키보드는 국제음성기호 일부와 전사에 자주 쓰는 기호로 구성했습니다.")}
        </p>
      </Method>
    </div>
  );
}
