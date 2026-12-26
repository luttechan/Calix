import { OrchardIcon } from "./OrchardIcon";
import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { Share2 } from "lucide-react";
import { Modal, useCalix } from "./App";
import { t } from "./i18n";
import type { StoryCard } from "./storyModel";

const Studio = lazy(() => import("./StoryStudio"));

export function StoryButton({ card, disabled = false }: { card: StoryCard; disabled?: boolean }) {
  const { data } = useCalix();
  const context = data.plannerContext;
  const [source, setSource] = useState<{ card: StoryCard; context: string }>();
  const close = () => setSource(undefined);
  const label = t("스토리 만들기");
  const icon = card.kind === "orchard";
  return (
    <>
      <button
        type="button"
        className={icon ? "story-open icon-button focus-tooltip" : "story-open"}
        data-tooltip={icon ? label : undefined}
        aria-label={label}
        aria-haspopup="dialog"
        disabled={disabled || !context}
        onClick={() => {
          if (context) setSource({ card, context });
        }}
      >
        {icon ? <OrchardIcon name="share" size={26} /> : <Share2 size={15} aria-hidden="true" />}
        {!icon && label}
      </button>
      {source &&
        source.context === context &&
        createPortal(
          <Suspense
            fallback={
              <Modal title={label} onClose={close}>
                <progress aria-label={t("불러오는 중")} />
              </Modal>
            }
          >
            <Studio
              card={source.card}
              username={data.preferences.nickname || ""}
              context={context}
              close={close}
            />
          </Suspense>,
          document.body,
        )}
    </>
  );
}
