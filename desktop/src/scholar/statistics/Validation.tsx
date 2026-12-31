import { tx, primeWorker } from "../labels";
import { useEffect, useRef, useState } from "react";
import { Square, Play } from "lucide-react";
import {
  Method,
  Field,
  Pick,
  InfoBox,
  Row,
  Btn,
  DataTable,
  Metrics,
  useFields,
} from "../kit";
import { type Data, missing } from "./stats";
import { type Design } from "./design";
import { integer, number } from "../math/numeric";
import { type CVJob, type Model, type validateModel } from "./cv";

export function Validation({
  d,
  design,
  model,
  stamp,
  reml = true,
}: {
  d: Data;
  design: Design;
  model: Model;
  stamp: string;
  reml?: boolean;
}) {
  const [f, set] = useFields("cv-" + model, {
    folds: "5",
    seed: "2026",
    group: "",
  });
  const mixed = model === "mixed",
    bin = model === "binomial",
    count = model === "poisson";
  const choices = d.fields
    .filter((t) => t.levels > 1 && t.levels < d.src.length - t.missing)
    .map((t) => t.name);
  const groups = mixed ? "" : choices.includes(f.group) ? f.group : "";
  const crossed = mixed && Boolean(design.g2.length);
  const key =
    crossed && f.group === design.response.cluster2
      ? design.response.cluster2!
      : (design.response.cluster ?? "");
  const reversed = crossed && key === design.response.cluster2;
  const signature = JSON.stringify([stamp, model, reml, f]);
  const [last, store] = useState<{
    key: string;
    d: Data;
    out: ReturnType<typeof validateModel>;
  } | null>(null);
  const [progress, step] = useState<number | null>(null);
  const [issue, warn] = useState("");
  const ref = useRef<Worker | null>(null);
  const stop = () => {
    ref.current?.terminate();
    ref.current = null;
    step(null);
  };
  useEffect(() => {
    stop();
    warn("");
    return () => ref.current?.terminate();
  }, [signature, d]);
  const result = last?.key === signature && last.d === d ? last.out : null;
  function run() {
    try {
      warn("");
      stop();
      store(null);
      const folds = integer(number(f.folds), 2, 10),
        seed = integer(number(f.seed), 0, 4294967295);
      const by = mixed
        ? reversed
          ? design.g2
          : design.g
        : groups
          ? design.rows.ids.map((id) =>
              d.src[id - (d.header ? 2 : 1)][d.names.indexOf(groups)].trim(),
            )
          : undefined;
      if (by?.some(missing)) throw Error(tx("분할 기준 열의 결측값을 확인하세요."));
      const job: CVJob = {
        x: design.matrix,
        y: design.y,
        model,
        reml,
        folds,
        seed,
        exposure: design.exposure,
        groups: by,
        groups2: crossed ? (reversed ? design.g : design.g2) : undefined,
      };
      const w = new Worker(new URL("./cv.worker.ts", import.meta.url), {
        type: "module",
      });
      primeWorker(w);
      ref.current = w;
      step(0);
      w.onmessage = (e) => {
        if (w !== ref.current) return;
        if (e.data.complete) {
          step(e.data.complete);
          return;
        }
        stop();
        if (e.data.error) warn(e.data.error);
        else store({ key: signature, d, out: e.data.value });
      };
      w.onerror = () => {
        if (w === ref.current) {
          stop();
          warn(tx("교차검증을 중지했습니다. 모형과 자료 크기를 확인하세요."));
        }
      };
      w.postMessage(job);
    } catch (e) {
      stop();
      warn((e as Error).message);
    }
  }
  const unit = bin ? tx("로그 손실") : count ? tx("평균 이탈도") : tx("평균제곱오차");
  const method = mixed
    ? crossed
      ? tx("{0} 기준", key)
      : tx("개체별")
    : groups
      ? tx("{0} 기준", groups)
      : bin
        ? tx("사건별 층화")
        : tx("무작위");
  return (
    <Method title={tx("교차검증")}>
      <div aria-busy={progress !== null} className="stack">
        <Row className="bottom">
          <Field label={tx("폴드 수")} value={f.folds} set={(v) => set("folds", v)} />
          <Field label={tx("분할 시드")} value={f.seed} set={(v) => set("seed", v)} />
          {crossed && (
            <Pick
              label={tx("분할 단위")}
              items={[design.response.cluster!, design.response.cluster2!]}
              value={key}
              set={(v) => set("group", v)}
            />
          )}
          {!mixed && (
            <Pick
              label={tx("분할 단위")}
              items={[["", bin ? tx("행 (사건별 층화)") : tx("행")], ...choices]}
              value={groups}
              set={(v) => set("group", v)}
            />
          )}
          {progress !== null ? (
            <Btn icon={<Square />} onClick={stop}>
              {tx("중지")} {progress} / {f.folds}
            </Btn>
          ) : (
            <Btn look="primary" icon={<Play />} onClick={run}>
              {tx("교차검증 실행")}
            </Btn>
          )}
        </Row>
        <small>
          {crossed
            ? tx("선택한 식별자를 기준으로 폴드를 나눕니다. 다른 식별자는 여러 폴드에 나타날 수 있습니다. 두 분산을 학습 표본에서 추정하고 고정효과만으로 예측합니다.")
            : mixed
              ? tx("같은 개체의 기록은 한 폴드에 둡니다. 새 개체에 대한 예측에는 고정효과만 사용합니다.")
              : tx("반복 측정 자료는 화자나 참가자 단위로 나누면 같은 사람의 관측이 학습과 검증에 동시에 쓰이지 않습니다.")}{" "}
          {tx("분할은 2 ~ 10개입니다. 매번 나머지 폴드로 모형을 다시 추정합니다.")}
        </small>
        {issue && <InfoBox error>{issue}</InfoBox>}
        {result && (
          <>
            <Metrics
              rows={[
                [unit, result.score],
                [tx("기준 모형"), result.reference],
                [
                  tx("오차 감소율"),
                  result.skill === null ? "—" : 100 * result.skill,
                  "%",
                ],
                [
                  bin ? "ROC AUC" : "RMSE",
                  bin ? (result.auc ?? "—") : result.rmse,
                ],
                [
                  bin ? tx("Brier 점수") : "MAE",
                  bin ? (result.brier ?? "—") : result.mae,
                ],
              ]}
            />
            <small data-record="cv">
              {tx("{0} 분할 / {1}개 / 시드 {2} / 각 검증 행에 같은 가중치를 둡니다.", method, f.folds, f.seed)}
            </small>
            <DataTable
              name="cv-folds"
              title={tx("폴드별 검증 결과")}
              expand
              head={[tx("폴드"), tx("학습"), tx("검증"), unit, tx("기준 모형")]}
              rows={result.parts.map((v) => [
                v.fold,
                v.training,
                v.held,
                v.loss,
                v.baseline,
              ])}
            />
            <DataTable
              name="cv-records"
              title={tx("검증 표본 예측")}
              head={[
                tx("레코드"),
                tx("폴드"),
                tx("관측"),
                tx("예측"),
                tx("기준 예측"),
                tx("손실"),
                tx("기준 손실"),
              ]}
              rows={design.rows.ids.map((v, i) => [
                v,
                result.f[i],
                design.y[i],
                result.prediction[i],
                result.base[i],
                result.loss[i],
                result.baseline[i],
              ])}
            />
            <small>
              {tx("기준 모형은 학습 폴드의 {0}을 사용합니다. 오차 감소율이 음수면 기준 모형보다 손실이 큽니다. 변수 선택이나 변환을 전체 자료에 맞췄다면 이 결과를 독립적인 성능 추정으로 해석하지 마세요.", bin
                ? tx("사건 비율")
                : count
                  ? tx("총사건 수를 총노출량으로 나눈 비율")
                  : tx("반응변수 평균"))}
            </small>
          </>
        )}
      </div>
    </Method>
  );
}
