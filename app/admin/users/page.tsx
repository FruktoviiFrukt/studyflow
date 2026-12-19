import UsersManager from "@/components/admin/users-manager";
import { getAdminUser } from "@/lib/server/admin-guard";

export default async function AdminUsersPage() {
  const admin = await getAdminUser();
  return <UsersManager currentUserId={admin?.id ?? ""} />;
}
