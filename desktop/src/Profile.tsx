import { currentDateEra, displayMonth } from "./dateEra";
import { WelcomeChoice } from "./GuideEntry";
import { useStartGuide } from "./MenuGuide";
import { useRealmLabel } from "./OmniumRealm";
import { HonorTag, styleFor, useRegalia } from "./Regalia";
import { FocusScenery, canEquipScene, inventoryScenes, readFocusInventory, type FocusScene } from "./FocusScenery";
import { rpc } from "./bridge";
import { inlineText, locale, t, useLanguage } from "./i18n";
import { greetingEditor, greetingStorage, nicknameField, welcomeText } from "./dateLabels";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowLeft,
  LoaderCircle,
  UserRound,
  Trash2,
  Maximize2,
  Pencil,
  Plus,
  GraduationCap,
  BookOpen,
  School,
  Sprout,
} from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Modal, useCalix } from "./App";
import { enterCompanion } from "./companion/host";
import { readPortrait } from "./avatar";
import { storePortrait, type Portrait } from "./lockPortrait";
import { ThemePicker } from "./ThemePicker";
import { PageHeading } from "./PageHeading";
import { ProfileOrchardFruit } from "./Study";
import { DeveloperBadge, QaTesterBadge } from "./DeveloperBadge";

export function HomeProfilePhoto() {
  useLanguage();
  const { data, mutate, notify } = useCalix();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const avatar = data.preferences.avatar;
  const replace = async (file: File) => {
    setBusy(true);
    try {
      const next = await readPortrait(file);
      await mutate("profile.save", { avatar: next.avatar }, { inlineError: true });
      void storePortrait(next);
    } catch (error) {
      notify(error instanceof Error ? error.message : "사진을 불러오지 못했습니다.", true);
    } finally {
      setBusy(false);
    }
  };
  return <div className="home-heading-avatar">
    <span className="home-avatar-photo" aria-hidden="true">
      <UserRound size={26} />
      {avatar && <img key={avatar} src={avatar} alt="" decoding="async"
        onError={event => { event.currentTarget.hidden = true; }} />}
    </span>
    <div className="home-avatar-actions">
      {avatar && <button type="button" aria-label={t("크게 보기")} title={t("크게 보기")}
        onClick={() => setPreview(true)}><Maximize2 size={15} aria-hidden="true" /></button>}
      <button type="button" aria-label={t("프로필 사진 변경")} title={t("변경")} disabled={busy}
        onClick={() => input.current?.click()}><Pencil size={15} aria-hidden="true" /></button>
    </div>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
      aria-label={t("프로필 사진 선택")} hidden onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void replace(file);
      }} />
    {preview && avatar && <Modal title={t("내 프로필 사진")} className="home-avatar-dialog" onClose={() => setPreview(false)}>
      <img src={avatar} alt={t("내 프로필 사진")} />
    </Modal>}
  </div>;
}

function validAcademicProfile(department: string, year: string, month: string) {
  return Boolean(department.trim()) && validGraduationMonth(year, month);
}

function validGraduationMonth(year: string, month: string) {
  return Boolean(/^[0-9]{4}$/.test(year) && Number(year) >= 1900 &&
    Number(year) <= 2199 && /^(?:[1-9]|1[0-2])$/.test(month));
}

function AcademicFields({ department, setDepartment, year, setYear, month, setMonth, disabled }: {
  department: string; setDepartment: (value: string) => void;
  year: string; setYear: (value: string) => void;
  month: string; setMonth: (value: string) => void; disabled: boolean;
}) {
  const monthName = new Intl.DateTimeFormat(locale(), { month: "long", timeZone: "UTC" });
  return <div className="academic-profile-fields">
    <label>{t("학과")}<input required maxLength={80} disabled={disabled} value={department}
      onChange={event => setDepartment(event.target.value)} /></label>
    <fieldset className="academic-graduation-date">
      <legend>{t("졸업 예정")}{currentDateEra() !== "gregorian" && " (" + t("서력") + ")"}</legend>
      <div>
        <input aria-label={t("졸업 예정 연도")} required inputMode="numeric" pattern="[0-9]{4}"
          maxLength={4} placeholder={t("연도")} disabled={disabled} value={year}
          onChange={event => setYear(event.target.value.replace(/[^0-9]/g, ""))} />
        <select aria-label={t("졸업 예정 월")} required disabled={disabled} value={month}
          data-placeholder={!month} onChange={event => setMonth(event.target.value)}>
          <option value="" disabled>{t("월 선택")}</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>{monthName.format(Date.UTC(2000, i, 1))}</option>
          ))}
        </select>
      </div>
      {currentDateEra() !== "gregorian" && validGraduationMonth(year, month) &&
        <small><time>{displayMonth(year + "-" + month.padStart(2, "0"))}</time></small>}
    </fieldset>
  </div>;
}

const SetupAccount = lazy(() => import("./CalixCloud").then(view => ({default:view.CalixCloud})));

export function Onboarding({ academicOnly = false, windowBar }: { academicOnly?: boolean; windowBar?: ReactNode }) {
  const language = useLanguage();
  const { data, mutate } = useCalix(),
    dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0),
    [nickname, setNickname] = useState(data.preferences.nickname),
    [theme, setTheme] = useState(data.preferences.theme),
    [department, setDepartment] = useState(data.preferences.department ?? ""),
    [year, setYear] = useState(String(data.preferences.graduation_year ?? "")),
    [month, setMonth] = useState(String(data.preferences.graduation_month ?? "")),
    [saving, setSaving] = useState(false);
  const [academicError, setAcademicError] = useState("");
  const [cloud, setCloud] = useState(!academicOnly && !!data.accountSwitch);
  const [intro, setIntro] = useState(!academicOnly && !data.accountSwitch);
  const showGuide = useStartGuide();
  const accountLabel = inlineText(language, "기존 계정으로 로그인", "Sign in to Calix",
    "既存のアカウントでログイン", "登录已有账号", "登入已有帳號");
  useEffect(() => {
    const open = () => {
      if (!document.getElementById("calix-startup")) {
        if (!dialog.current?.open) dialog.current?.showModal();
        return true;
      }
      return false;
    };
    const observer = new MutationObserver(() => {
      if (open()) observer.disconnect();
    });
    if (!open()) observer.observe(document.body, { childList: true });
    return () => {
      observer.disconnect();
      dialog.current?.close();
    };
  }, []);
  const complete = academicOnly ? validAcademicProfile(department, year, month) : Boolean(nickname.trim());
  const finish = async () => {
    if (saving || !complete) return;
    setSaving(true);
    setAcademicError("");
    try {
      if (academicOnly) await mutate("profile.save", {
        department, graduation_year: Number(year), graduation_month: Number(month),
      }, { inlineError: true });
      else await mutate("onboarding.finish", { nickname, theme });
    } catch (error) {
      if (academicOnly) setAcademicError(error instanceof Error ? t(error.message) : t("저장하지 못했습니다."));
    } finally {
      setSaving(false);
    }
  };
  if (cloud) return (
    <dialog ref={dialog} className="cloud-setup-dialog" aria-label="Calix Account" onCancel={e=>e.preventDefault()}>
      <Suspense fallback={<LoaderCircle size={22} className="spin" />}>
        <SetupAccount back={()=>setCloud(false)}/>
      </Suspense>
    </dialog>
  );
  if (academicOnly) return (
    <dialog ref={dialog} className="modal academic-setup" aria-labelledby="calix-setup-title"
      onCancel={event => event.preventDefault()}>
      <form onSubmit={event => { event.preventDefault(); void finish(); }}>
        <header className="academic-setup-heading">
          <span aria-hidden="true"><GraduationCap size={22} /></span>
          <div>
            <h2 id="calix-setup-title">{t("학업 정보")}</h2>
          </div>
        </header>
        <AcademicFields department={department} setDepartment={setDepartment} year={year} setYear={setYear}
          month={month} setMonth={setMonth} disabled={saving} />
        {academicError && <p className="academic-setup-error" role="alert">{academicError}</p>}
        <div className="academic-setup-actions">
          <button className="primary" disabled={!complete || saving}>
            {saving && <LoaderCircle size={16} className="spin" />}{t("저장")}
          </button>
        </div>
      </form>
    </dialog>
  );
  return (
    <dialog
      ref={dialog}
      className="onboarding"
      aria-labelledby="calix-setup-title"
      onCancel={(event) => event.preventDefault()}
    >
      <div className="setup-orbit" aria-hidden="true" />
      <div className="setup-brand">
        <img src="/assets/icons/calix.svg" alt="" />
        <span className="calix-wordmark">Calix</span>
      </div>
      {intro ? <WelcomeChoice login={()=>setCloud(true)} start={guided=>{showGuide(guided);setIntro(false)}}
        account={accountLabel}/> :
      <form
        className="setup-card"
        onSubmit={(event) => {
          event.preventDefault();
          if (!complete || saving) return;
          if (step === 0) setStep(1);
          else void finish();
        }}
      >
        <div className="setup-symbol" aria-hidden="true">
          {step === 0 ? (
            <UserRound size={32} />
          ) : (
            <img src="/assets/icons/calix.svg" alt="" />
          )}
        </div>
        <h1 id="calix-setup-title">{t(step === 0 ? "프로필 설정" : "테마 선택")}</h1>
        {step === 0 ? <label className="setup-name">
            <input
              aria-label={t("닉네임")}
              autoFocus
              required
              maxLength={30}
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder={t("닉네임")}
              autoComplete="nickname"
            />
          </label> : (
          <ThemePicker value={theme} onChange={value => {
            setTheme(value);
            document.documentElement.dataset.theme = value;
          }} />
        )}
        <div className="setup-actions">
          {step === 0 && !data.accountSwitch && <button type="button" className="quiet" disabled={saving}
            onClick={()=>setIntro(true)} aria-label={t("이전")}><ArrowLeft size={16}/></button>}
          {step === 0 && <button type="button" className="quiet" disabled={saving}
            onClick={()=>setCloud(true)}>{accountLabel}</button>}
          {step === 1 && (
            <button
              type="button"
              className="quiet"
              disabled={saving}
              onClick={() => setStep(0)}
            >
              <ArrowLeft size={17} />{t("이전")}{" "}</button>
          )}
          <span />
          <button className="primary" disabled={!complete || saving}>
            {saving ? (
              <LoaderCircle size={18} className="spin" />
            ) : step === 0 ? (
              t("계속")
            ) : (
              t("시작하기")
            )}
            <ArrowRight size={17} />
          </button>
        </div>
        <div className="setup-progress" aria-label={t("{0}/2단계", [String(step + 1)])}>
          <i className={step === 0 ? "active" : ""} />
          <i className={step === 1 ? "active" : ""} />
        </div>
      </form>}
      {windowBar}

    </dialog>
  );
}
function useProfileScenery() {
  const [scene, setScene] = useState<FocusScene>();
  useEffect(() => {
    let active = true;
    const saved = readFocusInventory("profile");
    const selected = inventoryScenes.find(item => item.id === saved);
    if (selected) {
      void rpc<{ scenery_days: number; oath?: { rank: number } }>("focus.achievements").then(result => {
        if (active && canEquipScene(selected, result.scenery_days, result.oath?.rank ?? 0)) setScene(selected.id);
      }).catch(() => {});
    }
    return () => { active = false; };
  }, []);
  return scene;
}

export function MyPage({ qaTester, onProfile, onStudy, onOrchard }: {
  qaTester: boolean; onProfile: () => void; onStudy: () => void; onOrchard: () => void;
}) {
  useLanguage();
  const { data } = useCalix();
  const realmLabel = useRealmLabel();
  const scene = useProfileScenery();
  const {title,plate} = useRegalia();
  const [developer, setDeveloper] = useState(false);
  useEffect(() => {
    let active = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      void rpc<boolean>("focus.developer.badge").then(granted => {
        if (active && current === request) setDeveloper(granted);
      }).catch(() => {});
    };
    load();
    window.addEventListener("calix:focus-rewards-changed", load);
    return () => { active = false; window.removeEventListener("calix:focus-rewards-changed", load); };
  }, []);
  const { nickname, department, graduation_year: year, graduation_month: month } = data.preferences;
  const graduation = year && month ? displayMonth(year + "-" + String(month).padStart(2, "0")) : "";
  return <section className="learning-page my-page">
    <PageHeading title={t("마이페이지")} />
    <section className="glass my-page-profile" data-focus-scene={scene} aria-label={t("내 프로필")}>
      {scene && <FocusScenery scene={scene} />}
      <div className="my-page-account">
        <div className="my-page-heading">
          <div className="my-page-identity">
            <HomeProfilePhoto />
            <div className="rg-profile">
              {title && <HonorTag item={title}/>}
              <h2 {...styleFor(plate)}>{nickname || t("사용자")}</h2>
            </div>
          </div>
          <button type="button" className="my-page-edit" onClick={onProfile}><Pencil size={15} aria-hidden="true" />{t("프로필 편집")}</button>
        </div>
        {(qaTester || developer) && <div className="calix-special-badges">
          {qaTester && <QaTesterBadge />}
          {developer && <DeveloperBadge />}
        </div>}
        <dl className="my-page-details">
          {department && <div>
            <dt><School size={16} aria-hidden="true" />{t("학과")}</dt><dd>{department}</dd>
          </div>}
          {graduation && <div>
            <dt><GraduationCap size={16} aria-hidden="true" />{t("졸업 예정")}</dt><dd>{graduation}</dd>
          </div>}
        </dl>
      </div>
      <ProfileOrchardFruit />
    </section>
    <div className="my-page-links">
      <button type="button" onClick={onStudy}><span><BookOpen size={19} aria-hidden="true" /></span>{t("나의 학습")}<ArrowRight size={15} aria-hidden="true" /></button>
      <button type="button" onClick={onOrchard}><span><Sprout size={19} aria-hidden="true" /></span>{realmLabel("별빛 과수원")}<ArrowRight size={15} aria-hidden="true" /></button>
    </div>
  </section>;
}

export function ProfileSettings() {
  useLanguage();
  const scene = useProfileScenery();
  const photoInput = useRef<HTMLInputElement>(null);
  const photoRevision = useRef(0);
  const pendingPortrait = useRef<Portrait|null>(null);
  const [avatar, setAvatar] = useState("");
  const [photoLoading, setPhotoLoading] = useState(false);
  useEffect(
    () => () => {
      photoRevision.current++;
    },
    [],
  );
  const { data, mutate, notify } = useCalix(),
    [nickname, setNickname] = useState(data.preferences.nickname),
    [greeting, setGreeting] = useState(data.preferences.greeting),
    [department, setDepartment] = useState(data.preferences.department ?? ""),
    [year, setYear] = useState(String(data.preferences.graduation_year ?? "")),
    [month, setMonth] = useState(String(data.preferences.graduation_month ?? "")),
    [saving, setSaving] = useState(false);
  useEffect(
    () => setAvatar(data.preferences.avatar || ""),
    [data.preferences.avatar],
  );
  const choosePhoto = async (file?: File) => {
    if (!file) return;
    const generation = ++photoRevision.current;
    setPhotoLoading(true);
    try {
      const value = await readPortrait(file);
      if (generation === photoRevision.current) {
        pendingPortrait.current=value;
        setAvatar(value.avatar);
      }
    } catch (error) {
      if (generation === photoRevision.current)
        notify(
          error instanceof Error
            ? error.message
            : t("사진을 불러오지 못했습니다."),
        );
    } finally {
      if (generation === photoRevision.current) setPhotoLoading(false);
    }
  };
  const save = async () => {
    if (photoLoading || saving || !validAcademicProfile(department, year, month)) return;
    setSaving(true);
    try {
      const photo=pendingPortrait.current;
      await mutate("profile.save", {
        nickname, greeting: greetingStorage(greeting), avatar, department, graduation_year: Number(year), graduation_month: Number(month),
      });
      if(photo && photo.avatar===avatar)void storePortrait(photo);
      if(photo===pendingPortrait.current)pendingPortrait.current=null;
      notify("저장됨");
    } catch {
    } finally {
      setSaving(false);
    }
  };
  const greetingDisplay = greetingEditor(greeting);
  const greetingBox = useRef<HTMLTextAreaElement>(null);
  const [selectedChars, setSelectedChars] = useState(0);
  const token = nicknameField();
  function insertNickname() {
    const box = greetingBox.current;
    if (!box) return;
    box.focus();
    const { value, selectionStart: start, selectionEnd: end } = box;
    const next = value.slice(0, start) + token + value.slice(end);
    if (next.length > box.maxLength) return;
    setGreeting(next);
    setSelectedChars(0);
    const caret = start + token.length;
    requestAnimationFrame(() => {
      if (box.value === next && document.activeElement === box) box.setSelectionRange(caret, caret);
    });
  }
  return (
    <>
      <section className="glass settings-panel profile-settings">
        <div className="settings-heading"><UserRound aria-hidden="true" /><h2>{t("내 프로필")}</h2></div>
        {data.graduation && <div className="profile-graduation">
          {data.graduation.state === "completed" && <span><GraduationCap size={17} aria-hidden="true" /> Ad Astra</span>}
          <button type="button" onClick={() => enterCompanion("graduation")}>
            {t(data.graduation.state === "completed" ? "졸업 엔딩 다시 보기" : "졸업 기록")}
          </button>
        </div>}
        <div className="profile-photo-editor" data-focus-scene={scene}>
          {scene && <FocusScenery scene={scene} />}
          <span className="profile-photo-preview">
            {avatar ? (
              <img src={avatar} alt={t("내 프로필 사진")} />
            ) : (
              <UserRound size={30} />
            )}
          </span>
          <div>
            <button
              type="button"
              disabled={photoLoading}
              onClick={() => photoInput.current?.click()}
            >
              {photoLoading ? t("불러오는 중") : t("사진 선택")}
            </button>
            {avatar && (
              <button
                type="button"
                className="quiet"
                disabled={photoLoading}
                onClick={() => {pendingPortrait.current={avatar:"",large:null};setAvatar("")}}
              >{t("사진 삭제")}{" "}</button>
            )}
          </div>
          <input
            ref={photoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            aria-label={t("프로필 사진 선택")}
            hidden
            onChange={(event) => {
              void choosePhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label data-setting="nickname">{t("닉네임")}{" "}<input
              required
              maxLength={30}
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
            />
          </label>
          <AcademicFields department={department} setDepartment={setDepartment} year={year} setYear={setYear}
            month={month} setMonth={setMonth} disabled={saving} />
          <label data-setting="greeting">{t("홈 문구")}{" "}<textarea
              ref={greetingBox}
          aria-label={t("홈 문구")}
          onSelect={({ currentTarget: box }) => setSelectedChars(box.selectionEnd - box.selectionStart)}
              required
              maxLength={120}
              rows={2}
              value={greetingDisplay}
              onChange={(event) => setGreeting(event.target.value)}
            />
          </label>
        <div className="greeting-tools">
          <button type="button" onClick={insertNickname} disabled={saving || greetingDisplay.length - selectedChars + token.length > 120}>
            <Plus size={14} aria-hidden />{t("닉네임")}
          </button>
          <small className="muted" dir="ltr">{greetingDisplay.length} / 120</small>
        </div>
          <div className="greeting-preview">
            {welcomeText(greeting, nickname)}
          </div>
          <div className="dialog-actions">
            <span />
            <button
              className="primary"
              disabled={
                saving || photoLoading || !nickname.trim() || !greeting.trim() || !validAcademicProfile(department, year, month)
              }
            >{t("저장")}{" "}</button>
          </div>
        </form>
      </section>
    </>
  );
}

export function ResetSettings() {
  useLanguage();
  const { mutate, resetView, notify } = useCalix();
  const [reset, setReset] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [confirmation, setConfirmation] = useState(""),
    [resetting, setResetting] = useState(false);
  const resetWord = t("초기화");
  const erase = async () => {
    if (!confirmed || resetting || !resetWord || confirmation !== resetWord) return;
    setResetting(true);
    try {
      if (isTauri()) await invoke("auth_logout");
      await mutate("data.reset", { confirmation: "초기화" });
      resetView();
      setReset(false);
    } catch (error) {
      notify(String(error), true);
    } finally {
      setResetting(false);
    }
  };
  return (
    <>
      <section className="glass settings-panel reset-panel">
        <div>
          <h2>{t("데이터 초기화")}</h2>
          <p>{t("이 PC에 저장된 현재 프로필의 자료를 삭제합니다.")}</p>
        </div>
        <button
          className="danger-button"
          onClick={() => {
            setConfirmed(false);
            setConfirmation("");
            setReset(true);
          }}
        >
          <Trash2 size={16} />{t("초기화")}{" "}</button>
      </section>
      {reset && (
        <Modal
          title={t("데이터 초기화")}
          onClose={() => {
            if (!resetting) setReset(false);
          }}
        >
          <div className="reset-warning">
            <Trash2 size={19} aria-hidden />
            <p>{t("현재 프로필의 모든 기록과 로그인 정보를 이 PC에서 삭제합니다. 다른 프로필과 내보낸 백업은 남습니다.")}</p>
          </div>
          <label className="reset-confirm">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={resetting}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>{t("복구할 수 없음을 확인했습니다.")}</span>
          </label>
          <label className="reset-confirm-field">
            {t("삭제하려면 ‘초기화’를 입력하세요.").replace("초기화", resetWord)}
            <input value={confirmation} disabled={!confirmed || resetting} autoComplete="off"
              onChange={event => setConfirmation(event.target.value)} />
          </label>
          <div className="dialog-actions">
            <span />
            <button disabled={resetting} onClick={() => setReset(false)}>{t("취소")}{" "}</button>
            <button
              className="danger-button"
              disabled={!confirmed || confirmation !== resetWord || resetting}
              onClick={() => void erase()}
            >
              {resetting ? t("초기화 중") : t("초기화")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
