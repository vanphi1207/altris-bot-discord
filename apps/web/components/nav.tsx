"use client";

import { usePathname } from "next/navigation";

const TABS = [
  ["/", "Tổng quan", "home", false], ["/announce", "Thông báo", "announce", true],
  ["/templates", "Mẫu tin", "templates", true],
  ["/greetings", "Chào mừng", "welcome", true],
  ["/tickets", "Ticket", "tickets", false], ["/ticket-types", "Loại ticket", "types", true],
  ["/reports", "Báo cáo", "reports", false],
  ["/files", "File", "releases", true], ["/settings", "Cài đặt", "config", true],
] as const;

export function Nav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav>
      {TABS.filter((t) => admin || !t[3]).map(([href, label, sub]) => (
        <a key={href} href={href} aria-current={(href === "/" ? path === "/" : (path === href || path.startsWith(`${href}/`))) ? "page" : undefined}>
          {label}<small>{sub}</small>
        </a>
      ))}
    </nav>
  );
}
