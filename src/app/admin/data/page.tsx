import AdminNav from "@/components/admin/AdminNav";
import DataBrowser from "@/components/admin/DataBrowser";
import { requireStaffPage } from "@/lib/adminData/requireStaffPage";

export const dynamic = "force-dynamic";

export default async function AdminDataPage() {
  const { email, editor } = await requireStaffPage("/admin/data");
  return (
    <main className="flex flex-col gap-6">
      <AdminNav current="/admin/data" email={email} editor={editor} />
      <h1 className="text-h2">ดู / แก้ข้อมูล</h1>
      <DataBrowser editor={editor} />
    </main>
  );
}
