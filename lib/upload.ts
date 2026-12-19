export const partSize = 2 * 1024 * 1024;

export async function uploadParts(form: FormData, limit: number) {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > limit * 1024 * 1024)
    throw new Error(`Выберите непустой файл до ${limit} МБ.`);
  const key = crypto.randomUUID();
  for (let offset = 0; offset < file.size; offset += partSize) {
    const r = await fetch(
      `/api/file-parts?key=${key}&part=${offset / partSize}`,
      {
        method: "POST",
        body: file.slice(offset, offset + partSize),
        headers: { "Content-Type": "application/octet-stream" },
      },
    );
    if (!r.ok)
      throw new Error(
        r.status === 507
          ? "Хранилище заполнено. Обратитесь к администратору."
          : r.status === 401
            ? "Войдите в аккаунт повторно."
            : "Не удалось загрузить файл. Повторите попытку.",
      );
  }
  form.delete("file");
  form.set("uploadKey", key);
  form.set("filename", file.name);
  form.set("size", String(file.size));
}
