import type { ReactNode } from "react";
import { CaseBar } from "@/components/CaseBar";

export default function CaseLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CaseBar />
      {children}
    </>
  );
}
