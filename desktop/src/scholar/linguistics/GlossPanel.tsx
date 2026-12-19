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
      alertUser("예문은 프로젝트당 1,000개까지 보관합니다.", true);
      return;
    }
    keep([g, ...glosses]);
    alertUser("예문을 보관했습니다.");
  }
  const aligned = attempt(() => alignGloss(g)),
    ready = aligned.ok && !aligned.value.errors;
  return (
    <div className="stack">
      <Panel
        title="형태소 대역"
        actions={
          <>
            <Btn onClick={() => patch(empty)}>입력 비우기</Btn>
            <Btn icon={<Plus />} look="primary" disabled={!ready} onClick={add}>
              예문 보관
            </Btn>
          </>
        }
      >
        <Row className="bottom">
          <Field
            label="원문"
            value={g.surface}
            style={{ flex: 2 }}
            set={(s) => {
              const { text, source } = splitCite(s);
              patch({ surface: text, source: source || g.source });
            }}
          />
          <Field label="출처" value={g.source} set={(s) => set("source", s)} />
        </Row>
        <div className="grid-2">
          <Field
            label="형태소 분절"
            value={g.seg}
            set={(s) => set("seg", s)}
            area={2}
          />
          <Field
            label="글로스"
            value={g.gloss}
            set={(s) => set("gloss", s)}
            area={2}
          />
        </div>
        <Field
          label="번역"
          value={g.translation}
          set={(s) => set("translation", s)}
        />
      </Panel>
      {!aligned.ok ? (
        <InfoBox error>{aligned.error}</InfoBox>
      ) : (
        <>
          <Panel
            title="정렬 결과"
            actions={
              <>
                <Copy
                  label="예문 복사"
                  value={[g.surface, g.seg, g.gloss, g.translation, g.source]
                    .filter(Boolean)
                    .join("\n")}
                />
                <CSV
                  name="gloss"
                  rows={[
                    ["어절", "풀이", "검사"],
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
                {aligned.value.errors}개 어절의 대응을 확인하세요.
              </InfoBox>
            ) : (
              <small>
                {aligned.value.rows.length}어절 / 분절 {aligned.value.morphemes}
                개
              </small>
            )}
            <Row>
              {aligned.value.abbr.map((x) => (
                <span className="gloss-label" key={x}>
                  <b>{x}</b> {tags[x] || "사용자 약호"}
                </span>
              ))}
            </Row>
          </Panel>
        </>
      )}
      <Panel
        title={"보관한 예문  " + glosses.length}
        actions={
          <CSV
            name="interlinear"
            rows={[
              ["원문", "분절", "글로스", "번역", "출처"],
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
            head={["원문", "글로스", "출처", ""]}
            rows={glosses.map((x, i) => [
              x.surface || x.seg,
              x.gloss,
              x.source,
              <Row className="tight">
                <Btn onClick={() => patch(x)}>열기</Btn>
                <IconBtn label="예문 삭제" onClick={() => ask(i)}>
                  <Trash2 />
                </IconBtn>
              </Row>,
            ])}
          />
        ) : (
          <Empty>경계를 확인한 예문을 한데 모아 내보낼 수 있습니다.</Empty>
        )}
      </Panel>
      <Method title="라이프치히 표기 기준">
        <p>
          공백은 어절, 하이픈(-)은 형태소, 등호(=)는 접어, 물결표(~)는 중첩
          경계로 봅니다. 한 형태소에 여러 문법 범주를 표시할 때는 마침표를
          사용합니다. 예를 들면 3.SG입니다.
        </p>
        <p>
          이 검사는 분절과 글로스의 경계만 비교합니다. 약호와 분석의 타당성은
          연구자가 판단합니다.
        </p>
      </Method>
      {question >= 0 && (
        <Dialog
          title="보관한 예문을 삭제할까요?"
          close={() => ask(-1)}
          actions={
            <>
              <Btn onClick={() => ask(-1)}>취소</Btn>
              <Btn
                look="danger"
                onClick={() => {
                  keep(glosses.filter((_, i) => i !== question));
                  ask(-1);
                }}
              >
                삭제
              </Btn>
            </>
          }
        >
          <p>{glosses[question]?.seg}</p>
        </Dialog>
      )}
    </div>
  );
}
const words =
  "단어,전사\npin,pɪn\nbin,bɪn\npen,pɛn\nten,tɛn\nsin,sɪn\nsing,sɪŋ\nship,ʃɪp\nsheep,ʃiːp\nchip,t͡ʃɪp";
export function IPA() {
  const [s, change] = useCell("ipa", "t͡ʃɪp"),
    [group, pick] = useCell("ipaGroup", "자음");
  const [raw, set] = useCell("ipaList", words),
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
        title="IPA 전사"
        sub="입력칸이나 단어 목록에 커서를 놓고 발음 기호를 선택하세요."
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
          aria-label="IPA 전사"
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
          label="기호 분류"
          value={group}
          set={pick}
          items={Object.keys(ipaGroups)}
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
          title="단어 목록"
          actions={
            <FileBtn
              accept=".csv,.txt,.tsv"
              onFiles={async ([f]) => {
                set(await readText(f, 2));
                filter("");
              }}
            >
              가져오기
            </FileBtn>
          }
        >
          <label className="field">
            <span>단어, 전사, 뜻 (생략 가능)</span>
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
          <Check label="강세와 음절 경계 포함" checked={stress} set={toggle} />
          <Check label="직접 분절 (공백 기준)" checked={mode} set={manual} />
        </Panel>
        {result.ok ? (
          <Panel
            title="분절음 분포"
            actions={
              <CSV
                name="segments"
                rows={[["분절음", "빈도"], ...result.value.inventory]}
              />
            }
          >
            <Metrics
              rows={[
                ["단어", result.value.words.length],
                ["분절음", result.value.inventory.length],
                ["대립 후보", result.value.results.length],
              ]}
            />
            <Grid
              className="ipa-grid"
              head={["분절음", "빈도"]}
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
            title="최소대립 후보"
            actions={
              <>
                <Pick
                  label="대립 쌍"
                  compact
                  value={contrast}
                  items={[
                    ["", "전체"],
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
                      "단어 A",
                      "전사 A",
                      "단어 B",
                      "전사 B",
                      "A",
                      "B",
                      "위치",
                      "환경",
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
                "단어 A",
                "전사 A",
                "단어 B",
                "전사 B",
                "A",
                "B",
                "위치",
                "환경",
              ]}
              rows={pairs}
              pageSize={12}
            />
          </Panel>
          <DataTable
            title="분절 확인"
            name="transcriptions"
            head={["단어", "전사", "분절", "뜻"]}
            rows={result.value.words.map((w) => [
              w.word,
              w.ipa,
              w.tokens.join(" "),
              w.gloss,
            ])}
          />
        </>
      )}
      <Method title="후보 선정 기준">
        <p>
          분절 수가 같고 한 위치에서만 다른 쌍입니다. 결합 부호, 장음, 연결선으로 묶은 파찰음은 앞 분절과 함께 처리합니다. 언어별 음소 체계에 맞춰 분절을 조정한 뒤 의미와 발음 환경을 확인하세요.
        </p>
        <p>
          기호는 Charis 서체로 표시합니다. 키보드는 국제음성기호 일부와 전사에
          자주 쓰는 기호로 구성했습니다.
        </p>
      </Method>
    </div>
  );
}
