import { OrchardIcon } from "./OrchardIcon";
import { useEffect, useRef, useState } from "react";
import { BookHeart, Heart, LockKeyhole } from "lucide-react";
import { Modal } from "./App";
import { OrchardProgress } from "./OrchardProgress";
import { rpc } from "./bridge";
import { useHost } from "./companion/host";
import { dateKey } from "./dates";
import { t, useLanguage } from "./i18n";
import "./assistant-bond.css";

export type AssistantId = import("./companion/policy").Resident;
type BondAction = "greet" | "walk" | "gift" | "study";
type GiftId = "ribbon" | "chocolate" | "bookmark";
type Bond = {
  assistant: AssistantId;
  day: string;
  points: number;
  rank: number;
  start: number;
  next: number | null;
  used: BondAction[];
  study_claimed: boolean;
  study_seconds: number;
  study_target: number;
};
type BondResult = Bond & { earned: number; favorite?: boolean };

const gifts = [
  { id: "ribbon", label: "분홍 리본" },
  { id: "chocolate", label: "초콜릿" },
  { id: "bookmark", label: "별 책갈피" },
] as const;

export const rankNames = ["첫 만남", "낯익은 사이", "과수원 친구", "든든한 동료", "오랜 단짝"] as const;
const memories = {
  clone: [
    ["리본의 주인", "이 리본, 내 거야. 잘 어울리는 건… 알고 있었거든?"],
    ["산책 약속", "오늘도 먼저 왔네. 딱히 기다린 건 아니지만, 한 바퀴 돌래?"],
    ["옆자리", "이쪽 자리 비워 뒀어. 오늘 한 페이지는 나랑 같이 넘겨."],
    ["우리만 아는 길", "네가 길 찾는 건 영 못 미더워. 앞으로도 내가 같이 가줄게."],
  ],
  lisette: [
    ["별 책갈피", "이거 항로도에 꽂아도 되죠? 제가 자꾸 같은 데서 길을 잃거든요."],
    ["한 바퀴 더", "아까 갈림길에서 일부러 왼쪽으로 갔어요. 오른쪽은 너무 금방 끝나잖아요."],
    ["열세 번째", "한 번에 성공했냐고요? 어…… 오늘은 한 번이요."],
    ["정기 교신", "감도는 어떠세요? ……아, 바로 옆에 계시지. 헤헤."],
  ],
  gana: [
    ["코코아 한 잔", "왔어? 초콜릿 녹여서 코코아 만들어 뒀어. 네 잔은 여기."],
    ["느린 걸음", "오늘은 여기까지만 걸을까? 돌아가는 길은 천천히 가자."],
    ["나란히 읽기", "네가 책을 펴면 나도 조용히 읽게 돼. 이 시간이 좋아."],
    ["남겨 둔 자리", "얼마 만에 와도 괜찮아. 네 자리는 늘 여기야."],
  ],
} as const;

export function useAssistantBond(assistant: AssistantId, studyMinute: number, notify: (message: string, error?: boolean) => void,enabled=true) {
  const {ganaUnlocked,grantCheck}=useHost();
  const allowed=enabled && (assistant!=="gana"||ganaUnlocked);
  const verifiedAt=assistant==="gana"?grantCheck:0;
  const [record, setRecord] = useState<Bond>();
  const [loadFailed, setLoadFailed] = useState<AssistantId>();
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState<AssistantId>();
  const [message, setMessage] = useState<{ assistant: AssistantId; text: string }>();
  const request = useRef(0);
  const active = useRef<AssistantId | null>(null);
  const inFlight = useRef(false);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), 5_000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    active.current = assistant;
    return () => { active.current = null; };
  }, [assistant]);
  useEffect(() => {
    if(!allowed)return;
    let mounted = true;
    let midnight: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(midnight);
      const id = ++request.current;
      void rpc<Bond>("focus.bond.read", { assistant }).then(next => {
        if (!mounted || id !== request.current) return;
        setLoadFailed(undefined);
        setRecord(next);
      }).catch(() => {
        if (mounted && id === request.current) setLoadFailed(assistant);
      });
      const tomorrow = Date.parse(dateKey() + "T00:00:00+09:00") + 86_400_000;
      midnight = setTimeout(refresh, Math.max(1000, tomorrow - Date.now() + 1000));
    };
    refresh();
    // A private resident refreshes only after the host rechecks the device.
    if(assistant!=="gana")window.addEventListener("focus", refresh);
    return () => {
      mounted = false;
      clearTimeout(midnight);
      window.removeEventListener("focus", refresh);
    };
  }, [assistant, studyMinute, reload,allowed,verifiedAt]);

  const state = allowed && record?.assistant === assistant ? record : undefined;
  async function act(action: BondAction, gift?: GiftId) {
    if (!allowed || inFlight.current || state?.next === null) return false;
    inFlight.current = true;
    setPending(assistant);
    // Invalidate a read that began before this action was saved.
    ++request.current;
    try {
      const next = await rpc<BondResult>("focus.bond.interact", { assistant, action, ...(gift ? { gift } : {}) });
      if (active.current === assistant) {
        ++request.current;
        setLoadFailed(undefined);
        setRecord(next);
        if (next.earned) {
          const text = next.rank > (state?.rank ?? 1) ? t("{0} 달성! 새 추억 해금", [t(rankNames[next.rank - 1])])
            : next.favorite ? t("좋아하는 선물로 호감도 +{0}", [next.earned])
            : t("호감도 +{0}", [next.earned]);
          setMessage({ assistant, text });
        }
      }
      return true;
    } catch (error) {
      if (active.current === assistant) notify(error instanceof Error ? error.message : String(error), true);
      return false;
    } finally {
      inFlight.current = false;
      if (active.current !== null) setPending(undefined);
    }
  }

  return { state, act, pending: pending !== undefined, message: message?.assistant === assistant ? message.text : "",
    failed: loadFailed === assistant, retry: () => { setLoadFailed(undefined); setReload(value => value + 1); } };
}

export function AssistantBond({ assistant, name, bond, onGift }: {
  assistant: AssistantId; name: string; bond: ReturnType<typeof useAssistantBond>;
  onGift?: (variant: number) => void;
}) {
  useLanguage();
  const [dialog, setDialog] = useState<"gift" | "memories">();
  const { state, act, pending, message, failed, retry } = bond;
  const canGrow = state != null && state.next !== null;
  const studyReady = state != null && state.study_seconds >= state.study_target;
  const giftDone = state?.used.includes("gift") ?? false;
  const giftUnavailable = pending || giftDone || !canGrow;
  const studyTitle = state?.study_claimed ? t("오늘 집중 보상 받음") : t("오늘 집중 시간 {0} / {1}분", [
    Math.floor((state?.study_seconds ?? 0) / 60),
    (state?.study_target ?? 600) / 60,
  ]);
  const rank = state?.rank ?? 1;
  const rankPoints = state ? state.points - state.start : 0;
  const rankSpan = state?.next == null ? 1 : state.next - state.start;
  return <section className="assistant-bond" aria-label={t("어시스턴트 호감도")} aria-busy={!state && !failed || undefined}>
    <header className="assistant-bond-header">
      <span><OrchardIcon name="bond" size={23} />{t("호감도")}</span>
      <strong>{name}</strong>
    </header>
      <div className="assistant-bond-rank">
        <span>{state ? t(rankNames[rank - 1]) : failed ? <button type="button" onClick={retry}>{t("다시 시도")}</button> : t("불러오는 중")}</span>
        <span className="assistant-bond-hearts" aria-label={t("호감도 {0}단계", [rank])} role="img">
          {rankNames.map((label, index) => <Heart key={label} size={12} fill={index < rank ? "currentColor" : "none"} aria-hidden="true" />)}
        </span>
      </div>
      <OrchardProgress label={t("호감도")} max={rankSpan} value={state?.next === null ? 1 : rankPoints}
        rows={state && [[t("현재 단계 호감도"), state.next === null ? t("최고 단계") : `${rankPoints} / ${rankSpan}`],
          [t("누적 호감도"), state.points]]} />
      <div className="assistant-bond-footer">
        <small>{state ? state.next === null ? t("최고 단계") : t("다음 단계까지 {0}", [state.next - state.points]) : "—"}</small>
        <div className="assistant-bond-buttons">
          <button type="button" className="icon-button focus-tooltip" data-tooltip-above
            aria-label={t(giftDone ? "오늘 선물 완료" : "선물하기")} data-tooltip={t(giftDone ? "오늘 선물 완료" : "선물하기")}
            aria-disabled={giftUnavailable} tabIndex={giftUnavailable ? -1 : undefined}
            onClick={() => { if (!giftUnavailable) setDialog("gift"); }}>
            <OrchardIcon name={giftDone ? "check" : "gift"} size={30} />
          </button>
          <button type="button" className="icon-button focus-tooltip" data-tooltip-above
            aria-label={state?.study_claimed ? studyTitle : t("집중 보상 받기")} data-tooltip={studyTitle}
            disabled={pending || !canGrow || !studyReady || state?.study_claimed} onClick={() => void act("study")}>
            <OrchardIcon name={state?.study_claimed ? "check" : "stopwatch"} size={30} />
          </button>
          <button type="button" className="icon-button focus-tooltip" data-tooltip-above aria-label={t("함께한 추억")}
            data-tooltip={t("함께한 추억")} disabled={!state} onClick={() => setDialog("memories")}><OrchardIcon name="book" size={30} /></button>
        </div>
      </div>
    <div className="assistant-bond-notice">
      <span className="assistant-bond-feedback" role="status" title={message || undefined}>{message}</span>
      {!message && state && !state.study_claimed && canGrow && <small className="assistant-bond-status"
        data-study-ready={studyReady || undefined}>{studyReady ? t("오늘의 집중 보상 수령 가능") : studyTitle}</small>}
    </div>
    {dialog === "gift" && <Modal title={t("{0}에게 선물하기", [name])} onClose={() => setDialog(undefined)}>
      <div className="assistant-bond-gifts">
        {gifts.map((gift, variant) => <button key={gift.id} type="button" disabled={pending} onClick={() => {
          void act("gift", gift.id).then(success => {
            if (!success) return;
            setDialog(undefined);
            onGift?.(variant);
          });
        }}><OrchardIcon name={gift.id} size={40} />{t(gift.label)}</button>)}
      </div>
    </Modal>}
    {dialog === "memories" && <Modal title={t("{0}와 함께한 추억", [name])} onClose={() => setDialog(undefined)}>
      <ol className="assistant-bond-memories">
        {memories[assistant].map(([title, text], index) => {
          const unlocked = rank >= index + 2;
          return <li key={title} data-locked={!unlocked}>
            <header>{unlocked ? <OrchardIcon name="book" size={30} /> : <LockKeyhole size={15} aria-hidden="true" />}
              <strong>{t(title)}</strong><small>{t("{0}단계", [index + 2])}</small></header>
            {unlocked && <p>{t(text)}</p>}
          </li>;
        })}
      </ol>
    </Modal>}
  </section>;
}
