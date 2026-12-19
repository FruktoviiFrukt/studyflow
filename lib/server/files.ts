import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { partSize } from "@/lib/upload";

export const validKey = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const quota = 200 * 1024 * 1024;
export async function stagePart(
  key: string,
  part: number,
  data: Uint8Array<ArrayBuffer>,
  owner: string,
) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(735026152)`;
      await tx.filePart.deleteMany({ where: { expires: { lt: new Date() } } });
      const [usage] = await tx.$queryRaw<
        { bytes: bigint }[]
      >`SELECT COALESCE(sum(octet_length(data)),0) AS bytes FROM "FilePart"`;
      if (Number(usage.bytes) + data.length > quota) return false;
      const inserted = await tx.filePart.createMany({
        data: [
          { key, part, data, owner, expires: new Date(Date.now() + 3600000) },
        ],
        skipDuplicates: true,
      });
      return inserted.count === 1;
    },
    { timeout: 20000 },
  );
}

export async function stagedFile(form: FormData, owner: string, limit: number) {
  const raw = form.get("file");
  let key = String(form.get("uploadKey") ?? "");
  if (raw instanceof File && raw.size > 0 && raw.size <= limit) {
    key = randomUUID();
    for (let offset = 0; offset < raw.size; offset += partSize) {
      const data = new Uint8Array(
        await raw.slice(offset, offset + partSize).arrayBuffer(),
      );
      if (!(await stagePart(key, offset / partSize, data, owner))) return null;
    }
    return { key, file: raw };
  }
  const size = Number(form.get("size")),
    name = String(form.get("filename") ?? "");
  if (
    !validKey.test(key) ||
    !name ||
    name.length > 255 ||
    /[\r\n]/.test(name) ||
    !Number.isInteger(size) ||
    size <= 0 ||
    size > limit
  )
    return null;
  const parts = await prisma.filePart.findMany({
    where: { key, owner, expires: { gt: new Date() } },
    orderBy: { part: "asc" },
  });
  if (
    parts.length !== Math.ceil(size / partSize) ||
    parts.some(
      (p, i) =>
        p.part !== i ||
        p.data.length !== Math.min(partSize, size - i * partSize),
    )
  )
    return null;
  return {
    key,
    file: new File(
      parts.map((p) => new Uint8Array(p.data)),
      name,
    ),
  };
}

export async function keepFile(
  tx: Prisma.TransactionClient,
  upload: string,
  owner: string,
  key: string,
  size: number,
) {
  const moved = await tx.filePart.updateMany({
    where: { key: upload, owner, expires: { gt: new Date() } },
    data: { key, owner: null, expires: null },
  });
  if (moved.count !== Math.ceil(size / partSize))
    throw new Error("Upload expired");
}

export async function fileStream(key: string) {
  const where = { key, expires: null, owner: null };
  const count = await prisma.filePart.count({ where });
  if (!count) return null;
  let part = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const row = await prisma.filePart.findFirstOrThrow({
        where: { ...where, part },
      });
      controller.enqueue(row.data);
      if (++part === count) controller.close();
    },
  });
}
