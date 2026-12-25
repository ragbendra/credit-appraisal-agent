"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import useSWR from "swr";
import { api } from "@/lib/api";
import { Skeleton } from "./States";
import styles from "./CaseBar.module.css";

const TABS = ["documents", "verify", "findings", "memo"];

const STATUS = {
  draft: "Draft",
  queued: "Waiting for the worker",
  running: "Being processed",
  review: "Ready for review",
  error: "Processing failed",
  closed: "Closed",
};

/** The case name and tabs. It stays put while the tab content changes. */
export function CaseBar() {
  const { id } = useParams<{ id: string }>();
  const path = usePathname();
  const { data, error } = useSWR(["case", id], () => api.case(Number(id)), {
    // Keep looking while the worker is busy.
    refreshInterval: (latest) =>
      latest && ["queued", "running"].includes(latest.status) ? 1500 : 0,
  });
  return (
    <div className={styles.bar}>
      <div className={`wrap ${styles.row}`}>
        <div className={styles.title}>
          <h1 className="headline">
            {data?.name ?? (error ? "Case not loaded" : <Skeleton width={180} />)}
          </h1>
          <span className="small muted" role="status">
            {data ? STATUS[data.status] : error ? error.message : <Skeleton width={140} />}
          </span>
        </div>
        <nav aria-label="Case" className={styles.tabs}>
          {TABS.map((tab) => {
            const href = `/cases/${id}/${tab}`;
            return (
              <Link
                key={tab}
                href={href}
                className={`label ${styles.tab}`}
                aria-current={path === href ? "page" : undefined}
              >
                {tab}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
