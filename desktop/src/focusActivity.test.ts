import { describe, expect, it } from "vitest";
import { activeTitle, cleanActivity, historyActivity, studyTitle } from "./focusActivity";
import { type FocusState, focusSources, plannedActivity } from "./focusState";

describe("study entry points", () => {
  it("keeps the subject and the activity together without empty separators", () => {
    expect(studyTitle(" 데미안 읽기 ", " 독어학 ", "reading")).toBe("독어학, 데미안 읽기");
    expect(studyTitle("단어","영어","review")).toBe("영어, 복습, 단어");
    expect(studyTitle("중간고사","","exam")).toBe("시험, 중간고사");
    expect(studyTitle("개인 학습")).toBe("개인 학습");
    expect(cleanActivity("  서론\t\n 읽기  ")).toBe("서론 읽기");
    expect([...cleanActivity("📕".repeat(161))]).toHaveLength(160);
  });

  it("maps the same source and title to the widget and history", () => {
    for(const category of ["reading","study","assignment","exam","review"] as const) {
      const {source}=plannedActivity({category,id:"123"});
      const title=studyTitle("1장 / 2장","문학",category);
      expect(historyActivity(focusSources[source]+" / "+title)).toEqual({kind:source,title});
    }
    expect(historyActivity("Anki / 단어 / 덱")).toEqual({kind:"anki",title:"단어 / 덱"});
    expect(historyActivity("원래 쓰던 과목 / 계획")).toBeNull();
  });

  it("only removes the Anki prefix from actual deck sessions and masks private titles", () => {
    const state: FocusState={mode:"free",running:true,phase:"focus",round:0,elapsed:7,
      duration:0,work:25,short:5,long:15,finished:false,activity:"Anki / 독서 노트",source:"library"};
    expect(activeTitle(state)).toBe("Anki / 독서 노트");
    expect(activeTitle({...state,anki:true})).toBe("독서 노트");
    expect(activeTitle(state,true)).toBe("독서");
  });
});
