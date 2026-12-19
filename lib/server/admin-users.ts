import { ALLOWED_GROUPS } from "@/lib/groups";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const adminUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  group: true,
  createdAt: true,
} as const;

export type UserInput = {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
  group?: unknown;
};

export type ValidUser = {
  name: string;
  email: string;
  password: string | null;
  role: "STUDENT" | "ADMIN";
  group: string | null;
};

export function validateUser(
  body: UserInput,
  {
    passwordRequired,
    currentGroup = null,
  }: { passwordRequired: boolean; currentGroup?: string | null },
): ValidUser | string {
  const { name, email, password, role, group } = body;

  if (typeof name !== "string" || !name.trim()) return "Введите имя и фамилию";

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim()))
    return "Введите корректный email";

  if (role !== "STUDENT" && role !== "ADMIN") return "Выберите роль";

  let validPassword: string | null = null;
  if (typeof password === "string" && password.length > 0) {
    if (password.length < 6)
      return "Пароль должен содержать минимум 6 символов";
    validPassword = password;
  } else if (passwordRequired) {
    return "Пароль должен содержать минимум 6 символов";
  }

  let validGroup: string | null = null;
  if (typeof group === "string" && group) {
    if (
      group !== currentGroup &&
      !ALLOWED_GROUPS.includes(group as (typeof ALLOWED_GROUPS)[number])
    )
      return "Выберите группу из списка";
    validGroup = group;
  }
  if (role === "STUDENT" && !validGroup) return "Выберите группу студента";

  return {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password: validPassword,
    role,
    group: validGroup,
  };
}
