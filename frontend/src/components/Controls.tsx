import type { ComponentProps, ReactNode } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
export function Action({ children, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={"action " + (props.className ?? "")}
    >
      {children}
    </button>
  );
}
export function NextLink({
  to,
  children,
}: {
  to: string;
  children: ReactNode;
}) {
  return (
    <Link className="action primary" to={to}>
      {children}
      <ArrowRight />
    </Link>
  );
}
export function SearchField({
  label,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <label className="field">
      <Search />
      <span className="sr-only">{label}</span>
      <input type="search" placeholder={label} {...props} />
    </label>
  );
}
export function Feedback({
  error = false,
  children,
}: {
  error?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={error ? "feedback error" : "feedback"}
    >
      {children}
    </div>
  );
}
