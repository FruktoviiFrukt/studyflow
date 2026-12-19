import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  if (!(await auth())?.user?.id) return jsonError("Войдите в аккаунт.", 401);
  const { id } = await context.params;

  const record = await prisma.material.findUnique({ where: { id } });
  if (!record) {
    return jsonError("Материал не найден.", 404);
  }

  await prisma.$transaction([
    prisma.material.delete({ where: { id } }),
    prisma.filePart.deleteMany({
      where: { key: record.storageKey, expires: null },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
