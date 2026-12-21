// Email from the Zivora server (docs/DATA_PROTECTION.md section 5: wellbeing
// alerts). Railway's plan blocks SMTP, so mail goes through an email API over
// HTTPS. Configured with Railway variables:
//   EMAIL_PROVIDER   "zeptomail" (Zoho's sending service) or "resend"
//   EMAIL_API_KEY    the provider's sending key (secret)
//   EMAIL_FROM       for example "Zivora <alerts@zivoraacademy.com>"
//   EMAIL_API_URL    optional, for tests (a stand-in server)
// Without these, nothing is sent and the server says so once in its log.
// Emails never contain what a child typed: they say there is an alert and ask
// the adult to open Zivora, where the note is shown to those allowed to see it.

let warned = false;

export function mailerFromEnv(env = process.env, fetchImpl = globalThis.fetch) {
  const provider = String(env.EMAIL_PROVIDER || "").toLowerCase();
  const key = env.EMAIL_API_KEY || "";
  const from = env.EMAIL_FROM || "";
  if (!["zeptomail", "resend"].includes(provider) || !key || !from) {
    return { ready: false, async send() { if (!warned) { warned = true; console.warn("Email is not set up (EMAIL_PROVIDER, EMAIL_API_KEY, EMAIL_FROM); alerts are shown in Zivora only."); } return false; } };
  }
  const m = /^(.*?)\s*<([^>]+)>$/.exec(from);
  const fromName = m ? m[1].trim() : "Zivora";
  const fromAddress = m ? m[2].trim() : from.trim();
  return {
    ready: true,
    async send({ to, subject, text }) {
      const list = [...new Set((to || []).filter(Boolean))];
      if (!list.length) return false;
      let url, headers, body;
      if (provider === "resend") {
        url = env.EMAIL_API_URL || "https://api.resend.com/emails";
        headers = { Authorization: "Bearer " + key, "Content-Type": "application/json" };
        body = { from: `${fromName} <${fromAddress}>`, to: list, subject, text };
      } else {
        url = env.EMAIL_API_URL || "https://api.zeptomail.com/v1.1/email";
        headers = { Authorization: "Zoho-enczapikey " + key, "Content-Type": "application/json", Accept: "application/json" };
        body = { from: { address: fromAddress, name: fromName }, to: list.map(a => ({ email_address: { address: a } })), subject, textbody: text };
      }
      const r = await fetchImpl(url, { method: "POST", headers, body: JSON.stringify(body) });
      if (!r.ok) throw new Error("Email provider answered " + r.status);
      return true;
    }
  };
}

// The text of a wellbeing alert. No child's words, no marks.
export function wellbeingEmail({ learnerName, kind, subject, appUrl }) {
  const where = kind === "check-in" ? "a check-in" : "a tutor session";
  return {
    subject: `Zivora wellbeing alert: ${learnerName}`,
    text: [
      `Zivora's AI stopped ${where}${subject ? ` (${subject})` : ""} because ${learnerName} seemed upset or unsafe.`,
      "The AI told them to talk to a trusted grown-up now, and did not ask about what happened.",
      "",
      "Please talk with them today. You can read the AI's note at the top of your Zivora page" + (appUrl ? `: ${appUrl}` : "."),
      "",
      "You get this email because you are this learner's parent or teacher in Zivora."
    ].join("\n")
  };
}

// Sends the alert to the learner's teachers and guardians. Never throws: a
// failed email must not break the child's session, and the alert is still in
// Zivora. Returns how many addresses it was sent to.
export async function notifyWellbeing(adminClient, mailer, { studentId, kind, subject, appUrl }) {
  try {
    if (!adminClient || !mailer?.ready) return 0;
    const { data: s } = await adminClient.from("students").select("display_name,family_id").eq("id", studentId).maybeSingle();
    if (!s) return 0;
    const [{ data: teachers }, { data: guardians }] = await Promise.all([
      adminClient.from("teacher_assignments").select("teacher_profile_id").eq("student_id", studentId),
      adminClient.from("family_members").select("profile_id").eq("family_id", s.family_id).eq("member_role", "guardian")
    ]);
    const ids = [...new Set([...(teachers || []).map(t => t.teacher_profile_id), ...(guardians || []).map(g => g.profile_id)])];
    const emails = [];
    for (const id of ids) {
      const { data } = await adminClient.auth.admin.getUserById(id);
      const e = data?.user?.email;
      if (e && !e.endsWith(".invalid")) emails.push(e);
    }
    if (!emails.length) return 0;
    await mailer.send({ to: emails, ...wellbeingEmail({ learnerName: s.display_name, kind, subject, appUrl }) });
    return new Set(emails).size;
  } catch (e) {
    console.error("Wellbeing email failed:", e?.message || e);
    return 0;
  }
}
