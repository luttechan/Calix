import { scholarLocale, tx, txSuffix } from "../labels";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  Panel,
  Grid,
  Field,
  Row,
  InfoBox,
  Btn,
  Metrics,
  Pick,
  Reset,
  CSV,
  ToStats,
  useFields,
} from "../kit";
import { attempt } from "../math/numeric";
import { allRelations, queryEdges } from "./query";
import { upos, type Sentence } from "./conllu";
const head = [
  "문장 번호",
  "sent_id",
  "의존어",
  "의존어 품사",
  "관계",
  "지배소",
  "지배소 품사",
  "거리",
  "의존어 위치",
  "의존어 ID",
  "지배소 ID",
  "의존어 기본형",
  "지배소 기본형",
  "의존어 자질",
];
const parts: [string, string][] = [
  ["", "전체"],
  ...upos.map((s): [string, string] => [s, s]),
];
export function EdgeSearch({
  list,
  skip,
  go,
}: {
  list: Sentence[];
  skip: boolean;
  go: (index: number) => void;
}) {
  const [q, set, patch] = useFields("udQuery", allRelations);
  const [shown, show] = useState(false);
  const res = useMemo(
    () => (shown ? attempt(() => queryEdges(list, q, skip)) : null),
    [list, q, skip, shown],
  );
  const signature = JSON.stringify(q);
  const desc = [
    q.word,
    q.pos,
    q.feature,
    q.rel,
    q.head,
    q.headpos,
    q.dir,
    q.min && tx("최소 {0}", q.min),
    q.max && tx("최대 {0}", q.max),
    skip ? tx("PUNCT 제외") : tx("PUNCT 포함"),
  ]
    .filter(Boolean)
    .join(" / ");
  return (
    <>
      <Row>
        <Btn
          icon={<Search />}
          look={shown ? "tone" : "subtle"}
          aria-expanded={shown}
          onClick={() => show(!shown)}
        >
          {shown ? tx("관계 검색 닫기") : tx("의존 관계 검색")}
        </Btn>
      </Row>
      {shown && (
        <Panel
          title={tx("의존 관계 검색")}
          sub={tx("전체 문장의 기본 의존 관계")}
          actions={
            <>
              <Reset onClick={() => patch(allRelations)} />
              {res?.ok && res.value.table.length > 0 && (
                <>
                  <ToStats
                    title={tx("의존 관계 검색")}
                    head={head.map(k => tx(k))}
                    rows={res.value.table}
                    detail={desc}
                  />
                  <CSV
                    name="dependency-search"
                    rows={[head, ...res.value.table]}
                  />
                </>
              )}
            </>
          }
        >
          <div className="edge-fields">
            <Field
              label={tx("의존어 또는 기본형")}
              placeholder={tx("책|book")}
              value={q.word}
              set={(v) => set("word", v)}
            />
            <Pick
              label={tx("의존어 품사")}
              items={parts.map(([k, v]) => [k, tx(v)] as const)}
              value={q.pos}
              set={(v) => set("pos", v)}
            />
            <Field
              label={tx("의존어 자질")}
              placeholder="Number=Plur"
              value={q.feature}
              set={(v) => set("feature", v)}
            />
            <Field
              label={tx("지배소 또는 기본형")}
              placeholder={tx("보다|read")}
              value={q.head}
              set={(v) => set("head", v)}
            />
            <Pick
              label={tx("지배소 품사")}
              items={parts.map(([k, v]) => [k, tx(v)] as const)}
              value={q.headpos}
              set={(v) => set("headpos", v)}
            />
            <Field
              label={tx("관계")}
              placeholder="nsubj|obj"
              value={q.rel}
              set={(v) => set("rel", v)}
            />
            <Pick
              label={tx("의존어 위치")}
              items={[
                ["", tx("전체")],
                ["left", tx("지배소 앞")],
                ["right", tx("지배소 뒤")],
              ]}
              value={q.dir}
              set={(v) => set("dir", v)}
            />
            <Field
              label={tx("최소 거리")}
              placeholder="1"
              value={q.min}
              set={(v) => set("min", v)}
            />
            <Field
              label={tx("최대 거리")}
              placeholder={tx("제한 없음")}
              value={q.max}
              set={(v) => set("max", v)}
            />
          </div>
          <small>
            {tx("단어와 관계는 |로 구분한 값 중 하나를 찾습니다. 자질은 | 양쪽을 모두 충족해야 합니다. nsubj를 입력하면 nsubj:pass도 포함합니다.")}
          </small>
          {res?.ok ? (
            <>
              <Metrics
                rows={[
                  [tx("문장 수"), res.value.count],
                  [tx("일치 관계"), res.value.table.length],
                  [tx("평균 거리"), res.value.distance ?? "—"],
                  [tx("선행 의존어"), res.value.left],
                ]}
              />
              <small data-record="ud-filter">
                {desc} / {res.value.table.length.toLocaleString(scholarLocale())}{txSuffix("건")}
              </small>
              <Grid
                key={signature + skip}
                label={tx("관계 검색 결과")}
                pageSize={8}
                rows={res.value.table}
                head={head.map(k => tx(k))}
                onRow={(i) => go(Number(res.value.table[i][0]) - 1)}
              />
              <small>{tx("sent_id 최대 256자")}</small>
            </>
          ) : (
            res && <InfoBox error>{res.error}</InfoBox>
          )}
        </Panel>
      )}
    </>
  );
}
