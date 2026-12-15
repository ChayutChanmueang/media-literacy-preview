import { notFound, redirect } from "next/navigation";
import { isDataExportEnabled } from "@/lib/adminAuth";
import { canEdit } from "@/lib/adminData/ops";
import { createSupabaseServerClient, getAdminIdentity } from "@/lib/supabase/server";

/** Gate shared by /admin/data, /admin/import and /admin/api-keys. The API checks permission again on every call. */
export async function requireStaffPage(path: string): Promise<{ email: string; editor: boolean }> {
  if (!isDataExportEnabled()) notFound();
  const identity = await getAdminIdentity(await createSupabaseServerClient(), { fresh: false });
  if (identity.status === "anonymous") redirect(`/admin/login?next=${path}`);
  if (identity.status === "forbidden") notFound();
  return { email: identity.email ?? identity.userId, editor: canEdit(identity.email) };
}
