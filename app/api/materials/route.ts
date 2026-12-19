import { auth } from "@/auth";
import { stagedFile, keepFile } from "@/lib/server/files";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  extensionFromFileName,
  isAllowedSubject,
  materialTypeFromFileName,
  MAX_MATERIAL_BYTES,
  mimeTypeFor,
  toMaterialDto,
  validateTitle,
} from "@/lib/materials";

export const runtime = "nodejs";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function GET() {
  if (!(await auth())?.user?.id) return jsonError("Войдите в аккаунт.", 401);
  const records = await prisma.material.findMany({
    orderBy: { uploadedAt: "desc" },
  });

  return NextResponse.json({
    materials: records.map(toMaterialDto),
  });
}

export async function POST(request: Request) {
  const owner = (await auth())?.user?.id;
  if (!owner) return jsonError("Войдите в аккаунт.", 401);
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Не удалось прочитать форму загрузки.", 400);
  }

  const title = String(formData.get("title") ?? "");
  const subject = String(formData.get("subject") ?? "");

  const titleError = validateTitle(title);
  if (titleError) return jsonError(titleError, 400);

  if (!isAllowedSubject(subject)) {
    return jsonError("Выберите предмет.", 400);
  }

  const upload = await stagedFile(formData, owner, MAX_MATERIAL_BYTES);
  if (!upload) return jsonError("Загрузите файл заново (до 50 МБ).", 400);
  const { file } = upload;
  const type = materialTypeFromFileName(file.name);
  if (!type) {
    return jsonError(
      "Неподдерживаемый тип файла. Разрешены PDF, DOCX, PPTX, XLSX, PNG, JPG и TXT.",
      400,
    );
  }

  const ext = extensionFromFileName(file.name);
  if (!ext) {
    return jsonError("У файла должно быть расширение.", 400);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const contentHash = createHash("sha256").update(bytes).digest("hex");

  const duplicate = await prisma.material.findUnique({
    where: { contentHash },
  });
  if (duplicate) {
    return jsonError("Такой файл уже загружен.", 409);
  }

  const id = crypto.randomUUID();
  const storageKey = `${id}${ext}`;

  try {
    const record = await prisma.$transaction(
      async (tx) => {
        await keepFile(tx, upload.key, owner, storageKey, file.size);
        return tx.material.create({
          data: {
            id,
            title: title.trim(),
            subject,
            type,
            size: file.size,
            originalName: file.name,
            storageKey,
            mimeType: mimeTypeFor(type, ""),
            contentHash,
          },
        });
      },
      { timeout: 30000 },
    );
    return NextResponse.json(
      { material: toMaterialDto(record) },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return jsonError("Такой файл уже загружен.", 409);
    }
    throw error;
  }
}
