import { t } from "./i18n";
import "./page-loading.css";

export function PageLoading() {
  return <div role="status" className="loading-state page-loading" aria-busy="true">
    <i aria-hidden="true" />
    <span>{t("불러오는 중")}</span>
  </div>;
}
