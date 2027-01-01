import { useEffect, useState } from "react";
import { Check, Radio, Timer, Sprout, BookOpen } from "lucide-react";
import { useCalix } from "./App";
import { useHost } from "./companion/host";
import { timerText } from "./focusState";
import { t, useLanguage } from "./i18n";
import { useDiscord, useDiscordCard, usePresenceStatus } from "./DiscordBridge";
import { pictures, messages, statusLine, customByteLimit, checkCaption, type Message, type Picture, type Preference } from "./discordPrefs";
import activity from "./discordActivity.json";
import logo from "./assets/discord/calix_logo.webp";
import clone from "./assets/discord/clone.webp";
import gana from "./assets/discord/gana.webp";
import lisette from "./assets/discord/lisette.webp";
import orchard from "./assets/discord/orchard.webp";
import "./discord.css";

const art = {calix_logo: logo, clone, gana, lisette, orchard};
const names: Record<Picture, string> = {
  calix_logo: "Calix", clone: "클로네", gana: "가나", lisette: "리제트", orchard: "별빛 과수원",
};
const states = {
  off: "공개 안 함", connecting: "Discord 연결 중", waiting: "Discord 실행 대기",
  active: "Discord 연결됨", standby:"Master Kit 우선 표시", unavailable: "Discord 연결 불가",
};

const visibility = [
  ["showTime", "집중 시간", Timer],
  ["showLevel", "과수원 등급", Sprout],
  ["showSubject", "과목명", BookOpen],
] as const;

function Elapsed({since}: {since: number}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return <span className="discord-time"><Timer size={13} aria-hidden="true"/>
    {timerText(Math.floor(now / 1000) - since, true)}
  </span>;
}

export function DiscordSettings() {
  const scope = useCalix().data.guideScope ?? "main";
  return <DiscordPanel key={scope} scope={scope}/>;
}

function DiscordPanel({scope}: {scope: string}) {
  const {ganaUnlocked, hidden} = useHost();
  const lang = useLanguage();
  const {pref, update} = useDiscord(scope);
  const [draft, setDraft] = useState<string | null>(null);
  const [issue, setIssue] = useState(false);
  const save = (patch: Partial<Preference>) => {
    const ok = update(patch);
    setIssue(!ok);
    return ok;
  };
  const status = usePresenceStatus();
  const state = pref.enabled ? status === "off" ? "connecting" : status : "off";
  const card = useDiscordCard(pref);
  const {picture, message} = card;
  const summary = statusLine(card);
  const entries = pictures.filter(id => id !== "gana" || ganaUnlocked);
  const copy = activity[lang];
  const custom = message === "custom";
  const editing = draft !== null || custom;
  const input = draft ?? card.custom ?? "";
  const {text, bytes, problem} = checkCaption(input);
  const dirty = draft !== null && (!custom || text !== card.custom);
  const invalid = problem && input ? t({
    short: "두 글자 이상 입력하세요.",
    long: "128바이트를 넘었습니다.",
    content: "링크, 멘션, 예약 문구는 쓸 수 없습니다.",
  }[problem]) : "";
  const live = custom ? card.custom : copy[message];
  const apply = () => {
    if (dirty && !problem && save({message:"custom", custom:text})) setDraft(null);
  };
  function choose(value: string) {
    if (value === "custom") {
      setDraft(card.custom ?? "");
      return;
    }
    setDraft(null);
    if (message !== value) save({message:value as Message, custom:undefined});
  }
  return <section className="glass settings-panel discord-panel" aria-labelledby="discord-heading" data-setting="discord">
    <div className="settings-heading">
      <Radio aria-hidden="true" />
      <h2 id="discord-heading">{t("Discord 활동 상태 표시")}</h2>
      <button type="button" role="switch" aria-checked={pref.enabled} aria-labelledby="discord-heading"
        className={"switch" + (pref.enabled ? " on" : "")} onClick={() => save({enabled: !pref.enabled})}><i/></button>
    </div>
    <div className="discord-grid">
      <div className="discord-choices">
        <fieldset className="discord-art">
          <legend>{t("활동 이미지")}</legend>
          <div style={{gridTemplateColumns: "repeat(" + entries.length + ", minmax(0, 1fr))"}}>
            {entries.map(id => <label key={id} className="discord-option" data-selected={picture === id}>
              <input type="radio" name="discord-image" value={id} checked={picture === id}
                onChange={() => save({picture:id})}/>
              <span className="discord-thumb"><img src={art[id]} alt="" width="60" height="60" draggable={false}/>
                {picture === id && <Check size={17} strokeWidth={3} aria-hidden="true"/>}</span>
              <span>{t(names[id])}</span>
            </label>)}
          </div>
        </fieldset>
        <label className="discord-copy">
          <span>{t("활동 문구")}</span>
          <select value={editing ? "custom" : message} onChange={e => choose(e.currentTarget.value)}>
            {messages.filter(k => k !== "gana" || ganaUnlocked).map(k => <option key={k} value={k}>{copy[k]}</option>)}
            <option value="custom">{t("직접 입력")}</option>
          </select>
        </label>
        {editing && <div className="discord-editor">
          <input type="text" name="discord-caption" dir="auto" autoComplete="off" spellCheck={false}
            aria-label={t("Discord에 표시할 문구")} placeholder={t("Discord에 표시할 문구")}
            aria-describedby="discord-caption-hint discord-caption-count" aria-invalid={!!invalid}
            value={input} onChange={e => setDraft(e.currentTarget.value)}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key !== "Enter" && e.key !== "Escape") return;
              e.preventDefault();
              e.stopPropagation();
              if (e.key === "Escape") setDraft(null);
              else apply();
            }}/>
          <div className="discord-check">
            <span id="discord-caption-hint" role="status" data-invalid={!!invalid}>
              {invalid || (dirty && pref.enabled && state !== "standby" ? t("적용하면 Discord에 공개됩니다.") : "")}
            </span>
            <bdi dir="ltr" id="discord-caption-count" data-invalid={problem === "long"}>{bytes} / {customByteLimit} B</bdi>
          </div>
          <div className="discord-actions">
            <button type="button" className="secondary" disabled={!dirty} onClick={() => setDraft(null)}>{t("취소")}</button>
            <button type="button" className="primary" disabled={!dirty || !!problem} onClick={apply}>{t("적용")}</button>
          </div>
        </div>}
        <fieldset className="discord-fields">
          <legend>{t("공개 항목")}</legend>
          <div>
            {visibility.map(([key,label,Icon]) => <label key={key} data-checked={pref[key]}>
              <input type="checkbox" checked={pref[key]} onChange={e => save({[key]:e.currentTarget.checked})}/>
              <Icon size={15} aria-hidden="true"/><span>{t(label)}</span>
              <Check size={14} strokeWidth={3} aria-hidden="true"/>
            </label>)}
          </div>
        </fieldset>
      </div>
      <div className="discord-scene">
        <div className="discord-summary"><span>{t("미리보기")}{dirty && " (" + t("적용 전") + ")"}</span>
          <span role="status" data-status={state}>{t(states[state])}</span></div>
        <div className="discord-sample">
          <img src={art[picture]} alt={t(names[picture])} width="80" height="80"/>
          <div><strong>Calix Aurora</strong>
            <bdi className="discord-caption" dir="auto">{dirty && !problem ? text : live}</bdi>
            {summary && <bdi>{summary}</bdi>}
            {card.since && <Elapsed since={card.since}/>}
          </div>
        </div>
        <p>{t(state==="standby" ? "Master Kit 종료 시 이 설정을 다시 적용합니다." : "집중 중에만 학습 종류, 경과 시간, 과목명을 표시합니다.")}</p>
        {pref.showSubject && <p>{t(hidden ? "공공장소 모드에서는 과목명을 숨깁니다." : "과제명, 메모, 책 제목, Anki 덱 이름은 공개하지 않습니다.")}</p>}
      </div>
    </div>
    {issue && <p role="alert">{t("이 PC에 공개 설정을 저장하지 못했습니다.")}</p>}
  </section>;
}
