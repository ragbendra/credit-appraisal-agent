"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./SiteHeader.module.css";

export function SiteHeader() {
  const path = usePathname();
  const caseId = path.match(/^\/cases\/(\d+)/)?.[1];
  const links = [
    { href: "/", text: "Cases", current: path === "/" || path.startsWith("/cases") },
    { href: "/test-results", text: "Test results", current: path === "/test-results" },
  ];
  return (
    <div className={styles.header}>
      <div className={`wrap ${styles.row}`}>
        <Link href="/" className={styles.brand}>
          CREDIT DESK
        </Link>
        <span className={styles.divider} aria-hidden="true" />
        <nav aria-label="Primary" className={styles.nav}>
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`label ${styles.link}`}
              aria-current={link.current ? "page" : undefined}
            >
              {link.text}
            </Link>
          ))}
        </nav>
        {caseId && <span className={`label muted ${styles.caseNumber}`}>Case #{caseId}</span>}
      </div>
    </div>
  );
}
