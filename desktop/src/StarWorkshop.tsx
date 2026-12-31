import { useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeftRight, ArrowRight, Gem, Check, ChevronDown, ChevronRight, CircleCheck, Compass, Gift, LockKeyhole, MapPin, PackageOpen, Search, Sparkles, Star, X } from "lucide-react";
import type { HomeItem } from "./AssistantHome";
import { locale, t } from "./i18n";
import { MaterialArt } from "./MaterialArt";
import { PagePicker } from "./PagePicker";
import { quickFind } from "./quickFind";
import { appliedPower, collected, materialOptions, starRecipe, upgradeAvailability, type StarAction, type StarRequest, type StarResult, type Stars, type StudySite } from "./starUpgrades";
import "./star-workshop.css";

type Props = {
  data: Stars;
  items: HomeItem[];
  equipped: Partial<Record<HomeItem["slot"], HomeItem>>;
  label: (item: HomeItem) => string;
  category: (item: HomeItem) => string;
  place: (site: StudySite) => string;
  render: (item: HomeItem) => ReactNode;
  submit: (action: StarAction, request: StarRequest, onRoll?: (result: StarResult) => void) => Promise<boolean>;
  wear: (key: string) => void;
  openBox: () => void;
  pending: boolean;
  initial?: string;
};

export function StarMark({ level }: { level?: number }) {
  return level ? <span className="star-mark" aria-label={t("{0}성", [level])}>
    <Star size={11} fill="currentColor" strokeWidth={1.3}/>{level}
  </span> : null;
}

export function Lens() {
  return <svg className="star-lens" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="16" fill="#283557" stroke="#fce6be" strokeWidth=".9"/>
    <path d="M24 2L28 19L44 24L28 28L24 46L20 28L4 24L20 19Z" fill="#ffe39b"/>
    <path d="M24 5V24L7 24L21 20ZM24 43V24H41L27 27Z" fill="#fffbe0"/>
    <path d="M14 14L24 20L34 14L28 24L34 34L24 28L14 34L20 24Z" fill="#f8bb6c"/>
    <path d="M24 13L29 24L24 35L19 24Z" fill="#fffce6"/>
    <ellipse cx="24" cy="24" rx="24" ry="8.5" transform="rotate(-29 24 24)" stroke="#a6e2ff" fill="none"/>
    <circle cx="41" cy="11" r="2.5" fill="#fff"/>
  </svg>;
}

const number = (n: number) => n.toLocaleString(locale());

function Workpiece({ item, data, render, label, category, equipped, pending, choose }: Props & {
  item: HomeItem; choose: () => void;
}) {
  const { current, max } = starRecipe(data, item.id);
  const power = appliedPower(data, item, current);
  const installed = equipped[item.slot]?.id === item.id;
  return <div className="star-bench" data-ready={max} data-rarity={item.rarity}>
    <button type="button" disabled={pending} onClick={choose} aria-label={t("강화할 아이템 선택")}>
      <span className="star-orbit"><span className="home-item-thumb" style={{"--item-color": item.color} as CSSProperties}>
        {render(item)}
      </span></span>
      <span className="star-desc">
        <small>{category(item)}{installed && <b><Check size={12}/>{t("장착 중")}</b>}</small>
        <strong>{label(item)}</strong>
        <span className="star-track" role="img" aria-label={t("{0}성", [current])}>
          {Array.from({length: data.maxStars}, (_, i) =>
            <Star aria-hidden="true" size={15} key={i} strokeWidth={1.6} fill={i < current ? "currentColor" : "none"}
              className={i < current ? "lit" : ""}/>)}
        </span>
      </span>
      <ChevronDown size={16}/>
    </button>
    <div className="star-stats">
      <span>{t("장착 효과")}</span>
      <span>{t("{0}성", [current])}<strong>+{number(power)}%</strong></span>
      {!max && <><ArrowRight size={14}/><span>{t("{0}성", [current + 1])}
        <strong>+{number(appliedPower(data, item, current + 1))}%</strong></span></>}
    </div>
  </div>;
}

function ItemList({ picked, onPick, onClose, ...props }: Props & {
  picked: string; onPick: (key: string) => void; onClose: () => void;
}) {
  const { items, equipped, label, category, data, render } = props;
  const [filter, setFilter] = useState<"all" | "worn" | "ready">("all");
  const [query, setQuery] = useState("");
  const [requested, setPage] = useState(1);
  const options = useMemo(() => {
    const matches = quickFind(query);
    const ranked = items.flatMap(item => {
      const worn = equipped[item.slot]?.id === item.id;
      const ready = upgradeAvailability(data, item.id);
      if ((filter === "worn" && !worn) || (filter === "ready" && !ready)) return [];
      return matches(label(item), item.name, item.en, category(item))
        ? [{ item, worn, ready, rank: (worn ? 2 : 0) + (ready ? 1 : 0) }] : [];
    });
    return ranked.sort((a,b) => b.rank - a.rank);
  }, [items, equipped, label, category, data, filter, query]);
  const size = 6;
  const pages = Math.max(1, Math.ceil(options.length / size));
  const page = Math.min(requested, pages);
  return <section className="star-list">
    <header><strong>{t("강화할 아이템 선택")}</strong>
      <button data-co-cue="close" type="button" className="icon-button" aria-label={t("닫기")} onClick={onClose}><X size={16}/></button></header>
    <div className="star-search"><Search size={15}/><input autoFocus type="search" value={query}
      aria-label={t("아이템 검색")} placeholder={t("아이템 검색")} onChange={e => { setQuery(e.target.value); setPage(1); }}/></div>
    <div className="star-filters">{(["all", "worn", "ready"] as const).map((key, index) =>
      <button type="button" key={key} onClick={() => { setFilter(key); setPage(1); }} aria-pressed={key === filter}>
        {t(["전체", "장착 중", "강화 가능"][index])}
      </button>)}</div>
    <div className="star-grid">
      {options.slice((page-1)*size, page*size).map(({item, worn, ready}) =>
        <button data-co-cue="place" type="button" key={item.id} aria-pressed={item.id === picked} onClick={() => onPick(item.id)}>
          <span className="home-item-thumb" style={{"--item-color": item.color} as CSSProperties}>{render(item)}</span>
          <span><b>{label(item)}</b><small>
            {worn && <Check size={13} aria-label={t("장착 중")}/>}
            {ready ? <em>{ready === "direct" ? t("강화 가능") : t("대체 가능")}</em> : t("{0}성", [data.levels[item.id] ?? 0])}
          </small></span>
        </button>)}
    </div>
    {!options.length && <p className="star-note" role="status">{t("조건에 맞는 아이템이 없습니다.")}</p>}
    {pages>1 && <PagePicker label={t("아이템 목록")} page={page} pages={pages} onChange={setPage}/>}
  </section>;
}

function PlaceCard({ site, data, pending, submit, place }: Pick<Props, "data" | "pending" | "submit" | "place"> & { site: StudySite }) {
  const selected = site.id === data.site;
  const now = data.sites.find(row => row.id === data.active);
  return <section className="star-place">
    <div className="star-heading"><b><Compass size={16}/>{t("재료별 기본 확률")}</b>
      {selected ? <span className="star-confirmed"><CircleCheck size={14}/>{t("수집 지역")}</span>
        : <button data-co-cue="map" type="button" disabled={pending || !site.unlocked}
            onClick={() => void submit("star_site", {id: site.id, rev: data.rev})}>{t("여기서 수집")}</button>}
    </div>
    {selected && now && now.id !== site.id &&
      <small className="star-note">{t("이번 학습의 수집 지역은 {0}입니다. 지역 변경은 다음 학습부터 적용됩니다.", [place(now)])}</small>}
    <ul className="star-sources">
      {site.materials.map(part => <li key={part.id} data-special={part.special || undefined}>
        <MaterialArt part={part}/>
        <span><strong>{t(part.name)}</strong>
          {part.special === 2 && <em className="star-exclusive">{t("항로 특산")}</em>}
          <small>{part.until === 1 ? t("다음 획득 확정") : t("최대 {0}회 안에 획득", [part.until])}</small></span>
        <span className="star-rate">{part.chance}%</span>
        <b>{number(part.count)}<small>{t("보유")}</small></b>
      </li>)}
    </ul>
  </section>;
}

function Materials({ initialSite, ...props }: Props & { initialSite?: string }) {
  const { data, place, pending } = props;
  const [region, setRegion] = useState(initialSite ?? data.site);
  const [query, setQuery] = useState("");
  const find = quickFind(query);
  const choices = data.sites.filter(site => find(place(site), site.name, ...site.materials.map(m => t(m.name))));
  const selected = choices.find(site => site.id === region) ?? choices[0];
  const total = data.sites.flatMap(row => row.materials).reduce((n, part) => n + part.count, 0);
  const last = collected(data);
  return <div className="star-materials">
    <div className="star-heading"><b><PackageOpen size={17}/>{t("보유 재료")}</b>
      <strong>{t("{0}개", [number(total)])}</strong></div>
    <div className="star-search"><Search size={15}/><input type="search" value={query} placeholder={t("지역 또는 재료 검색")}
      aria-label={t("지역 또는 재료 검색")} onChange={e => setQuery(e.target.value)}/></div>
    {selected ? <>
      <label className="star-select"><select aria-label={t("지역 선택")} value={selected.id} disabled={pending}
        onChange={event => setRegion(event.target.value)}>
        {choices.map(site => <option key={site.id} value={site.id}>
          {site.id === data.site ? "✓ " : ""}{place(site)}
        </option>)}
      </select></label>
      <PlaceCard {...props} site={selected}/>
    </> : <p className="star-note">{t("검색 결과 없음")}</p>}
    {last && <section aria-label={t("지난 학습")} className="star-recent">
      <h4>{t("지난 학습")}<span>{place(last.site)} / {t("{0}회", [last.rolls])}</span></h4>
      {last.items.length ? last.items.map(({part,amount}) =>
        <span key={part.id}><MaterialArt part={part}/>{t(part.name)} <b>+{number(amount)}</b></span>)
        : <small>{t("획득 재료 없음")}</small>}
    </section>}
    <small className="star-note">{t("집중 {0}분당 재료별 1회 추첨, 학습 종료 시 지급", [data.minutes])}</small>
  </div>;
}


export function StarWorkshop(props: Props) {
  const { data, items, equipped, initial, pending, submit, wear, openBox, place } = props;
  const [view, setView] = useState<"upgrade" | "materials">("upgrade");
  const [sourceId, setSource] = useState<string>();
  const [selected, setSelected] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [rolled, setRolled] = useState<StarResult>();
  const [payment, setPayment] = useState<{ item: string; target: number; site: string }>();
  const oddsId = useId();
  const worn = items.filter(item => equipped[item.slot]?.id === item.id);
  const ready = (item: HomeItem) => upgradeAvailability(data, item.id);
  const item = items.find(row => row.id === selected) ?? worn.find(ready) ?? worn[0] ?? items.find(ready) ?? items[0];
  const currentSite = data.sites.find(site => site.id === data.site);
  const inspect = (key?: string) => {
    setSource(key);
    setPicker(false);
    setView("materials");
  };
  function bench(piece: HomeItem) {
    const target = (data.levels[piece.id] ?? 0) + 1;
    const substitute = payment?.item === piece.id && payment.target === target ? payment.site : undefined;
    const choices = materialOptions(data, piece.id);
    const { current, max, plan, source, costs, basic, valid, ready: available } =
      starRecipe(data, piece.id, substitute);
    const alternate = substitute !== undefined;
    const setSourceForStep = (site: string) => {
      // A study reward can change the first affordable item while this quote is open.
      setSelected(piece.id);
      setPayment({ item: piece.id, target, site });
      setRolled(undefined);
    };
    const installed = equipped[piece.slot]?.id === piece.id;
    const outcome = rolled?.id === piece.id && rolled.star === current ? rolled : undefined;
    const complete = outcome?.success === true;
    const missed = outcome?.success === false;
    const requirement = !plan ? "" : plan.stage ? t("마지막 항로 {0}단계 완료", [plan.stage])
      : plan.growth ? t("Lv. {0} / 누적 성장 {1}", [plan.level, number(plan.growth)])
      : t("과일 Lv. {0}", [plan.level]);
    const improve = async () => {
      if (!available || pending) return;
      setSelected(piece.id);
      await submit("star_up", { id: piece.id, rev: data.rev, star: target,
        ...(alternate ? {substitute} : {}) }, result => {
        if (result.success) setPayment(undefined);
        setRolled(result);
      });
    };
    return <div className="star-area" key={piece.id + "/" + current} data-improved={complete} data-missed={missed} aria-busy={pending}>
      <Workpiece {...props} item={piece} choose={() => setPicker(true)}/>
      <div className="star-feedback" role="status" aria-live="polite">
        {complete ? <span><Sparkles size={15}/>{t("{0}성 강화 완료", [current])}</span> :
          max && <span><Sparkles size={15}/>{t("최고 단계")}</span>}
        {!installed && <button data-co-cue="wear" type="button" disabled={pending}
          onClick={() => wear(piece.id)}>{t(["weapon", "trinket"].includes(piece.slot) ? "장착" : "배치")}<ChevronRight size={15}/></button>}
      </div>
      {!max && (choices.length > 0 || alternate) && <div className="star-pricing">
        <div className="star-methods" role="group" aria-label={t("강화 재료 선택")}>
          <button type="button" aria-pressed={!alternate} disabled={pending}
            onClick={() => {setSelected(piece.id); setPayment(undefined); setRolled(undefined);}}>
            <Gem size={15}/>{t("전용 재료")}
          </button>
          <button type="button" aria-pressed={alternate} disabled={pending || !choices.length}
            onClick={() => {if (!alternate) setSourceForStep(choices[0].site.id);}}>
            <ArrowLeftRight size={15}/>{t("대체 재료")}
            {!alternate && choices[0]?.ready && <Check size={15} aria-label={t("대체 가능")}/>}
          </button>
        </div>
        {alternate && <>
          <label className="star-select"><select aria-label={t("대체 지역 선택")} value={substitute}
            disabled={pending} onChange={event => setSourceForStep(event.target.value)}>
            {!source && <option value={substitute} disabled>{t("지역 선택")}</option>}
            {choices.map(({site, ready}) =>
              <option key={site.id} value={site.id}>{ready ? "✓ " : ""}{place(site)}</option>)}
          </select></label>
          <small className="star-note">{t("해당 지역 재료만 사용. 성공률 동일")}</small>
        </>}
      </div>}
      {!max && (source && valid && basic ? <>
        <div className="star-heading">
          <b>{plan.classic && !alternate ? t("이전 재료 적용") : t("보유 / 필요")}</b>
          <button type="button" onClick={() => {setSelected(piece.id); inspect(source.id);}}>
            <MapPin size={14}/>{place(source)}<ChevronRight size={14}/>
          </button>
        </div>
        <ul className="star-costs" aria-label={t("필요 재료")}>
          {costs.map(({part, need}) =>
            <li key={part.id} data-met={part.count >= need} data-special={part.special || undefined}>
              <MaterialArt part={part}/>
              <span>{t(part.name)}
                <span className="star-amount">
                  <b>{number(part.count)}</b><span>/</span><b>{number(need)}</b>
                  {part.count >= need ? <Check size={14} aria-label={t("충분")}/> :
                    <small>{t("{0}개 부족", [number(need - part.count)])}</small>}
                </span>
              </span>
            </li>)}
        </ul>
        <div className="star-odds" id={oddsId} data-certain={plan.until === 1}>
          <div>
            <strong>{t("성공률 {0}%", [plan.chance])}</strong>
            <span>{plan.until === 1 ? t("이번 강화 확정") : t("최대 {0}회 안에 성공", [plan.until])}</span>
          </div>
          <div className="star-chance" aria-hidden="true"><i style={{width: plan.chance + "%"}}/></div>
          <div className="star-retry">
            <span>{t("{0}번째 시도", [plan.attempt])}</span>
            {plan.previous && <b>{t("이전 확률 적용")}</b>}
            {plan.raiseIn > 0 && <span>{plan.raiseIn === 1
              ? t("이번에 실패하면 {0}%", [plan.nextChance])
              : t("{0}회 더 실패하면 {1}%", [plan.raiseIn, plan.nextChance])}</span>}
          </div>
          <div className="star-roll-note" role="status" aria-live="polite" aria-atomic="true">
            {missed ? <span key={outcome?.attempt}>
              <Star size={14} aria-hidden="true"/>{t("강화 실패, {0} 1개 소모", [t(basic.name)])}
              <span className="sr-only">{t("성공률 {0}%", [plan.chance])} {t("{0}번째 시도", [plan.attempt])}</span>
            </span> : plan.until !== 1 && t("실패 시 {0} 1개만 소모", [t(basic.name)])}
          </div>
        </div>
        <div className="star-cta">
          {available ? <button data-co-cue="combine" type="button" className="primary" disabled={pending} aria-describedby={oddsId} onClick={() => void improve()}>
            <Sparkles size={16}/>{alternate ? t("대체 재료로 {0}성 강화", [target]) : t("{0}성으로 강화", [target])}</button>
            : <button data-co-cue="map" type="button" disabled={pending} onClick={() => inspect(source.id)}>
              <Compass size={16}/>{t("수집 지역 보기")}</button>}
          {!available && <small>{t("집중 {0}분당 1회 추첨, 학습 종료 시 지급", [data.minutes])}</small>}
        </div>
      </> : <div className="star-locked">
        <LockKeyhole size={17}/><div><b>{plan && !source ? t("미발견 지역") : t("재료 정보를 불러오지 못했습니다.")}</b>
          {requirement && <span>{requirement}</span>}
          {!alternate && choices.length > 0 && <span>{t("이전 지역 재료로 대체 가능")}</span>}</div>
      </div>)}
    </div>;
  }
  return <section className="star-workshop" aria-label={t("별빛 강화")}>
    <header className="star-title">
      <h3><Lens/>{t("별빛 강화")}</h3>
      <div className="star-filters">
        <button type="button" aria-pressed={view==="upgrade"} onClick={() => {setView("upgrade"); setPicker(false);}}>{t("강화")}</button>
        <button type="button" aria-pressed={view==="materials"} onClick={() => inspect()}>{t("재료함")}</button>
      </div>
    </header>
    {view === "materials" ? <Materials key={sourceId} {...props} initialSite={sourceId}/> :
      picker && item ? <ItemList {...props} picked={item.id} onClose={() => setPicker(false)}
        onPick={key => {setSelected(key); setPicker(false); setRolled(undefined); setPayment(undefined);}}/> :
      <>
        {item ? bench(item) :
          <div className="star-empty">
            <Gift size={30}/><p>{t("강화할 아이템 없음")}</p>
            <button data-co-cue="chest" type="button" onClick={openBox} disabled={pending}>{t("달빛 상자")} <ChevronRight size={15}/></button>
          </div>}
        {currentSite && <button data-co-cue="map" className="star-current" type="button" onClick={() => inspect(currentSite.id)}>
          <MapPin size={15}/><span>{t("수집 지역")}</span>
          <strong>{place(currentSite)}</strong><ChevronRight size={15}/>
        </button>}
      </>}
  </section>;
}
