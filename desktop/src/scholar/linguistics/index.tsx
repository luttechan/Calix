import type { Tool } from "../kit";
import Library from "./Library";
import Corpus from "./CorpusPanel";
import Annotation from "./AnnotationPanel";
import { Constituency, Dependencies } from "./SyntaxPanel";
import { Glossing, IPA } from "./GlossPanel";
import Voice from "./Voice";
export default {
  tabs: [
    {
      id: "library",
      title: "자료실",
      detail: "원문과 출처를 등록하고 문서를 집단별로 정리합니다.",
    },
    {
      id: "corpus",
      title: "말뭉치 분석",
      detail: "용례 검색(KWIC), 빈도와 연속어, 연어, 집단별 핵심어, MATTR",
    },
    {
      id: "annotation",
      title: "주석 일치도",
      detail: "불일치 사례를 검토하고 코언의 카파와 가중 κ를 비교합니다.",
    },
    {
      id: "tree",
      title: "통사 수형도",
      detail: "구성 성분 편집 및 도식, LaTeX 내보내기",
    },
    {
      id: "ud",
      title: "의존 구문",
      detail: "CoNLL-U 자료의 지배소와 품사를 검토하고 의존 거리를 계산합니다.",
    },
    {
      id: "gloss",
      title: "형태소 대역",
      detail:
        "원문과 풀이의 경계를 맞추고 라이프치히 표기 방식으로 예문을 정리합니다.",
    },
    {
      id: "ipa",
      title: "IPA와 음운",
      detail: "발음 전사와 분절음 분포, 최소대립쌍 후보",
    },
    {
      id: "voice",
      title: "음성 분석",
      detail: "스펙트로그램, F0, LPC 봉우리, Praat TextGrid 주석",
    },
  ],
  Panel: ({ tab }) =>
    tab === "library" ? (
      <Library />
    ) : tab === "corpus" ? (
      <Corpus />
    ) : tab === "annotation" ? (
      <Annotation />
    ) : tab === "tree" ? (
      <Constituency />
    ) : tab === "ud" ? (
      <Dependencies />
    ) : tab === "gloss" ? (
      <Glossing />
    ) : tab === "ipa" ? (
      <IPA />
    ) : (
      <Voice />
    ),
} satisfies Tool;
