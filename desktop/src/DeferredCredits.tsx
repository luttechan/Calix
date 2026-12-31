import { lazy, Suspense } from "react";
import { t } from "./i18n";

// Keep the bundled license texts available offline without parsing them
// every time the app starts. Both credit screens use the same module.
const Notices = lazy(() => import("./CreditNotices").then(m => ({ default: m.CreditNotices })));

export function CreditNotices() {
  return (
    <Suspense fallback={<p role="status">{t("불러오는 중")}</p>}>
      <Notices />
    </Suspense>
  );
}
