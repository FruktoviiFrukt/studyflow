"use client";

import { Fragment, useEffect, useState } from "react";
import {
  ChevronDown,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/admin-format";

type Status = "PENDING" | "PROCESSING" | "DONE" | "REJECTED";

type AiDocument = {
  id: string;
  fileName: string | null;
  status: Status;
  errorMessage: string | null;
  createdAt: string;
  textLength: number;
  preview: string;
  user: { name: string; email: string; group: string | null };
  subject: { name: string } | null;
  topic: { name: string } | null;
};

type Response = {
  counts: Record<Status, number>;
  documents: AiDocument[];
};

const STUCK_AFTER_MS = 10 * 60 * 1000;

const STATUS_META: Record<Status, { label: string; className: string }> = {
  PENDING: { label: "В очереди", className: "bg-gray-100 text-gray-600" },
  PROCESSING: {
    label: "Обработка",
    className: "bg-amber-100 text-amber-700",
  },
  DONE: { label: "Готово", className: "bg-green-100 text-green-700" },
  REJECTED: { label: "Ошибка", className: "bg-rose-100 text-rose-700" },
};

const FILTERS: { value: Status | "ALL"; label: string }[] = [
  { value: "ALL", label: "Все" },
  { value: "REJECTED", label: "Ошибки" },
  { value: "PROCESSING", label: "Обработка" },
  { value: "DONE", label: "Готово" },
  { value: "PENDING", label: "В очереди" },
];

function isStuck(document: AiDocument) {
  return (
    document.status === "PROCESSING" &&
    Date.now() - new Date(document.createdAt).getTime() > STUCK_AFTER_MS
  );
}

export default function AiDocuments() {
  const [filter, setFilter] = useState<Status | "ALL">("ALL");
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    const query = filter === "ALL" ? "" : `?status=${filter}`;

    fetch(`/api/admin/ai-coach/documents${query}`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const body = (await response.json()) as Response;
        if (!alive) return;
        setData(body);
        setError(null);
      })
      .catch(() => {
        if (alive) setError("Не удалось загрузить конспекты.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [filter, reloadKey]);

  function reload(status: Status | "ALL" = filter) {
    setLoading(true);
    if (status === filter) setReloadKey((key) => key + 1);
    else setFilter(status);
  }

  async function handleDelete(document: AiDocument) {
    if (
      !window.confirm(
        `Удалить конспект «${document.fileName ?? "без названия"}» студента ${document.user.name}?`,
      )
    )
      return;

    setDeletingId(document.id);
    const response = await fetch(
      `/api/admin/ai-coach/documents/${document.id}`,
      { method: "DELETE" },
    );
    setDeletingId(null);

    if (!response.ok) {
      window.alert("Не удалось удалить конспект.");
      return;
    }

    reload();
  }

  const total = data
    ? Object.values(data.counts).reduce((sum, value) => sum + value, 0)
    : 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileText aria-hidden="true" className="size-5 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">
              Загруженные конспекты
            </h2>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Материалы, которые студенты отправили на генерацию вопросов, и
            причины ошибок.
          </p>
        </div>

        <Button variant="outline" onClick={() => reload()} disabled={loading}>
          <RefreshCw
            aria-hidden="true"
            className={cn(loading && "animate-spin")}
          />
          Обновить
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const count =
            item.value === "ALL" ? total : (data?.counts[item.value] ?? 0);

          return (
            <button
              key={item.value}
              type="button"
              onClick={() => reload(item.value)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                filter === item.value
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50",
              )}
            >
              {item.label}
              <span className="ml-1.5 opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-gray-500">
            <Loader2 className="size-4 animate-spin" />
            Загрузка…
          </div>
        ) : error ? (
          <p className="p-10 text-center text-sm text-rose-600">{error}</p>
        ) : !data || data.documents.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">
            Конспектов с таким статусом нет
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {["Студент", "Конспект", "Предмет и тема", "Статус", ""].map(
                    (title) => (
                      <th
                        key={title}
                        className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                      >
                        {title}
                      </th>
                    ),
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {data.documents.map((document) => {
                  const expanded = expandedId === document.id;
                  const stuck = isStuck(document);
                  const meta = STATUS_META[document.status];

                  return (
                    <Fragment key={document.id}>
                      <tr className="align-top transition-colors hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <p className="text-sm font-medium text-gray-900">
                            {document.user.name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {document.user.group ?? document.user.email}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="max-w-[220px] truncate text-sm text-gray-900">
                            {document.fileName ?? "Вставленный текст"}
                          </p>
                          <p className="text-xs text-gray-500">
                            {document.textLength.toLocaleString("ru-RU")} симв.
                            · {timeAgo(document.createdAt)}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-sm text-gray-600">
                          <p>{document.subject?.name ?? "—"}</p>
                          {document.topic && (
                            <p className="text-xs text-gray-400">
                              {document.topic.name}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                              stuck
                                ? "bg-orange-100 text-orange-700"
                                : meta.className,
                            )}
                          >
                            {stuck ? "Зависла" : meta.label}
                          </span>
                          {document.errorMessage && (
                            <p className="mt-1.5 max-w-[240px] text-xs text-rose-600">
                              {document.errorMessage}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setExpandedId(expanded ? null : document.id)
                              }
                              disabled={!document.preview}
                              className="size-8 text-gray-400 hover:text-gray-700"
                              title="Показать текст"
                            >
                              <ChevronDown
                                className={cn(
                                  "size-4 transition-transform",
                                  expanded && "rotate-180",
                                )}
                              />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void handleDelete(document)}
                              disabled={deletingId === document.id}
                              className="size-8 text-gray-400 hover:text-rose-600"
                              title="Удалить"
                            >
                              {deletingId === document.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-gray-50">
                          <td colSpan={5} className="px-4 pb-4 pt-1">
                            <p className="whitespace-pre-wrap rounded-lg border border-gray-200 bg-white p-3 text-xs leading-5 text-gray-600">
                              {document.preview}
                              {document.textLength > document.preview.length &&
                                "…"}
                            </p>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
