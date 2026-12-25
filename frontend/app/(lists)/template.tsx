import type { ReactNode } from "react";

export default function Template({ children }: { children: ReactNode }) {
  return (
    <main className="wrap page-enter" style={{ paddingTop: 24, paddingBottom: 24 }}>
      {children}
    </main>
  );
}
