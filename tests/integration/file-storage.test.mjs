import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma.ts";
import {
  fileStream,
  keepFile,
  stagedFile,
  stagePart,
} from "../../lib/server/files.ts";
import { partSize } from "../../lib/upload.ts";

test("private file parts survive a multi-part upload and stream in order", async () => {
  assert.equal(process.env.ALLOW_DB_TESTS, "1");
  const key = randomUUID(),
    owner = randomUUID(),
    finalKey = randomUUID() + ".pdf";
  const data = randomBytes(2 * partSize + 123);
  const form = new FormData();
  form.set("uploadKey", key);
  form.set("filename", "test.pdf");
  form.set("size", String(data.length));
  try {
    for (let i = 0; i < 3; i++)
      assert.ok(
        await stagePart(
          key,
          i,
          data.subarray(i * partSize, (i + 1) * partSize),
          owner,
        ),
      );
    assert.equal(await stagedFile(form, "another", data.length), null);
    assert.equal(await fileStream(key), null);
    assert.equal(await stagedFile(form, owner, data.length - 1), null);
    const upload = await stagedFile(form, owner, data.length);
    assert.ok(data.equals(Buffer.from(await upload.file.arrayBuffer())));
    await prisma.$transaction((tx) =>
      keepFile(tx, key, owner, finalKey, data.length),
    );
    assert.ok(
      data.equals(
        Buffer.from(
          await new Response(await fileStream(finalKey)).arrayBuffer(),
        ),
      ),
    );
  } finally {
    await prisma.filePart.deleteMany({
      where: { key: { in: [key, finalKey] } },
    });
    await prisma.$disconnect();
  }
});
