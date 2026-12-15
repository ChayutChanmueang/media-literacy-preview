import DevGameHubClient from "@/app/dev/games/DevGameHubClient";
import AdminNav from "@/components/admin/AdminNav";
import { requireStaffPage } from "@/lib/adminData/requireStaffPage";

export const dynamic = "force-dynamic";

/**
 * The game hub for signed-in staff. The staff login is the gate here, so ENABLE_DEV_HUB is not needed
 * (it still controls the open /dev/games). Playing records nothing: see src/lib/trialPage.ts.
 */
export default async function AdminGamesPage() {
  const { email, editor } = await requireStaffPage("/admin/games");
  return (
    <main className="flex flex-col gap-6">
      <AdminNav current="/admin/games" email={email} editor={editor} />
      <div>
        <h1 className="text-h2">ทดลองเกม</h1>
        <p className="mt-1 text-caption text-[#475569]">เล่นได้ทุกเกมโดยไม่บันทึก log คะแนน หรือข้อมูลใดลงระบบ</p>
      </div>
      {/* The same phone-sized column as /dev/games (#root-container in globals.css): the games scale to it. */}
      <div className="-mx-4 flex justify-center sm:mx-0">
        <div id="root-container">
          <DevGameHubClient />
        </div>
      </div>
    </main>
  );
}
