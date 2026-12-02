import { CircleAlert } from "lucide-react";
import "./inline-error.css";

export function InlineError({ message }: { message?: string }) {
  if (!message) return null;
  return <div className="inline-error" role="alert">
    <CircleAlert size={16} aria-hidden="true" />
    <span>{message}</span>
  </div>;
}
