import type { ReactNode } from "react";
export function Badge({
  children,
  tone = "green",
}: {
  children: ReactNode;
  tone?: "green" | "orange" | "red" | "gray" | "blue";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
