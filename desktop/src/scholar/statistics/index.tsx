import { tx } from "../labels";
import { useMemo } from "react";
import { Btn, InfoBox, useCell, useLab, type Tool } from "../kit";
import { attempt } from "../math/numeric";
import { sampleData, dataset } from "./stats";
import { DataSetup } from "./shared";
import { Summary, MeanTest, Groups, Frequency, Boot } from "./TestsPanel";
import { RegressionDesk } from "./AdvancedPanel";
import { Cor, Components } from "./Models";
function Workspace({ tab }: { tab: string }) {
  const [raw, setRaw] = useCell("raw", sampleData),
    [header, setHeader] = useCell("header", true),
    [delimiter, setDelimiter] = useCell("delimiter", "");
  const { route } = useLab();
  const parsed = useMemo(
    () => attempt(() => dataset(raw, header, delimiter)),
    [raw, header, delimiter],
  );
  if (tab === "data")
    return (
      <DataSetup
        {...{ raw, setRaw, header, setHeader, delimiter, setDelimiter, parsed }}
      />
    );
  if (!parsed.ok)
    return (
      <InfoBox error>
        {parsed.error}{" "}
        <Btn onClick={() => route("statistics", "data")}>{tx("자료 확인")}</Btn>
      </InfoBox>
    );
  const d = parsed.value;
  const View =
    tab === "test"
      ? MeanTest
      : tab === "group"
        ? Groups
        : tab === "freq"
          ? Frequency
          : tab === "cor"
            ? Cor
            : tab === "reg"
              ? RegressionDesk
              : tab === "pca"
                ? Components
                : tab === "boot"
                  ? Boot
                  : Summary;
  return <View d={d} />;
}
export default {
  Panel: Workspace,
  tabs: [
    {
      id: "data",
      get title() { return tx("자료"); },
      get detail() { return tx("엑셀 표 붙여넣기, CSV 및 TSV 가져오기"); },
    },
    {
      id: "summary",
      get title() { return tx("기술통계"); },
      get detail() { return tx("집단별 중심과 산포, 평균 신뢰구간, 히스토그램"); },
    },
    {
      id: "test",
      get title() { return tx("평균 비교"); },
      get detail() { return tx("단일 표본, 대응표본, Welch t 검정과 효과크기"); },
    },
    {
      id: "group",
      get title() { return tx("분산 분석"); },
      get detail() { return tx("일원 ANOVA, 집단 쌍별 검정과 Holm 보정"); },
      advanced: true,
    },
    {
      id: "freq",
      get title() { return tx("교차표"); },
      get detail() { return tx("χ², Fisher 정확 검정과 Cramér’s V"); },
    },
    { id: "cor", get title() { return tx("상관"); }, get detail() { return tx("Pearson, Spearman 상관과 산점도"); } },
    {
      id: "reg",
      get title() { return tx("회귀"); },
      get detail() { return tx("다중회귀, HC3, 로지스틱, 포아송 GLM, 단일 및 교차 임의 절편 (ML / REML)"); },
      advanced: true,
    },
    {
      id: "pca",
      get title() { return tx("주성분"); },
      get detail() { return tx("주성분 분석 (PCA), 설명 분산과 점수"); },
      advanced: true,
    },
    {
      id: "boot",
      get title() { return tx("부트스트랩"); },
      get detail() { return tx("재표집에 의한 평균과 중앙값 추정"); },
      advanced: true,
    },
  ],
} satisfies Tool;
