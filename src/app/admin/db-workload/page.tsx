import { notFound, redirect } from "next/navigation";
import { signOut } from "@/app/admin/actions";
import AdminNav from "@/components/admin/AdminNav";
import { canEdit } from "@/lib/adminData/ops";
import DbWorkloadDashboard from "@/components/admin/DbWorkloadDashboard";
import { getExportMode, isDataExportEnabled } from "@/lib/adminAuth";
import { createSupabaseServerClient, getAdminIdentity } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminDbWorkloadPage() {
  if (!isDataExportEnabled()) notFound();

  const identity = await getAdminIdentity(await createSupabaseServerClient(), { fresh: false });
  if (identity.status === "anonymous") redirect("/admin/login?next=/admin/db-workload");

  if (identity.status === "forbidden") {
    return (
      <main className="mx-auto mt-12 max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-h2">บัญชีนี้ไม่มีสิทธิ์เข้าดูข้อมูล</h1>
        <p className="mt-3 text-body">
          เซสชันนี้เป็นผู้ใช้แบบไม่ระบุตัวตน — ออกจากระบบแล้วเข้าใหม่ด้วยบัญชีที่เจ้าหน้าที่สร้างให้
        </p>
        <form action={signOut} className="mt-6">
          <button
            type="submit"
            className="min-h-[48px] rounded-lg border border-[#4c1d95] px-4 text-button text-[#4c1d95] hover:bg-[#f5f3ff]"
          >
            ออกจากระบบ
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminNav current="/admin/db-workload" email={identity.email ?? identity.userId} editor={canEdit(identity.email)} />
      <DbWorkloadDashboard mode={getExportMode()} />
    </div>
  );
}
