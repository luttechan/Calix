import { tx, scholarLocale } from "../labels";
import { useMemo, useState } from "react";
import { download, report } from "../io";
import { type SourceFit, modelPacket } from "./audit";
import {
  Btn,
  Dialog,
  Check,
  Pick,
  Row,
  Seg,
  Method,
  CSV,
  useCell,
} from "../kit";
import { useCols } from "./shared";
import { type Data } from "./stats";
import {
  levels,
  interceptHeader,
  type Factor,
  type Spec,
  type Design,
  type Pair,
} from "./design";

const validFactors = (v: unknown) =>
  Array.isArray(v) &&
  v.length <= 6 &&
  v.every(
    (t) =>
      t &&
      typeof t.name === "string" &&
      typeof t.reference === "string" &&
      ["reference", "sum"].includes(t.coding),
  );
const validPairs = (v: unknown) =>
  Array.isArray(v) &&
  v.length <= 20 &&
  v.every(
    (t) =>
      Array.isArray(t) &&
      t.length === 2 &&
      t.every((v) => typeof v === "string"),
  );
const same = (a: Pair, b: Pair) => a.every((k) => b.includes(k));

export function useDesign(
  d: Data,
  key: string,
  blocked: string[],
  defaults: string[],
) {
  const [stored, change] = useCell<Factor[]>(key + "Factors", [], validFactors);
  const [pairs, link] = useCell<Pair[]>(key + "Interactions", [], validPairs);
  const options = d.fields.filter(
    (v) => !blocked.includes(v.name) && v.levels >= 2 && v.levels <= 16,
  );
  const factors = stored.filter((t) => options.some((u) => t.name === u.name));
  const numeric = d.num.filter(
    (t) => !blocked.includes(t) && !factors.some((u) => u.name === t),
  );
  const choices = useCols(key, numeric, defaults);
  const all = [...choices.values, ...factors.map((t) => t.name)];
  const combinations: Pair[] =
    all.length > 0 && all.length < 16
      ? all.flatMap((v, j) => all.slice(j + 1).map((w): Pair => [v, w]))
      : [];
  const selected = pairs.filter((t) => combinations.some((p) => same(p, t)));
  const spec: Spec = { continuous: choices.values, factors, pairs: selected };
  const levelsByName = useMemo(
    () => new Map(factors.map((t) => [t.name, levels(d, t.name)])),
    [d, stored, JSON.stringify(blocked)],
  );
  const update = (t: Factor, changeSet: Partial<Factor>) =>
    change(
      factors.map((u) => (u.name === t.name ? { ...u, ...changeSet } : u)),
    );
  return {
    spec,
    controls: (
      <>
        {numeric.length > 0 && (
          <>
            <b>{tx("수치 설명변수")}</b>
            {choices.controls}
          </>
        )}
        {options.length > 0 && (
          <Method
            title={
              tx("범주형 설명변수{0}", factors.length ? " (" + factors.length + ")" : "")
            }
          >
            <small>
              {tx("수준이 2~16개인 열을 선택하세요. 숫자로 표기한 집단도 범주형으로 처리합니다.")}
            </small>
            <div
              className="stack"
              style={{ maxHeight: 240, overflow: "auto", gap: 7 }}
            >
              {options.map((v) => {
                const used = factors.some((t) => t.name === v.name);
                return (
                  <Check
                    key={v.name}
                    label={tx("범주 {0} ({1})", v.name, v.levels)}
                    checked={used}
                    disabled={factors.length >= 6 && !used}
                    set={(yes) =>
                      change(
                        yes
                          ? [
                              ...factors,
                              {
                                name: v.name,
                                coding: "reference",
                                reference: levels(d, v.name)[0],
                              },
                            ]
                          : factors.filter((t) => t.name !== v.name),
                      )
                    }
                  />
                );
              })}
            </div>
            {factors.map((t) => (
              <div className="stack" key={t.name}>
                <b>{t.name}</b>
                <Seg
                  label={tx("{0} 대비", t.name)}
                  value={t.coding}
                  items={[
                    ["reference", tx("기준 대비")],
                    ["sum", tx("합대비")],
                  ]}
                  set={(s) =>
                    update(t, { coding: s === "sum" ? "sum" : "reference" })
                  }
                />
                <Pick
                  label={
                    t.name + (t.coding === "sum" ? (" " + tx("생략 수준")) : (" " + tx("기준 수준")))
                  }
                  value={t.reference}
                  items={levelsByName.get(t.name) ?? []}
                  set={(v) => update(t, { reference: v })}
                />
              </div>
            ))}
            <small>
              {tx("기준 대비에서는 기준 수준을 모두 0으로 둡니다. 합대비에서는 생략 수준을 모두 −1로 둡니다. 두 방식 모두 나머지 수준에 각 열을 배정합니다.")}
            </small>
          </Method>
        )}
        {combinations.length > 0 && (
          <Method
            title={
              tx("두 변수의 상호작용{0}", selected.length ? " (" + selected.length + ")" : "")
            }
          >
            <small>
              {tx("주효과는 유지합니다. 상호작용이 있으면 다른 변수가 0이거나 기준 수준일 때의 계수를 확인하세요.")}
            </small>
            <div
              className="stack"
              style={{ maxHeight: 260, overflow: "auto", gap: 7 }}
            >
              {combinations.map((p, i) => {
                const on = selected.some((v) => same(v, p));
                return (
                  <Check
                    key={i}
                    label={p.join(" × ")}
                    checked={on}
                    disabled={selected.length >= 20 && !on}
                    set={(yes) =>
                      link(
                        yes
                          ? [...selected, p]
                          : selected.filter((v) => !same(v, p)),
                      )
                    }
                  />
                );
              })}
            </div>
          </Method>
        )}
      </>
    ),
  };
}
export function DesignSummary({
  design: d,
  result,
  level,
}: {
  design: Design;
  result: SourceFit;
  level: number;
}) {
  const [show, set] = useState(false);
  async function save() {
    try {
      const info = modelPacket(d, result, level);
      if (
        await download(
          "regression-" + info.meta.family,
          "json",
          JSON.stringify(info),
        )
      )
        set(false);
    } catch (e) {
      report(e);
    }
  }
  return (
    <Row className="between">
      <small data-record="design" style={{ flex: "1 1 250px" }}>
        {d.note && (
          <>
            {d.note}
            <br />
          </>
        )}
        <bdi dir="ltr" data-model-expression="">
          <bdi>{d.response.column}</bdi>
          {d.response.event !== undefined && <> = <bdi>{d.response.event}</bdi></>}
          {" " + tx("~ 절편")}
          {d.labels.map((name, index) => <span key={index}> + <bdi>{name}</bdi></span>)}
        </bdi>
        {d.g.length > 0 && result.type === "mixed" && (
          <>
            <br />
            {tx("임의 절편 /")}{" "}
            {[d.response.cluster, d.response.cluster2]
              .filter(Boolean)
              .join(", ")}
            {" (" + (result.value.reml ? "REML" : "ML") + ")"}
          </>
        )}
        {d.response.offset && (
          <>
            <br />
            {tx("노출량 /")} {d.response.offset}
          </>
        )}
      </small>
      <CSV
        name="design"
        title={
          d.g.length ? tx("원래 개체 식별자가 포함된 CSV 저장") : tx("설계행렬 저장")
        }
        rows={[
          [
            tx("레코드"),
            tx("반응"),
            ...(d.g2.length
              ? [d.response.cluster!, d.response.cluster2!]
              : d.g.length
                ? [tx("개체")]
                : []),
            ...(d.exposure ? [tx("노출량")] : []),
            interceptHeader(d.labels),
            ...d.labels,
          ],
          ...d.matrix.map((x, i) => [
            d.rows.ids[i],
            d.y[i],
            ...(d.g.length ? [d.g[i]] : []),
            ...(d.g2.length ? [d.g2[i]] : []),
            ...(d.exposure ? [d.exposure[i]] : []),
            1,
            ...x,
          ]),
        ]}
      >
        {tx("설계행렬 CSV")}
      </CSV>
      <Btn look="tone" onClick={() => set(true)}>
        {tx("재현 자료")}
      </Btn>
      {show && (
        <Dialog
          title={tx("회귀모형 재현 자료")}
          close={() => set(false)}
          actions={
            <>
              <Btn onClick={() => set(false)}>{tx("취소")}</Btn>
              <Btn look="primary" onClick={save}>
                {tx("JSON 저장")}
              </Btn>
            </>
          }
        >
          <b>
            {tx("{0} / 분석 {1}행 / 절편 포함 {2}개 계수", d.response.column,
              d.rows.n.toLocaleString(scholarLocale()), d.labels.length + 1)}
          </b>
          <p>
            {tx("자료에 포함된 열 이름, 수준 이름, 원래 행 번호, 설계행렬과 반응값, 추정 조건, 계수와 표준오차를 저장합니다. 교차검증 예측은 검증 표본 예측 표에서 별도로 내보낼 수 있습니다.")}
          </p>
          {d.g.length > 0 && (
            <p>
              {tx("각 식별자는 열마다 등장 순서대로 번호를 부여합니다. 범주 이름이나 다른 열에 개인 정보가 있는지 확인하세요.")}
            </p>
          )}
          <small>{tx("statsmodels 검증 파일　reproduce.py")}</small>
        </Dialog>
      )}
    </Row>
  );
}
