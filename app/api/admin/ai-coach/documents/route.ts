import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/server/admin-guard";
import type { DocumentStatus } from "@/lib/generated/prisma/enums";

const STATUSES: DocumentStatus[] = [
  "PENDING",
  "PROCESSING",
  "DONE",
  "REJECTED",
];
const PREVIEW_LENGTH = 400;

export async function GET(request: Request) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ message: "Доступ запрещён" }, { status: 403 });
  }

  const param = new URL(request.url).searchParams.get("status");
  const status = STATUSES.find((value) => value === param);

  const [documents, grouped] = await Promise.all([
    prisma.document.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        fileName: true,
        textContent: true,
        status: true,
        errorMessage: true,
        createdAt: true,
        user: { select: { name: true, email: true, group: true } },
        subject: { select: { name: true } },
        topic: { select: { name: true } },
      },
    }),
    prisma.document.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const counts = Object.fromEntries(
    STATUSES.map((value) => [
      value,
      grouped.find((row) => row.status === value)?._count._all ?? 0,
    ]),
  );

  return NextResponse.json({
    counts,
    documents: documents.map(({ textContent, ...document }) => ({
      ...document,
      textLength: textContent?.length ?? 0,
      preview: textContent?.slice(0, PREVIEW_LENGTH) ?? "",
    })),
  });
}
