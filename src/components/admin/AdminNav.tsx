import Link from "next/link";
import { signOut } from "@/app/admin/actions";
import { BUTTON } from "@/components/admin/adminApi";
import { visibleSections } from "@/lib/adminNav";

/** Header of every admin page: who is signed in, the sections, and the pages of the current section. */
export default function AdminNav({ current, email, editor }: { current: string; email: string; editor: boolean }) {
  const sections = visibleSections(editor);
  const section = sections.find((s) => s.pages.some((p) => p.href === current));

  return (
    <header className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-6">
        <span className="min-w-0 break-all text-caption text-[#475569]">
          {email} · {editor ? "✓ แก้ข้อมูลได้" : "ดูได้อย่างเดียว"}
        </span>
        <form action={signOut}>
          <button type="submit" className={BUTTON}>ออกจากระบบ</button>
        </form>
      </div>

      <nav aria-label="หมวดของระบบเจ้าหน้าที่" className="mt-3 flex flex-wrap gap-1 border-b border-[#e2e8f0] px-4 sm:px-6">
        {sections.map((s) => {
          const active = s.id === section?.id;
          return (
            <Link
              key={s.id}
              href={s.pages[0].href}
              aria-current={active ? "true" : undefined}
              className={`inline-flex min-h-[48px] shrink-0 items-center border-b-4 px-3 text-button ${
                active ? "border-[#4c1d95] text-[#4c1d95]" : "border-transparent text-[#475569] hover:text-[#4c1d95]"
              }`}
            >
              {s.label}
            </Link>
          );
        })}
      </nav>

      {section && (
        <nav aria-label="เมนูเจ้าหน้าที่" className="flex flex-wrap gap-2 bg-[#faf5ff] px-4 py-3 sm:px-6">
          {section.pages.map((page) => (
            <Link
              key={page.href}
              href={page.href}
              aria-current={page.href === current ? "page" : undefined}
              className={`inline-flex min-h-[48px] items-center rounded-lg px-4 text-button ${
                page.href === current ? "bg-[#4c1d95] text-white" : "border border-[#4c1d95] bg-white text-[#4c1d95] hover:bg-[#f5f3ff]"
              }`}
            >
              {page.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
