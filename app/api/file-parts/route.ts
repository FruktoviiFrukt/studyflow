import { auth } from "@/auth";
import { partSize } from "@/lib/upload";
import { stagePart, validKey } from "@/lib/server/files";
export async function POST(req: Request) {
  const owner = (await auth())?.user?.id;
  if (!owner) return new Response(null, { status: 401 });
  const p = new URL(req.url).searchParams;
  const key = p.get("key") ?? "",
    part = Number(p.get("part"));
  if (
    !validKey.test(key) ||
    !Number.isInteger(part) ||
    part < 0 ||
    part >= 25 ||
    req.headers.get("content-type") !== "application/octet-stream" ||
    Number(req.headers.get("content-length")) > partSize
  )
    return new Response(null, { status: 400 });
  const data = new Uint8Array(await req.arrayBuffer());
  if (!data.length || data.length > partSize)
    return new Response(null, { status: 413 });
  const ok = await stagePart(key, part, data, owner);
  return new Response(null, { status: ok ? 204 : 507 });
}
