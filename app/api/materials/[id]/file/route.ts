import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fileStream } from "@/lib/server/files";
import { contentDisposition, readMaterialFile } from "@/lib/materials";

export const runtime = "nodejs";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  if (!(await auth())?.user?.id) return jsonError("Войдите в аккаунт.", 401);
  const { id } = await context.params;
  const download = new URL(request.url).searchParams.get("download") === "1";

  const record = await prisma.material.findUnique({ where: { id } });
  if (!record) {
    return jsonError("Материал не найден.", 404);
  }

  try {
    const stream = await fileStream(record.storageKey);
    if (!stream && process.env.VERCEL) return jsonError("Файл не найден.", 404);
    return new NextResponse(
      stream ?? new Uint8Array(await readMaterialFile(record.storageKey)),
      {
        headers: {
          "Content-Type": record.mimeType,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": contentDisposition(
            download ? "attachment" : "inline",
            record.originalName,
          ),
        },
      },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return jsonError("Файл не найден на диске.", 404);
    }
    throw error;
  }
}
