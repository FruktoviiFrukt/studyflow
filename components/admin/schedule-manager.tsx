"use client";
import { uploadParts } from "@/lib/upload";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import {
  DAYS,
  PARITIES,
  SCHEDULE_KIND_LABELS,
  emptyLesson,
  matchesStudent,
  scheduleIssues,
  type AdminLesson,
  type ScheduleDraft,
  type ScheduleKind,
} from "@/lib/admin-schedule";
import { Field, fieldClass, SelectField } from "./schedule-fields";
import LessonEditor from "./schedule-lesson-editor";
import Holidays from "./schedule-holidays";
import Preview from "./schedule-student-preview";
import GlobalTimetable from "@/components/schedule/global-timetable";
import { adminGlobalTemplate, streamOf } from "@/lib/global-template-view";
import DatePicker from "@/components/schedule/date-picker";
import { universityToday } from "@/lib/schedule";
import ScheduleSubjectMatching from "./schedule-subject-matching";
import type { SubjectMatchPreview } from "@/lib/subject-matching";

type RecordData = ScheduleDraft & {
  version: string;
  validFrom: string;
  validTo: string;
  warnings: string[];
};

function PdfFileField() {
  const [filename, setFilename] = useState("");
  return (
    <Field label="PDF расписания">
      <span
        className={`${fieldClass} relative block min-w-0 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100`}
      >
        <span
          className="block truncate"
          title={filename || undefined}
          aria-hidden="true"
        >
          {filename || "Выберите файл"}
        </span>
        <input
          name="file"
          type="file"
          accept="application/pdf"
          required
          aria-label="PDF расписания"
          onChange={(event) =>
            setFilename(event.currentTarget.files?.[0]?.name || "")
          }
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </span>
    </Field>
  );
}

export default function ScheduleManager() {
  const [records, setRecords] = useState<RecordData[]>([]);
  const [kindFilter, setKindFilter] = useState<ScheduleKind | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "draft" | "published" | "all"
  >("all");
  const [draft, setDraft] = useState<RecordData | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [upload, setUpload] = useState(false);
  const [uploadKind, setUploadKind] = useState<ScheduleKind>("STUDENT");
  const [matching, setMatching] = useState<{
    preview: SubjectMatchPreview;
    form: FormData;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<
    "publish" | "unpublish" | "delete" | null
  >(null);
  const [editing, setEditing] = useState<AdminLesson | null>(null);
  const [preview, setPreview] = useState(false);
  const [group, setGroup] = useState("");
  const [stream, setStream] = useState("all");
  const [search, setSearch] = useState("");
  const [parity, setParity] = useState("odd");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [first, setFirst] = useState("");
  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/admin/schedule", { cache: "no-store" });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      setRecords(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch("/api/admin/schedule", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.message);
        if (active) setRecords(body);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "Ошибка загрузки");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  function accept(record: RecordData) {
    setDraft(record);
    setDirty(false);
    setRecords((current) => [
      record,
      ...current.filter((r) => r.id !== record.id),
    ]);
  }
  function update(patch: Partial<RecordData>) {
    setDraft((d) => d && { ...d, ...patch });
    setDirty(true);
    setNotice("");
  }
  async function action(name: "save" | "publish" | "unpublish" | "delete") {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/schedule/${draft.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: name,
          version: draft.version,
          lessons: draft.lessons,
          holidays: draft.holidays || [],
        }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      if (name === "delete") {
        setRecords((all) => all.filter((s) => s.id !== draft.id));
        setDraft(null);
        setDirty(false);
      } else accept(body);
      setNotice(
        name === "publish"
          ? draft.kind === "STUDENT"
            ? "Расписание опубликовано и доступно студентам."
            : draft.kind === "GLOBAL"
              ? "Глобальное расписание опубликовано и доступно всем группам."
              : "Расписание аттестаций опубликовано и доступно студентам."
          : name === "delete"
            ? "Черновик удалён."
            : "Изменения сохранены в БД.",
      );
      setConfirmation(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      setBusy(false);
    }
  }
  const groups = [
    ...new Set(
      draft?.lessons.flatMap((l) => l.audiences.map((a) => a.group)) || [],
    ),
  ].sort();
  const selectedGroup = groups.includes(group) ? group : groups[0] || "";
  const globalData =
    draft?.kind === "GLOBAL" ? adminGlobalTemplate(draft.lessons) : null;
  const streams = [
    ...new Set(globalData?.groups.map((item) => streamOf(item.name)) || []),
  ];
  const selectedStream =
    stream === "all" || streams.includes(stream) ? stream : "all";
  const issues = draft ? scheduleIssues(draft.lessons) : [];
  const editable = draft?.status === "draft";
  const filteredRecords = records.filter(
    (record) =>
      (kindFilter === "ALL" || record.kind === kindFilter) &&
      (statusFilter === "all" || record.status === statusFilter),
  );
  return (
    <section className="rounded-xl border border-gray-200 bg-white text-gray-900 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-5">
        <div>
          <h2 className="text-xl font-semibold">Расписания</h2>
          <p className="mt-1 text-sm text-gray-500">
            Загрузка PDF, проверка и публикация
          </p>
        </div>
        <Button disabled={busy || dirty} onClick={() => setUpload(true)}>
          Новое расписание
        </Button>
      </header>
      {error && (
        <p
          role="alert"
          className="m-5 rounded-lg bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="m-5 rounded-lg bg-green-50 p-4 text-sm text-green-700"
        >
          {notice}
        </p>
      )}
      {!draft ? (
        <div className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Список расписаний</h3>
            <Button variant="outline" disabled={loading} onClick={load}>
              Обновить
            </Button>
          </div>
          <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
            <SelectField
              label="Тип расписания"
              value={kindFilter}
              onChange={(event) =>
                setKindFilter(event.target.value as ScheduleKind | "ALL")
              }
            >
              <option value="ALL">Все типы</option>
              {Object.entries(SCHEDULE_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Статус"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value as "draft" | "published" | "all",
                )
              }
            >
              <option value="all">Все статусы</option>
              <option value="draft">Черновики</option>
              <option value="published">Опубликованные</option>
            </SelectField>
          </div>
          {loading ? (
            <p role="status">Загрузка…</p>
          ) : !records.length ? (
            <p className="text-sm text-gray-500">
              Расписаний пока нет. Загрузите PDF.
            </p>
          ) : !filteredRecords.length ? (
            <p className="text-sm text-gray-500">
              По выбранным фильтрам расписаний нет.
            </p>
          ) : (
            filteredRecords.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
              >
                <div>
                  <p className="font-medium">{r.filename}</p>
                  <p className="text-sm text-gray-500">
                    {SCHEDULE_KIND_LABELS[r.kind]} · {r.year} · {r.course} курс
                    · {r.semester} семестр ·{" "}
                    {r.status === "draft" ? "Черновик" : "Опубликовано"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setDraft(r);
                    setGroup("");
                  }}
                >
                  Открыть
                </Button>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-5">
            <div>
              <h3 className="font-semibold">{draft.filename}</h3>
              <p className="text-sm text-gray-500">
                {SCHEDULE_KIND_LABELS[draft.kind]} · {draft.year} ·{" "}
                {draft.course} курс · {draft.validFrom} — {draft.validTo}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy || dirty}
                onClick={() => {
                  setDraft(null);
                  void load();
                }}
              >
                К списку
              </Button>
              {draft.sourceUrl && (
                <Button asChild variant="outline">
                  <a href={draft.sourceUrl} target="_blank" rel="noreferrer">
                    Исходный PDF
                  </a>
                </Button>
              )}
              {dirty && (
                <Button
                  disabled={busy}
                  onClick={() => {
                    setDraft(records.find((r) => r.id === draft.id)!);
                    setDirty(false);
                  }}
                >
                  Отменить правки
                </Button>
              )}
            </div>
          </div>
          {draft.warnings.length > 0 && (
            <details className="border-b border-gray-200 bg-amber-50 p-5">
              <summary className="cursor-pointer text-sm font-medium">
                Замечания импорта ({draft.warnings.length})
              </summary>
              <ul className="mt-3 max-h-48 space-y-1 overflow-auto text-xs">
                {draft.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
          <fieldset disabled={busy} className="min-w-0">
            <Holidays
              holidays={draft.holidays || []}
              editable={editable}
              onChange={(holidays) => update({ holidays })}
            />
            <div className="flex flex-wrap gap-2 p-5">
              <Button variant="outline" onClick={() => setPreview(!preview)}>
                {preview ? "Все занятия" : "Как у студента"}
              </Button>
              {editable && (
                <Button
                  variant="outline"
                  onClick={() => setEditing(emptyLesson())}
                >
                  Добавить занятие
                </Button>
              )}
              <span className="self-center text-sm text-gray-500">
                {draft.lessons.length} занятий · {issues.length} замечаний
                {dirty && " · Есть несохранённые изменения"}
              </span>
            </div>
            {!preview && (
              <div className="px-5 pb-4">
                <input
                  aria-label="Поиск занятий"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Предмет, преподаватель или группа"
                  className={fieldClass}
                />
              </div>
            )}
            {preview ? (
              <>
                <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
                  {globalData ? (
                    <SelectField
                      label="Поток"
                      value={selectedStream}
                      onChange={(event) => setStream(event.target.value)}
                    >
                      <option value="all">Все потоки</option>
                      {streams.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </SelectField>
                  ) : (
                    <SelectField
                      label="Группа"
                      value={selectedGroup}
                      onChange={(e) => setGroup(e.target.value)}
                    >
                      {groups.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </SelectField>
                  )}
                  {draft.kind !== "ASSESSMENT" && (
                    <SelectField
                      label="Чётность"
                      value={parity}
                      onChange={(e) => setParity(e.target.value)}
                    >
                      <option value="odd">Нечётная</option>
                      <option value="even">Чётная</option>
                    </SelectField>
                  )}
                </div>
                {globalData ? (
                  <GlobalTimetable
                    data={globalData}
                    groups={globalData.groups.filter(
                      (item) =>
                        selectedStream === "all" ||
                        streamOf(item.name) === selectedStream,
                    )}
                    parity={parity === "even" ? "EVEN" : "ODD"}
                    issueIds={new Set(issues.map((issue) => issue.id))}
                    onEdit={
                      editable
                        ? (id) => {
                            const lesson = draft.lessons.find(
                              (item) => item.id === id,
                            );
                            if (lesson) setEditing(lesson);
                          }
                        : undefined
                    }
                  />
                ) : (
                  <Preview
                    key={`${draft.id}:${selectedGroup}:${draft.status}`}
                    lessons={draft.lessons.filter((l) =>
                      matchesStudent(l, selectedGroup, parity),
                    )}
                    holidays={draft.holidays || []}
                    day=""
                    editable={editable}
                    issueIds={new Set(issues.map((i) => i.id))}
                    onEdit={setEditing}
                  />
                )}
              </>
            ) : (
              <div className="max-h-[65vh] overflow-auto">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead className="sticky top-0 bg-gray-50">
                    <tr>
                      {[
                        "День / время",
                        "Предмет",
                        "Получатели",
                        "Проверка",
                        "Действия",
                      ].map((h) => (
                        <th key={h} className="p-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {draft.lessons
                      .filter((l) =>
                        `${l.subject} ${l.teacher} ${l.audiences.map((a) => a.group).join(" ")}`
                          .toLocaleLowerCase()
                          .includes(search.toLocaleLowerCase()),
                      )
                      .map((l) => (
                        <tr key={l.id} className="border-t border-gray-200">
                          <td className="p-3">
                            {DAYS[l.day]}
                            <br />
                            {l.start}–{l.end}
                            <br />
                            {PARITIES[l.parity]}
                          </td>
                          <td className="max-w-xs p-3">
                            <p>{l.subject}</p>
                            <p className="text-xs text-gray-500">
                              {l.teacher} · {l.room}
                            </p>
                          </td>
                          <td className="max-w-xs p-3">
                            {l.audiences.map((a) => a.group).join(", ")}
                          </td>
                          <td className="max-w-xs p-3 text-xs text-amber-800">
                            {issues
                              .filter((i) => i.id === l.id)
                              .map((i) => i.message)
                              .join(" ") || "Проверено"}
                          </td>
                          <td className="p-3">
                            {editable && (
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditing(l)}
                                >
                                  Изменить
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    update({
                                      lessons: draft.lessons.filter(
                                        (a) => a.id !== l.id,
                                      ),
                                    })
                                  }
                                >
                                  Удалить
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            <footer className="flex flex-wrap gap-3 border-t border-gray-200 p-5">
              {editable ? (
                <>
                  <Button disabled={!dirty} onClick={() => action("save")}>
                    Сохранить черновик
                  </Button>
                  <Button
                    disabled={dirty || !draft.lessons.length}
                    onClick={() => setConfirmation("publish")}
                  >
                    Опубликовать
                  </Button>
                  <Button
                    variant="outline"
                    disabled={dirty}
                    onClick={() => setConfirmation("delete")}
                  >
                    Удалить черновик
                  </Button>
                </>
              ) : (
                <Button onClick={() => setConfirmation("unpublish")}>
                  Вернуть в черновик
                </Button>
              )}
            </footer>
          </fieldset>
        </>
      )}
      {editing && (
        <LessonEditor
          lesson={editing}
          onClose={() => setEditing(null)}
          onSave={(l) => {
            if (!draft) return;
            const next = { ...l, id: l.id || crypto.randomUUID() };
            update({
              lessons: l.id
                ? draft.lessons.map((a) => (a.id === l.id ? next : a))
                : [...draft.lessons, next],
            });
            setEditing(null);
          }}
        />
      )}
      <Dialog
        open={upload}
        onOpenChange={(open) => {
          if (!busy) {
            setUpload(open);
            if (!open) {
              setMatching(null);
              setError("");
            }
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>
              {matching ? "Сопоставить дисциплины" : "Загрузить расписание"}
            </DialogTitle>
            <DialogDescription>
              Сначала распознайте PDF, затем подтвердите дисциплины. Черновик
              создаётся после подтверждения.
            </DialogDescription>
          </DialogHeader>
          {matching && (
            <ScheduleSubjectMatching
              preview={matching.preview}
              busy={busy}
              error={error}
              onBack={() => {
                setMatching(null);
                setError("");
              }}
              onConfirm={async (choices) => {
                setBusy(true);
                setError("");
                const form = matching.form;
                form.set("stage", "confirm");
                form.set("subjectChoices", JSON.stringify(choices));
                try {
                  const r = await fetch("/api/admin/schedule", {
                    method: "POST",
                    body: form,
                  });
                  const body = await r.json();
                  if (!r.ok) throw new Error(body.message);
                  accept(body);
                  if (form.has("createOther")) void load();
                  setUpload(false);
                  setMatching(null);
                  setNotice(
                    form.has("createOther")
                      ? "Созданы два черновика. Сопоставления дисциплин и исходные названия сохранены."
                      : "Черновик создан. Сопоставления дисциплин и исходные названия сохранены.",
                  );
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Ошибка импорта");
                } finally {
                  setBusy(false);
                }
              }}
            />
          )}
          <form
            hidden={!!matching}
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              form.set("from", from);
              form.set("to", to);
              form.set("first", first);
              form.set("stage", "preview");
              setBusy(true);
              setError("");
              try {
                await uploadParts(form, 20);
                const r = await fetch("/api/admin/schedule", {
                  method: "POST",
                  body: form,
                });
                const body = await r.json();
                if (!r.ok) throw new Error(body.message);
                setMatching({ preview: body, form });
              } catch (e) {
                setError(e instanceof Error ? e.message : "Ошибка импорта");
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy} className="space-y-4">
              <PdfFileField />
              <SelectField
                label="Тип расписания"
                name="kind"
                value={uploadKind}
                onChange={(event) =>
                  setUploadKind(event.target.value as ScheduleKind)
                }
              >
                {Object.entries(SCHEDULE_KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
              {(uploadKind === "STUDENT" || uploadKind === "GLOBAL") && (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="createOther"
                    value="true"
                    className="h-4 w-4 accent-blue-600"
                  />
                  {uploadKind === "STUDENT"
                    ? "Создать глобальное расписание"
                    : "Создать расписание студента"}
                </label>
              )}
              <div className="grid grid-cols-3 gap-3">
                <Field label="Учебный год">
                  <input
                    name="year"
                    defaultValue="2026/2027"
                    pattern="[0-9]{4}/[0-9]{4}"
                    required
                    className={fieldClass}
                  />
                </Field>
                <Field label="Курс">
                  <input
                    name="course"
                    type="number"
                    min="1"
                    max="10"
                    defaultValue="1"
                    required
                    className={fieldClass}
                  />
                </Field>
                <SelectField label="Семестр" name="semester">
                  <option value="1">1</option>
                  <option value="2">2</option>
                </SelectField>
              </div>
              {[
                ["Начало периода", from, setFrom],
                ["Конец периода", to, setTo],
                ["Первая нечётная неделя (понедельник)", first, setFirst],
              ].map(([label, value, change]) => (
                <div key={label as string}>
                  <p className="mb-1 text-sm">{label as string}</p>
                  <DatePicker
                    label={label as string}
                    value={value as string}
                    today={universityToday()}
                    showValue
                    mondaysOnly={change === setFirst}
                    onSelect={change as (value: string) => void}
                  />
                  {change === setFirst && (
                    <p className="mt-1 text-xs text-gray-500">
                      Понедельник первой учебной недели года — от него считаются
                      чётные и нечётные недели. Начало периода задаёт только
                      срок действия этого расписания и не сбрасывает отсчёт
                      недель.
                    </p>
                  )}
                </div>
              ))}
              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}
              <Button type="submit">
                {busy ? "Распознаём PDF…" : "Загрузить и распознать"}
              </Button>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmation(null);
        }}
      >
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>Подтвердите действие</DialogTitle>
            <DialogDescription>
              {confirmation === "publish"
                ? draft?.kind === "STUDENT"
                  ? "Расписание станет доступно студентам."
                  : draft?.kind === "GLOBAL"
                    ? "Глобальное расписание станет доступно на странице всех групп."
                    : "Расписание аттестаций станет доступно студентам их группы."
                : confirmation === "unpublish"
                  ? "Расписание будет скрыто от студентов до повторной публикации."
                  : "Черновик и его занятия будут удалены из БД."}
            </DialogDescription>
          </DialogHeader>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button
            disabled={busy}
            onClick={() => confirmation && action(confirmation)}
          >
            Подтвердить
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
