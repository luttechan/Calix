import { useState } from "react";
import {
  FileBtn,
  Check,
  Btn,
  Field,
  Pick,
  Panel,
  InfoBox,
  DataTable,
  Grid,
  Row,
  Seg,
  Split,
  useLab,
  useCell,
  Metrics,
  CSV,
  Dialog,
} from "../kit";
import { readText } from "../io";
import { sampleData, dataset, type Data } from "./stats";
import { provenance } from "../bridge";
import { fmt } from "../math/numeric";

export const confList = [
  [".90", "90%"],
  [".95", "95%"],
  [".99", "99%"],
] as const;
export function useConfidence() {
  const [v, set] = useCell("confidence", ".95");
  const level = confList.some((a) => a[0] === v) ? v : ".95";
  return {
    level: +level,
    label: Math.round(+level * 100) + "%",
    field: <Seg label="신뢰수준" value={level} set={set} items={confList} />,
  };
}
export function useCols(key: string, names: string[], defaults: string[]) {
  const [selected, set] = useCell<string[]>(
    key,
    [],
    (v) =>
      Array.isArray(v) &&
      v.length <= 30 &&
      v.every((x) => typeof x === "string"),
  );
  const { project, id } = useLab();
  const missing = !(id + "." + key in project.data);
  const values = missing
    ? defaults.filter((v) => names.includes(v))
    : [...new Set(selected.filter((v) => names.includes(v)))];
  return {
    values,
    controls: (
      <div
        className="stack"
        style={{ gap: 8, maxHeight: 300, overflow: "auto" }}
      >
        {names.length ? (
          names.map((v) => (
            <Check
              key={v}
              checked={values.includes(v)}
              label={v}
              disabled={!values.includes(v) && values.length >= 30}
              set={(check) =>
                set(check ? [...values, v] : values.filter((t) => t !== v))
              }
            />
          ))
        ) : (
          <InfoBox>수치 열이 없습니다.</InfoBox>
        )}
      </div>
    ),
  };
}
export function Source({ d }: { d: Data }) {
  const { route } = useLab();
  return (
    <Panel
      title="분석 자료"
      actions={
        <Btn look="tone" onClick={() => route("statistics", "data")}>
          자료 변경
        </Btn>
      }
    >
      <Row>
        <span>총 {d.src.length.toLocaleString()}행</span>
        <span>{d.names.length}열</span>
        <span>수치 열 {d.num.length}개</span>
      </Row>
    </Panel>
  );
}
export const firstCol = (v: string, names: string[], i = 0) =>
  names.includes(v) ? v : (names[i] ?? names[0] ?? "");
export function Included({
  rows,
}: {
  rows: { n: number; excluded: number[] };
}) {
  return (
    <Row>
      <b>분석 {rows.n.toLocaleString()}행</b>
      <span>결측 제외 {rows.excluded.length.toLocaleString()}행</span>
      {!!rows.excluded.length && (
        <CSV
          name="결측_제외"
          rows={[["레코드 번호"], ...rows.excluded.map((v) => [v])]}
        >
          제외 목록
        </CSV>
      )}
    </Row>
  );
}
// Preserve finite tails as numbers in CSV. Use an explicit upper bound where
// even 64-bit arithmetic underflows, consistently in tables and summaries.
export const pCell = (q: number | null) => (q === 0 ? "< 1e-300" : q);
export const pval = (q: number | null) =>
  q === null ? "—" : q === 0 ? "< 1e-300" : fmt(q, 6);
export const range = (a: number | null, b: number | null) =>
  a === null || b === null ? "—" : fmt(a, 5) + " ~ " + fmt(b, 5);
export function DataSetup({
  raw,
  setRaw,
  header,
  setHeader,
  delimiter,
  setDelimiter,
  parsed,
}: {
  raw: string;
  setRaw: (s: string) => void;
  header: boolean;
  setHeader: (b: boolean) => void;
  delimiter: string;
  setDelimiter: (s: string) => void;
  parsed: { ok: true; value: Data } | { ok: false; error: string };
}) {
  const [encoding, setEncoding] = useCell("encoding", "utf-8");
  const [pending, choose] = useState<{
    raw: string;
    label: string;
    delimiter: string;
    header: boolean;
  } | null>(null);
  const { id, patch, project, jump, workspace } = useLab();
  const link = provenance(project.data);
  function apply() {
    if (!pending) return;
    patch((p) => {
      const data = Object.fromEntries(
        Object.entries(p.data).filter(
          ([k]) =>
            !k.startsWith(id + ".") ||
            k.endsWith(".encoding") ||
            k.endsWith(".confidence"),
        ),
      );
      return {
        ...p,
        data: {
          ...data,
          [id + ".raw"]: pending.raw,
          [id + ".delimiter"]: pending.delimiter,
          [id + ".header"]: pending.header,
        },
      };
    });
    choose(null);
  }
  return (
    <Split
      controls={
        <>
          {link && (
            <Panel title="자료 출처" sub={link.table}>
              <b>{link.title}</b>
              <small>
                {new Date(link.created).toLocaleString("ko-KR")} 기준
              </small>
              {link.detail && <small>{link.detail}</small>}
              {workspace.projects.some((p) => p.id === link.id) && (
                <Btn onClick={() => jump(link.id)}>원본 프로젝트 열기</Btn>
              )}
            </Panel>
          )}
          <Panel title="자료 입력">
            <Row>
              <FileBtn
                look="primary"
                accept=".csv,.tsv,.txt,text/plain,text/csv"
                onFiles={async ([f]) => {
                  const s = await readText(f, 8, encoding);
                  const sep = f.name.toLowerCase().endsWith(".tsv")
                    ? "\t"
                    : delimiter;
                  dataset(s, header, sep);
                  choose({ raw: s, label: f.name, header, delimiter: sep });
                }}
              >
                표 불러오기
              </FileBtn>
              <Btn
                onClick={() =>
                  choose({
                    raw: sampleData,
                    header: true,
                    delimiter: ",",
                    label: "연습용 자료 24행",
                  })
                }
              >
                예제
              </Btn>
            </Row>
            <Pick
              label="파일 인코딩"
              items={[
                ["utf-8", "UTF-8"],
                ["euc-kr", "한글 Windows (CP949)"],
                ["shift_jis", "일본어 (Shift_JIS)"],
              ]}
              value={encoding}
              set={setEncoding}
            />
            <Pick
              label="열 구분"
              items={[
                ["", "자동"],
                [",", "쉼표"],
                ["\t", "탭"],
                [";", "세미콜론"],
              ]}
              value={delimiter}
              set={setDelimiter}
            />
            <Check
              label="첫 행을 열 이름으로 사용"
              checked={header}
              set={setHeader}
            />
            <Field
              label="원자료"
              area={11}
              mono
              value={raw}
              set={setRaw}
              maxLength={8_000_000}
              help="엑셀 표 붙여넣기 지원"
            />
          </Panel>
          <InfoBox>
            빈칸, NA, N/A, NULL, NaN, 마침표 하나는 결측으로 봅니다. 분석에 쓰는
            열에서만 결측 행을 제외합니다.
          </InfoBox>
          {pending && (
            <Dialog
              title="분석 자료 교체"
              close={() => choose(null)}
              actions={
                <>
                  <Btn onClick={() => choose(null)}>취소</Btn>
                  <Btn look="primary" onClick={apply}>
                    교체
                  </Btn>
                </>
              }
            >
              <b>{pending.label}</b>
              <p>
                현재 프로젝트의 통계 자료와 열 선택을 교체합니다. 두 자료를
                보관하려면 새 프로젝트에서 여세요.
              </p>
            </Dialog>
          )}
        </>
      }
    >
      {parsed.ok ? (
        <Overview d={parsed.value} />
      ) : (
        <InfoBox error>{parsed.error}</InfoBox>
      )}
    </Split>
  );
}
function Overview({ d }: { d: Data }) {
  const { route } = useLab();
  return (
    <>
      <Metrics
        rows={[
          ["관측", d.src.length, "행"],
          ["변수", d.names.length, "열"],
          ["수치 열", d.num.length],
          ["결측 칸", d.fields.reduce((v, f) => v + f.missing, 0)],
        ]}
      />
      <Panel
        title="변수 확인"
        actions={
          <Btn look="primary" onClick={() => route("statistics", "summary")}>
            분포 살펴보기
          </Btn>
        }
      >
        <Grid
          head={["열", "유형", "고유값", "결측", "숫자 외"]}
          rows={d.fields.map((f) => [
            f.name,
            f.numeric ? "수치" : f.levels ? "범주 / 혼합" : "빈 열",
            f.levels,
            f.missing,
            f.nonNumeric,
          ])}
        />
      </Panel>
      <DataTable
        title="원자료"
        name="data"
        head={d.names}
        rows={d.src}
        expand
      />
    </>
  );
}
