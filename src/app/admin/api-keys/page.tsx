import AdminNav from "@/components/admin/AdminNav";
import ApiKeysPanel from "@/components/admin/ApiKeysPanel";
import { requireStaffPage } from "@/lib/adminData/requireStaffPage";

export const dynamic = "force-dynamic";

export default async function AdminApiKeysPage() {
  const { email, editor } = await requireStaffPage("/admin/api-keys");
  return (
    <main className="flex flex-col gap-6">
      <AdminNav current="/admin/api-keys" email={email} editor={editor} />
      <h1 className="text-h2">API key</h1>
      <ApiKeysPanel editor={editor} />
    </main>
  );
}
