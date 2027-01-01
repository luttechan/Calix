import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { Btn, Field, IconBtn, Row, useLab } from "../kit";
import { tx } from "../labels";
import { additional, nextName, type Additional } from "./named";

export function useExtraFunctions() {
  const { project, patch } = useLab();
  const definitions = project.data["mathematics.functions"];
  const functions = useMemo(() => additional(definitions), [definitions]);
  const change = (next: Additional) =>
    patch((p) => ({
      ...p,
      data: { ...p.data, "mathematics.functions": next },
    }));
  return [functions, change] as const;
}

export function FunctionRows({
  functions,
  change,
}: {
  functions: Additional;
  change: (next: Additional) => void;
}) {
  const focus = useRef("");
  const group = useRef<HTMLDivElement>(null);
  const [removed, setRemoved] = useState<[string, string] | null>(null);
  useLayoutEffect(() => {
    if (!focus.current) return;
    const target = group.current?.querySelector<HTMLInputElement>("#sci-" + focus.current);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
    focus.current = "";
  });
  function add(key: string, value: string) {
    focus.current = key;
    setRemoved(null);
    change({ ...functions, [key]: value });
  }
  return (
    <div ref={group} className="extra-functions">
      {Object.entries(functions).map(([key, value]) => (
        <div className="named-entry" key={key}>
          <Field
            label={key + "(x)"}
            id={"sci-" + key}
            value={value}
            mono
            maxLength={600}
            set={(v) => change({ ...functions, [key]: v })}
          />
          <IconBtn
            label={tx("함수 {0} 삭제", key + "(x)")}
            onClick={() => {
              const remaining = { ...functions };
              delete remaining[key];
              setRemoved(value ? [key, value] : null);
              change(remaining);
            }}
          >
            <Trash2 />
          </IconBtn>
        </div>
      ))}
      <Row className="tight">
        <Btn icon={<Plus />} look="tone" onClick={() => add(nextName(functions), "")}>
          {tx("함수 추가")}
        </Btn>
        {removed && !(removed[0] in functions) && (
          <Btn icon={<Undo2 />} look="flat" onClick={() => add(...removed)}>
            {removed[0]}(x) {tx("복원")}
          </Btn>
        )}
      </Row>
    </div>
  );
}
