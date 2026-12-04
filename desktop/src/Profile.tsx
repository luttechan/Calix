import { FocusScenery, canEquipScene, inventoryScenes, readFocusInventory, type FocusScene } from "./FocusScenery";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  LoaderCircle,
  UserRound,
  Trash2,
  Maximize2,
  Pencil,
} from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Modal, useCalix } from "./App";
import { readAvatar } from "./avatar";
import { ThemePicker } from "./ThemePicker";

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
      const next = await readAvatar(file);
      await mutate("profile.save", { avatar: next }, { inlineError: true });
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

export function Onboarding() {
  useLanguage();
  const { data, mutate } = useCalix(),
    dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0),
    [nickname, setNickname] = useState(data.preferences.nickname),
    [theme, setTheme] = useState(data.preferences.theme),
    [saving, setSaving] = useState(false);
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
  const finish = async () => {
    setSaving(true);
    try {
      await mutate("onboarding.finish", { nickname, theme });
    } catch {
    } finally {
      setSaving(false);
    }
  };
  return (
    <dialog
      ref={dialog}
      className="onboarding"
      onCancel={(event) => event.preventDefault()}
    >
      <div className="setup-orbit" aria-hidden="true" />
      <div className="setup-brand">
        <img src="/assets/icons/calix.svg" alt="" />
        Calix
      </div>
      <form
        className="setup-card"
        onSubmit={(event) => {
          event.preventDefault();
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
        <h1>{step === 0 ? t("닉네임 설정") : t("테마 선택")}</h1>
        {step === 0 ? (
          <label className="setup-name">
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
          </label>
        ) : (
          <ThemePicker value={theme} onChange={value => {
            setTheme(value);
            document.documentElement.dataset.theme = value;
          }} />
        )}
        <div className="setup-actions">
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
          <button className="primary" disabled={!nickname.trim() || saving}>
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
        <div className="setup-progress" aria-label={t("{0}/2 단계", [String(step + 1)])}>
          <i className={step === 0 ? "active" : ""} />
          <i className={step === 1 ? "active" : ""} />
        </div>
      </form>
    </dialog>
  );
}
export function ProfileSettings() {
  useLanguage();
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
  const photoInput = useRef<HTMLInputElement>(null);
  const photoRevision = useRef(0);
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
      const value = await readAvatar(file);
      if (generation === photoRevision.current) setAvatar(value);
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
    if (photoLoading || saving) return;
    setSaving(true);
    try {
      await mutate("profile.save", { nickname, greeting, avatar });
      notify("저장됨");
    } catch {
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <section className="glass settings-panel profile-settings">
        <div className="settings-heading"><UserRound aria-hidden="true" /><h2>{t("내 프로필")}</h2></div>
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
                onClick={() => setAvatar("")}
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
          <label>{t("닉네임")}{" "}<input
              required
              maxLength={30}
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
            />
          </label>
          <label>{t("홈 문구")}{" "}<textarea
              aria-label={t("홈 문구")}
              required
              maxLength={120}
              rows={2}
              value={greeting}
              onChange={(event) => setGreeting(event.target.value)}
            />
          </label>
          <p className="muted profile-placeholder">
            {t("{닉네임}")}{" "}{t("은 닉네임으로 바뀝니다.")}{" "}</p>
          <div className="greeting-preview">
            {greeting.replaceAll("{닉네임}", nickname || "나")}
          </div>
          <div className="dialog-actions">
            <span />
            <button
              className="primary"
              disabled={
                saving || photoLoading || !nickname.trim() || !greeting.trim()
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
  const erase = async () => {
    setResetting(true);
    try {
      if (isTauri()) await invoke("auth_logout");
      await mutate("data.reset", { confirmation });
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
          <h2>{t("DB 초기화")}</h2>
          <p>{t("일정, 체크리스트, 시간표와 일기를 삭제합니다.")}</p>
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
          title={t("모든 자료를 삭제하시겠습니까?")}
          onClose={() => {
            if (!resetting) setReset(false);
          }}
        >
          <div className="reset-warning">
            <Trash2 size={30} />
            <strong>{t("초기화 후 복구할 수 없습니다.")}</strong>
            <p>{t("학습 기록과 육성 기록도 모두 삭제됩니다. 먼저 개인 자료를 백업하세요.")}</p>
            <p>{t("모든 계정의 앱 자료와 로그인 정보가 삭제됩니다. 별도로 내보낸 백업 파일은 유지됩니다.")}{" "}</p>
          </div>
          <label className="reset-confirm">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={resetting}
              onChange={(event) => setConfirmed(event.target.checked)}
            />{t("복구할 수 없음을 확인했습니다.")}{" "}</label>
          <label className="reset-confirm-field">
            {t("계속하려면 ‘초기화’를 입력하세요.")}
            <input value={confirmation} disabled={!confirmed || resetting} autoComplete="off"
              onChange={event => setConfirmation(event.target.value)} />
          </label>
          <div className="dialog-actions">
            <span />
            <button disabled={resetting} onClick={() => setReset(false)}>{t("취소")}{" "}</button>
            <button
              className="danger-button"
              disabled={!confirmed || confirmation !== "초기화" || resetting}
              onClick={() => void erase()}
            >
              {resetting ? t("초기화 중") : t("DB 초기화")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
