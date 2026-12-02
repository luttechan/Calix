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
  const { data, mutate, notify, soundError } = useCalix();
  const request = useRef(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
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
      notify("Palette saved.");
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
        if (pong !== true) throw new Error("Invalid engine reply.");
        if (id !== request.current) return;
        samples.push(performance.now() - start);
      }
      samples.sort((a, b) => a - b);
      setResult(`Median ${samples[2].toFixed(1)} ms, Max ${samples[4].toFixed(1)} ms`);
    } catch (error) {
      if (id === request.current) {
        const detail = error instanceof Error ? error.message : String(error);
        setMeasureError(`Measurement failed. ${detail}`);
        soundError();
      }
    } finally {
      if (id === request.current) setRunning(false);
    }
  }

  return (
    <DeveloperSection title="Experimental Lab" icon={FlaskConical}>
      <DeveloperRow title="Engine latency" icon={Activity} action={
        <button type="button" disabled={running} onClick={() => void measure()}>{running ? "Measuring…" : "Measure"}</button>
      }>
        {measureError ? <InlineError message={measureError} /> : <output aria-live="polite">{result ?? "Five local requests"}</output>}
      </DeveloperRow>
      <DeveloperRow title="Theme palette" icon={Palette} action={
        <button type="button" onClick={() => {
          const colors = paletteValues(getComputedStyle(document.documentElement));
          setSaveError("");
          setEditor({ initial: colors, colors });
        }}>Edit colors</button>
      }>
        <ul className="developer-palette-swatches" aria-label="Theme colors">
          {paletteTokens.map(([, name, token]) => <li key={token} title={name} aria-label={name} style={{ backgroundColor: `var(${token})` }} />)}
        </ul>
      </DeveloperRow>
      {editor && (
        <Modal title="Theme palette" closeLabel="Close" onClose={() => { if (!saving) setEditor(null); }}>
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
                  <label htmlFor={`palette-${key}`}>{label}</label>
                  <ColorField label={label} id={`palette-${key}`} value={validPaletteColor(color) ? color : editor.initial[key]} onChange={update} />
                  <input aria-label={`${label} hex`} value={color} spellCheck={false} required maxLength={7} pattern="#[0-9a-fA-F]{6}" onChange={(event) => update(event.target.value)} />
                </div>;
              })}
            </fieldset>
            <InlineError message={saveError} />
            <div className="dialog-actions">
              <button type="button" disabled={saving || !Object.keys(data.preferences.theme_palette ?? {}).length} onClick={() => void savePalette({})}>Reset defaults</button>
              <button type="submit" className="primary" disabled={saving}>Apply</button>
            </div>
          </form>
        </Modal>
      )}
    </DeveloperSection>
  );
}
