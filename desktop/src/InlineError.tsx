import { CircleAlert } from "lucide-react";
import { t, useLanguage } from "./i18n";
import "./inline-error.css";

export function InlineError({ message }: { message?: string }) {
  useLanguage();
  if (!message) return null;
  return <div className="inline-error" role="alert">
    <CircleAlert size={16} aria-hidden="true" />
    <span>{t(message)}</span>
  </div>;
}
