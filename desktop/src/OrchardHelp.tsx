import { useRealmLabel } from "./OmniumRealm";
import { OrchardIcon } from "./OrchardIcon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Armchair, BookOpen, ChevronLeft, ChevronRight, Droplets, Heart, Image, Medal, Orbit, Package, Sparkles, Sprout, Star, Target } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { focusScenes, hyperRewards, oathScenes } from "./FocusScenery";
import { growthFrames, label, outfits, requirement, wardrobeName } from "./regaliaCatalog";
import { homeRegions } from "./AssistantHomeMap";
import { destinationName, type SpaceChart } from "./AssistantSpaceMap";
import { PixelFruit } from "./PixelFruit";
import { produce } from "./orchardPets";
import { orchardBadgeRequirements } from "./OrchardBadges";
import { useOrchardContent } from "./OrchardContent";
import { locale, t, useLanguage } from "./i18n";
import "./orchard-help.css";

type Rules = {
  growth: number[];
  care: { feed: number; pet: number; water: number; pets: number; stress: number; penalty: number };
  goal: { free: number; cost: number };
  boxMinutes: number;
  upgrade?: {
    minutes: number; stars: number; bonuses: Record<string, number>; limit: number; sites: number; materials: number;
    specialties?: number; lateSpecialties?: number;
    rules: { base: number; step: number; interval: number; cap: number }[];
  };
  ankiDeckBoxes: number;
  ankiCardsPerBox: number;
  buildingInterval: number; buildingStart: number; buildingTotal: number;
  renameTicketChance: number;
  starGuarantee:number; itemGuarantee:number;
  interiorChance:number; interiorGuarantee:number;
  fusion:{success:number;stay:number;downgrade:number;breakage:number;cap:number}[];
  rarity: Record<"common" | "rare" | "legendary" | "transcendent", number>;
  room: { rarity: Rules["rarity"]; complete: number; pair: number; set: number; catalogSize: number; catalogBonus: number; limit: number };
  practice: { daily: [minutes: number, points: number][]; weekly: [days: number, points: number][]; weeklyMinutes: number };
  hyper: [days: number, hours: number, weeks: number][];
  regions: Record<string, number>;
  bondRanks: number[];
  bondPoints: Record<"greet" | "walk" | "gift" | "study", number>;
  bondMinutes: number;
  oath: number[];
  oathLevel: number;
  spaceLevel: number;
  spaceChapters: SpaceChart["chapters"];
};

type Row = { name: ReactNode; value: ReactNode; key?: string; tint?: string };

function bonusTotals(steps: [number, number][], label: string) {
  let total = 0;
  return steps.map(([threshold, points]) => {
    total += points;
    return t(label, [threshold, total]);
  }).join(" / ");
}

function RulesTable({ title, icon, rows, columns = ["항목", "기준"] }: {
  title: string; icon: ReactNode; rows: Row[]; columns?: [string, string];
}) {
  return <table className="orchard-rule-table">
    <caption>{icon}{title}</caption>
    <thead><tr>{columns.map(label => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
    <tbody>{rows.map(({ name, value, key, tint }, index) =>
      <tr key={key ?? index}><th scope="row">{tint && <i style={{ backgroundColor: tint }} aria-hidden="true" />}{name}</th><td>{value}</td></tr>)}</tbody>
  </table>;
}

const topics = [
  { name: "성장과 돌봄", icon: Sprout },
  { name: "성장 단계", icon: Star },
  { name: "소꿉집", icon: Armchair },
  { name: "소꿉 도감", icon: BookOpen },
  { name: "별의 항로", icon: Orbit },
  { name: "해금 보상", icon: Image },
  { name: "업적", icon: Medal },
  { name: "꾸미기", icon: Sparkles },
] as const;

function OrchardHelp({ earnedTier, onClose }: { earnedTier: number; onClose: () => void }) {
  const realmLabel = useRealmLabel();
  const language = useLanguage();
  const [rules, setRules] = useState<Rules>();
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const pack = useOrchardContent();
  useEffect(() => {
    let live = true;
    void rpc<Rules>("focus.guide").then(value => { if (live) setRules(value); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const number = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });
  const format = (value: number) => number.format(value);
  const growthRows = rules?.growth.map((threshold, tier) => ({
    key: String(tier), name: <span className="orchard-guide-pet">
      {(tier < 20 || pack?.installed) && <PixelFruit tier={tier} grape={false} name="" fire={false} />}
      <span>Lv. {tier + 1} {t(produce[tier])}</span>
    </span>, value: format(threshold),
  }));
  const rarity = [
    { id: "common", name: "새싹", tint: "#6aab83" }, { id: "rare", name: "꽃봉오리", tint: "#d884a9" },
    { id: "legendary", name: "달열매", tint: "#c79544" }, { id: "transcendent", name: "별사탕", tint: "#a98bdc" },
  ] as const;
  function goTo(next: number) {
    viewport.current?.scrollTo(0, 0);
    setPage(next);
  }
  function renderPage() {
    if (!rules || !growthRows) return <p className="orchard-help-status" role={failed ? "alert" : "status"}>
      {t(failed ? "기준을 불러오지 못했습니다." : "불러오는 중")}
    </p>;
    switch (page) {
      case 0: return <div className="orchard-help-tables">
        <RulesTable title={t("집중")} icon={<Target size={17} />} rows={[
          { name: t("집중 포인트"), value: t("집중 10분마다 1 P") },
          { name: t("집중 성장"), value: t("10분당 1~1.75점 (누적 집중 1,000시간까지 증가)") },
          { name: t("하루 학습 보너스"), value: bonusTotals(rules.practice.daily, "{0}분 +{1}") },
          { name: t("주간 학습 보너스"), value: t("하루 {0}분 이상", [rules.practice.weeklyMinutes]) + " (" +
            bonusTotals(rules.practice.weekly, "{0}일 +{1}") + ")" },
          { name: t("공부한 날"), value: t("하루 집중 10분 이상") },
          { name: t("오늘의 집중 목표"), value: t("하루 {0}회 무료, 이후 {1} P", [rules.goal.free, rules.goal.cost]) },
        ]} />
        <RulesTable title={t("돌봄")} icon={<Sprout size={17} />} rows={[
          { name: t("무료 먹이"), value: t("하루 1개") },
          { name: t("먹이 주기"), value: t("먹이 1개당 성장 +{0}", [format(rules.care.feed)]) },
          { name: t("물 주기"), value: t("하루 1회 (성장 +{0}, 스트레스 −2)", [format(rules.care.water)]) },
          { name: t("쓰다듬기"), value: t("하루 {0}회 (성장 +{1})", [rules.care.pets, format(rules.care.pet)]) },
          { name: t("볼 당기기"), value: t("토마토 스트레스 {0} 도달 시 성장 −{1}", [rules.care.stress, format(rules.care.penalty)]) },
          { name: t("펫 해금"), value: t("목표 점수 도달 후 먹이 1개") },
          { name: t("포도"), value: t("토마토에게 먹이를 줄 때마다 1%") },
        ]} />
      </div>;
      case 1: return <div className="orchard-help-tables orchard-help-three orchard-help-scores">
        <RulesTable title="Lv. 1–8" icon={<Sprout size={17} />} rows={growthRows.slice(0, 8)} columns={["펫", "누적 성장 점수"]} />
        <RulesTable title={t("소요산 너머")} icon={<Star size={17} />} rows={growthRows.slice(8, 20)} columns={["펫", "누적 성장 점수"]} />
        <RulesTable title={t("창세의 장")} icon={<Star size={17} />} rows={growthRows.slice(20)} columns={["펫", "누적 성장 점수"]} />
      </div>;
      case 2: return <div className="orchard-help-tables">
        <RulesTable title={t("어시스턴트 호감도")} icon={<Heart size={17} />} rows={[
          { name: t("인사하기"), value: "+" + rules.bondPoints.greet },
          { name: t("산책하기"), value: "+" + rules.bondPoints.walk },
          { name: t("선물"), value: "+" + rules.bondPoints.gift + " / " + t("좋아하는 선물 +1") },
          { name: t("함께 공부"), value: t("집중 {0}분에 +{1}", [rules.bondMinutes, rules.bondPoints.study]) },
          { name: t("하루 횟수"), value: t("행동별 1회, 함께 공부하기는 하루 1회") },
          { name: t("호감도 등급"), value: rules.bondRanks.map(format).join(" / ") },
        ]} />
        <RulesTable title={realmLabel("소꿉집 성장 보너스")} icon={<Armchair size={17} />} rows={[
          { name: t("가구 등급"), value: rarity.map(({ id, name }) => t(name) + " +" + rules.room.rarity[id] + "%p").join(" / ") },
          { name: t("배치 완성"), value: t("4칸 배치 +{0}%p", [rules.room.complete]) },
          { name: t("지역 테마"), value: t("같은 지역 또는 항로 구간 2~3개 +{0}%p, 4개 +{1}%p", [rules.room.pair, rules.room.set]) },
          { name: t("가구 수집"), value: t("배치한 유형마다 {0}종 수집 시 +{1}%p", [rules.room.catalogSize, rules.room.catalogBonus]) },
          { name: t("가구 합계"), value: t("최대 +{0}%", [rules.room.limit]) },
          { name: t("적용 기준"), value: t("방별 보너스 중 가장 높은 값만 적용 (최대 {0}%)", [rules.room.limit + (rules.upgrade?.limit ?? 0)]) },
          { name: t("돌봄"), value: t("먹이, 물, 쓰다듬기에 적용") },
        ]} />
        {rules.upgrade && <RulesTable title={t("별빛 강화")} icon={<Star size={17}/>} rows={[
          { name: t("수집 지역"), value: t("{0}개 지역, 전용 재료 {1}종", [rules.upgrade.sites, rules.upgrade.materials]) },
          ...(rules.upgrade.specialties ? [
            { name: t("지역 특산물"), value: t("총 {0}종 중 {1}종은 달의 성단부터 획득", [rules.upgrade.specialties, rules.upgrade.lateSpecialties ?? 0]) },
            { name: t("전용 재료"), value: t("1~3성 과수원 지도 / 4~8성 별의 항로 / 9~10성 마지막 항로") },
            { name: t("대체 재료"), value: t("2성부터 이전 지역 한 곳의 기본 재료 2종 사용") },
            { name: t("재료 변경"), value: t("이전 지역일수록 소모량 증가, 성공률과 실패 보정 유지") },
          ] : []),
          { name: t("수집 기준"), value: t("한 번의 학습에서 {0}분마다 추첨, 종료 시 지급", [rules.upgrade.minutes]) },
          { name: t("지역 변경"), value: t("학습 시작 시 확정, 변경은 다음 학습부터 적용") },
          { name: t("강화"), value: t("최대 {0}성", [rules.upgrade.stars]) },
          { name: t("강화 실패"), value: t("기본 재료 1개 소모, 별과 희귀 재료 유지") },
          { name: t("재시도"), value: t("아이템과 단계별로 실패 횟수 누적") },
          { name: t("과일 무기"), value: "+" + rules.upgrade.bonuses.weapon + "%" },
          { name: t("과일 소품"), value: "+" + rules.upgrade.bonuses.trinket + "%" },
          { name: t("바닥 가구"), value: "+" + rules.upgrade.bonuses.floor + "%" },
          { name: [t("벽 장식"), t("책상 위"), t("러그")].join(" / "), value: t("각 +{0}%", [rules.upgrade.bonuses.desk]) },
          { name: t("장착 효과"), value: t("별 수에 비례, 전 부위 최대 +{0}%", [rules.upgrade.limit]) },
        ]}/>}
        {rules.upgrade?.rules && <table className="orchard-rule-table orchard-upgrade-rules">
          <caption><Sparkles size={17}/>{t("강화 성공률")}</caption>
          <thead><tr>
            <th scope="col">{t("목표 단계")}</th>
            <th scope="col">{t("기본 성공률")}</th>
            <th scope="col">{t("실패 보정")}</th>
            <th scope="col">{t("확정 시도")}</th>
          </tr></thead>
          <tbody>{rules.upgrade.rules.map(({base, step, interval, cap}, i) =>
            <tr key={i}>
              <th scope="row">{t("{0}성", [i + 1])}</th>
              <td>{base}%</td>
              <td>{cap === 2 ? t("다음 시도 확정") : interval === 1 ?
                t("매회 +{0}%p", [step]) : t("{0}회마다 +{1}%p", [interval, step])}</td>
              <td>{t("{0}회째", [cap])}</td>
            </tr>)}</tbody>
        </table>}
        <RulesTable title={t("과수원 지도")} icon={<Image size={17} />} rows={
          Object.entries(homeRegions).map(([id, region]) => ({ name: t(region.name), value: `Lv. ${rules.regions[id]}` }))
        } />
      </div>;
      case 3: return <div className="orchard-help-tables">
        <RulesTable title={t("달빛 상자")} icon={<Package size={17} />} rows={[
          { name: t("상자 지급"), value: t("집중 {0}분마다 상자 1개", [rules.boxMinutes]) },
          { name: t("Anki 덱 완료"), value: t("덱마다 하루 한 번 상자 {0}개 추가", [rules.ankiDeckBoxes]) },
          { name: t("학습 보너스"), value: t("오늘 덱에서 완료한 카드 {0}장당 상자 1개 추가", [rules.ankiCardsPerBox]) },
          { name: t("개조 부품"), value: t("기본 {0}종 / 전체 {1}종", [rules.buildingStart, rules.buildingTotal]) },
          { name: t("부품 지급"), value: t("달빛 상자 {0}개마다 새 부품 1종", [rules.buildingInterval]) },
          ...rarity.map(({ id, name, tint }) => ({ name: t(name), tint, value: `${rules.rarity[id]}%` })),
          { name: t("별사탕 보장"), value: t("획득 가능한 상자 {0}개 이내", [rules.starGuarantee]) },
          { name: t("수집품 보장"), value: <>{t("미수집품이 있을 때 1P가 {0}회 연속 나오면 다음 상자에서 새 수집품 확정",[rules.itemGuarantee-1])}
            <br/>{t("수집할 아이템이 있는 등급의 기본 확률로 추첨")}</> },
          { name: t("실내 장식"), value: rules.interiorChance+"% / "+t("달빛 상자 {0}개 이내에 새 장식 획득", [rules.interiorGuarantee]) },
          { name: t("이름 변경권"), value: `${rules.renameTicketChance}%` },
          { name: t("등급 확률"), value: t("잔여 확률은 새싹 등급에 배정합니다. 새싹을 모두 모으면 1P를 지급합니다.") },
        ]} />
        <RulesTable title={t("합성 공방")} icon={<Sparkles size={17} />} columns={["재료 등급","획득 확률"]} rows={[
          ...rules.fusion.map((rule,i)=>({
            name:t(rarity[i].name), tint:rarity[i].tint,
            value:<>{t("승급")} {rule.success}% / {t("유지")} {rule.stay}%<br/>
              {t("강등")} {rule.downgrade}% / {t("파괴")} {rule.breakage}%<br/>
              {t("{0}회 안에 확정 승급",[rule.cap])}</>
          })),
          { name:t("도안 소모"), value:<>{t("승급 시 3장 소모, 유지 시 첫 도안만 소모")}<br/>{t("강등 시 하위 도안 1장 획득, 파괴 시 3장 소멸")}</> },
        ]} />
        <RulesTable title={t("소꿉 도감")} icon={<BookOpen size={17} />} rows={[
          { name: t("수집품"), value: t("방 가구, 펫 무기와 장신구") },
          { name: t("중복"), value: t("보유한 수집품은 상자에서 제외") },
          { name: t("지역 앨범"), value: t("발견한 지역의 수집품만 표시") },
          { name: t("별의 항로"), value: t("현재 목적지 우선, 이후 같은 구역의 이전 목적지 포함") },
        ]} />
      </div>;
      case 4: return <div className="orchard-help-tables orchard-help-three orchard-help-scores">
        <p className="orchard-help-gate"><Orbit size={16} aria-hidden="true" />{t("별의 항로 진입 Lv. {0}", [rules.spaceLevel])}</p>
        {rules.spaceChapters.map(chapter => <RulesTable key={chapter.destinations[0].id} title={t(chapter.name)}
          icon={<Star size={17} />} columns={["목적지", "누적 성장 점수"]} rows={chapter.destinations.map(item =>
            ({ key: item.id, name: destinationName(item, language), value: format(item.points) }))} />)}
      </div>;
      case 5: return <div className="orchard-help-tables">
        <RulesTable title={t("과수원과 프로필 배경")} icon={<Image size={17} />} rows={
          focusScenes.map(({ name, tint, days }) => ({ name: t(name), tint, value: t("공부한 날 {0}일", [days]) }))
        } />
        <RulesTable title={t("성장 카드와 성좌")} icon={<Droplets size={17} />} rows={[
          ...hyperRewards.map(({ name, tint }, index) => {
            const [days, hours, weeks] = rules.hyper[index];
            return { name, tint, value: t("하루 4시간 집중 {0}일 또는 주 {1}시간 집중 {2}주 (주 3일 이상)", [days, hours, weeks]) };
          }),
          { name: t("Hyper 주간 기준"), value: t("하루 {0}분 이상, 주 3일 이상 집중", [rules.practice.weeklyMinutes]) },
          ...growthFrames.map(({ name, tint, level }) => ({ name: t(name), tint, value: `Lv. ${level}` })),
        ]} />
        <RulesTable title={t("성배의 두 번째 서약")} icon={<Star size={17} />} rows={[
          { name: t("적용 기준"), value: `Lv. ${rules.oathLevel}` },
          ...oathScenes.map(({ name, tint }, index) => ({ name: t(name), tint,
            value: t("집중 {0}시간 + {1}", [format(rules.oath[index]), hyperRewards[index].name]) })),
        ]} />
      </div>;
      case 6: return <div className="orchard-help-tables">
        <RulesTable title={t("특별 배지")} icon={<Medal size={17} />} rows={["Calix QA Tester", "Calix Developer"].map(name =>
          ({ key: name, name, value: t("Dev Kit에서 개발자가 지급") }))} />
        {orchardBadgeRequirements(earnedTier, format).map(({ id, label, badges }) =>
          <RulesTable key={id} title={label} icon={<Medal size={17} />} rows={badges.map(({ id, icon: Icon, name, description }) =>
            ({ key: id, name: <><Icon size={14} aria-hidden="true" />{name}</>, value: description }))} />
        )}
      </div>;
      case 7: return <div className="orchard-help-tables">
        {[outfits.slice(0,10),outfits.slice(10)].map(group=><RulesTable key={group[0].id} title={wardrobeName()}
          icon={<Sparkles size={17}/>} rows={group.map(item=>({key:item.id,name:label(item.name),tint:item.colors[2],
            value:item.targets.map(target=><div key={target[0]}>{requirement(target)}</div>)}))}/>)}
      </div>;
      default: return null;
    }
  }
  return <Modal title={realmLabel("과수원 도움말")} className="orchard-help-dialog" onClose={onClose}>
    <nav className="orchard-help-topics" aria-label={t("도움말 목차")}>
      {topics.map(({ name, icon: Icon }, index) => <button type="button" key={name} aria-current={page === index ? "page" : undefined}
        onClick={() => goTo(index)}><Icon size={15} aria-hidden="true" />{name==="꾸미기" ? wardrobeName() : realmLabel(name)}</button>)}
    </nav>
    <div className="orchard-help-viewport" ref={viewport} tabIndex={0} role="region" aria-label={page===7 ? wardrobeName() : realmLabel(topics[page].name)}>
      {renderPage()}
    </div>
    <nav className="orchard-help-pagination" aria-label={t("도움말 페이지")}>
      <button className="icon-button" type="button" aria-label={t("이전 페이지")} disabled={page === 0}
        onClick={() => goTo(page - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
      <span aria-live="polite">{page + 1} / {topics.length}</span>
      <button className="icon-button" type="button" aria-label={t("다음 페이지")} disabled={page + 1 === topics.length}
        onClick={() => goTo(page + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
    </nav>
  </Modal>;
}

export function OrchardHelpButton({ earnedTier = 0 }: { earnedTier?: number }) {
  const [open, setOpen] = useState(false);
  const label = useRealmLabel()("과수원 도움말");
  return <>
    <button className="icon-button focus-tooltip" type="button" aria-label={label} data-tooltip={label}
      onClick={() => setOpen(true)}><OrchardIcon name="help" size={26} /></button>
    {open && <OrchardHelp earnedTier={earnedTier} onClose={() => setOpen(false)} />}
  </>;
}
