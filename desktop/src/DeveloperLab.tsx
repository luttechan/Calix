import { t, useLanguage } from "./i18n";
import { Activity, FlaskConical, Palette } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { DeveloperRow, DeveloperSection } from "./DeveloperSection";
import { paletteTokens, paletteValues, validPaletteColor } from "./themePalette";
import { ColorField } from "./ColorField";
import { InlineError } from "./InlineError";
import type { PaletteColor, ThemePalette } from "./types";

export function DeveloperLab() {
  useLanguage();
  const { data, mutate, notify, soundError } = useCalix();
  const request = useRef(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<[string, string] | null>(null);
  const [measureError, setMeasureError] = useState("");
  const [editor, setEditor] = useState<{ initial: Record<PaletteColor, string>; colors: Record<PaletteColor, string> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  useEffect(() => () => { request.current++; }, []);

  async function savePalette(colors: ThemePalette) {
    setSaving(true);
    setSaveError("");
    try {
      await mutate("preferences.palette.save", { theme: data.preferences.theme, colors });
      setEditor(null);
      notify(t("팔레트를 저장했습니다."));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  async function measure() {
    const id = ++request.current;
    setRunning(true);
    setResult(null);
    setMeasureError("");
    try {
      const samples: number[] = [];
      for (let index = 0; index < 5; index++) {
        const start = performance.now();
        const pong = await rpc<boolean>("diagnostics.ping", {}, 2500);
        if (pong !== true) throw new Error("엔진 응답이 올바르지 않습니다.");
        if (id !== request.current) return;
        samples.push(performance.now() - start);
      }
      samples.sort((a, b) => a - b);
      setResult([samples[2].toFixed(1), samples[4].toFixed(1)]);
    } catch (error) {
      if (id === request.current) {
        const detail = error instanceof Error ? error.message : String(error);
        setMeasureError(detail);
        soundError();
      }
    } finally {
      if (id === request.current) setRunning(false);
    }
  }

  return (
    <DeveloperSection title={t("실험실")} icon={FlaskConical}>
      <DeveloperRow title={t("엔진 응답 시간")} icon={Activity} action={
        <button type="button" disabled={running} onClick={() => void measure()}>{running ? t("측정 중") : t("측정")}</button>
      }>
        {measureError ? <InlineError message={t("측정하지 못했습니다. {0}", [t(measureError)])} /> : <output aria-live="polite">{result ? t("중앙값 {0} ms, 최댓값 {1} ms", result) : t("로컬 요청 5회")}</output>}
      </DeveloperRow>
      <DeveloperRow title={t("테마 팔레트")} icon={Palette} action={
        <button type="button" onClick={() => {
          const colors = paletteValues(getComputedStyle(document.documentElement));
          setSaveError("");
          setEditor({ initial: colors, colors });
        }}>{t("색상 편집")}</button>
      }>
        <ul className="developer-palette-swatches" aria-label={t("테마 색상")}>
          {paletteTokens.map(([, name, token]) => <li key={token} title={t(name)} aria-label={t(name)} style={{ backgroundColor: `var(${token})` }} />)}
        </ul>
      </DeveloperRow>
      {editor && (
        <Modal title={t("테마 팔레트")} closeLabel={t("닫기")} onClose={() => { if (!saving) setEditor(null); }}>
          <form className="developer-tool-form" onSubmit={(event) => {
            event.preventDefault();
            if (saving || !Object.values(editor.colors).every(validPaletteColor)) return;
            const overrides = { ...data.preferences.theme_palette };
            for (const [key] of paletteTokens) {
              if (editor.colors[key].toLowerCase() !== editor.initial[key].toLowerCase()) overrides[key] = editor.colors[key];
            }
            void savePalette(overrides);
          }}>
            <fieldset className="dev-palette-editor" disabled={saving}>
              {paletteTokens.map(([key, label]) => {
                const color = editor.colors[key];
                const update = (value: string) => setEditor({ ...editor, colors: { ...editor.colors, [key]: value } });
                return <div className="dev-palette-field" key={key}>
                  <label htmlFor={`palette-${key}`}>{t(label)}</label>
                  <ColorField label={t(label)} id={`palette-${key}`} value={validPaletteColor(color) ? color : editor.initial[key]} onChange={update} />
                  <input aria-label={`${t(label)} HEX`} value={color} spellCheck={false} required maxLength={7} pattern="#[0-9a-fA-F]{6}" onChange={(event) => update(event.target.value)} />
                </div>;
              })}
            </fieldset>
            <InlineError message={saveError} />
            <div className="dialog-actions">
              <button type="button" disabled={saving || !Object.keys(data.preferences.theme_palette ?? {}).length} onClick={() => void savePalette({})}>{t("기본값 복원")}</button>
              <button type="submit" className="primary" disabled={saving}>{t("적용")}</button>
            </div>
          </form>
        </Modal>
      )}
    </DeveloperSection>
  );
}
