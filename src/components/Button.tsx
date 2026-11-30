import type { ReactNode } from "react";
import type { IconName } from "../types";
import { Icon } from "./Icon";
export function Button({
  children,
  icon,
  onClick,
  variant = "primary",
  type = "button",
  full = false,
  disabled = false,
}: {
  children: ReactNode;
  icon?: IconName;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "outline" | "danger";
  type?: "button" | "submit";
  full?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={`btn ${variant} ${full ? "full" : ""}`}
      disabled={disabled}
    >
      {icon && <Icon name={icon} size={18} />} {children}
    </button>
  );
}
