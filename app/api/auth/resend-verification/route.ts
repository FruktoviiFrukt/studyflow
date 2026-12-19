import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { sendVerificationEmail } from "@/lib/server/email";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (
    typeof body?.email !== "string" ||
    typeof body.password !== "string" ||
    !body.password
  )
    return new Response(null, { status: 400 });

  const user = await prisma.user.findUnique({ where: { email: body.email } });
  if (
    !user ||
    !(await bcrypt.compare(body.password, user.password)) ||
    user.emailVerified
  )
    return new Response(null, { status: 403 });

  const record = await prisma.$transaction(async (tx) => {
    // Serialize requests across Vercel instances before checking the cooldown.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const recent = await tx.verificationToken.findFirst({
      where: {
        userId: user.id,
        type: "EMAIL_VERIFY",
        createdAt: { gte: new Date(Date.now() - 60000) },
      },
    });
    if (recent) return null;
    return tx.verificationToken.create({
      data: {
        userId: user.id,
        type: "EMAIL_VERIFY",
        token: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
  });
  if (!record) return new Response(null, { status: 429 });
  try {
    await sendVerificationEmail(user.email, record.token);
  } catch {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 204 });
}
