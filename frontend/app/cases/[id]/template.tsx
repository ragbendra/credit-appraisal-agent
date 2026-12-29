import type { ReactNode } from "react";

export default function Template({ children }: { children: ReactNode }) {
  return <main className="page-enter flex-1 px-gutter-lg py-gutter-lg">{children}</main>;
}
