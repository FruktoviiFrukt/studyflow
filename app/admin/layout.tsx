import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth } from "@/auth";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import AdminTabs from "@/components/admin/admin-tabs";
import { getAdminUser } from "@/lib/server/admin-guard";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth");

  const admin = await getAdminUser();
  if (!admin) redirect("/dashboard");

  return (
    <>
      <Sidebar />

      <div className="min-h-screen bg-gray-50 md:ml-64">
        <Header />

        <main className="min-h-[calc(100vh-4rem)] p-5 md:p-8">
          <AdminTabs />
          {children}
        </main>
      </div>
    </>
  );
}
