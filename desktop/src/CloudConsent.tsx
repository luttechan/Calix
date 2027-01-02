import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { inlineText, t, useLanguage } from "./i18n";
import "./calix-cloud.css";

// Only the static consent text uses ** for emphasis. No HTML or user input.
function notice(message: string) {
  return message.split("**").map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part);
}

type Decision = {version:string; answered:boolean; allowed:boolean; health:boolean; finance?:boolean; vesperFinance?:boolean};
export function CloudConsent({startup=false,onDone,ledger=false}:{startup?:boolean;onDone?:(ready?:boolean)=>void;ledger?:boolean}) {
  const language = useLanguage();
  const ledgerChoice = useRef<HTMLInputElement>(null);
  const [finance,setFinance]=useState(false);
  const [vesperFinance,setVesperFinance]=useState(false);
  const [info,setInfo]=useState<Decision>();
  const [closed,setClosed]=useState(false);
  const [general,setGeneral]=useState(false);
  const [health,setHealth]=useState(false);
  const [transfer,setTransfer]=useState(false);
  const [age,setAge]=useState(false);
  const [failed,setFailed]=useState(false);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    let live=true;
    void rpc<Decision>("cloud.privacy").then(data=>{
      if (!live || !data?.version) return;
      setInfo(data);
      setFinance(data.allowed && data.finance === true);
      setVesperFinance(data.allowed && data.finance === true && data.vesperFinance === true);
      if (data.allowed) {setGeneral(true);setTransfer(true);setAge(true);setHealth(data.health);}
    }).catch(()=>setFailed(true));
    return ()=>{live=false;};
  },[]);
  useEffect(() => {
    if (ledger && info?.allowed) {
      ledgerChoice.current?.scrollIntoView({ block: "center", behavior: "instant" });
      ledgerChoice.current?.focus({ preventScroll: true });
    }
  }, [ledger, info]);
  if (closed || (startup && (!info || info.answered))) return null;
  function dismiss() { if(!saving){setClosed(true);onDone?.();} }
  async function save(allowed:boolean) {
    if (!info || saving) return;
    setSaving(true);
    try {
      const result=await rpc<{state:string}>("cloud.consent",{version:info.version,allowed,transfer,age,health,finance,vesperFinance:finance && vesperFinance});
      if(result.state!=="saved") throw new Error();
      setClosed(true);
      window.dispatchEvent(new Event("calix:cloud-privacy"));
      onDone?.(allowed && finance);
    } catch {setFailed(true);} finally {setSaving(false);}
  }
  return <Modal title="CalixCloud" className="cloud-privacy" onClose={dismiss}>
    <div className="cloud-notice">
      <h3><ShieldCheck size={21}/> {t("CalixCloud 동기화")}</h3>
      <p>{notice(t("동의 후 로그인하고 **동기화**를 누르면 이 PC의 기존 기록을 포함한 개인정보가 **Supabase 기반 CalixCloud 서버**로 전송됩니다. 양쪽 기록을 비교해 변경 사항을 PC와 클라우드에 자동으로 반영합니다."))}</p>
      <p>{t("동의하지 않아도 이 PC에서 기존 기록과 로컬 기능을 사용할 수 있습니다. 만 14세 미만은 이 PC에서만 이용할 수 있습니다.")}</p>
      <fieldset disabled={saving}>
        <label><input type="checkbox" checked={age} onChange={e=>setAge(e.target.checked)}/>{t("만 14세 이상입니다.")}</label>
        <label><input type="checkbox" checked={general} onChange={e=>setGeneral(e.target.checked)}/>{t("개인정보 수집 및 이용에 동의합니다")}</label>
        <div>{notice(t("**계정 인증, 기기 간 동기화 및 복원**을 위해 Calix Project가 이메일, 계정 ID, 인증 정보, 접속 IP와 로그, 닉네임, 인사말, 학과, 졸업 예정일과 졸업 기록, 일정 및 변경 이력, 공휴일 설정, 시간표, 학번 연동용 학교 계정 식별자, 수강 과목, 과제, 수강 및 출결 내역, 채점 의견, 체크리스트, 학습 및 시험 기록, 학기별 보관 기록, 수강 계획, 연구 노트와 문헌 목록, 열람 이력, Scholar 프로젝트, Interpreter 주석과 OCR 텍스트, 단어장, 성적, 독서 기록, 플래너 메모장, 일반 및 비밀 일기, 과수원 및 소꿉집 기록, 화면과 알림 설정을 처리합니다. 자료는 PC에서 암호화합니다. 사진, 음원, 문서 파일은 동기화 대상에서 제외합니다. iPhone에 직접 전송한 사진은 수신 시 또는 7일 뒤 서버에서 삭제합니다."))}</div>
        <label><input ref={ledgerChoice} name="finance" type="checkbox" checked={finance} onChange={e=>{setFinance(e.target.checked);if(!e.target.checked)setVesperFinance(false)}}/>
          {inlineText(language, "가계부와 근무 기록 동기화 (선택)", "Sync finances and shifts (optional)", "家計簿と勤務記録を同期（任意）", "同步账本和工作记录（可选）", "同步帳本與工作紀錄（選填）")}
        </label>
        <div>{inlineText(language,
          "계좌와 카드 별칭, 거래 내역, 메모, 예산, 대출, 저축, 장학금, 등록금, 근무와 급여 기록을 동기화합니다. 꺼도 이 PC와 클라우드에 저장한 기록은 남습니다.",
          "Sync account and card labels, transactions, notes, budgets, loans, savings, scholarships, tuition, shifts and pay across PCs on this account. Turning this off keeps both copies.",
          "同じアカウントのPC間で口座・カード名、取引、メモ、予算、ローン、貯蓄、奨学金、学費、勤務・給与を同期します。オフにしてもPCとクラウドの記録は残ります。",
          "在同一账号的电脑间同步账户和卡片别名、交易、备注、预算、贷款、储蓄、奖学金、学费、排班及工资。关闭后仍保留本机和云端记录。",
          "在同一帳號的電腦間同步帳戶和卡片別名、交易、備註、預算、貸款、儲蓄、獎學金、學費、排班及薪資。關閉後仍保留本機和雲端紀錄。")}</div>
        {finance && <label><input name="vesperFinance" type="checkbox" checked={vesperFinance}
          onChange={e=>setVesperFinance(e.target.checked)}/>
          {inlineText(language, "Vesper 동기화에 가계부와 근무 기록 포함 (선택)", "Include finances and shifts in Vesper sync (optional)",
            "Vesperの同期に家計簿と勤務記録を含める（任意）", "与 Vesper 同步账本和工作记录（可选）", "與 Vesper 同步帳本與工作紀錄（選填）")}
        </label>}
        <label><input type="checkbox" checked={health} onChange={e=>setHealth(e.target.checked)}/>{t("민감정보 처리에 별도로 동의합니다 (선택)")}</label>
        <div>{notice(t("**건강 및 생활 기록 동기화와 복원**을 위해 **수면, 식사, 음주, 복약, 혈당, 혈압, 습관과 일별 플래너 기록(오늘의 한 줄 포함)**을 처리합니다. 미동의 시 이 항목은 전송하지 않습니다. 일기와 연구 노트 등 직접 입력한 내용은 자동 분류하지 않으므로 민감한 내용이 있으면 이 PC에서만 사용하세요."))}</div>
        <label><input type="checkbox" checked={transfer} onChange={e=>setTransfer(e.target.checked)}/>{t("국외 처리위탁 및 이전에 동의합니다")}</label>
        <div>{notice(t("기본 저장 위치는 대한민국 서울입니다. 인증, 동기화 시 및 장애나 보안 사고 대응 시 위 동의 항목과 접속 로그가 암호화된 통신망을 통해 **싱가포르 Supabase Pte. Ltd.**와 **미국 Supabase, Inc.**에서 처리될 수 있습니다. 처리 목적은 서비스 운영과 기술 지원입니다. 수탁자 연락처는 privacy@supabase.com입니다."))}</div>
      </fieldset>
      <details><summary>{t("보유 기간과 동의 철회 방법")}</summary>
        <p>{t("계정 정보는 회원 탈퇴 시까지, 동기화한 자료와 이전 저장본은 삭제 요청 또는 탈퇴 시까지 보관합니다. 국외 수탁자는 위탁 목적 달성 또는 계약 종료 시까지 처리합니다. 법령에 따른 보존 의무가 있으면 해당 기간만 보관합니다.")}</p>
        <p>{t("설정 → 기기 연동 → 개인정보 설정에서 이 PC의 전송을 중지할 수 있습니다. 다른 기기의 전송 중단, 서버에 저장한 자료의 열람, 정정, 삭제, 처리 정지 및 회원 탈퇴는 lutte_laurent@naver.com으로 요청하세요.")}</p>
      </details>
      <p>{notice(t("**계정은 탈퇴 시까지, 저장본은 삭제 요청 또는 탈퇴 시까지 보관합니다.** 수집 및 이용이나 국외 이전에 동의하지 않으면 클라우드를 이용할 수 없습니다. 이 PC에서만 사용해도 서버에 저장한 자료는 자동으로 삭제되지 않습니다."))}</p>
      <p>{t("설정 → 기기 연동에서 변경 가능　/　lutte_laurent@naver.com")}</p>
      {failed && <p role="alert">{t("동의 설정을 저장하지 못했습니다. 진행 중인 작업을 마친 뒤 다시 시도하세요.")}</p>}
    </div>
    <div className="cloud-actions">
      {ledger ? <button disabled={saving} onClick={dismiss}>{t("취소")}</button> :
        <button disabled={saving || !info} onClick={()=>void save(false)}>{t("이 PC에서만 사용")}</button>}
      <button className="primary" disabled={!info||saving||!age||!general||!transfer} onClick={()=>void save(true)}>{t("동의하고 계속")}</button>
    </div>
  </Modal>;
}
