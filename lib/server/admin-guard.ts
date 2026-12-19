import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function getAdminUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  });
  if (user?.role !== "ADMIN") return null;
  return user;
}
