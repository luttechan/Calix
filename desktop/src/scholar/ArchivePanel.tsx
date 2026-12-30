import { tx, txSuffix } from "./labels";
import { useMemo, useState } from "react";
import { Btn, Dialog, InfoBox, Row, Check } from "./kit";
import { type Workspace, human } from "./model";
import { type Archive, volume } from "./archive";

export function Capacity({ w }: { w: Workspace }) {
  const { danger, label, ratio } = useMemo(() => volume(w), [w]);
  return (
    <div className="project-quota" data-warn={danger}>
      <span>{tx("자동 저장")}</span>
      <progress
        aria-label={tx("자동 저장 공간")}
        value={Math.min(1, ratio)}
        max={1}
      />
      <span>{label} / 24 MiB</span>
    </div>
  );
}
export function ImportPanel({
  archive,
  accept,
  back,
}: {
  archive: Archive;
  accept: (ids: Set<string>) => void;
  back: () => void;
}) {
  const [chosen, set] = useState(
    () => new Set(archive.projects.map((p) => p.id)),
  );
  const [error, fail] = useState("");
  function change(next: Set<string>) {
    set(next);
    fail("");
  }
  const all = chosen.size === archive.projects.length;
  return (
    <Dialog
      title={tx("백업에서 불러오기")}
      close={back}
      actions={
        <>
          <Btn onClick={back}>{tx("취소")}</Btn>
          <Btn
            look="primary"
            disabled={!chosen.size}
            onClick={() => {
              try {
                accept(chosen);
              } catch (e) {
                fail(human(e));
              }
            }}
          >
            {chosen.size}{txSuffix("개 추가")}
          </Btn>
        </>
      }
    >
      <p className="muted">{tx("사본으로 가져오기. 분석을 재현하려면 출처 프로젝트도 선택하세요.")}</p>
      <Row>
        <Check
          label={tx("전체 선택")}
          checked={all}
          set={(v) =>
            change(new Set(v ? archive.projects.map((p) => p.id) : []))
          }
        />
      </Row>
      <div className="stack">
        {archive.projects.map((p) => (
          <label key={p.id} className="project-line from-backup">
            <input
              type="checkbox"
              checked={chosen.has(p.id)}
              onChange={(e) => {
                const q = new Set(chosen);
                if (e.target.checked) q.add(p.id);
                else q.delete(p.id);
                change(q);
              }}
            />
            <b>{p.title}</b>
            <small>{tx("기록")} {p.notes.length}{txSuffix("개")}</small>
          </label>
        ))}
      </div>
      {error && <InfoBox error>{error}</InfoBox>}
    </Dialog>
  );
}
