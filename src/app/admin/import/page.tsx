import AdminNav from "@/components/admin/AdminNav";
import ImportPanel from "@/components/admin/ImportPanel";
import { requireStaffPage } from "@/lib/adminData/requireStaffPage";

export const dynamic = "force-dynamic";

export default async function AdminImportPage() {
  const { email, editor } = await requireStaffPage("/admin/import");
  return (
    <main className="flex flex-col gap-6">
      <AdminNav current="/admin/import" email={email} editor={editor} />
      <h1 className="text-h2">นำเข้าข้อมูล</h1>
      <ImportPanel editor={editor} />
    </main>
  );
}
