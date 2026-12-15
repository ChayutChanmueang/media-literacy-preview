/**
 * The menu of /admin: sections, and the pages inside each. Add a new admin page here
 * (src/tests/unit/admin-nav.test.ts fails when one is missing).
 */
export interface AdminPage {
  href: string;
  label: string;
  /** Hidden from accounts that are not in ADMIN_EDITOR_EMAILS. The page and its API check again. */
  editorOnly?: boolean;
}

export interface AdminSection {
  id: "data" | "monitor" | "games" | "system";
  label: string;
  pages: AdminPage[];
}

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    id: "data",
    label: "ข้อมูล",
    pages: [
      { href: "/admin/data", label: "ดู / แก้ข้อมูล" },
      { href: "/admin/data-export", label: "ดึงข้อมูล" },
      { href: "/admin/import", label: "นำเข้าข้อมูล", editorOnly: true },
    ],
  },
  {
    id: "monitor",
    label: "Monitor",
    pages: [
      { href: "/admin/monitor", label: "การใช้งานเรียลไทม์" },
      { href: "/admin/db-workload", label: "ฐานข้อมูล" },
    ],
  },
  {
    id: "games",
    label: "Game Hub",
    pages: [{ href: "/admin/games", label: "ทดลองเกม" }],
  },
  {
    id: "system",
    label: "ระบบ",
    pages: [{ href: "/admin/api-keys", label: "API key", editorOnly: true }],
  },
];

/** Sections as one account sees them: restricted pages removed, then empty sections. */
export function visibleSections(editor: boolean): AdminSection[] {
  return ADMIN_SECTIONS.map((s) => ({ ...s, pages: s.pages.filter((p) => editor || !p.editorOnly) })).filter((s) => s.pages.length > 0);
}
