"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ALLOWED_GROUPS } from "@/lib/groups";
import { initials, ROLE_LABELS } from "@/lib/admin-format";

type Role = keyof typeof ROLE_LABELS;

type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  group: string | null;
  createdAt: string;
};

type UserForm = {
  name: string;
  email: string;
  password: string;
  role: Role;
  group: string;
};

const emptyForm: UserForm = {
  name: "",
  email: "",
  password: "",
  role: "STUDENT",
  group: ALLOWED_GROUPS[0],
};

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

async function readError(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    message?: string;
  } | null;
  return body?.message ?? "Что-то пошло не так. Попробуйте ещё раз.";
}

export default function UsersManager({
  currentUserId,
}: {
  currentUserId: string;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | Role>("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/users")
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response));
        setUsers((await response.json()) as User[]);
      })
      .catch((error: Error) => setLoadError(error.message))
      .finally(() => setLoading(false));
  }, []);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const matchesSearch =
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        (user.group ?? "").toLowerCase().includes(query);
      const matchesRole = roleFilter === "ALL" || user.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  function openCreateModal() {
    setEditingUser(null);
    setForm(emptyForm);
    setFormError(null);
    setIsModalOpen(true);
  }

  function openEditModal(user: User) {
    setEditingUser(user);
    setForm({
      name: user.name,
      email: user.email,
      password: "",
      role: user.role,
      group: user.group ?? "",
    });
    setFormError(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setIsModalOpen(false);
    setEditingUser(null);
    setForm(emptyForm);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    const response = await fetch(
      editingUser ? `/api/admin/users/${editingUser.id}` : "/api/admin/users",
      {
        method: editingUser ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          group: form.group || null,
        }),
      },
    );

    setSaving(false);

    if (!response.ok) {
      setFormError(await readError(response));
      return;
    }

    const saved = (await response.json()) as User;
    setUsers((current) =>
      editingUser
        ? current.map((user) => (user.id === saved.id ? saved : user))
        : [saved, ...current],
    );
    setIsModalOpen(false);
    setEditingUser(null);
    setForm(emptyForm);
  }

  async function deleteUser(user: User) {
    if (!window.confirm(`Удалить пользователя «${user.name}»?`)) return;

    const response = await fetch(`/api/admin/users/${user.id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      window.alert(await readError(response));
      return;
    }

    setUsers((current) => current.filter((item) => item.id !== user.id));
  }

  const editingSelf = editingUser?.id === currentUserId;

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Пользователи
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Управление аккаунтами и ролями пользователей
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            Добавить пользователя
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-gray-200 p-5 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Поиск пользователей</span>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Поиск по имени, почте или группе"
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label>
            <span className="sr-only">Фильтр по роли</span>

            <select
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(event.target.value as "ALL" | Role)
              }
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="ALL">Все роли</option>
              <option value="STUDENT">Студенты</option>
              <option value="ADMIN">Администраторы</option>
            </select>
          </label>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <p className="p-10 text-center text-sm text-gray-500">
              Загрузка пользователей…
            </p>
          ) : loadError ? (
            <p className="p-10 text-center text-sm text-red-600">{loadError}</p>
          ) : (
            <>
              <table className="min-w-[800px] w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Пользователь
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Роль
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Группа
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Регистрация
                    </th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Действия
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="transition-colors hover:bg-gray-50"
                    >
                      <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
                            {initials(user.name)}
                          </div>

                          <div>
                            <p className="text-sm font-medium text-gray-900">
                              {user.name}
                              {user.id === currentUserId && (
                                <span className="ml-2 text-xs text-gray-400">
                                  (вы)
                                </span>
                              )}
                            </p>
                            <p className="text-sm text-gray-500">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            user.role === "ADMIN"
                              ? "bg-purple-100 text-purple-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {ROLE_LABELS[user.role]}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-600">
                        {user.group ?? "—"}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-500">
                        {new Date(user.createdAt).toLocaleDateString("ru-RU")}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            Изменить
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteUser(user)}
                            disabled={user.id === currentUserId}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredUsers.length === 0 && (
                <div className="p-10 text-center">
                  <p className="font-medium text-gray-700">
                    Пользователи не найдены
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    Измени поисковый запрос или выбранный фильтр
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="border-t border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-500">
            Найдено пользователей: {filteredUsers.length}
          </p>
        </div>
      </section>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="user-modal-title"
                  className="text-xl font-semibold text-gray-900"
                >
                  {editingUser
                    ? "Редактирование пользователя"
                    : "Новый пользователь"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Заполни информацию об аккаунте
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Закрыть окно"
                className="rounded-lg px-2 py-1 text-xl text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">
                  Имя и фамилия
                </span>
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Например, Анна Попеску"
                  className={inputClass}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">
                  Электронная почта
                </span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      email: event.target.value,
                    }))
                  }
                  placeholder="name@stud.utm.md"
                  className={inputClass}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">
                  {editingUser ? "Новый пароль" : "Пароль"}
                </span>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={6}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      password: event.target.value,
                    }))
                  }
                  placeholder={
                    editingUser
                      ? "Оставь пустым, чтобы не менять"
                      : "Минимум 6 символов"
                  }
                  className={inputClass}
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">
                    Роль
                  </span>
                  <select
                    value={form.role}
                    disabled={editingSelf}
                    onChange={(event) =>
                      setForm((current) => {
                        const role = event.target.value as Role;
                        const group =
                          role === "STUDENT" && !current.group
                            ? ALLOWED_GROUPS[0]
                            : current.group;
                        return { ...current, role, group };
                      })
                    }
                    className={`${inputClass} bg-white disabled:bg-gray-50 disabled:text-gray-500`}
                  >
                    <option value="STUDENT">Студент</option>
                    <option value="ADMIN">Администратор</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">
                    Учебная группа
                  </span>
                  <select
                    value={form.group}
                    required={form.role === "STUDENT"}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        group: event.target.value,
                      }))
                    }
                    className={`${inputClass} bg-white`}
                  >
                    {form.role === "ADMIN" && (
                      <option value="">Без группы</option>
                    )}
                    {form.group &&
                      !(ALLOWED_GROUPS as readonly string[]).includes(
                        form.group,
                      ) && <option value={form.group}>{form.group}</option>}
                    {ALLOWED_GROUPS.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {formError && (
                <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Отмена
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving
                    ? "Сохранение…"
                    : editingUser
                      ? "Сохранить"
                      : "Добавить"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
