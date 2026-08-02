"use client";

import { FormEvent, useState } from "react";
import { AppIcon } from "./AppIcon";

export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const request: RequestInit = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };
      let response = await fetch("/api/hostinger.php?action=contact", request);
      const localPreview = ["localhost", "127.0.0.1"].includes(window.location.hostname);
      if (localPreview && !(response.headers.get("content-type") ?? "").includes("application/json")) {
        response = await fetch("/api/contact", request);
      }
      const result = await response.json() as { ok: boolean; message?: string; reference?: string; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || "Message validation failed.");
      setStatus("success");
      setMessage(`${result.message} Reference: ${result.reference}.`);
      event.currentTarget.reset();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "The message could not be sent.");
    }
  }

  return (
    <form className="contact-form" onSubmit={submit}>
      <label hidden aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <div className="field-row"><label className="large-field"><span>Your name *</span><input name="name" required minLength={2} placeholder="Enter your full name" /></label><label className="large-field"><span>Your email *</span><input name="email" required type="email" placeholder="you@example.com" /></label></div>
      <label className="large-field"><span>Subject</span><select name="subject" defaultValue="support"><option value="support">Tool support</option><option value="bug">Bug report</option><option value="feedback">Product feedback</option><option value="partnership">Partnership</option></select></label>
      <label className="large-field"><span>Message *</span><textarea name="message" required minLength={10} maxLength={2000} placeholder="Tell us what happened, which tool you used, or what you would like to see…" /></label>
      {message ? <p className={status === "success" ? "form-status success" : "form-status error"}>{status === "success" ? <AppIcon name="check" /> : null}{message}</p> : null}
      <button className="primary-cta form-submit" type="submit" disabled={status === "sending"}>{status === "sending" ? <AppIcon name="restart" className="spin" /> : <AppIcon name="send" />}Send message</button>
    </form>
  );
}
