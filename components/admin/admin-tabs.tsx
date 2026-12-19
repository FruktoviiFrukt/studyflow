"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const adminSections = [
  { href: "/admin", label: "Обзор" },
  { href: "/admin/users", label: "Пользователи" },
  { href: "/admin/subjects", label: "Дисциплины" },
  { href: "/admin/schedule", label: "Расписание" },
  { href: "/admin/ai-coach", label: "AI Coach" },
];

export default function AdminTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Разделы панели администратора"
      className="mb-6 overflow-x-auto rounded-xl border border-gray-200 bg-white p-2 shadow-sm"
    >
      <div className="flex min-w-max gap-2">
        {adminSections.map((section) => {
          const active =
            section.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(section.href);

          return (
            <Link
              key={section.href}
              href={section.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-blue-50 text-blue-600"
                  : "text-gray-600 hover:bg-blue-50 hover:text-blue-700",
              )}
            >
              {section.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
