import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/server/admin-guard";
import {
  adminUserSelect,
  validateUser,
  type UserInput,
} from "@/lib/server/admin-users";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function message(text: string, status: number) {
  return NextResponse.json({ message: text }, { status });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const admin = await getAdminUser();
  if (!admin) return message("Доступ запрещён", 403);

  const { id } = await params;

  let body: UserInput;
  try {
    body = (await request.json()) as UserInput;
  } catch {
    return message("Неверный формат запроса", 400);
  }

  const current = await prisma.user.findUnique({
    where: { id },
    select: { email: true, group: true },
  });
  if (!current) return message("Пользователь не найден", 404);

  const data = validateUser(body, {
    passwordRequired: false,
    currentGroup: current.group,
  });
  if (typeof data === "string") return message(data, 400);

  if (id === admin.id && data.role !== "ADMIN") {
    return message("Нельзя снять роль администратора с самого себя", 400);
  }

  if (data.email !== current.email) {
    const taken = await prisma.user.findUnique({
      where: { email: data.email },
    });
    if (taken) return message("Этот email уже зарегистрирован", 409);
  }

  const password = data.password ? await bcrypt.hash(data.password, 10) : null;

  const user = await prisma.$transaction(async (tx) => {
    const groupChanged = data.group !== current.group;
    const studyGroup =
      groupChanged && data.group
        ? await tx.studyGroup.upsert({
            where: { name: data.group },
            update: {},
            create: { name: data.group },
          })
        : null;

    return tx.user.update({
      where: { id },
      data: {
        name: data.name,
        email: data.email,
        role: data.role,
        ...(password ? { password } : {}),
        ...(groupChanged
          ? {
              group: data.group,
              groupId: studyGroup?.id ?? null,
              subgroupId: null,
            }
          : {}),
      },
      select: adminUserSelect,
    });
  });

  return NextResponse.json(user);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const admin = await getAdminUser();
  if (!admin) return message("Доступ запрещён", 403);

  const { id } = await params;

  if (id === admin.id) {
    return message("Нельзя удалить свой собственный аккаунт", 400);
  }

  try {
    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return message("Пользователь не найден", 404);
  }
}
