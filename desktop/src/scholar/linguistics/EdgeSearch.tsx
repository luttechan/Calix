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
    q.min && "최소 " + q.min,
    q.max && "최대 " + q.max,
    skip ? "PUNCT 제외" : "PUNCT 포함",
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
          {shown ? "관계 검색 닫기" : "의존 관계 검색"}
        </Btn>
      </Row>
      {shown && (
        <Panel
          title="의존 관계 검색"
          sub="전체 문장의 기본 의존 관계"
          actions={
            <>
              <Reset onClick={() => patch(allRelations)} />
              {res?.ok && res.value.table.length > 0 && (
                <>
                  <ToStats
                    title="의존 관계 검색"
                    head={head}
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
              label="의존어 또는 기본형"
              placeholder="책|book"
              value={q.word}
              set={(v) => set("word", v)}
            />
            <Pick
              label="의존어 품사"
              items={parts}
              value={q.pos}
              set={(v) => set("pos", v)}
            />
            <Field
              label="의존어 자질"
              placeholder="Number=Plur"
              value={q.feature}
              set={(v) => set("feature", v)}
            />
            <Field
              label="지배소 또는 기본형"
              placeholder="보다|read"
              value={q.head}
              set={(v) => set("head", v)}
            />
            <Pick
              label="지배소 품사"
              items={parts}
              value={q.headpos}
              set={(v) => set("headpos", v)}
            />
            <Field
              label="관계"
              placeholder="nsubj|obj"
              value={q.rel}
              set={(v) => set("rel", v)}
            />
            <Pick
              label="의존어 위치"
              items={[
                ["", "전체"],
                ["left", "지배소 앞"],
                ["right", "지배소 뒤"],
              ]}
              value={q.dir}
              set={(v) => set("dir", v)}
            />
            <Field
              label="최소 거리"
              placeholder="1"
              value={q.min}
              set={(v) => set("min", v)}
            />
            <Field
              label="최대 거리"
              placeholder="제한 없음"
              value={q.max}
              set={(v) => set("max", v)}
            />
          </div>
          <small>
            단어와 관계는 |로 구분한 값 중 하나를 찾습니다. 자질은 | 양쪽을 모두
            충족해야 합니다. nsubj를 입력하면 nsubj:pass도 포함합니다.
          </small>
          {res?.ok ? (
            <>
              <Metrics
                rows={[
                  ["문장 수", res.value.count],
                  ["일치 관계", res.value.table.length],
                  ["평균 거리", res.value.distance ?? "—"],
                  ["선행 의존어", res.value.left],
                ]}
              />
              <small data-record="ud-filter">
                {desc} / {res.value.table.length.toLocaleString()}건
              </small>
              <Grid
                key={signature + skip}
                label="관계 검색 결과"
                pageSize={8}
                rows={res.value.table}
                head={head}
                onRow={(i) => go(Number(res.value.table[i][0]) - 1)}
              />
              <small>
                행을 누르면 해당 문장으로 이동합니다. sent_id는 256자까지
                표시합니다.
              </small>
            </>
          ) : (
            res && <InfoBox error>{res.error}</InfoBox>
          )}
        </Panel>
      )}
    </>
  );
}
