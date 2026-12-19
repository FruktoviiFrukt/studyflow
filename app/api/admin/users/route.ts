import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/server/admin-guard";
import {
  adminUserSelect,
  validateUser,
  type UserInput,
} from "@/lib/server/admin-users";

function forbidden() {
  return NextResponse.json({ message: "Доступ запрещён" }, { status: 403 });
}

export async function GET() {
  if (!(await getAdminUser())) return forbidden();

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: adminUserSelect,
  });

  return NextResponse.json(users);
}

export async function POST(request: Request) {
  if (!(await getAdminUser())) return forbidden();

  let body: UserInput;
  try {
    body = (await request.json()) as UserInput;
  } catch {
    return NextResponse.json(
      { message: "Неверный формат запроса" },
      { status: 400 },
    );
  }

  const data = validateUser(body, { passwordRequired: true });
  if (typeof data === "string") {
    return NextResponse.json({ message: data }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
  });
  if (existing) {
    return NextResponse.json(
      { message: "Этот email уже зарегистрирован" },
      { status: 409 },
    );
  }

  const password = await bcrypt.hash(data.password!, 10);

  const user = await prisma.$transaction(async (tx) => {
    const studyGroup = data.group
      ? await tx.studyGroup.upsert({
          where: { name: data.group },
          update: {},
          create: { name: data.group },
        })
      : null;

    return tx.user.create({
      data: {
        name: data.name,
        email: data.email,
        password,
        role: data.role,
        group: data.group,
        groupId: studyGroup?.id ?? null,
      },
      select: adminUserSelect,
    });
  });

  return NextResponse.json(user, { status: 201 });
}
