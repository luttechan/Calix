import { useEffect, useRef, useState } from "react";
import { CalendarDays, Cloud, CloudOff, Plus } from "lucide-react";
import { CloudConsent } from "./CloudConsent";
import { rpc } from "./bridge";
import { useCalix } from "./App";
import { PageHeading } from "./PageHeading";
import { PageLoading } from "./PageLoading";
import { useGuideSection } from "./MenuGuide";
import { inlineText, t, useLanguage } from "./i18n";
import { usePeriod } from "./FinancePeriod";
import { useWorkPay, useHousehold } from "./useWorkPay";
import { newEntry, type Entry } from "./ledgerData";
import { ledgerIds, ledgerTabs, type LedgerTab } from "./ledgerMenu";
import { LedgerContext } from "./LedgerUI";
import { EntryDialog, Entries, Accounts } from "./LedgerEntries";
import { WorkError } from "./WorkPayTerms";
import { WorkPayPage } from "./WorkPayPage";
import { Overview } from "./LedgerOverview";
import { Awards } from "./LedgerAwards";
import { Products } from "./LedgerProducts";
import { Taxes } from "./LedgerTax";
import { Support, type AwardPreset } from "./LedgerSupport";
import "./ledger.css";

type Props = {
  today: string;
  initialDay?: string;
  initialTab: LedgerTab;
  initialAwardId?: string;
  calendar: (date: string) => void;
  openCloud: () => void;
};
function LedgerCloud({ open }: { open: () => void }) {
  const language = useLanguage();
  const [privacy, show] = useState(false);
  const [enabled, setEnabled] = useState<boolean>();
  useEffect(() => {
    let generation = 0;
    const refresh = () => {
      const current = ++generation;
      void rpc<{ allowed: boolean; finance?: boolean }>("cloud.privacy").then((value) => {
        if (current === generation) setEnabled(value.allowed && value.finance === true);
      }).catch(() => { if (current === generation) setEnabled(undefined); });
    };
    refresh();
    window.addEventListener("calix:cloud-privacy", refresh);
    return () => { generation++; window.removeEventListener("calix:cloud-privacy", refresh); };
  }, []);
  const Icon = enabled === false ? CloudOff : Cloud;
  const status = enabled ? inlineText(language, "가계부 동기화 설정 켜짐", "Finance sync enabled", "家計簿の同期オン", "账本同步已开启", "帳本同步已開啟")
    : inlineText(language, "가계부 동기화 설정", "Finance sync settings", "家計簿の同期設定", "账本同步设置", "帳本同步設定");
  return <>
    <button type="button" className="ledger-cloud" aria-label={"CalixCloud, " + status}
      data-enabled={enabled} title={status} onClick={() => enabled ? open() : show(true)}>
      <Icon size={16} /><span>CalixCloud</span>
    </button>
    {privacy && <CloudConsent ledger onDone={(ready) => { show(false); if (ready) open(); }} />}
  </>;
}

export function LedgerPage({ today, initialDay, initialTab, initialAwardId, calendar, openCloud }: Props) {
  useLanguage();
  const { data: app } = useCalix();
  const page = useRef<HTMLElement>(null);
  const [day, chooseDay] = useState(initialDay || today);
  const period = usePeriod(today, day, chooseDay);
  const [tab, select] = useState(initialTab);
  const [preset, prepare] = useState<AwardPreset>();
  const [awardId, focusAward] = useState(initialAwardId);
  const book = useHousehold(app.plannerContext);
  const [editing, setEditing] = useState<{ entry: Entry; generation: number }>();
  const record = (entry?: Entry) => setEditing(entry ? { entry, generation: book.generation } : undefined);
  const entry = editing?.generation === book.generation ? editing.entry : undefined;
  const work = useWorkPay(app.plannerContext);
  const data = book.data;
  useGuideSection("ledger", tab === "workPay" ? "workPay" : undefined);
  function open(next: LedgerTab, date?: string, award?: string) {
    prepare(undefined);
    focusAward(award);
    if (date) {
      chooseDay(date);
      period.change("month");
    }
    if (next === "overview" || tab === "overview") period.change("month");
    select(next);
    page.current?.closest("main")?.scrollTo({ top: 0, behavior: "instant" });
  }
  return (
    <section className="ledger-page wp-page" data-tab={tab} ref={page}>
      <PageHeading title={t("가계부")}>
        <LedgerCloud open={openCloud} />
        <button type="button" onClick={() => calendar(day)}>
          <CalendarDays size={16} />
          {t("달력")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!data || book.busy}
          onClick={() => record(newEntry(day))}
        >
          <Plus size={16} />
          {t("거래 추가")}
        </button>
      </PageHeading>
      <div className="ledger-tabs" role="group" aria-label={t("가계부")}>
        {ledgerIds.map((id) => {
          const [label, Icon] = ledgerTabs[id];
          return (
            <button type="button" key={id} data-tab={id} aria-pressed={id === tab} onClick={() => open(id)}>
              <Icon size={16} />
              {t(label)}
            </button>
          );
        })}
      </div>
      <WorkError
        store={{
          ...book,
          close: () => {
            record(undefined);
            book.close();
          },
        }}
      />
      {!data ? (
        !book.error && <PageLoading />
      ) : (
        <LedgerContext.Provider
          key={book.generation}
          value={{ today, day, chooseDay, period, data, book, work, open, calendar, record }}
        >
          {tab === "overview" && <Overview />}
          {tab === "workPay" && (
            <WorkPayPage
              key={work.generation}
              store={work}
              period={period}
              deposit={{ entries: data.entries, record }}
            />
          )}
          {tab === "entries" && <Entries />}
          {tab === "accounts" && <Accounts />}
          {tab === "awards" && <Awards presetFromSupport={preset} awardId={awardId} />}
          {(tab === "loans" || tab === "savings") && <Products loan={tab === "loans"} key={tab} />}
          {tab === "taxes" && <Taxes />}
          {tab === "support" && (
            <Support
              startAward={(item) => {
                open("awards");
                prepare(item);
              }}
            />
          )}
          {entry && <EntryDialog initial={entry} close={() => record(undefined)} />}
        </LedgerContext.Provider>
      )}
    </section>
  );
}
