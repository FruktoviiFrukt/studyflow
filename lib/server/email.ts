import { render } from "@react-email/render";
import { headers } from "next/headers";
import nodemailer from "nodemailer";
import type { ReactElement } from "react";
import { Resend } from "resend";

import VerificationEmail from "@/emails/verification-email";
import PasswordResetEmail from "@/emails/password-reset-email";

async function deliver(to: string, subject: string, react: ReactElement) {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) {
    throw new Error("Expected a single recipient");
  }
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (user || pass) {
    if (!user || !pass) throw new Error("Incomplete Gmail configuration");
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    await transport.sendMail({
      from: { name: "StudyFlow", address: user },
      to: { name: "", address: to },
      subject,
      html: await render(react),
    });
    return;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("No email provider configured");
  const { error } = await new Resend(key).emails.send({
    from: "StudyFlow <onboarding@resend.dev>",
    to,
    subject,
    react,
  });
  if (error) throw new Error("Resend delivery failed");
}

async function baseUrl() {
  if (process.env.VERCEL_ENV === "production") {
    return "https://studyflow-rho-two.vercel.app";
  }
  const list = await headers();
  const host = list.get("host");
  const proto = list.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function sendVerificationEmail(to: string, token: string) {
  const verifyUrl = `${await baseUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  await deliver(
    to,
    "Подтвердите email в StudyFlow",
    VerificationEmail({ verifyUrl }),
  );
}

export async function sendPasswordResetEmail(to: string, token: string) {
  const resetUrl = `${await baseUrl()}/auth/reset-password?token=${encodeURIComponent(token)}`;
  await deliver(to, "Сброс пароля StudyFlow", PasswordResetEmail({ resetUrl }));
}
