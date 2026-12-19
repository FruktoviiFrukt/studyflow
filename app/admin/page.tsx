import Link from "next/link";
import StatCard from "@/components/admin/StatCard";
import { prisma } from "@/lib/prisma";
import { initials, ROLE_LABELS, timeAgo } from "@/lib/admin-format";

export const dynamic = "force-dynamic";

const quickActions = [
  {
    title: "Пользователи",
    description: "Создать аккаунт или изменить роль",
    href: "/admin/users",
    color: "bg-blue-50 text-blue-700 hover:bg-blue-100",
  },
  {
    title: "Дисциплины",
    description: "Добавить или архивировать дисциплину",
    href: "/admin/subjects",
    color: "bg-green-50 text-green-700 hover:bg-green-100",
  },
  {
    title: "Расписание",
    description: "Загрузить и опубликовать расписание",
    href: "/admin/schedule",
    color: "bg-orange-50 text-orange-700 hover:bg-orange-100",
  },
  {
    title: "AI Coach",
    description: "Предметы и загруженные конспекты",
    href: "/admin/ai-coach",
    color: "bg-purple-50 text-purple-700 hover:bg-purple-100",
  },
];

type Activity = {
  id: string;
  title: string;
  description: string;
  date: Date;
  color: string;
};

async function loadOverview() {
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    usersTotal,
    usersNew,
    adminsTotal,
    subjectsTotal,
    subjectsActive,
    lessonsPublished,
    schedulesPublished,
    materialsTotal,
    recentUsers,
    recentMaterials,
    recentSchedules,
    recentSubjects,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: monthAgo } } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
    prisma.subject.count(),
    prisma.subject.count({ where: { status: "ACTIVE" } }),
    prisma.lesson.count({ where: { schedule: { status: "PUBLISHED" } } }),
    prisma.scheduleImport.count({ where: { status: "PUBLISHED" } }),
    prisma.material.count(),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        group: true,
        createdAt: true,
      },
    }),
    prisma.material.findMany({
      orderBy: { uploadedAt: "desc" },
      take: 5,
      select: { id: true, title: true, subject: true, uploadedAt: true },
    }),
    prisma.scheduleImport.findMany({
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: { id: true, title: true, status: true, updatedAt: true },
    }),
    prisma.facultySubject.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, name: true, code: true, createdAt: true },
    }),
  ]);

  const activity: Activity[] = [
    ...recentUsers.map((user) => ({
      id: `user-${user.id}`,
      title: "Новый пользователь",
      description: user.name,
      date: user.createdAt,
      color: "bg-blue-500",
    })),
    ...recentMaterials.map((material) => ({
      id: `material-${material.id}`,
      title: "Загружен материал",
      description: `${material.title} · ${material.subject}`,
      date: material.uploadedAt,
      color: "bg-purple-500",
    })),
    ...recentSchedules.map((schedule) => ({
      id: `schedule-${schedule.id}`,
      title:
        schedule.status === "PUBLISHED"
          ? "Опубликовано расписание"
          : "Изменён черновик расписания",
      description: schedule.title,
      date: schedule.updatedAt,
      color: "bg-orange-500",
    })),
    ...recentSubjects.map((subject) => ({
      id: `subject-${subject.id}`,
      title: "Добавлен предмет AI Coach",
      description: `${subject.name} (${subject.code})`,
      date: subject.createdAt,
      color: "bg-green-500",
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 6);

  return {
    statistics: [
      {
        title: "Пользователи",
        value: usersTotal,
        description: `${usersNew} новых за 30 дней · администраторов: ${adminsTotal}`,
        color: "blue" as const,
      },
      {
        title: "Дисциплины",
        value: subjectsTotal,
        description: `Активных: ${subjectsActive} · в архиве: ${subjectsTotal - subjectsActive}`,
        color: "green" as const,
      },
      {
        title: "Занятия",
        value: lessonsPublished,
        description: `В опубликованных расписаниях: ${schedulesPublished}`,
        color: "orange" as const,
      },
      {
        title: "Материалы",
        value: materialsTotal,
        description: recentMaterials[0]
          ? `Последний загружен ${timeAgo(recentMaterials[0].uploadedAt)}`
          : "Пока ничего не загружено",
        color: "purple" as const,
      },
    ],
    recentUsers,
    activity,
  };
}

export default async function AdminPage() {
  const { statistics, recentUsers, activity } = await loadOverview();

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-5">
          <h2 className="text-xl font-semibold text-gray-900">Обзор системы</h2>

          <p className="mt-1 text-sm text-gray-500">
            Основная статистика платформы StudyFlow
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statistics.map((item) => (
            <StatCard
              key={item.title}
              title={item.title}
              value={item.value}
              description={item.description}
              color={item.color}
            />
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-900">
            Быстрые действия
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Основные инструменты администратора
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {quickActions.map((action) => (
            <Link
              key={action.title}
              href={action.href}
              className={`rounded-xl p-4 transition-colors ${action.color}`}
            >
              <p className="font-semibold">{action.title}</p>

              <p className="mt-1 text-sm opacity-80">{action.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Последние пользователи
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Недавно зарегистрированные аккаунты
              </p>
            </div>

            <Link
              href="/admin/users"
              className="text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              Посмотреть всех
            </Link>
          </div>

          {recentUsers.length === 0 ? (
            <p className="p-10 text-center text-sm text-gray-500">
              Пользователей пока нет
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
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
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 bg-white">
                  {recentUsers.map((user) => (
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
                            </p>

                            <p className="text-sm text-gray-500">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-600">
                        {ROLE_LABELS[user.role]}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-600">
                        {user.group ?? "—"}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-500">
                        {timeAgo(user.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="h-fit rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-gray-900">
              Последняя активность
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Недавние изменения в системе
            </p>
          </div>

          {activity.length === 0 ? (
            <p className="text-sm text-gray-500">Изменений пока нет</p>
          ) : (
            <div className="space-y-5">
              {activity.map((item) => (
                <div key={item.id} className="flex gap-3">
                  <div
                    aria-hidden="true"
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.color}`}
                  />

                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {item.title}
                    </p>

                    <p className="mt-0.5 truncate text-sm text-gray-500">
                      {item.description}
                    </p>

                    <p className="mt-1 text-xs text-gray-400">
                      {timeAgo(item.date)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
