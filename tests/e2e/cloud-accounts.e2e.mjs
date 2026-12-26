// End-to-end test against a local Supabase and the Zivora server.
import puppeteer from "puppeteer-core";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const URL_SB = "http://127.0.0.1:54321";
const ANON = process.env.ANON, SERVICE = process.env.SERVICE;
const APP = "http://localhost:3999";
const admin = createClient(URL_SB, SERVICE, { auth: { persistSession: false } });
const results = [];
const check = (name, ok, extra = "") => { results.push([ok, name]); console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A stand-in for the OpenAI Responses API (start the server with
// OPENAI_API_KEY=test OPENAI_BASE_URL=http://127.0.0.1:3998/v1). It marks
// "15" as right, "hint" as right with a hint, anything else as not yet;
// "probe-me" makes it ask "How did you work that out?", "upset" stops.
const http = await import("node:http");
const aiSeen = [];
// The same server stands in for the email API (EMAIL_PROVIDER=resend,
// EMAIL_API_URL=http://127.0.0.1:3998/emails).
const emailsSeen = [];
// And for OpenAI's speech endpoints (voice chat): any recording is heard as
// "15" in English or "پندرہ" in Urdu; speech comes back as a tiny fake MP3
// from the old speech endpoint, or as PCM over a stand-in Realtime WebSocket
// (/v1/realtime, the read-aloud voice since 26 Dec 2026).
const audioSeen = [];
// And for Azure's pronunciation check (AZURE_SPEECH_KEY=test-azure
// AZURE_SPEECH_ENDPOINT=http://127.0.0.1:3998): "three" needs practice.
const azureSeen = [];
const aiServer = http.createServer((req, res) => {
  let body = "";
  req.on("data", c => body += c.toString("latin1"));
  req.on("end", () => {
    if (req.url.startsWith("/speech/recognition/conversation/cognitiveservices/v1")) {
      const params = JSON.parse(Buffer.from(String(req.headers["pronunciation-assessment"] || ""), "base64").toString("utf8") || "{}");
      const raw = Buffer.from(body, "latin1");
      azureSeen.push({ url: req.url, key: req.headers["ocp-apim-subscription-key"], type: req.headers["content-type"], params, riff: body.slice(0, 4), rate: raw.length > 28 ? raw.readUInt32LE(24) : 0, bytes: raw.length });
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ RecognitionStatus: "Success", DisplayText: "I would like tree mangoes please.", NBest: [{ Display: "I would like tree mangoes please.",
        PronScore: 71.4, AccuracyScore: 68, FluencyScore: 80, CompletenessScore: 100,
        Words: ["I", "would", "like", "three", "mangoes", "please"].map(w => ({ Word: w, AccuracyScore: w === "three" ? 32 : 92, ErrorType: w === "three" ? "Mispronunciation" : "None",
          ...(w === "three" ? { Phonemes: [{ Phoneme: "th", AccuracyScore: 12 }, { Phoneme: "r", AccuracyScore: 80 }] } : {}) })) }] }));
    }
    if (req.url === "/v1/audio/transcriptions") {
      const field = n => (body.match(new RegExp('name="' + n + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1];
      const lang = field("language");
      audioSeen.push({ kind: "listen", model: field("model"), lang, bytes: body.length });
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ text: lang === "ur" ? "پندرہ" : "15" }));
    }
    if (req.url === "/v1/audio/speech") {
      const q = JSON.parse(Buffer.from(body, "latin1").toString("utf8") || "{}");
      audioSeen.push({ kind: "speak", model: q.model, input: q.input, instructions: q.instructions });
      res.writeHead(200, { "Content-Type": "audio/mpeg" });
      return res.end(Buffer.from([0xff, 0xf3, 0x44, 0xc4, 0, 0, 0, 0]));
    }
    body = Buffer.from(body, "latin1").toString("utf8");
    if (req.url === "/emails") {
      emailsSeen.push({ auth: req.headers.authorization, ...JSON.parse(body || "{}") });
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ id: "email_" + emailsSeen.length }));
    }
    const q = JSON.parse(body || "{}");
    const name = q.text?.format?.name;
    aiSeen.push({ name, instructions: q.instructions, input: q.input });
    let out;
    if (name === "zivora_first_question") out = { greeting: "Hi! Some questions are easy and some are tricky.", question: "What is 8 + 7?", objective: "Mathematics: Addition to 20", objective_id: "" };
    else if (name === "zivora_report") out = { current_level: "Secure at Level B", strengths: "Quick number facts", weaknesses: "Two-step problems", knowledge_gaps: "Place value to 100", independent_learning: "Mostly independent", recommended_start: "Level B", targets: "Number bonds to 20; tens and ones" };
    else if (name === "zivora_turn") {
      const t = JSON.parse(q.input[0].content);
      const a = t.child_answers[t.child_answers.length - 1];
      if (/upset/.test(a)) out = { action: "stop_wellbeing", mark: "none", note: "", reply_to_child: "Let's stop. Please talk to your parent.", next_question: "", wellbeing_note: "Said they felt upset." };
      else if (a === "probe-me" && !t.current_question.already_probed) out = { action: "probe", mark: "none", note: "", reply_to_child: "How did you work that out?", next_question: "", wellbeing_note: "" };
      else {
        const mark = a === "15" ? "correct" : a === "hint" ? "supported" : "not_yet";
        const lvl = t.next_level_if_marked[mark];
        out = { action: "mark", mark, note: "answered " + a, reply_to_child: "Thanks for trying!", next_question: lvl ? `A level ${lvl} question` : "", next_objective: "Mathematics: Addition to 20", next_objective_id: "reading.comprehension.1.1", wellbeing_note: "" };
      }
    } else if (name === "zivora_tutor_open") {
      const next = (q.instructions.match(/"continuation_point":"([^"]*)"/) || [])[1];
      out = { goal: next ? "Carry on: " + next : "Halves of small numbers", message: "Hi Anamta! Today we'll explore halves. What is half of 8?" };
    } else if (name === "zivora_tutor_turn") {
      const a = q.input[q.input.length - 1].content;
      const none = { recorded: false, objective: "", task: "", response: "", result: "none", support: "none", note: "" };
      if (/upset/.test(a)) out = { reply: "I'm sorry you feel that way. Let's stop and talk to your parent.", phase: "chat", evidence: none, end_session: true, wellbeing_flag: "Said they felt upset in the tutor." };
      else if (/break/.test(a)) out = { reply: "Good idea! Great effort today.", phase: "review", evidence: none, end_session: true, wellbeing_flag: "" };
      else if (/another way/.test(a)) out = { reply: "Think of 8 sweets shared by 2 friends.", phase: "explain", evidence: none, end_session: false, wellbeing_flag: "",
        resource_id: (q.instructions.match(/"curriculum":\{.*?"resources":\[\{"id":"([^"]+)"/) || [])[1] || "" };
      else out = { reply: a === "4" ? "Yes! How did you work it out? Now half of 10?" : "Nearly. Let's share them out together.", phase: "practise_together",
        evidence: { recorded: true, objective: "Halves", objective_id: "maths.fractions.1.1", task: "Half of 8", response: a, result: a === "4" ? "correct" : "incorrect", support: "independent", note: "shared equally" }, end_session: false, wellbeing_flag: "" };
    } else if (name === "zivora_spoken_open") {
      out = { goal: "Role-play at the fruit shop", message: "Hi Anamta! Today you are at the fruit shop. Let's practise asking politely.", say_it: "I would like three mangoes please" };
    } else if (name === "zivora_spoken_turn") {
      const a = q.input[q.input.length - 1].content;
      const none = { recorded: false, objective: "", task: "", response: "", result: "none", support: "none", note: "" };
      out = a.includes("[pronunciation check")
        ? { reply: "Great try! For three, put your tongue between your teeth. What fruit do you want next?", phase: "practise_together", evidence: none, resource_id: "", end_session: false, wellbeing_flag: "", say_it: "" }
        : { reply: "Lovely! You could also say: Thank you very much.", phase: "practise_together", resource_id: "", end_session: false, wellbeing_flag: "", say_it: "Thank you very much",
            evidence: { recorded: true, objective: "Speaks in full sentences", objective_id: "reading.speaking.1.1", task: "Thank the shopkeeper", response: a, result: "correct", support: "independent", note: "full sentence" } };
    } else if (name === "zivora_tutor_summary") {
      out = { worked_on: "Halves of small numbers", independent: "Half of 8", with_help: "Nothing yet", misconceptions: "None seen", engagement: "Focused",
        next_step: "Halves of 10 and 12", evidence_strength: "Two attempts; provisional", continuation_point: "Ask half of 12 fresh", for_child: "You found halves! Next time: bigger halves." };
    } else if (name === "zivora_pathway") {
      const inp = JSON.parse(q.input[0].content);
      const v2 = Boolean(inp.previous_approved_pathway);
      const unit = t => ({ title: t, weeks: 1, outcomes: [t + " on their own"], prerequisites: [], mastery_criteria: "Explains and applies " + t, teaching_methods: "Concrete objects", activities: ["Sharing sweets"], resources: [], assessment_evidence: "Tutor attempts", support_and_extension: "Smaller numbers / bigger numbers" });
      out = { overview: v2 ? "Revised: more halves practice" : "Halves first, then addition to 20", long_term_outcomes: ["Secure halves"], term_goals: ["Halves of numbers to 20"],
        units: [unit(v2 ? "Halves again" : "Halves of small numbers"), unit("Addition to 20")], weekly_rhythm: "Three 20-minute sessions", balance_check: "Includes a life-skills sharing task",
        rationale: "Halves only right with help so far", changes_from_previous: v2 ? "Added more halves practice" : "First version.", evidence_used: "1 check-in, 3 tutor sessions (seen: " + inp.evidence.skills.map(s => s.skill).join("+") + ")", unknowns: "No independent evidence for halves yet" };
    } else if (name === "zivora_lesson") {
      const inp = JSON.parse(q.input[0].content);
      out = { objective: "Find half of 10 and 12 on their own (" + inp.unit.title + ")", duration_minutes: 20, breaks: "Short movement break", starter_question: "What does half mean?", retrieval_practice: "Half of 8",
        links_to_prior_learning: "Sharing", teaching_steps: ["Share 10 sweets", "Write it as half of 10 is 5"], guided_practice: "Half of 12 together",
        independent_tasks: { support: "Half of 6 with objects", core: "Half of 14", extension: "Half of 30" }, exit_check: "Half of 16 alone", real_life_link: "Sharing snacks", resources: [], notes_for_adult: "" };
    } else if (name === "zivora_parent_answer") {
      out = { answer: "Anamta is practising halves, mostly on her own. Try sharing fruit into halves at home this week.", based_on: ["Mathematics skills", "attendance last 30 days"], ask_teacher: /change|level/i.test(JSON.stringify(q.input?.at?.(-1) || "")) };
    } else if (name === "zivora_teaching_assistant") {
      const inp = JSON.parse(typeof q.input === "string" ? q.input : q.input[0].content);
      const ev = inp.learner_evidence;
      out = { answer: typeof ev === "object" ? "From " + ev.learner.first_name + "'s records: " + ev.skills.length + " skills, " + ev.journal.length + " journal notes." : "General advice: use objects first.",
        suggestions: ["Ask for a re-check of halves"], evidence_used: typeof ev === "object" ? ["Skills list"] : [], caution: "" };
    } else if (name === "zivora_stage_suggestion") {
      const inp = JSON.parse(typeof q.input === "string" ? q.input : q.input[0].content);
      out = { suggestions: inp.evidence.subjects.map(s => ({ subject: s.subject, stage: 1, confidence: "medium", reason: "Works on Stage 1 goals in the check-ins; most are not yet secure.", check_next: "Number bonds to 10", sources: ["Approved check-ins"] })) };
    } else if (name === "zivora_progress_report") {
      const inp = JSON.parse(q.input[0].content);
      out = { summary: "A short week of halves practice (" + inp.facts.tutor.sessions + " tutor sessions)", facts_observed: ["Found half of 8 on her own"], strengths: ["Keeps trying"], difficulties: ["Half of 10"],
        interpretations: ["Halves are emerging"], next_steps: ["Halves of 10 and 12"], how_parents_can_help: ["Share snacks in halves"], examples_of_work: ["'4' for half of 8"],
        flags_for_attention: ["Said they felt upset in the tutor"], unknowns_and_missing_evidence: "No retention check yet", for_child: "You worked hard on halves!" };
    } else out = null;
    const text = out ? JSON.stringify(out) : "Let's think about it together.";
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ id: "resp_1", object: "response", created_at: 1, status: "completed", model: "fake", output: [{ type: "message", id: "m1", status: "completed", role: "assistant", content: [{ type: "output_text", text, annotations: [] }] }] }));
  });
});
aiServer.on("upgrade", async (req, sock) => {
  if (!req.url.startsWith("/v1/realtime")) return sock.destroy();
  const { createHash } = await import("node:crypto");
  const accept = createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const model = new URL(req.url, "http://x").searchParams.get("model");
  const send = obj => {
    const p = Buffer.from(JSON.stringify(obj));
    const h = p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]);
    sock.write(Buffer.concat([h, p]));
  };
  let buf = Buffer.alloc(0), session = null;
  sock.on("error", () => {});
  sock.on("data", d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (buf.length < off + 4 + len) return;
      const mask = buf.subarray(off, off + 4);
      const data = Buffer.from(buf.subarray(off + 4, off + 4 + len)).map((b, k) => b ^ mask[k % 4]);
      const opcode = buf[0] & 0x0f;
      buf = buf.subarray(off + 4 + len);
      if (opcode === 8) return sock.end();
      if (opcode !== 1) continue;
      const ev = JSON.parse(data.toString("utf8"));
      if (ev.type === "session.update") session = ev.session;
      if (ev.type === "conversation.item.create") {
        const input = ev.item.content[0].text;
        audioSeen.push({ kind: "speak", model, input, instructions: session?.instructions || "", voice: session?.audio?.output?.voice });
      }
      if (ev.type === "response.create") {
        send({ type: "response.output_audio.delta", delta: Buffer.alloc(960).toString("base64") });
        send({ type: "response.done", response: { status: "completed" } });
      }
    }
  });
});
aiServer.listen(3998);

async function mkUser(email) {
  const { data, error } = await admin.auth.admin.createUser({ email, password: "Test-pass-123", email_confirm: true });
  if (error) throw error;
  return data.user.id;
}
const pg = async sql => (await import("node:child_process")).execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-At", "-c", sql]).toString().trim();

const aId = await mkUser("parent.a@example.com");
await mkUser("parent.b@example.com");
await mkUser("stranger@example.com");
await pg("insert into public.zivora_invites(email,family_name) values ('parent.a@example.com','Family A'),('parent.b@example.com','Family B')");

// --- API checks
let r = await fetch(APP + "/api/tutor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: "hi" }) });
check("Tutor refuses requests without sign-in (401)", r.status === 401, String(r.status));
const userA = createClient(URL_SB, ANON, { auth: { persistSession: false } });
const { data: sa } = await userA.auth.signInWithPassword({ email: "parent.a@example.com", password: "Test-pass-123" });
r = await fetch(APP + "/api/tutor", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + sa.session.access_token }, body: JSON.stringify({ message: "hi" }) });
check("Tutor refuses a signed-in user with no family yet (403)", r.status === 403, String(r.status));

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"], headless: "new" });
const errors = [];
async function newDevice() {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => d.accept());
  await page.setViewport({ width: 1300, height: 900 });
  return page;
}
async function signIn(page, email) {
  await page.waitForSelector("#zivoraEmail", { timeout: 15000 });
  await page.type("#zivoraEmail", email);
  await page.type("#zivoraPassword", "Test-pass-123");
  await page.click("#zivoraSignIn");
}
const local = page => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith("zivora-")).map(k => [k, localStorage.getItem(k)])));

// --- Device 1: Parent A, with records saved before cloud accounts existed
const d1 = await newDevice();
await d1.goto(APP);
await d1.evaluate(() => {
  localStorage.setItem("zivora-assessments", JSON.stringify([{ id: 1, student: "Hoorab", subject: "Mathematics", date: "2026-12-01", score: "7", type: "Diagnostic", notes: "pre-cloud record" }]));
  localStorage.setItem("zivora-growth-points-v21", JSON.stringify({ Mayeda: 12 }));
  localStorage["zivora-task-0"] = "1";
});
await d1.reload();
await d1.screenshot({ path: "/tmp/e2e/1-signin.png" });
await signIn(d1, "parent.a@example.com");
await d1.waitForSelector("#zivoraCreateFamily", { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/2-onboarding.png" });
const names = await d1.$$eval("#zivoraCloudOverlay input[type=text]", xs => xs.map(x => x.value));
check("Family setup starts empty, with no learner names from the page", names.join(",") === "", names.join(","));
check("Nothing about any learner shows before sign-in", (await d1.evaluate(() => learners.length)) === 0 && !/Mayeda|Hoorab|Anamta/.test(await (await fetch(APP + "/")).text()));
await d1.evaluate(kids => {
  const add = [...document.querySelectorAll("#zivoraCloudOverlay button")].find(b => b.textContent === "Add learner");
  add.click(); add.click();
  document.querySelectorAll("#zivoraCloudOverlay input[type=text]").forEach((x, i) => x.value = kids[i]);
}, ["Mayeda", "Hoorab", "Anamta"]);
const noticeText = await d1.$eval("#zivoraPrivacyNotice", n => n.innerText);
check("Family setup shows the privacy notice (AI, who sees records, retention, rights, contact)", /OpenAI/.test(noticeText) && /12 months after you leave/.test(noticeText) && /copy of everything/.test(noticeText) && /Questions or requests/.test(noticeText));
await d1.click("#zivoraCreateFamily");
await sleep(1500);
check("A family cannot be created without agreeing to the notice", (await pg("select count(*) from public.family_groups")) === "0" && Boolean(await d1.$("#zivoraCreateFamily")));
await d1.click("#zivoraOnboardConsent");
await d1.click("#zivoraCreateFamily");
await d1.waitForSelector("#zivoraUploadYes", { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/3-upload.png" });
await d1.click("#zivoraUploadYes");
await d1.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
await d1.screenshot({ path: "/tmp/e2e/4-signed-in.png" });
check("The parent's agreement is recorded with the notice version", (await pg("select count(*) from public.consents c join public.family_groups f on f.id=c.family_id where f.name='Family A' and c.wording_version='2026-12-26-pronunciation'")) === "1");
check("Learners created in the database", (await pg("select string_agg(display_name, ',' order by display_name) from public.students")) === "Anamta,Hoorab,Mayeda");
check("Pre-cloud assessment uploaded into the assessments table, linked to Hoorab", (await pg("select s.display_name from public.assessment_records r join public.students s on s.id=r.student_id where r.teacher_notes='pre-cloud record' and r.client_ref='1' and r.score=7")) === "Hoorab");
check("Other pre-cloud records uploaded to the family records", (await pg("select count(*) from public.family_app_state where key='zivora-growth-points-v21'")) === "1");
check("Assessments are no longer kept in the shared family records", (await pg("select count(*) from public.family_app_state where key='zivora-assessments'")) === "0");

// New record on device 1 (property assignment, the way V22 saves ticks)
await d1.evaluate(() => { localStorage["zivora-task-1"] = "1"; const a = JSON.parse(localStorage.getItem("zivora-assessments")); a.unshift({ id: 2, student: "Anamta", subject: "English", notes: "added after sign-in" }); localStorage.setItem("zivora-assessments", JSON.stringify(a)); });
await sleep(4500);
check("New records reach the cloud within seconds", (await pg("select count(*) from public.assessment_records where teacher_notes='added after sign-in'")) === "1");

// Mastery and a learner reflection, saved through the dashboard's own forms
await d1.evaluate(() => {
  document.getElementById("masterStudent").value = learners.findIndex(l => l.name === "Mayeda");
  document.getElementById("masterSkill").value = "Long division";
  document.getElementById("masterEvidence").value = "Explained each step";
  saveMastery();
  document.getElementById("spaceStudent").value = learners.findIndex(l => l.name === "Anamta");
  document.getElementById("spaceLearned").value = "Plants need light";
  saveStudentReflection();
});
await sleep(4500);
check("Mastery observation saved as its own row for Mayeda", (await pg("select s.display_name from public.mastery_records m join public.students s on s.id=m.student_id where m.skill='Long division' and m.evidence='Explained each step'")) === "Mayeda");
check("Learner reflection saved as its own row for Anamta", (await pg("select s.display_name from public.learner_reflections r join public.students s on s.id=r.student_id where r.learned='Plants need light'")) === "Anamta");
check("Saved rows record which parent saved them", (await pg("select count(*) from public.mastery_records where recorded_by='" + aId + "'")) === "1");

// Deleting an assessment in the dashboard deletes the row
await d1.evaluate(() => deleteRecord(1));
await sleep(4500);
check("Deleting an assessment in the dashboard removes it from the table", (await pg("select count(*) from public.assessment_records where teacher_notes='pre-cloud record'")) === "0");

// A record for a learner the account does not have stays in the family records
await d1.evaluate(() => { const a = JSON.parse(localStorage.getItem("zivora-assessments")); a.unshift({ id: 3, student: "Ghost", subject: "Art", notes: "unknown learner" }); localStorage.setItem("zivora-assessments", JSON.stringify(a)); });
await sleep(4500);
check("A record for an unknown learner is kept, not lost", (await pg("select count(*) from public.family_app_state where key='zivora-assessments' and value like '%unknown learner%'")) === "1");

// Records saved by V24 (before the tables) are moved in on the next sign-in
const famA0 = await pg("select family_id from public.family_members where profile_id='" + aId + "'");
await pg("insert into public.family_app_state(family_id,key,value) values ('" + famA0 + "','zivora-reflections','[{\"id\":55,\"student\":\"Hoorab\",\"date\":\"2026-12-10\",\"learned\":\"from V24\",\"challenge\":\"\",\"feeling\":\"ok\"}]') on conflict (family_id,key) do update set value=excluded.value");

// The family's own card record (as the owner's was added to the live database), and birth dates
const cardText = { Mayeda: ["2014-02-03", "Paused maths", "Resume maths"], Hoorab: ["2017-04-05", "Maths in progress", "Continue maths"], Anamta: ["2019-06-02", "Baseline pending", "Begin baseline"] };
const cardRecord = {};
for (const [n, [dob, status, focus]] of Object.entries(cardText)) {
  cardRecord[await pg("select id from public.students where display_name='" + n + "'")] = { status, focus, task: ["Mathematics", focus + " task"] };
  await pg("update public.students set date_of_birth='" + dob + "' where display_name='" + n + "'");
}
await pg("insert into public.family_app_state(family_id,key,value) values ('" + famA0 + "','zivora-learner-cards','" + JSON.stringify(cardRecord) + "')");

// --- Device 2: Parent A on another Chromebook
const d2 = await newDevice();
await d2.goto(APP);
await signIn(d2, "parent.a@example.com");
await d2.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
const l2 = await local(d2);
check("Second device shows the family's records", (l2["zivora-assessments"] || "").includes("added after sign-in") && (l2["zivora-assessments"] || "").includes("unknown learner") && (l2["zivora-mastery"] || "").includes("Long division") && l2["zivora-task-1"] === "1");
const shown = await d2.evaluate(() => document.getElementById("assessmentCount")?.textContent);
check("Dashboard on second device counts the records", shown === "2", "assessmentCount=" + shown);
check("V24 reflections moved into the reflections table on sign-in", (await pg("select count(*) from public.learner_reflections where learned='from V24'")) === "1" && (await pg("select count(*) from public.family_app_state where key='zivora-reflections'")) === "0" && (l2["zivora-reflections"] || "").includes("from V24"));
const cards2 = await d2.$$eval("#studentCards .card", xs => xs.map(x => x.innerText));
check("Family A's cards come from its own data, oldest first, with status and next step", cards2.length === 3 && ["Mayeda", "Hoorab", "Anamta"].every((n, i) => cards2[i].includes(n) && /Age \d+/.test(cards2[i]) && cards2[i].includes(cardText[n][1]) && cards2[i].includes("Next: " + cardText[n][2])), cards2.map(c => c.split("\n").slice(0, 3).join("/")).join(" | "));
const plan2 = await d2.evaluate(() => [document.getElementById("studentCount").textContent, document.getElementById("tasks").innerText, document.getElementById("doneCount").textContent]);
check("Family A's plan has its own learners' tasks and keeps earlier ticks", plan2[0] === "3" && plan2[1].includes("Resume maths task") && plan2[2] === "2 / 6", plan2[2]);
const tabErrors = await d2.evaluate(() => {
  const out = [];
  window.alert = () => {};
  for (const v of ["students", "studentspace", "practice", "pathway", "tutor", "personality", "discovery", "engine", "parentportal", "learnerportal", "pilot", "assessments", "reports"]) {
    try { show(v); } catch (e) { out.push(v + ": " + e.message); }
  }
  for (const subject of ["Mathematics", "English", "Science", "Logical reasoning"]) for (const s of learners) {
    document.getElementById("selfStudent").value = s.name; document.getElementById("selfSubject").value = subject;
    startSelfAssessment();
    if (!document.getElementById("selfAssessmentWork").innerText.includes(s.name)) out.push("self check " + s.name + " " + subject);
    localStorage.removeItem(selfKey(s.name, subject));
  }
  show("overview");
  return out;
});
check("Every view and self-check works with learners from the database", tabErrors.length === 0, tabErrors.join(" | "));
await d2.screenshot({ path: "/tmp/e2e/cards-family-a.png" });
const a2 = JSON.parse(l2["zivora-assessments"]).find(x => x.id === 2);
check("Records come back exactly as the dashboard saved them", JSON.stringify(a2) === JSON.stringify({ id: 2, student: "Anamta", subject: "English", notes: "added after sign-in" }), JSON.stringify(a2));

// --- Device 3: Parent B must see nothing of Family A
const d3 = await newDevice();
await d3.goto(APP);
await signIn(d3, "parent.b@example.com");
await d3.waitForSelector("#zivoraCreateFamily", { timeout: 15000 });
await d3.evaluate(() => { const i = document.querySelectorAll("#zivoraCloudOverlay input[type=text]"); i.forEach((x, n) => x.value = n === 0 ? "Bilal O'Test <b>" : ""); });
await d3.click("#zivoraOnboardConsent");
await d3.click("#zivoraCreateFamily");
await d3.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
const l3 = await local(d3);
check("Another family sees none of Family A's records", !JSON.stringify(l3).includes("added after sign-in"));
const page3 = await d3.evaluate(() => { for (const v of ["studentspace", "parentportal", "learnerportal", "growthcenter", "discovery", "assessments", "overview"]) show(v);
  return { html: document.body.innerHTML, card: document.getElementById("studentCards").innerText, cards: document.querySelectorAll("#studentCards .card").length, count: document.getElementById("studentCount").textContent, plan: document.getElementById("doneCount").textContent }; });
check("A new family sees only its own learner, and none of Family A's anywhere in the page", !/Mayeda|Hoorab|Anamta/.test(page3.html) && !/Mayeda|Hoorab|Anamta/.test(JSON.stringify(l3)) && page3.cards === 1 && page3.count === "1" && page3.plan === "0 / 4", page3.card.replace(/\n/g, "/"));
check("A new learner's card shows the name as typed, no made-up age and the starting text", page3.card.includes("Bilal O'Test <b>") && page3.card.includes("Age not set") && page3.card.includes("Getting started"));
await d3.screenshot({ path: "/tmp/e2e/cards-new-family.png" });
const userB = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await userB.auth.signInWithPassword({ email: "parent.b@example.com", password: "Test-pass-123" });
const { data: bRows } = await userB.from("family_app_state").select("value");
const { data: bCards } = await userB.from("family_app_state").select("key").eq("key", "zivora-learner-cards");
check("Family B cannot read Family A's card record", bCards.length === 0);
const { data: bKids } = await userB.from("students").select("display_name");
const { data: bA } = await userB.from("assessment_records").select("id");
const { data: bM } = await userB.from("mastery_records").select("id");
const { data: bR } = await userB.from("learner_reflections").select("id");
check("Family B reads none of Family A's assessments, mastery or reflections", bA.length + bM.length + bR.length === 0);
check("Family B can read only its own data through the database", !JSON.stringify(bRows).includes("pre-cloud") && bKids.map(k => k.display_name).join() === "Bilal O'Test <b>", JSON.stringify(bKids));
const famA = await pg("select family_id from public.family_members where profile_id='" + aId + "'");
const { error: wErr } = await userB.from("family_app_state").insert({ family_id: famA, key: "zivora-assessments", value: "[]" });
check("Family B cannot write into Family A", Boolean(wErr));
const mayeda = await pg("select id from public.students where display_name='Mayeda'");
const { error: mErr } = await userB.from("mastery_records").insert({ student_id: mayeda, subject: "x", skill: "planted" });
check("Family B cannot add a record for a Family A child", Boolean(mErr) && (await pg("select count(*) from public.mastery_records where skill='planted'")) === "0");

// --- Stranger: not invited
const d4 = await newDevice();
await d4.goto(APP);
await signIn(d4, "stranger@example.com");
await d4.waitForSelector("#zivoraCreateFamily", { timeout: 15000 });
await d4.type("#zivoraCloudOverlay input[type=text]", "Someone");
await d4.click("#zivoraOnboardConsent");
await d4.click("#zivoraCreateFamily");
await d4.waitForFunction(() => document.body.innerText.includes("has not been invited"), { timeout: 15000 });
check("Uninvited account cannot create a family", (await pg("select count(*) from public.family_groups")) === "2");

// --- Tutor with a family account
const { data: sa2 } = await userA.auth.signInWithPassword({ email: "parent.a@example.com", password: "Test-pass-123" });
r = await fetch(APP + "/api/tutor", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + sa2.session.access_token }, body: JSON.stringify({ message: "hi" }) });
check("Tutor answers a family account (stand-in AI)", r.status === 200, String(r.status));

// --- Learner logins: Parent A makes a login for Anamta in the dashboard
const tokenA = sa2.session.access_token;
await d1.click("#zivoraLearnerLogins");
await d1.waitForSelector('[data-learner="Anamta"] button', { timeout: 15000 });
await d1.evaluate(() => [...document.querySelectorAll('[data-learner="Anamta"] button')].find(b => b.textContent === "Create login").click());
await d1.evaluate(() => {
  const f = document.querySelector('[data-learner="Anamta"] form');
  const [u, p] = f.querySelectorAll("input");
  u.value = "anamta-a"; p.value = "Kid-pass-7";
  f.querySelector("button[type=submit]").click();
});
await d1.waitForFunction(() => document.body.innerText.includes("can now sign in"), { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/5-learner-logins.png" });
const anamta = await pg("select id from public.students where display_name='Anamta'");
const kidId = await pg("select profile_id from public.students where display_name='Anamta'");
check("Parent creates a login for Anamta from the dashboard", (await pg("select username from public.learner_logins l join public.students s on s.id=l.student_id where s.display_name='Anamta'")) === "anamta-a"
  && (await pg("select member_role from public.family_members where profile_id='" + kidId + "'")) === "student"
  && (await pg("select role from public.profiles where id='" + kidId + "'")) === "student");
await d1.click("#zivoraLoginsClose");
r = await fetch(APP + "/api/learner-logins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA }, body: JSON.stringify({ student_id: await pg("select id from public.students where display_name='Hoorab'"), username: "anamta-a", password: "Kid-pass-7" }) });
check("A username already in use is refused (409)", r.status === 409, String(r.status));

// --- Anamta signs in on her own device
const d5 = await newDevice();
await d5.goto(APP + "/learner.html");
await d5.waitForSelector("#learnerUsername", { visible: true, timeout: 15000 });
await d5.screenshot({ path: "/tmp/e2e/6-learner-signin.png" });
await d5.type("#learnerUsername", "Anamta-A");
await d5.type("#learnerPassword", "Kid-pass-7");
await d5.click("#learnerSignIn");
await d5.waitForFunction(() => document.getElementById("hello")?.textContent === "Hello, Anamta!", { timeout: 15000 });
await d5.waitForFunction(() => !document.getElementById("reflectionList").textContent.includes("load"), { timeout: 15000 }).catch(() => {});
await sleep(1000);
// Learner portal part one: the space opens on My home with a menu and Today.
await d5.waitForFunction(() => document.body.dataset.band && document.querySelectorAll("#homeSubjects button").length > 0, { timeout: 15000 });
const homeText = await d5.evaluate(() => document.querySelector('[data-section="home"]').innerText);
check("The learner space opens on My home: menu, Today and her subjects, nothing else showing", await d5.evaluate(() =>
  !document.querySelector('[data-section="home"]').hidden && ["learn", "checkins", "journal", "avatar", "island"].every(n => document.querySelector(`[data-section="${n}"]`).hidden)
  && document.querySelectorAll("#menu [data-go]").length === 7 && document.querySelector('#menu [data-go="home"]').getAttribute("aria-current") === "page")
  && homeText.includes("Today") && homeText.includes("Mathematics"));
check("A 7-year-old gets the young look; the page never shows her age or birth date", (await d5.evaluate(() => document.body.dataset.band)) === "young" && !/2019|age 7|7 years/.test(homeText));
check("My home shows no skills, levels or marks (the old skills card is gone)", !(await d5.$("#masteryList")) && !/level|score|mastered|secure|correct/i.test(homeText));
await d5.click('#menu [data-go="journal"]');
await sleep(300);
const kidText = await d5.evaluate(() => document.getElementById("spaceView").innerText);
check("The first time, the learner sees a one-line note that the helper reads what she types", kidText.includes("Zivora's helper reads what you type"));
await d5.click("#childNoticeOk");
check("Learner sees her own reflection, and no assessment records", kidText.includes("Plants need light") && !kidText.includes("added after sign-in") && !(await d5.$("#assessmentList")));
check("Learner sees nothing of her siblings' records", !kidText.includes("Long division") && !kidText.includes("from V24") && !kidText.includes("Mayeda") && !kidText.includes("Hoorab"));
await d5.type("#refLearned", "Fractions are parts of a whole");
await d5.type("#refChallenge", "Adding them");
await d5.type("#refProud", "I kept trying");
await d5.type("#refExplore", "Dividing pizzas");
await d5.evaluate(() => [...document.querySelectorAll("#feelings button")].find(b => b.textContent.includes("Getting there")).click());
await d5.click("#saveReflection");
await d5.waitForFunction(() => document.getElementById("reflectionList").innerText.includes("Fractions are parts"), { timeout: 15000 });
await d5.screenshot({ path: "/tmp/e2e/7-learner-space.png", fullPage: true });
check("Learner's reflection is saved as hers, written by her", (await pg("select s.display_name || '|' || (r.recorded_by='" + kidId + "') || '|' || r.feeling from public.learner_reflections r join public.students s on s.id=r.student_id where r.learned='Fractions are parts of a whole' and r.client_ref is not null")) === "Anamta|true|🙂 Getting there");
check("Learning journal: what she is proud of and wants to explore next are saved with the reflection and shown in her list", (await pg("select (extra->>'proud') || '|' || (extra->>'explore') from public.learner_reflections where learned='Fractions are parts of a whole'")) === "I kept trying|Dividing pizzas"
  && (await d5.evaluate(() => document.getElementById("reflectionList").innerText)).includes("Proud of: I kept trying") && (await d5.evaluate(() => document.getElementById("reflectionList").innerText)).includes("explore: Dividing pizzas"));

const kid = createClient(URL_SB, ANON, { auth: { persistSession: false } });
const { data: ks } = await kid.auth.signInWithPassword({ email: "anamta-a@learners.zivora.invalid", password: "Kid-pass-7" });
const kidToken = ks.session.access_token;
{
  // Learner portal part one: /api/learner/today is child-safe.
  const today = (token) => fetch(APP + "/api/learner/today", { headers: { Authorization: "Bearer " + token } });
  const anamtaId = await pg("select id from public.students where display_name='Anamta'");
  await pg("insert into public.pathway_versions(student_id, subject, version, status, content) values ('" + anamtaId + "', 'Science', 1, 'approved', '{\"units\":[{\"title\":\"Plants and light\",\"weeks\":2,\"outcomes\":[\"Adult-only outcome wording\"],\"mastery_criteria\":\"Secure at stage 1\"}]}')");
  await pg("insert into public.checkin_requests(student_id, subject, kind, note, status) values ('" + anamtaId + "', 'English', 're-check', 'Teacher-only note for parents', 'open')");
  let rt = await today(tokenA);
  check("Only a learner can open the learner home (a parent gets 403)", rt.status === 403, String(rt.status));
  rt = await today(kidToken);
  const tj = await rt.json();
  const tjs = JSON.stringify(tj);
  check("Today lists her teacher's check-in request and the approved unit title", rt.status === 200 && tj.items.some(i => i.kind === "checkin" && i.subject === "English" && i.recheck)
    && tj.items.some(i => i.kind === "next" && i.subject === "Science" && i.unit === "Plants and light"), tjs);
  check("Today carries no adults' notes, outcomes, mastery wording, birth date or age", !/Teacher-only note|Adult-only|Secure at stage|date_of_birth|2019|"age"/.test(tjs) && tj.band === "young", tjs);
  await d5.click('#menu [data-go="home"]');
  await d5.waitForFunction(() => document.getElementById("todayList").innerText.includes("Plants and light"), { timeout: 15000 });
  const todayText = await d5.evaluate(() => document.getElementById("todayList").innerText);
  check("My home shows Today in short words for a young child", todayText.includes("Science: Plants and light") && todayText.includes("English check-in") && !todayText.includes("Teacher-only"));
  await d5.click('#todayList button[data-today="checkins"]');
  check("Tapping the check-in line opens Check-ins", await d5.evaluate(() => !document.querySelector('[data-section="checkins"]').hidden && document.querySelector('[data-section="home"]').hidden && location.hash === "#checkins"));
  await pg("delete from public.checkin_requests where student_id='" + anamtaId + "'");
  await pg("delete from public.pathway_versions where student_id='" + anamtaId + "' and subject='Science'");
}
const { data: kApp } = await kid.from("family_app_state").select("key");
const { data: kKids } = await kid.from("students").select("display_name");
const { data: kA } = await kid.from("assessment_records").select("student_id");
const { data: kM } = await kid.from("mastery_records").select("id");
check("Through the database the learner reads only her own rows, and no assessments, not even her own", kApp.length === 0 && kKids.map(k => k.display_name).join() === "Anamta" && kM.length === 0 && kA.length === 0);
r = await fetch(APP + "/api/learner-logins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + kidToken }, body: JSON.stringify({ student_id: mayeda, username: "sneaky", password: "Kid-pass-7" }) });
const r2 = await fetch(APP + "/api/learner-logins", { headers: { Authorization: "Bearer " + kidToken } });
check("A learner cannot make or list logins (403)", r.status === 403 && r2.status === 403, r.status + "," + r2.status);
const { data: { session: sB } } = await userB.auth.getSession();
const hoorab = await pg("select id from public.students where display_name='Hoorab'");
r = await fetch(APP + "/api/learner-logins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + sB.access_token }, body: JSON.stringify({ student_id: hoorab, username: "hoorab-b", password: "Kid-pass-7" }) });
check("Another family's parent cannot make a login for Family A's child (403)", r.status === 403 && (await pg("select count(*) from public.learner_logins")) === "1", String(r.status));

// --- AI check-ins
const api = (path, token, body) => fetch(APP + "/api/assessments" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : undefined });
r = await api("/learners/" + anamta + "/birth-date", sB.access_token, { date_of_birth: "2019-06-01" });
check("Another family's parent cannot set Anamta's birth date (403)", r.status === 403, String(r.status));
r = await api("/learners/" + anamta + "/birth-date", tokenA, { date_of_birth: "2019-06-01" });
check("A parent cannot change their child's birth date (403; teacher or admin only)", r.status === 403 && (await pg("select coalesce(date_of_birth::text,'') from public.students where id='" + anamta + "'")) === "2019-06-02", String(r.status));
const direct = await userA.from("students").update({ display_name: "Renamed" }).eq("id", anamta).select();
check("A parent cannot change child details directly in the database either", !(direct.data || []).length && (await pg("select display_name from public.students where id='" + anamta + "'")) === "Anamta");
await pg("update public.students set date_of_birth='2019-06-01' where id='" + anamta + "'");   // as an admin would
r = await api("/start", tokenA, { subject: "maths" });
check("A parent cannot take a check-in as a learner (403)", r.status === 403, String(r.status));

await d5.reload();
await d5.waitForSelector('#menu [data-go="checkins"]', { visible: true, timeout: 15000 });
await d5.click('#menu [data-go="checkins"]');
await d5.waitForSelector('#checkInSubjects button[data-subject="maths"]:not([disabled])', { timeout: 15000 });
await d5.click('#checkInSubjects button[data-subject="maths"]');
await d5.waitForFunction(() => document.querySelectorAll("#checkInMessages .bubble").length >= 2, { timeout: 15000 });
async function answer(text) {
  const n = await d5.evaluate(() => document.querySelectorAll("#checkInMessages .bubble").length);
  await d5.type("#checkInAnswer", text);
  await d5.click("#checkInSend");
  await d5.waitForFunction(k => document.querySelectorAll("#checkInMessages .bubble").length > k + 1 || !document.getElementById("checkInDone").hidden, { timeout: 15000 }, n);
  await sleep(150);
}
for (const a of ["15", "15", "15", "probe-me", "hint", "nope", "nope"]) await answer(a);
await d5.waitForFunction(() => !document.getElementById("checkInDone").hidden, { timeout: 15000 });
await d5.screenshot({ path: "/tmp/e2e/8-learner-check-in.png", fullPage: true });
const chatText = await d5.evaluate(() => document.getElementById("checkInCard").innerText);
check("Child takes a maths check-in that adapts (Level B, then C) and ends by itself", chatText.includes("A level C question") && chatText.includes("How did you work that out?") && chatText.includes("All done"));
check("Child sees no marks, levels or scores in the check-in", !/✓|✗|correct|not_yet|supported|score|%|Level [A-H]\b/.test(chatText.replace("A level C question", "")));
const ai1 = JSON.parse(await pg("select json_build_object('status',status,'level',start_level,'marks',(select json_agg(i->>'mark') from jsonb_array_elements(items) i),'calls',ai_calls,'report',result->'report'->>'strengths','secure',result->'summary'->>'secureLevel')::text from public.ai_assessments where student_id='" + anamta + "' and subject='Mathematics'"));
check("The check-in is saved with every mark, waiting for the parent", ai1.status === "awaiting_review" && ai1.level === "B" && ai1.marks.join() === "correct,correct,correct,supported,not_yet,not_yet" && ai1.secure === "B" && ai1.report === "Quick number facts", JSON.stringify(ai1));
check("Nothing is counted as an assessment before the parent approves", (await pg("select count(*) from public.assessment_records where ai_assessment_id is not null")) === "0");
check("The AI is told the child's age and never to reveal marks", aiSeen.some(x => x.name === "zivora_turn" && /Child's age: 7/.test(x.instructions) && /Never mention marks, scores, levels or results/.test(x.instructions)));

const kidTok = (await kid.auth.signInWithPassword({ email: "anamta-a@learners.zivora.invalid", password: "Kid-pass-7" })).data.session.access_token;
const mine = await (await api("/mine", kidTok)).json();
check("Child's check-in list says what she can do today, with no results", mine.subjects.find(x => x.key === "maths").available === false && !JSON.stringify(mine).match(/mark|level|score|report/i), JSON.stringify(mine));
r = await api("/start", kidTok, { subject: "maths" });
check("One maths check-in per day (429 the second time)", r.status === 429, String(r.status));
const checkInId = await pg("select id from public.ai_assessments where student_id='" + anamta + "' and subject='Mathematics'");
r = await api("/" + checkInId + "/answer", kidTok, { answer: "15" });
check("A finished check-in takes no more answers (409)", r.status === 409, String(r.status));
const { data: kAi } = await kid.from("ai_assessments").select("id");
const { error: kAiW } = await kid.from("ai_assessments").update({ status: "approved" }).eq("id", checkInId);
check("Through the database the child can neither read nor change her check-ins", kAi.length === 0 && (await pg("select status from public.ai_assessments where id='" + checkInId + "'")) === "awaiting_review", String(kAiW?.message));
r = await api("/" + checkInId + "/review", kidTok, { action: "approve" });
const rB = await api("/" + checkInId + "/review", sB.access_token, { action: "approve" });
check("Neither the child nor another family can approve it (403)", r.status === 403 && rB.status === 403, r.status + "," + rB.status);

check("Check-ins cover the seven blueprint areas, Urdu and Pakistan Studies (Islamic studies only when chosen)", mine.subjects.map(s => s.name).join() === "Mathematics,English,Logical reasoning,Science,Coding & technology,Creativity,Life skills,Urdu,Pakistan Studies");
r = await api("/start", kidTok, { subject: "science" });
const sciCi = await r.json();
check("A child can start a Science check-in, guided by the Science brief", r.status === 201 && /Subject: Science \(Observing, explaining and testing ideas\)/.test(aiSeen.filter(x => x.name === "zivora_first_question").at(-1).instructions), String(r.status));
// Wellbeing stop
r = await api("/start", kidTok, { subject: "reading" });
const rd = await r.json();
r = await api("/" + rd.id + "/answer", kidTok, { answer: "I feel upset" });
const rdEnd = await r.json();
check("If the child seems upset the check-in stops and the parent is told", rdEnd.done === true && (await pg("select status || '|' || wellbeing_flag from public.ai_assessments where id='" + rd.id + "'")) === "awaiting_review|Said they felt upset.");
for (let i = 0; i < 50 && !emailsSeen.length; i++) await sleep(100);
const em1 = emailsSeen[0];
check("The parent is also emailed about the wellbeing stop, without the child's words", emailsSeen.length === 1 && em1.to.includes("parent.a@example.com") && /wellbeing alert: Anamta/.test(em1.subject)
  && /stopped a check-in/.test(em1.text) && !/upset\./i.test(em1.text) && !em1.text.includes("I feel upset") && em1.auth === "Bearer test-email-key", JSON.stringify(em1?.to));
await d1.evaluate(() => { show("overview"); return window.ZivoraWellbeing.load(); });
await d1.waitForSelector("#overview #wellbeingAlerts", { timeout: 15000 });
check("A wellbeing alert appears at the top of the parent's dashboard", (await d1.$eval("#wellbeingAlerts", n => n.innerText)).includes("Anamta · Check-in") && (await d1.$eval("#wellbeingAlerts", n => n.innerText)).includes("Said they felt upset."));

// Parent sees results on the dashboard but cannot approve them
await d1.evaluate(() => show("assessments"));
await d1.waitForSelector('[data-checkin="' + checkInId + '"]', { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/9-parent-view.png", fullPage: true });
const parentText = await d1.evaluate(() => document.getElementById("aiCheckIns").innerText);
check("Parent sees the result, report, each question and the wellbeing note", parentText.includes("Level B (about age 6-7)") && parentText.includes("Quick number facts") && parentText.includes("answered hint") && parentText.includes("Said they felt upset"));
check("Parent sees it waiting for the teacher, with no approve button or mark choices", parentText.includes("Waiting for the teacher's review") && !(await d1.$('[data-checkin="' + checkInId + '"] select')) && !parentText.includes("Approve result"));
check("The old manual assessment form is gone from view", await d1.evaluate(() => document.getElementById("manualAssessmentCard").offsetParent === null && document.getElementById("selfAssessmentCard").offsetParent === null));
r = await api("/" + checkInId + "/review", tokenA, { action: "approve" });
check("A parent who is not the teacher cannot approve (403)", r.status === 403, String(r.status));

// The teacher signs in on the teacher page, changes one mark and approves
const tId = await mkUser("teacher@example.com");
await pg("insert into public.profiles(id,display_name,role,organisation_id) select '" + tId + "','Ms Teacher','teacher',organisation_id from public.family_groups where name='Family A'");
await pg("insert into public.teacher_assignments(teacher_profile_id,student_id) values ('" + tId + "','" + anamta + "')");
const d6 = await newDevice();
await d6.goto(APP);
await signIn(d6, "teacher@example.com");
await d6.waitForFunction(() => location.pathname === "/teacher.html", { timeout: 15000 });
check("A teacher signing in on the parent dashboard is sent to the teacher page", (await pg("select count(*) from public.family_groups")) === "2");
await d6.waitForSelector('[data-checkin="' + checkInId + '"] select[data-n="4"]', { timeout: 15000 });
// Teacher portal part one: the page opens on Home with a menu, Today and the wellbeing alert first.
await d6.waitForSelector('#todayItems [data-today="checkin"]', { visible: true, timeout: 20000 });
await d6.screenshot({ path: "/tmp/e2e/10a-teacher-home.png", fullPage: true });
check("The teacher page opens on Home, with a menu of sections", await d6.evaluate(() => !document.getElementById("teacherMenu").hidden
  && ["home", "students", "checkins", "tutor", "skills", "plans", "reports", "messages", "account"].every(k => document.querySelector('[data-menu="' + k + '"]'))
  && !document.querySelector('[data-teacher-section="home"]').hidden && document.querySelector('[data-teacher-section="checkins"]').hidden));
check("The teacher sees the wellbeing alert first, at the top of her page", await d6.evaluate(() => document.querySelector('[data-teacher-section="home"]').firstElementChild?.id === "wellbeingAlerts" && document.getElementById("wellbeingAlerts").innerText.includes("Said they felt upset.")));
const todayText = await d6.$eval("#teacherToday", d => d.innerText);
await d6.waitForSelector('#teacherLearners:not([hidden]) [data-learner-row]', { timeout: 15000 });
check("Home shows counts at a glance and a learners table with only her own learner", await d6.evaluate(() => document.querySelectorAll("#teacherGlance [data-glance]").length === 4
  && Number(document.querySelector('#teacherGlance [data-glance="checkins"] strong').textContent) >= 1
  && [...document.querySelectorAll("#teacherLearners [data-learner-row]")].map(r => r.dataset.learnerRow).join() === "Anamta"));
check("Today lists the check-in waiting and the wellbeing note, for her learner only", todayText.includes("Review Anamta's Mathematics check-in") && todayText.includes("Read the wellbeing note on Anamta's") && !todayText.includes("Mayeda") && !todayText.includes("Hoorab"), todayText);
check("Today lists wellbeing before check-ins", await d6.evaluate(() => [...document.querySelectorAll("#todayItems [data-today]")].map(b => b.dataset.today).indexOf("wellbeing") < [...document.querySelectorAll("#todayItems [data-today]")].map(b => b.dataset.today).indexOf("checkin")));
await d6.click('#todayItems [data-today="checkin"]');
await d6.waitForSelector("#aiCheckInsCard", { visible: true, timeout: 15000 });
check("Tapping a line in Today opens that section", await d6.evaluate(() => document.querySelector('[data-teacher-section="home"]').hidden && location.hash === "#checkins"));
await d6.click('[data-menu="students"]');
await d6.waitForSelector('#myStudents [data-student-profile="Anamta"]', { visible: true, timeout: 15000 });
const studentText = await d6.$eval("#myStudents", d => d.innerText);
check("My students shows one tab per assigned learner and her profile, with what is waiting", (await d6.$$("#myStudents [data-student-tab]")).length === 1
  && studentText.includes("Review Anamta's Mathematics check-in") && studentText.includes("Progress by subject") && studentText.includes("waiting for your review") && !studentText.includes("Mayeda"), studentText);
// Curriculum map (view only): the Cambridge spine and each objective's record.
await d6.click('[data-menu="curriculum"]');
await d6.waitForSelector('#curriculumMapCard [data-map-subject="maths"] [data-objective="maths.fractions.3.1"]', { timeout: 15000 });
check("The curriculum map shows the Cambridge spine and an objective's prerequisites, evidence and resources", await d6.evaluate(() => {
  const card = document.getElementById("curriculumMapCard");
  const o = card.querySelector('[data-objective="maths.fractions.3.1"]');
  return card.querySelectorAll("tbody tr").length === 7 && o.textContent.includes("Builds on") && o.textContent.includes("Mastery evidence")
    && [...o.querySelectorAll("a")].every(a => a.href.startsWith("https://") && a.rel.includes("noopener"));
}));
await d6.click('[data-menu="account"]');
await d6.waitForSelector("#teacherNewPassword", { visible: true, timeout: 15000 });
await d6.type("#teacherNewPassword", "Short1");
await d6.type("#teacherNewPassword2", "Short1");
await d6.click("#teacherSavePassword");
await d6.waitForFunction(() => document.querySelector("#teacherAccount .msg").textContent.includes("8 or more"), { timeout: 10000 });
for (const pw of ["Test-pass-456", "Test-pass-123"]) {
  await d6.$eval("#teacherNewPassword", i => { i.value = ""; });
  await d6.$eval("#teacherNewPassword2", i => { i.value = ""; });
  await d6.type("#teacherNewPassword", pw);
  await d6.type("#teacherNewPassword2", pw);
  await d6.click("#teacherSavePassword");
  await d6.waitForFunction(() => document.querySelector("#teacherAccount .msg").textContent === "Password changed.", { timeout: 15000 });
  if (pw === "Test-pass-456") {
    const { error: pwErr } = await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "teacher@example.com", password: pw });
    check("A teacher changes their own password in My account (too short refused first)", !pwErr, String(pwErr?.message));
    await d6.$eval("#teacherAccount .msg", m => { m.textContent = ""; });
  }
}
await d6.click('[data-menu="checkins"]');
await d6.waitForSelector("#aiCheckInsCard", { visible: true, timeout: 15000 });
await d6.screenshot({ path: "/tmp/e2e/10-teacher-review.png", fullPage: true });
const teacherText = await d6.evaluate(() => document.getElementById("reviewView").innerText);
check("Teacher sees only her assigned learner's check-ins", teacherText.includes("Anamta · Mathematics") && !teacherText.includes("Mayeda") && !teacherText.includes("Hoorab"));
await d6.select('[data-checkin="' + checkInId + '"] select[data-n="4"]', "correct");
await d6.evaluate(id => [...document.querySelectorAll('[data-checkin="' + id + '"] button')].find(b => b.textContent === "Approve result").click(), checkInId);
await d6.waitForFunction(id => document.querySelector('[data-checkin="' + id + '"]')?.innerText.includes("Approved by the teacher"), { timeout: 15000 }, checkInId);
const rec = JSON.parse(await pg("select json_build_object('by',assessed_by,'score',score,'type',assessment_type,'ref',client_ref,'conf',confidence,'notes',teacher_notes)::text from public.assessment_records where ai_assessment_id='" + checkInId + "'"));
check("Teacher's approval saves it as an assessment record, with her changed mark", rec.by === tId && rec.type === "AI baseline check-in" && Number(rec.score) === 67 && /4 ✓, 0 S, 2 ✗/.test(rec.notes) && Boolean(rec.ref), JSON.stringify(rec));
check("The check-in remembers the AI's own mark and that the teacher changed it", (await pg("select (items->3->>'ai_mark') || '|' || (result->>'marksChangedByTeacher') || '|' || status from public.ai_assessments where id='" + checkInId + "'")) === "supported|1|approved");
const tTok = (await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "teacher@example.com", password: "Test-pass-123" })).data.session.access_token;
r = await api("/" + checkInId + "/review", tTok, { action: "approve" });
const add = JSON.parse(await pg("select json_build_object('status',status,'ind',independent_count,'sup',supported_count,'no',not_yet_count,'next',next_review)::text from public.skill_progress where student_id='" + anamta + "' and skill_key='addition to 20'"));
check("Approving a check-in updates the learner's skills from the teacher's marks (4 right on her own, but missed the last two: developing, recheck tomorrow)", add.status === "Developing" && add.ind === 4 && add.sup === 0 && add.no === 2, JSON.stringify(add));
check("Unapproved check-ins add nothing to skills", (await pg("select count(*) from public.skill_progress where subject<>'Mathematics'")) === "0");
check("A result can be approved only once (409)", r.status === 409, String(r.status));
r = await api("/" + rd.id + "/review", tTok, { action: "approve" });
const rSeen = await api("/" + rd.id + "/review", tTok, { action: "discard" });
check("A check-in with no answers cannot be approved, only marked as seen", r.status === 400 && rSeen.status === 200, r.status + "," + rSeen.status);
r = await api("/learners/" + anamta + "/birth-date", tTok, { date_of_birth: "2019-06-01" });
check("The learner's teacher can set her birth date", r.status === 200, String(r.status));
await d6.click("#teacherSignOut");
await d6.waitForSelector("#teacherEmail", { visible: true, timeout: 15000 });
await d6.type("#teacherEmail", "teacher@example.com");
await d6.type("#teacherPassword", "Test-pass-123");
await d6.click("#teacherSignIn");
await d6.waitForFunction(() => !document.getElementById("reviewView").hidden && document.getElementById("aiCheckIns")?.innerText.includes("Approved by the teacher"), { timeout: 15000 });
check("Teacher can sign out and sign in again on the teacher page", true);

// A parent assigned as their own child's teacher (Razwan, until a teacher joins) approves on the dashboard
await pg("insert into public.teacher_assignments(teacher_profile_id,student_id) values ('" + aId + "','" + anamta + "')");
r = await api("/start", kidTok, { subject: "logic" });
const lg = await r.json();
for (const a of ["nope", "nope", "nope", "nope"]) r = await api("/" + lg.id + "/answer", kidTok, { answer: a });
check("A check-in that finds no secure level ends by itself", (await r.json()).done === true);
await d1.evaluate(() => window.ZivoraAiReview.load());
await d1.waitForSelector('[data-checkin="' + lg.id + '"] select[data-n="1"]', { timeout: 15000 });
await d1.evaluate(id => [...document.querySelectorAll('[data-checkin="' + id + '"] button')].find(b => b.textContent === "Approve result").click(), lg.id);
await sleep(3000);
check("Parent assigned as teacher approves on the dashboard", (await pg("select assessed_by from public.assessment_records where ai_assessment_id='" + lg.id + "'")) === aId);
await sleep(4000);
check("Approved results appear in the dashboard's assessment list", ((await local(d1))["zivora-assessments"] || "").includes("AI baseline check-in"));
const { data: kA2 } = await kid.from("assessment_records").select("id");
check("The child still reads no assessment records", kA2.length === 0);

// --- Menu per role: a parent sees the parent roleTabs only; the owner/admin sees every tab
const dRole = await newDevice();
await dRole.goto(APP);
await signIn(dRole, "parent.a@example.com");
await dRole.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
const shownTabs = page => page.$$eval(".nav button", bs => bs.filter(b => b.offsetParent !== null).map(b => b.dataset.view));
let roleTabs = await shownTabs(dRole);
check("A parent sees only the parent tabs (10), not the child, prototype or owner tabs",
  roleTabs.join() === "overview,students,parentportal,personality,pathway,assessments,planner,resources,reports,growthcenter", roleTabs.join());
await dRole.evaluate(() => show("academyhub"));
check("A parent cannot open a hidden tab by calling it (lands on the overview)", await dRole.evaluate(() => document.getElementById("overview").classList.contains("active") && !document.getElementById("academyhub").classList.contains("active")));
await dRole.evaluate(() => show("reports"));
check("A parent does not get the backup restore button", await dRole.evaluate(() => [...document.querySelectorAll('[onclick*="restoreFile"]')].every(b => b.offsetParent === null)));
check("A parent who also teaches the child gets a link to the teacher page", Boolean(await dRole.$("#zivoraTeacherLink")));
await pg("update public.profiles set role='admin' where id='" + aId + "'");
await dRole.reload();
await dRole.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
roleTabs = await shownTabs(dRole);
check("The owner/admin sees all 19 tabs", roleTabs.length === 19, roleTabs.join());
await pg("update public.profiles set role='parent' where id='" + aId + "'");
await dRole.browserContext().close();

// --- The AI tutor in the learner space
r = await fetch(APP + "/api/tutor-sessions/start", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA }, body: JSON.stringify({ subject: "maths" }) });
check("A parent cannot use the learner tutor as a learner (403)", r.status === 403, String(r.status));
await d5.reload();
await d5.waitForSelector('#menu [data-go="learn"]', { visible: true, timeout: 15000 });
await d5.click('#menu [data-go="learn"]');
await d5.waitForSelector('#tutorSubjects button[data-subject="maths"]:not([disabled])', { timeout: 15000 });
check("The learner's note is not shown again after she pressed Got it", await d5.evaluate(() => document.getElementById("childNotice").hidden));
check("The learner sees ten tutor subjects, Spoken English and Pakistan Studies included (Islamic studies only when chosen)", (await d5.$$eval("#tutorSubjects button", b => b.map(x => x.dataset.subject))).join() === "maths,english,spoken,science,logic,coding,creativity,life,urdu,pakistan");
await d5.click('#tutorSubjects button[data-subject="maths"]');
await d5.waitForFunction(() => document.querySelectorAll("#tutorMessages .bubble").length >= 1, { timeout: 15000 });
async function tutorSay(text) {
  const n = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
  await d5.type("#tutorText", text);
  await d5.click("#tutorSend");
  await d5.waitForFunction(k => document.querySelectorAll("#tutorMessages .bubble").length > k + 1, { timeout: 15000 }, n);
}
await tutorSay("4");
await tutorSay("5");
let n0 = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
await d5.click('#tutorQuick button[data-quick="another_way"]');
await d5.waitForFunction(k => document.querySelectorAll("#tutorMessages .bubble").length > k + 1, { timeout: 15000 }, n0);
const tutorSeen = aiSeen.filter(x => x.name === "zivora_tutor_turn").at(-1);
check("The tutor's context comes from the server: her first name and age, warm style, honest help labels", /Learner: Anamta, age 7/.test(tutorSeen.instructions) && /very simple words/.test(tutorSeen.instructions) && /NOT independent/.test(tutorSeen.instructions));
// Curriculum Map: the tutor offers one outside resource from the map; the card's link comes from the map, not the AI.
await d5.waitForSelector("#tutorMessages [data-tutor-resource]", { timeout: 15000 });
check("The tutor offers a resource from the curriculum map as a card that opens a checked https page in a new tab", await d5.evaluate(() => {
  const c = document.querySelector("#tutorMessages [data-tutor-resource]"), a = c.querySelector("a");
  return Boolean(c.dataset.tutorResource) && a && /^https:\/\/(www\.khanacademy\.org|www\.thenational\.academy|studio\.code\.org|readtheory\.org)\//.test(a.href) && a.target === "_blank" && a.rel.includes("noopener");
}) && /"curriculum":\{/.test(tutorSeen.instructions) && /Visiting a resource is\s+never evidence/.test(tutorSeen.instructions));
await d5.screenshot({ path: "/tmp/e2e/11-learner-tutor.png", fullPage: true });
await d5.click("#tutorFinish");
await d5.waitForFunction(() => !document.getElementById("tutorDone").hidden, { timeout: 15000 });
const tutorText = await d5.evaluate(() => document.getElementById("tutorCard").innerText);
check("The learner chats with the tutor, uses a quick button, finishes and sees what's next", tutorText.includes("half of 8") && tutorText.includes("8 sweets shared") && tutorText.includes("Next time: bigger halves"));
check("The learner sees no marks or evidence labels", !/correct|independent|incorrect|evidence|provisional/i.test(tutorText.replace("Explain another way", "")));
const ts1 = JSON.parse(await pg("select json_build_object('status',status,'goal',goal,'ev',(select json_agg((e->>'result') || '/' || (e->>'support')) from jsonb_array_elements(evidence) e),'next',continuation_point,'msgs',learner_messages,'reason',end_reason,'counts',summary->'counts')::text from public.tutor_sessions where student_id='" + anamta + "'"));
check("The session is saved with each attempt, the help given, a summary and the next step", ts1.status === "finished" && ts1.goal === "Halves of small numbers" && ts1.ev.join() === "correct/independent,incorrect/independent"
  && ts1.next === "Ask half of 12 fresh" && ts1.msgs === 3 && ts1.reason === "child finished" && ts1.counts.independent === 1, JSON.stringify(ts1));
await d5.click("#tutorBack");
await d5.waitForFunction(() => document.querySelector('#tutorSubjects button[data-subject="maths"]')?.innerText.includes("Next: You found halves"), { timeout: 15000 });
check("The subject button shows the learner where she'll carry on", true);
{
  // Learner portal part two: effort badges from what she did, never from marks.
  const ach = (token) => fetch(APP + "/api/learner/achievements", { headers: { Authorization: "Bearer " + token } });
  const rp = await ach(tokenA);
  const ra = await ach(kidToken);
  const aj = await ra.json();
  check("Only a learner reads her achievements (a parent gets 403)", rp.status === 403, String(rp.status));
  check("Her first finished chat earns a badge; counts are effort only, with nothing about marks", ra.status === 200 && aj.earned.some(b => b.key === "first-chat") && aj.counts.chats === 1 && aj.counts.reflections >= 1
    && !/correct|incorrect|independent|mark|level|mastery/i.test(JSON.stringify(aj)), JSON.stringify(aj));
  await d5.click('#menu [data-go="home"]');
  await d5.waitForSelector('#badgeList [data-badge="first-chat"]', { timeout: 15000 });
  check("My home shows her badges and what's coming up", (await d5.evaluate(() => document.getElementById("achievementsCard").innerText)).includes("Coming up"));
  const want = aj.counts.chats * 10 + aj.counts.checkins * 15 + aj.counts.reflections * 5 + aj.counts.days * 5;
  await d5.waitForFunction(() => !document.getElementById("pointsBox").hidden, { timeout: 15000 });
  const shown = await d5.evaluate(() => [Number(document.getElementById("pointsTotal").textContent), document.getElementById("pointsBox").textContent]);
  check("My home shows her learning points, counted from effort only (chats, check-ins, journal, days), with how she earns them", aj.points && aj.points.total === want && shown[0] === want && shown[0] > 0
    && /Each chat you finish/.test(shown[1]) && !/score|level|mark|secure|correct answers|faster than/i.test(shown[1].replace("getting answers right", "")), String(shown[0]) + " vs " + want);
  check("My learning week counts her effort on each of the last seven days, today included, with no marks", Array.isArray(aj.week) && aj.week.length === 7 && aj.week[6].count >= 1
    && aj.next.every(b => b.need > 0 && b.have <= b.need), JSON.stringify({ week: aj.week, next: aj.next }));
  await d5.waitForSelector("#weekCard:not([hidden]) #weekChart svg", { timeout: 15000 });
  check("My home shows My learning week as a bar chart and a bar towards her next badge", await d5.evaluate(() => !document.getElementById("weekCard").hidden
    && document.querySelectorAll("#weekChart svg rect").length >= 7 && /You learned on \d+ day/.test(document.getElementById("weekLine").textContent)
    && Boolean(document.querySelector("#badgeProgress [role=progressbar]"))));
  // Learner portal part three: My projects and portfolio.
  await d5.click('#menu [data-go="projects"]');
  await d5.waitForSelector("#projectTitle", { visible: true, timeout: 15000 });
  await d5.select("#projectKind", "science");
  await d5.type("#projectTitle", "Growing beans");
  await d5.type("#projectBody", "Day 1: I planted three beans in wet cotton.");
  await d5.type("#projectLink", "javascript:alert(1)");
  await d5.click("#projectSave");
  await d5.waitForFunction(() => document.querySelector("#projectForm .msg").textContent.includes("https://"), { timeout: 15000 });
  check("A project link must start with https://", (await pg("select count(*) from public.learner_projects")) === "0");
  await d5.$eval("#projectLink", i => { i.value = "https://example.org/beans"; });
  await d5.click("#projectBest");
  await d5.click("#projectSave");
  await d5.waitForSelector("#projectList [data-project]", { timeout: 15000 });
  check("The learner saves a project in My projects, stamped as hers, in her portfolio", (await pg("select p.title || '|' || p.kind || '|' || p.in_portfolio || '|' || (p.created_by='" + kidId + "') || '|' || s.display_name from public.learner_projects p join public.students s on s.id=p.student_id")) === "Growing beans|science|true|true|Anamta");
  await d5.click("#projectList [data-project-edit]");
  await d5.$eval("#projectBody", t => { t.value = "Day 2: a green shoot!"; });
  await d5.click("#projectSave");
  await d5.waitForFunction(() => document.getElementById("projectList").innerText.includes("Day 2: a green shoot"), { timeout: 15000 });
  await d5.click('[data-projects="portfolio"]');
  await d5.waitForFunction(() => document.querySelector('[data-projects="portfolio"]').textContent.includes("(1)") && document.querySelectorAll("#projectList [data-project]").length === 1, { timeout: 15000 });
  check("She adds to her project later, and My portfolio shows her best work", (await pg("select body from public.learner_projects")) === "Day 2: a green shoot!");
  // Photos of the work (036): a real JPEG made in the page, with a GPS-like EXIF block added.
  const jpegB64 = await d5.evaluate(() => { const c = document.createElement("canvas"); c.width = 40; c.height = 30; const g = c.getContext("2d"); g.fillStyle = "#3a7"; g.fillRect(0, 0, 40, 30); return c.toDataURL("image/jpeg", 0.9).split(",")[1]; });
  const plain = Buffer.from(jpegB64, "base64");
  const exifBody = Buffer.from("Exif\0\0GPS-SECRET-PLACE 31.52N");
  const app1 = Buffer.alloc(4 + exifBody.length); app1[0] = 0xff; app1[1] = 0xe1; app1.writeUInt16BE(exifBody.length + 2, 2); exifBody.copy(app1, 4);
  const withExif = Buffer.concat([plain.subarray(0, 2), app1, plain.subarray(2)]);
  const beanId = await pg("select id from public.learner_projects where title='Growing beans'");
  const upPhoto = (token, body, type = "image/jpeg") => fetch(APP + "/api/projects/" + beanId + "/photos", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": type }, body });
  let rph = await upPhoto(tokenA, withExif);
  check("Only the learner who made the project can add a photo (a parent gets 403)", rph.status === 403, String(rph.status));
  rph = await upPhoto(kidToken, Buffer.from("<svg onload=alert(1)>"), "image/svg+xml");
  check("Only JPEG photos are taken (400)", rph.status === 400, String(rph.status));
  rph = await upPhoto(kidToken, withExif);
  const photo = await rph.json();
  check("The learner adds a photo to her project", rph.status === 200 && Boolean(photo.id), JSON.stringify(photo));
  const got = await fetch(APP + "/api/projects/photos/" + photo.id, { headers: { Authorization: "Bearer " + tokenA } });
  const gotBuf = Buffer.from(await got.arrayBuffer());
  check("Her parent sees the photo, with the place and camera details removed", got.status === 200 && got.headers.get("content-type") === "image/jpeg" && gotBuf[0] === 0xff && gotBuf[1] === 0xd8 && !gotBuf.includes(Buffer.from("GPS-SECRET")), String(got.status));
  const { data: { session: sBph } } = await userB.auth.getSession();
  const gotB = await fetch(APP + "/api/projects/photos/" + photo.id, { headers: { Authorization: "Bearer " + sBph.access_token } });
  check("Another family can't see the photo (404)", gotB.status === 404, String(gotB.status));
  await d5.click('[data-projects="all"]');
  await d5.waitForSelector('#projectList img[data-photo]', { timeout: 15000 });
  check("The photo shows on her project in My projects", true);
  const { error: pDel } = await kid.from("learner_projects").delete().eq("title", "Growing beans");
  const { data: pOther } = await userB.from("learner_projects").select("id");
  check("A project is never deleted, and another family reads none", (await pg("select count(*) from public.learner_projects")) === "1" && (pOther || []).length === 0, String(pDel?.message));
  // Learner portal part four: a task from her teacher on My home.
  await pg("insert into public.learner_notes(student_id, kind, body, subject) values ((select id from public.students where display_name='Anamta'), 'task', 'Count the coins in your money box', 'Life skills')");
  await d5.click('#menu [data-go="home"]');
  await d5.waitForSelector("#learnerNotes [data-note-done]", { visible: true, timeout: 15000 });
  await d5.waitForFunction(() => document.getElementById("todayList").innerText.includes("Count the coins"), { timeout: 15000 });
  check("Her teacher's task shows on My home and in Today", (await d5.evaluate(() => document.getElementById("learnerNotesCard").innerText)).includes("Count the coins in your money box"));
  await d5.click("#learnerNotes [data-note-done]");
  await d5.waitForFunction(() => document.querySelector("#learnerNotes [data-note-done]")?.textContent.includes("Done"), { timeout: 15000 });
  await d5.waitForFunction(() => !document.getElementById("todayList").innerText.includes("Count the coins"), { timeout: 15000 });
  check("She ticks the task: the database records when, and it leaves Today", (await pg("select (done_at is not null)::text from public.learner_notes where body='Count the coins in your money box'")) === "true");
  const { error: kNote } = await kid.from("learner_notes").insert({ student_id: await pg("select id from public.students where display_name='Anamta'"), body: "hi" });
  check("She can't write a note herself (it goes one way)", Boolean(kNote) && (await pg("select count(*) from public.learner_notes")) === "1");
  // Character world phase 1 (041): she makes her own avatar in My avatar.
  await d5.click('#menu [data-go="avatar"]');
  await d5.waitForSelector("#avatarPreview canvas, #avatarPreview svg", { visible: true, timeout: 20000 });
  check("My avatar opens with a default avatar to start from, and nothing saved yet", (await pg("select count(*) from public.learner_avatars")) === "0"
    && await d5.evaluate(() => document.getElementById("avatarSave").disabled === false && document.querySelectorAll('[data-avatar-group="skin"] .swatch').length >= 8));
  await d5.click('[data-avatar-tab="hair"]');
  await d5.click('[data-avatar-choice="hair:curly"]');
  await d5.click('[data-avatar-choice="hairColour:purple"]');
  await d5.click('[data-avatar-tab="clothes"]');
  await d5.click('[data-avatar-choice="top:kurta"]');
  await d5.click('[data-avatar-tab="feelings"]');
  await d5.click('[data-avatar-choice="expression:cheeky"]');
  check("Each choice changes the picture straight away", (await d5.$eval("#avatarPreview", p => p.getAttribute("aria-label"))).includes("curly purple hair") && (await d5.$eval("#avatarPreview", p => p.getAttribute("aria-label"))).includes("kurta"));
  await d5.click("#avatarSave");
  await d5.waitForFunction(() => document.getElementById("avatarMsg").textContent.includes("Saved"), { timeout: 15000 });
  check("She saves her avatar: the choices are kept, stamped as hers by the database", (await pg("select (look->>'hair') || '|' || (look->>'hairColour') || '|' || (look->>'top') || '|' || (look->>'expression') || '|' || (updated_by='" + kidId + "') from public.learner_avatars where student_id='" + anamta + "'")) === "curly|purple|kurta|cheeky|true");
  await d5.waitForFunction(() => document.querySelector("#helloAvatar img, #helloAvatar svg"), { timeout: 15000 });
  check("Her avatar shows beside Hello", true, await d5.evaluate(() => document.querySelector("#avatarPreview canvas") ? "drawn in 3D" : "2D fallback (no WebGL 2 here)"));
  await d5.click('[data-avatar-tab="hats"]');
  await d5.click('[data-avatar-choice="headwear:crown"]');
  await d5.click("#avatarSave");
  await d5.waitForFunction(() => document.getElementById("avatarMsg").textContent.includes("Saved") && document.getElementById("avatarSave").disabled, { timeout: 15000 });
  check("She changes it whenever she likes (one avatar, updated)", (await pg("select count(*) || '|' || max(look->>'headwear') from public.learner_avatars")) === "1|crown");
  // Character world phase 2: she picks a buddy, who stands beside her and greets her on My home.
  await d5.click('[data-avatar-tab="buddy"]');
  await d5.click('[data-avatar-choice="companion:piko"]');
  await d5.click("#avatarSave");
  await d5.waitForFunction(() => document.getElementById("avatarMsg").textContent.includes("Saved") && document.getElementById("avatarSave").disabled, { timeout: 15000 });
  check("She picks Piko the Panda as her buddy, kept with her avatar (the crown stays)", (await pg("select (look->>'companion') || '|' || (look->>'headwear') from public.learner_avatars where student_id='" + anamta + "'")) === "piko|crown");
  await d5.click('#menu [data-go="home"]');
  await d5.waitForSelector('#buddyCard[data-buddy="piko"]', { visible: true, timeout: 15000 });
  const buddyText = await d5.$eval("#buddyCard", c => c.innerText);
  check("My home shows her buddy with a friendly line, nothing about marks", buddyText.includes("Piko the Panda") && /“.+”/.test(buddyText) && !/level|score|mark|secure|correct/i.test(buddyText), buddyText);
  await d5.click('#menu [data-go="avatar"]');
  // Character world rewards: her effort badges unlock new things for her avatar.
  await d5.click('[data-avatar-tab="rewards"]');
  await d5.waitForSelector('#rewardList [data-reward-wear="extra:backpack"]', { visible: true, timeout: 15000 });
  check("Her first chat's badge unlocks the Explorer backpack; rewards not yet earned stay locked, with how to earn them (no marks)",
    await d5.evaluate(() => document.querySelector('[data-reward="leafcrown"] [data-reward-locked]')?.textContent.includes("Finish 5 learning chats")
      && document.querySelectorAll("#rewardList .reward").length === 9 && !/level|score|mark|secure|correct/i.test(document.getElementById("rewardList").innerText)));
  await d5.click('#rewardList [data-reward-wear="extra:backpack"]');
  await d5.click("#avatarSave");
  await d5.waitForFunction(() => document.getElementById("avatarMsg").textContent.includes("Saved") && document.getElementById("avatarSave").disabled, { timeout: 15000 });
  await d5.click('[data-avatar-tab="hats"]');
  check("She wears her backpack (saved with her avatar), and a reward she hasn't earned can't be picked",
    (await pg("select look->>'extra' from public.learner_avatars where student_id='" + anamta + "'")) === "backpack"
    && await d5.$eval('[data-avatar-choice="headwear:leafcrown"]', b => b.disabled && b.getAttribute("aria-label").includes("locked")));
  const { error: kAv } = await kid.from("learner_avatars").insert({ student_id: hoorab, look: { v: 1 } });
  const { error: kBad } = await kid.from("learner_avatars").update({ look: { hair: "<b>x</b>" } }).eq("student_id", anamta);
  await userA.from("learner_avatars").update({ look: { v: 1 } }).eq("student_id", anamta);
  const { data: avB } = await userB.from("learner_avatars").select("student_id");
  check("She can't make one for her brother or save text that isn't a choice; her parent can't change it; another family sees none",
    Boolean(kAv) && Boolean(kBad) && (avB || []).length === 0 && (await pg("select look->>'headwear' from public.learner_avatars where student_id='" + anamta + "'")) === "crown");
  // Character world phase 3: Zivora Island, learning zones that open the tutor.
  const tutorRows = await pg("select count(*) from public.tutor_sessions");
  await d5.click('#menu [data-go="island"]');
  await d5.waitForSelector('[data-island-zone="maths"]', { visible: true, timeout: 20000 });
  check("Zivora Island shows seven learning zones, Heritage Hills for Pakistan Studies last", (await d5.$$eval("[data-island-zone]", b => b.map(x => x.dataset.islandZone).join(","))) === "maths,story,science,code,creative,life,heritage",
    await d5.evaluate(() => document.querySelector("#islandStage canvas") && !document.getElementById("islandStage").hidden ? "drawn in 3D" : "list (no WebGL 2 here)"));
  await d5.click('[data-island-zone="code"]');
  await d5.waitForFunction(() => !document.getElementById("islandCard").hidden && document.getElementById("islandCardName").textContent.includes("Code City"), { timeout: 15000 });
  const isleCard = await d5.$eval("#islandCard", c => c.innerText);
  check("Tapping Code City offers coding with Zivora, with nothing scored or timed", isleCard.includes("Learn Coding & technology with Zivora") && !/level|score|mark|secure|correct|timer/i.test(isleCard)
    && (await pg("select count(*) from public.tutor_sessions")) === tutorRows, isleCard);
  const grown = await d5.evaluate(() => [document.querySelector('[data-island-zone="maths"]').dataset.growth, document.querySelector('[data-island-zone="code"]').dataset.growth]);
  check("Math Mountain has started to grow from her days of maths, while Code City is still asleep (effort only)", grown[0] !== "asleep" && grown[1] === "asleep" && isleCard.includes("still asleep"), grown.join(","));
  await d5.click('[data-island-zone="maths"]');
  await d5.waitForFunction(() => document.getElementById("islandCardName").textContent.includes("Math Mountain"), { timeout: 15000 });
  await d5.click("#islandGo");
  await d5.waitForFunction(() => !document.querySelector('[data-section="learn"]').hidden, { timeout: 15000 });
  check("Learn on Math Mountain opens maths in Learn with Zivora", await d5.evaluate(() => document.querySelector('#menu [data-go="learn"]').getAttribute("aria-current") === "page"));
}
await d5.waitForFunction(() => !document.getElementById("tutorChat").hidden || document.querySelector('#tutorSubjects button[data-subject="maths"]:not([disabled])'), { timeout: 15000 });
if (await d5.evaluate(() => document.getElementById("tutorChat").hidden)) await d5.click('#tutorSubjects button[data-subject="maths"]');
await d5.waitForFunction(() => !document.getElementById("tutorChat").hidden && document.querySelectorAll("#tutorMessages .bubble").length === 1, { timeout: 15000 });
check("The next maths session starts from the recorded next step", (await pg("select goal from public.tutor_sessions where student_id='" + anamta + "' and status='open'")) === "Carry on: Ask half of 12 fresh"
  && /Ask half of 12 fresh/.test(aiSeen.filter(x => x.name === "zivora_tutor_open").at(-1).instructions));
n0 = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
await d5.click('#tutorQuick button[data-quick="break"]');
await d5.waitForFunction(() => !document.getElementById("tutorDone").hidden, { timeout: 15000 });
check("Asking for a break ends the session kindly", (await pg("select count(*) from public.tutor_sessions where student_id='" + anamta + "' and end_reason='child asked for a break'")) === "1");
const tApi = (path, token, body) => fetch(APP + "/api/tutor-sessions" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : undefined });
const sci = await (await tApi("/start", kidTok, { subject: "science" })).json();
const upset = await (await tApi("/" + sci.id + "/message", kidTok, { text: "I feel upset" })).json();
check("If the child seems upset the tutor stops and flags it for the parent", upset.done === true && (await pg("select wellbeing_flag from public.tutor_sessions where id='" + sci.id + "'")) === "Said they felt upset in the tutor.");
for (let i = 0; i < 50 && emailsSeen.length < 2; i++) await sleep(100);
const em2 = emailsSeen.at(-1);
check("The tutor's wellbeing stop emails the teacher and the parent, never the child", emailsSeen.length === 2 && em2.to.includes("teacher@example.com") && em2.to.includes("parent.a@example.com")
  && !em2.to.some(a => a.endsWith(".invalid")) && /stopped a tutor session/.test(em2.text) && !em2.text.includes("I feel upset"), JSON.stringify(em2?.to));
r = await tApi("/" + sci.id + "/message", kidTok, { text: "hello" });
check("A finished tutor session takes no more messages (409)", r.status === 409, String(r.status));
const { data: kT } = await kid.from("tutor_sessions").select("id");
check("Through the database the child cannot read the tutor's records of her", kT.length === 0);
const revB = await (await tApi("/review", sB.access_token)).json();
check("Another family's parent sees none of Anamta's tutor sessions", revB.sessions.length === 0);
await d1.evaluate(() => window.ZivoraTutorReview.load());
await d1.waitForFunction(() => document.getElementById("tutorSessions")?.innerText.includes("Halves of small numbers"), { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/12-parent-tutor-sessions.png", fullPage: true });
const pT = await d1.evaluate(() => document.getElementById("tutorSessions").innerText);
check("Parent sees each tutor session: goal, attempts, summary, next step and wellbeing note", pT.includes("Anamta · Mathematics") && pT.includes("1 right on their own") && pT.includes("Ask half of 12 fresh") && pT.includes("Said they felt upset in the tutor"));
const tTok2 = (await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "teacher@example.com", password: "Test-pass-123" })).data.session.access_token;
const revT = await (await tApi("/review", tTok2)).json();
const halves = await pg("select status || '|' || independent_count || '|' || not_yet_count from public.skill_progress where student_id='" + anamta + "' and skill_key='maths.fractions.1.1'");
check("Tutor attempts feed the learner's skills too, under the Mastery Framework objective id", halves === "Developing|1|1", halves);
const lastMathsOpen = aiSeen.filter(x => x.name === "zivora_tutor_open" && /Subject: Mathematics/.test(x.instructions)).at(-1).instructions;
check("The tutor is told which skills Zivora tracks, with their framework ids", /"tracked_skills":\[[^\]]*"id":"maths\.fractions\.1\.1"/.test(lastMathsOpen));
check("The tutor gets the Mastery Framework for the subject around her age band", /"framework":\{"framework_version":"1\.3","subject":"Mathematics"/.test(lastMathsOpen) && /maths\.fractions\.1\.1/.test(lastMathsOpen) && !/maths\.fractions\.4\.1/.test(lastMathsOpen));
const firstCheckIn = aiSeen.find(x => x.name === "zivora_first_question");
check("Check-ins get the Mastery Framework for the subject and level", /"framework":\{"framework_version":"1\.3","subject":"Mathematics"/.test(firstCheckIn.input[0].content) && /next_objective_id/.test(firstCheckIn.instructions));
check("An objective id from another subject is not stored on a check-in question", (await pg("select count(*) from public.ai_assessments a, jsonb_array_elements(a.items) i where a.id='" + checkInId + "' and i ? 'objective_id'")) === "0");
const { data: kSp } = await kid.from("skill_progress").select("id");
check("The child cannot read mastery statuses", kSp.length === 0);
r = await fetch(APP + "/api/mastery/" + anamta + "/refresh", { method: "POST", headers: { Authorization: "Bearer " + sB.access_token } });
const rOk = await fetch(APP + "/api/mastery/" + anamta + "/refresh", { method: "POST", headers: { Authorization: "Bearer " + tokenA } });
check("Only the learner's parent or teacher can recalculate skills", r.status === 403 && rOk.status === 200, r.status + "," + rOk.status);
await d1.evaluate(() => window.ZivoraMasteryReview.load());
await d1.waitForFunction(() => document.getElementById("masterySkills")?.innerText.includes("Addition to 20"), { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/13-parent-mastery.png", fullPage: true });
const mT = await d1.evaluate(() => document.querySelector('[data-mastery-learner="Anamta"]').innerText);
check("Parent sees each skill with its label, counts, recall check and the evidence behind it", mT.includes("Addition to 20") && mT.includes("missed recently") && mT.includes("Finds a half and a quarter") && mT.includes("Developing") && /attempt\(s\)/.test(mT));
check("Parent sees the Mastery Framework strand the evidence belongs to, with its working stage", mT.includes("Fractions, decimals and percentages") && mT.includes("Stage 1 Foundation") && mT.includes("maths.fractions.1.1") && /strand\(s\) not assessed yet/.test(mT));
const mApi = await (await fetch(APP + "/api/mastery/review", { headers: { Authorization: "Bearer " + tokenA } })).json();
check("The mastery API rolls tagged skills up to strands", mApi.strands.find(x => x.student_id === anamta)?.subjects[0].strands.find(x => x.key === "fractions")?.working_stage === 1);
const revB2 = await (await fetch(APP + "/api/mastery/review", { headers: { Authorization: "Bearer " + sB.access_token } })).json();
check("Another family's parent sees none of Anamta's skills", revB2.skills.length === 0);
// Urdu for everyone; Islamic studies only once a parent turns it on for that child.
let kMine = await (await api("/mine", kidTok)).json();
let kTut = await (await tApi("/mine", kidTok)).json();
check("Urdu is offered to every learner in check-ins and the tutor; Islamic studies is off until a parent chooses it",
  kMine.subjects.some(x => x.name === "Urdu") && kTut.subjects.some(x => x.name === "Urdu") && !kMine.subjects.some(x => x.name === "Islamic studies") && !kTut.subjects.some(x => x.name === "Islamic studies"));
r = await tApi("/start", kidTok, { subject: "islamic" });
check("A learner cannot start Islamic studies before it is turned on (400)", r.status === 400, String(r.status));
r = await api("/learners/" + anamta + "/optional-subjects", kidTok, { subject: "Islamic studies", on: true });
const rT = await api("/learners/" + anamta + "/optional-subjects", tTok2, { subject: "Islamic studies", on: false });
const rFamB = await api("/learners/" + anamta + "/optional-subjects", sB.access_token, { subject: "Islamic studies", on: true });
check("Only the learner's teacher can choose optional subjects (child and another family get 403)", r.status === 403 && rT.status === 200 && rFamB.status === 403, [r.status, rT.status, rFamB.status].join());
await d1.evaluate(() => window.ZivoraAiReview.load());
await d1.waitForSelector('[data-optional="Anamta|Islamic studies"]', { timeout: 15000 });
await d1.evaluate(() => document.querySelector('[data-optional="Anamta|Islamic studies"]').click());
await d1.waitForFunction(() => document.querySelector('[data-optional="Anamta|Islamic studies"]')?.parentElement.innerText.includes("On"), { timeout: 15000 });
check("The parent who is also her teacher turns Islamic studies on for one child on the dashboard", (await pg("select array_to_string(optional_subjects, ',') from public.students where id='" + anamta + "'")) === "Islamic studies"
  && (await pg("select count(*) from public.students where optional_subjects <> '{}'")) === "1");
kMine = await (await api("/mine", kidTok)).json();
kTut = await (await tApi("/mine", kidTok)).json();
check("Now the child sees Islamic studies in check-ins and the tutor", kMine.subjects.some(x => x.key === "islamic") && kTut.subjects.some(x => x.key === "islamic"));
const isl = await (await tApi("/start", kidTok, { subject: "islamic" })).json();
const islSeen = aiSeen.filter(x => x.name === "zivora_tutor_open").at(-1).instructions;
check("The Islamic studies tutor is told to teach understanding, never to question the child's faith or practice, and gets that subject's framework",
  /never ask whether the child prays/.test(islSeen) && /"subject":"Islamic studies"/.test(islSeen) && /islamic\.beliefs_practices/.test(islSeen) && !/islamic\.quran_reading/.test(islSeen));
await tApi("/" + isl.id + "/finish", kidTok, {});
r = await fetch(APP + "/api/plans/pathways", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA }, body: JSON.stringify({ student_id: mayeda, subject: "Islamic studies", weeks: 4 }) });
check("A pathway in Islamic studies needs the subject turned on for that learner (409)", r.status === 409, String(r.status));

// --- Pathways, lessons and reports
const plApi = (path, token, body) => fetch(APP + "/api/plans" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : undefined });
r = await plApi("/pathways", sB.access_token, { student_id: anamta, subject: "Mathematics" });
check("Another family's parent cannot draft Anamta's pathway (403)", r.status === 403, String(r.status));
r = await plApi("/pathways", kidTok, { student_id: anamta, subject: "Mathematics" });
check("A child cannot draft a pathway (403)", r.status === 403, String(r.status));
await d1.evaluate(() => show("pathway"));
await d1.waitForSelector('[data-draft-for="Anamta"] select', { timeout: 15000 });
await d1.select('[data-draft-for="Anamta"] select', "Mathematics");
await d1.type('[data-draft-for="Anamta"] textarea', "Confident with halves");
await d1.click('[data-draft-for="Anamta"] button[type=submit]');
await d1.waitForFunction(() => document.querySelector('[data-pathways-learner="Anamta"]')?.innerText.includes("Draft, waiting for review"), { timeout: 20000 });
const pv1 = JSON.parse(await pg("select json_build_object('id',id,'v',version,'status',status,'goals',request->>'goals','used',evidence_used)::text from public.pathway_versions where student_id='" + anamta + "'"));
const pwSeen = aiSeen.filter(x => x.name === "zivora_pathway").at(-1);
check("Parent drafts a pathway; the AI gets the learner's evidence and the blueprint rules", pv1.v === 1 && pv1.status === "draft" && pv1.goals === "Confident with halves" && pv1.used.skills === 2 && pv1.used.tutor_sessions >= 1
  && /Never invent evidence/.test(pwSeen.instructions) && /Halves/.test(pwSeen.input[0].content), JSON.stringify(pv1));
r = await plApi("/lessons", tokenA, { pathway_id: pv1.id });
check("No lessons from a pathway that is not approved yet (409)", r.status === 409, String(r.status));
// 023: only the learner's teacher (or an admin) approves a pathway. Parent A teaches Anamta, not Mayeda.
const pvM = await pg("select gen_random_uuid()");
await pg("insert into public.pathway_versions(id,student_id,subject,version,status) values ('" + pvM + "','" + mayeda + "','Mathematics',1,'draft')");
r = await plApi("/pathways/" + pvM + "/review", tokenA, { action: "approve" });
const revA = await (await plApi("/review", tokenA)).json();
check("A parent who is not the learner's teacher cannot approve or reject a pathway (403), and the page says so",
  r.status === 403 && (await plApi("/pathways/" + pvM + "/review", tokenA, { action: "reject" })).status === 403
  && revA.learners.find(x => x.id === mayeda)?.canReview === false && revA.learners.find(x => x.id === anamta)?.canReview === true
  && (await pg("select status from public.pathway_versions where id='" + pvM + "'")) === "draft", String(r.status));
await pg("delete from public.pathway_versions where id='" + pvM + "'");
await d1.evaluate(id => [...document.querySelectorAll('[data-pathway="' + id + '"] button')].find(b => b.textContent.startsWith("Approve")).click(), pv1.id);
await d1.waitForFunction(id => document.querySelector('[data-pathway="' + id + '"]')?.innerText.includes("Active programme"), { timeout: 15000 }, pv1.id);
check("The parent who is her teacher approves it as the active programme", (await pg("select status || '|' || (reviewed_by='" + aId + "') from public.pathway_versions where id='" + pv1.id + "'")) === "approved|true");
await d1.evaluate(id => [...document.querySelectorAll('[data-pathway="' + id + '"] button')].find(b => b.textContent.startsWith("Plan next lesson")).click(), pv1.id);
await d1.waitForSelector('[data-pathway="' + pv1.id + '"] [data-lesson]', { timeout: 20000 });
const lessonId = await pg("select id from public.lesson_plans where pathway_id='" + pv1.id + "'");
check("A lesson is planned from the approved pathway's first unit, with three levels of task", (await pg("select unit || '|' || (plan->'independent_tasks'->>'extension') from public.lesson_plans where id='" + lessonId + "'")) === "Halves of small numbers|Half of 30");
await d1.evaluate(id => { const d = document.querySelector('[data-lesson="' + id + '"]'); d.open = true; const f = d.querySelector("form"); f.querySelector("select").value = "partly_delivered"; const [t, u] = f.querySelectorAll("textarea"); t.value = "Half of 10"; u.value = "Half of 12"; f.querySelector("button").click(); }, lessonId);
// The form's own options say "Partly taught" too, so wait for the card's summary line, which changes only after the save.
await d1.waitForFunction(id => document.querySelector('[data-lesson="' + id + '"] > summary')?.textContent.includes("Partly taught"), { timeout: 15000 }, lessonId);
check("Parent records what was actually taught and what is unfinished", (await pg("select status || '|' || (delivery->>'unfinished') from public.lesson_plans where id='" + lessonId + "'")) === "partly_delivered|Half of 12");
await d1.screenshot({ path: "/tmp/e2e/14-parent-pathway.png", fullPage: true });
r = await tApi("/start", kidTok, { subject: "maths" });
const tutorOpen = aiSeen.filter(x => x.name === "zivora_tutor_open").at(-1).instructions;
check("The tutor teaches toward the approved pathway and the unfinished lesson", /"approved_programme":\{"unit":"Halves of small numbers"/.test(tutorOpen) && /"unfinished":"Half of 12"/.test(tutorOpen));
await tApi("/" + (await r.json()).id + "/finish", kidTok, {});
r = await plApi("/pathways", tTok2, { student_id: anamta, subject: "Mathematics", change_reason: "More practice needed" });
const pv2 = await r.json();
r = await plApi("/pathways/" + pv2.id + "/review", tTok2, { action: "approve" });
check("The teacher drafts and approves version 2; version 1 is kept as an earlier version",
  r.status === 200 && (await pg("select string_agg(version || ':' || status, ',' order by version) from public.pathway_versions where student_id='" + anamta + "'")) === "1:superseded,2:approved"
  && /previous_approved_pathway":\{.*Halves first/.test(aiSeen.filter(x => x.name === "zivora_pathway").at(-1).input[0].content));
r = await plApi("/pathways/" + pv2.id + "/review", tTok2, { action: "reject" });
check("An approved pathway cannot be reviewed again (409)", r.status === 409, String(r.status));
await d1.evaluate(() => show("reports"));
await d1.waitForSelector("#progressReportsCard form button", { timeout: 15000 });
await d1.evaluate(id => { const f = document.querySelector("#progressReportsCard form"); f.querySelector("select").value = id; f.querySelector("button").click(); }, anamta);
await d1.waitForSelector("#progressReportsCard [data-report]", { timeout: 20000 });
await d1.screenshot({ path: "/tmp/e2e/15-parent-report.png", fullPage: true });
const rep = JSON.parse(await pg("select json_build_object('s',facts->'tutor'->>'sessions','a',facts->'tutor'->>'attempts','w',facts->'wellbeing_flags','sum',content->>'summary')::text from public.progress_reports where student_id='" + anamta + "'"));
const repText = await d1.evaluate(() => document.getElementById("progressReportsCard").innerText);
check("Parent writes a weekly report: the server counts the evidence, the AI writes it up with unknowns", Number(rep.s) >= 4 && Number(rep.a) === 2 && rep.w.includes("Said they felt upset in the tutor.") && repText.includes("Unknown or missing: No retention check yet") && repText.includes("How you can help at home"), JSON.stringify(rep));
r = await plApi("/reports", sB.access_token, { student_id: anamta });
const revPB = await (await plApi("/review", sB.access_token)).json();
check("Another family can neither write nor read Anamta's reports and plans", r.status === 403 && revPB.reports.length === 0 && revPB.pathways.length === 0, String(r.status));
const { data: kPw } = await kid.from("pathway_versions").select("id");
const { data: kRp } = await kid.from("progress_reports").select("id");
check("The child reads no pathways or reports directly", kPw.length === 0 && kRp.length === 0);

// --- Teacher portal part two (migration 026): AI work waits for the teacher, who can edit it first.
const wkId = await pg("select id from public.progress_reports where student_id='" + anamta + "' and kind='weekly' order by created_at desc limit 1");
check("A new report starts as a draft", (await pg("select status from public.progress_reports where id='" + wkId + "'")) === "draft");
const mayDraft = await pg("select gen_random_uuid()");
await pg("insert into public.progress_reports(id,student_id,kind,period_start,period_end,status) values ('" + mayDraft + "','" + mayeda + "','weekly','2026-12-14','2026-12-20','draft')");
const revA2 = await (await plApi("/review", tokenA)).json();
r = await plApi("/reports/" + mayDraft + "/review", tokenA, { action: "approve" });
check("A parent who isn't the teacher reads no draft report, only that one is waiting, and can't approve it (403)",
  !revA2.reports.some(x => x.id === mayDraft) && revA2.waitingReports.some(x => x.student_id === mayeda) && !revA2.waitingReports.some(x => x.student_id === anamta) && r.status === 403, String(r.status));
await pg("delete from public.progress_reports where id='" + mayDraft + "'");
await d1.evaluate(() => show("reports"));
await sleep(2000);   // let the tab's own reload finish, so the editor isn't replaced while it opens
await d1.evaluate(() => window.ZivoraPlans.load());
await d1.waitForSelector('[data-report="' + wkId + '"] [data-edit="report"]', { timeout: 20000 });
await d1.evaluate(id => document.querySelector('[data-report="' + id + '"] [data-edit="report"]').click(), wkId);
await d1.waitForSelector('[data-report="' + wkId + '"] [data-plan-editor] textarea[data-edit-field="summary"]', { timeout: 10000 });
await d1.$eval('[data-report="' + wkId + '"] [data-plan-editor] textarea[data-edit-field="summary"]', t => { t.value = "A calm week of halves, checked by the teacher."; });
await d1.evaluate(id => document.querySelector('[data-report="' + id + '"] [data-plan-editor] [data-edit-save]').click(), wkId);
await d1.waitForSelector('[data-report="' + wkId + '"] [data-edited]', { timeout: 15000 });
const edRep = JSON.parse(await pg("select json_build_object('s',content->>'summary','ai',ai_content->>'summary','by',edited_by,'keys',(select count(*) from jsonb_object_keys(content)))::text from public.progress_reports where id='" + wkId + "'"));
check("The teacher edits the draft report on the page; the AI's first version is kept beside it, with the same headings",
  edRep.s === "A calm week of halves, checked by the teacher." && Boolean(edRep.ai) && edRep.ai !== edRep.s && edRep.by === aId && edRep.keys === 11, JSON.stringify(edRep));
await d1.evaluate(id => document.querySelector('[data-report="' + id + '"] [data-report-approve]').click(), wkId);
await d1.waitForFunction(id => document.querySelector('[data-report="' + id + '"]') && !document.querySelector('[data-report="' + id + '"] [data-report-approve]'), { timeout: 15000 }, wkId);
check("The teacher approves the report for parents", (await pg("select status || '|' || (reviewed_by='" + aId + "') from public.progress_reports where id='" + wkId + "'")) === "approved|true");
r = await plApi("/reports/" + wkId + "/edit", tTok2, { content: { summary: "late" } });
check("An approved report can't be edited or reviewed again (409)", r.status === 409 && (await plApi("/reports/" + wkId + "/review", tTok2, { action: "reject" })).status === 409, String(r.status));
r = await plApi("/pathways", tTok2, { student_id: anamta, subject: "Mathematics", change_reason: "Try a slower pace" });
const pv3 = await r.json();
r = await plApi("/pathways/" + pv3.id + "/edit", sB.access_token, { content: { overview: "x" } });
const rPvEdit = await plApi("/pathways/" + pv3.id + "/edit", tTok2, { content: { overview: "Slower, with more practice", units: [] } });
check("The teacher edits a pathway draft before approving, the AI's version kept; another family can't (403)", r.status === 403 && rPvEdit.status === 200
  && (await pg("select (content->>'overview') || '|' || (ai_content is not null)::text || '|' || jsonb_array_length(content->'units') from public.pathway_versions where id='" + pv3.id + "'")) === "Slower, with more practice|true|0", r.status + "," + rPvEdit.status);
await plApi("/pathways/" + pv3.id + "/review", tTok2, { action: "reject", note: "Keep version 2" });
r = await plApi("/lessons", tTok2, { pathway_id: pv2.id });
const ls2 = await r.json();
r = await plApi("/lessons/" + ls2.id + "/edit", kidTok, { plan: { objective: "x" } });
const rLsEdit = await plApi("/lessons/" + ls2.id + "/edit", tTok2, { plan: { objective: "Halves with real fruit", duration_minutes: 30, teaching_steps: ["Cut an apple", "", "Share it"] } });
check("The teacher edits a planned lesson (empty lines dropped, the AI's plan kept); the child can't (403)", r.status === 403 && rLsEdit.status === 200
  && (await pg("select (plan->>'objective') || '|' || jsonb_array_length(plan->'teaching_steps') || '|' || (ai_plan is not null)::text from public.lesson_plans where id='" + ls2.id + "'")) === "Halves with real fruit|2|true", r.status + "," + rLsEdit.status);
await plApi("/lessons/" + ls2.id + "/delivery", tTok2, { status: "delivered", taught: "Halves with fruit" });
// Check-in requests: the teacher asks; the child sees only the subject; starting it closes the request.
r = await api("/requests", tTok2, { student_id: anamta, subject: "Life skills", note: "Money with coins" });
const ask1 = await r.json();
const rDup = await api("/requests", tTok2, { student_id: anamta, subject: "Life skills" });
const rAskB = await api("/requests", sB.access_token, { student_id: anamta, subject: "Life skills" });
const rAskKid = await api("/requests", kidTok, { student_id: anamta, subject: "Creativity" });
check("The teacher asks Anamta for a Life skills check-in; one open request per subject; another family and the child can't (403)",
  r.status === 201 && ask1.status === "open" && rDup.status === 409 && rAskB.status === 403 && rAskKid.status === 403, [r.status, rDup.status, rAskB.status, rAskKid.status].join());
const mineAsk = await (await api("/mine", kidTok)).json();
check("The child sees which subject the teacher asked for, and not the note", mineAsk.subjects.find(x => x.name === "Life skills")?.askedByTeacher === true
  && mineAsk.subjects.filter(x => x.askedByTeacher).length === 1 && !JSON.stringify(mineAsk).includes("coins"));
const { data: kReq } = await kid.from("checkin_requests").select("id");
check("The child reads no request directly", (kReq || []).length === 0);
const revReq = await (await api("/review", tokenA)).json();
check("The parent sees the open request", revReq.requests.some(x => x.id === ask1.id && x.status === "open"));
r = await api("/start", kidTok, { subject: "life" });
const lifeCi = await r.json();
check("Starting the check-in closes the request and links it", r.status === 201 && (await pg("select status || '|' || (ai_assessment_id='" + lifeCi.id + "') from public.checkin_requests where id='" + ask1.id + "'")) === "done|true", String(r.status));
r = await api("/requests", tTok2, { student_id: anamta, subject: "Mathematics", after_assessment_id: checkInId });
const ask2 = await r.json();
const rWrong = await api("/requests", tTok2, { student_id: anamta, subject: "English", after_assessment_id: checkInId });
r = await api("/requests/" + ask2.id + "/cancel", tTok2, {});
check("A re-check after a reviewed check-in is recorded as one, must match its subject, and the teacher can cancel it",
  ask2.kind === "re-check" && rWrong.status === 400 && r.status === 200 && (await pg("select status from public.checkin_requests where id='" + ask2.id + "'")) === "cancelled", rWrong.status + "," + r.status);

// --- Teacher portal part three (migration 027): the teacher's mastery decisions.
const decApi = (path, token, body) => fetch(APP + "/api/mastery" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : undefined });
const sk1 = JSON.parse(await pg("select json_build_object('subject',subject,'key',skill_key,'status',status)::text from public.skill_progress where student_id='" + anamta + "' and status in ('Developing','Supported understanding','Demonstrated independently') order by skill_key limit 1"));
const rUp = await decApi("/" + anamta + "/decisions", tTok2, { subject: sk1.subject, skill_key: sk1.key, decision: "lower", teacher_status: "Secure mastery", reason: "She can do it" });
const rNoWhy = await decApi("/" + anamta + "/decisions", tTok2, { subject: sk1.subject, skill_key: sk1.key, decision: "lower", teacher_status: "Introduced" });
const rDecB = await decApi("/" + anamta + "/decisions", sB.access_token, { subject: sk1.subject, skill_key: sk1.key, decision: "confirm" });
const rDecKid = await decApi("/" + anamta + "/decisions", kidTok, { subject: sk1.subject, skill_key: sk1.key, decision: "confirm" });
check("A level can't be raised by hand or lowered without a reason (400); another family and the child can't decide (403)",
  rUp.status === 400 && rNoWhy.status === 400 && rDecB.status === 403 && rDecKid.status === 403, [rUp.status, rNoWhy.status, rDecB.status, rDecKid.status].join());
r = await decApi("/" + anamta + "/decisions", tTok2, { subject: sk1.subject, skill_key: sk1.key, decision: "lower", teacher_status: "Introduced", reason: "Needed the number line every time" });
const mRevA = await (await decApi("/review", tokenA)).json();
const sk1Row = mRevA.skills.find(x => x.student_id === anamta && x.subject === sk1.subject && x.skill_key === sk1.key);
check("The teacher lowers a level with a reason; the parent sees the teacher's level and the evidence's level kept",
  r.status === 201 && sk1Row?.status === "Introduced" && sk1Row?.ai_status === sk1.status && sk1Row?.teacher_decision?.reason === "Needed the number line every time", r.status + " " + JSON.stringify(sk1) + " " + JSON.stringify(sk1Row));
await d1.evaluate(() => show("assessments"));
await sleep(2000);   // let the tab's own reload finish first
await d1.evaluate(() => window.ZivoraMasteryReview.load());
await d1.waitForSelector('[data-mastery-learner="Anamta"] [data-decision="lower"]', { timeout: 20000 });
await d1.evaluate(k => { const d = document.querySelector('[data-mastery-learner="Anamta"] [data-decide="' + k + '"]'); d.open = true; d.querySelector("[data-decide-confirm]").click(); }, sk1.subject + "|" + sk1.key);
await d1.waitForFunction(() => !document.querySelector('[data-mastery-learner="Anamta"] [data-decision="lower"]') && document.querySelector('[data-mastery-learner="Anamta"] [data-decision="confirm"]'), { timeout: 15000 });
check("The teacher confirms the evidence's level on the page; the earlier decision is kept as history",
  (await pg("select string_agg(decision, ',' order by created_at) from public.mastery_decisions where student_id='" + anamta + "'")) === "lower,confirm"
  && (await d1.$eval('[data-mastery-learner="Anamta"] [data-decide="' + sk1.subject + "|" + sk1.key + '"]', d => d.textContent)).includes("lowered to Introduced"));

// --- Teacher portal part four (migration 028): support plans and the teacher's journal.
const tSup = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await tSup.auth.signInWithPassword({ email: "teacher@example.com", password: "Test-pass-123" });
const { data: plan1, error: planErr } = await tSup.from("support_plans").insert({ student_id: anamta, subject: "Mathematics", skill: "Halves", gap: "3 tries at halves of odd numbers, none right on her own", plan: "Paper strips, then a re-check", follow_up_on: "2026-12-30" }).select("id,status,created_by").single();
const { error: planB } = await userB.from("support_plans").insert({ student_id: anamta, subject: "Mathematics", gap: "x" });
const { error: planA } = await userA.from("support_plans").insert({ student_id: mayeda, subject: "Mathematics", gap: "x" });
check("The teacher starts a support plan, stamped as theirs; another family and a parent who isn't the teacher can't", !planErr && plan1.status === "open" && plan1.created_by === tId && Boolean(planB) && Boolean(planA), String(planErr?.message));
await tSup.from("support_plan_steps").insert({ plan_id: plan1.id, kind: "practice", body: "Ten minutes with paper strips" });
const { error: closeNoWhy } = await tSup.from("support_plans").update({ status: "closed" }).eq("id", plan1.id);
const { data: aPlans } = await userA.from("support_plans").select("id").eq("student_id", anamta);
const { data: aSteps } = await userA.from("support_plan_steps").select("body").eq("student_id", anamta);
const { data: kPlans } = await kid.from("support_plans").select("id");
check("A plan can't close without an outcome; the parent reads the plan and its steps; the child reads none",
  Boolean(closeNoWhy) && (aPlans || []).length === 1 && (aSteps || [])[0]?.body === "Ten minutes with paper strips" && (kPlans || []).length === 0, String(closeNoWhy?.message));
const { error: jErr } = await tSup.from("journal_entries").insert({ student_id: anamta, area: "communication", observed_on: "2026-12-20", what_happened: "Explained halves to her brother with a chapati", interpretation: "Growing confidence with halves" });
const { error: jFuture } = await tSup.from("journal_entries").insert({ student_id: anamta, area: "communication", observed_on: "2099-01-01", what_happened: "x" });
const { error: jParent } = await userA.from("journal_entries").insert({ student_id: mayeda, area: "academic", observed_on: "2026-12-20", what_happened: "x" });   // parent A doesn't teach Mayeda
check("The teacher writes a journal note, with what happened kept apart from what it means; no future dates; a parent who isn't the teacher can't write in it",
  !jErr && Boolean(jFuture) && Boolean(jParent) && (await pg("select author_id || '|' || interpretation from public.journal_entries where student_id='" + anamta + "'")) === tId + "|Growing confidence with halves", [jErr?.message, jFuture?.message, jParent?.message].join(" / "));

// --- Monthly reports and the teacher's comment (parent portal part four, migration 025)
r = await plApi("/reports", tokenA, { student_id: anamta, kind: "monthly", week_of: "2026-12-15" });
const monthly = await r.json();
const mInstr = aiSeen.filter(x => x.name === "zivora_progress_report").at(-1).instructions;
check("A monthly report covers the whole month and asks the AI for the month's development",
  r.status === 201 && monthly.period_start === "2026-12-01" && monthly.period_end === "2026-12-31" && /monthly progress report/.test(mInstr) && /retention/.test(mInstr)
  && (await pg("select kind from public.progress_reports where id='" + monthly.id + "'")) === "monthly", JSON.stringify(monthly));
r = await plApi("/reports/" + monthly.id + "/comment", tTok2, { comment: "Lovely progress with halves this month." });
check("Anamta's teacher adds a comment, kept apart from the AI's report", r.status === 200 && (await pg("select teacher_comment from public.progress_reports where id='" + monthly.id + "'")) === "Lovely progress with halves this month.");
r = await plApi("/reports/" + monthly.id + "/comment", sB.access_token, { comment: "x" });
const mayedaRep = await pg("select gen_random_uuid()");
await pg("insert into public.progress_reports(id,student_id,kind,period_start,period_end) values ('" + mayedaRep + "','" + mayeda + "','weekly','2026-12-14','2026-12-20')");
const rNotTeacher = await plApi("/reports/" + mayedaRep + "/comment", tokenA, { comment: "x" });
check("Another family, and a parent who isn't the learner's teacher, cannot comment (403)", r.status === 403 && rNotTeacher.status === 403
  && (await pg("select coalesce(teacher_comment,'none') from public.progress_reports where id='" + mayedaRep + "'")) === "none", r.status + "," + rNotTeacher.status);
await pg("delete from public.progress_reports where id='" + mayedaRep + "'");
await d1.evaluate(() => show("reports"));
await d1.waitForFunction(id => document.querySelector('[data-report="' + id + '"] [data-teacher-comment]')?.innerText.includes("Lovely progress"), { timeout: 20000 }, monthly.id);
const mCard = await d1.$eval('[data-report="' + monthly.id + '"]', c => c.innerText);
check("The report page shows the month, says the AI wrote it, and shows the teacher's comment separately", /December 2026 \(monthly\)/.test(mCard) && mCard.includes("Written by the AI") && mCard.includes("Teacher's comment"), mCard.slice(0, 200));

// --- My children on the parent dashboard (parent portal part two)
await d2.reload();
await d2.waitForSelector("#myChildren [data-child-tab]", { timeout: 20000 });
const childTabs = await d2.$$eval("#myChildren [data-child-tab]", bs => bs.map(b => b.dataset.childTab).sort().join(","));
check("My children is the first card on the parent's home screen, with a tab for each of the family's children only", childTabs === "Anamta,Hoorab,Mayeda", childTabs);
await d2.waitForSelector('#myChildren [data-child-tab="Anamta"] [data-zv-avatar] img, #myChildren [data-child-tab="Anamta"] [data-zv-avatar] svg', { timeout: 20000 });
check("The parent sees Anamta's avatar on her tab, and none for children who haven't made one", await d2.evaluate(() => document.querySelector('#myChildren [data-child-tab="Anamta"]').innerText.trim() === "Anamta"
  && !document.querySelector('#myChildren [data-child-tab="Hoorab"] [data-zv-avatar]')));
await d6.click('[data-menu="students"]');
await d6.waitForFunction(() => document.querySelector('#myStudents [data-student-tab="Anamta"] [data-zv-avatar] :is(img, svg)') && document.querySelector('#myStudents [data-student-profile="Anamta"] [data-zv-avatar] :is(img, svg)'), { timeout: 20000 });
check("Her teacher sees her avatar on My students and on her profile", true);
await d2.evaluate(() => document.querySelector('#myChildren [data-child-tab="Anamta"]').click());
await d2.waitForFunction(() => document.querySelector('#myChildren [data-child-subjects="Anamta"]'), { timeout: 15000 });
const childText = await d2.$eval("#myChildren", d => d.innerText);
const mathsLine = await d2.$eval('#myChildren [data-child-subject="Mathematics"]', d => d.innerText);
check("My children draws a bar for each subject with evidence, with a colour key", await d2.evaluate(() => Boolean(document.querySelector('#myChildren [data-child-subject="Mathematics"] .subjectbar svg')) && Boolean(document.querySelector('#myChildren [data-child-subjects] .zlegend'))));
check("Anamta's page shows each subject's levels from her evidence, the active pathway, the weekly report and the tutor's next step, with no percentages and no conversation",
  !mathsLine.includes("Not assessed yet") && /right on their own/.test(mathsLine) && childText.includes("Mathematics: version 2, active programme")
  && childText.includes("Latest:") && childText.includes("with the tutor") && childText.includes("Science") && !/%/.test(childText) && !childText.includes("Zivora:"), mathsLine);
await d2.screenshot({ path: "/tmp/e2e/15b-my-children.png", fullPage: false });
const ideaText = await d2.$$eval('#myChildren [data-home-idea]', rows => rows.map(r => r.innerText).join("|"));
check("Ideas for home come from the latest report and say the AI wrote them", ideaText.includes("Share snacks in halves") && ideaText.includes("written by the AI"), ideaText);
await d2.evaluate(() => [...document.querySelectorAll('#myChildren [data-home-idea] button')].find(b => b.textContent === "We did this").click());
await d2.waitForSelector('#myChildren [data-home-idea] textarea', { timeout: 10000 });
await d2.type('#myChildren [data-home-idea] textarea', "She halved the apples on her own.");
await d2.evaluate(() => [...document.querySelectorAll('#myChildren [data-home-idea] button')].find(b => b.textContent === "Tell the teacher").click());
await d2.waitForFunction(() => document.getElementById("myChildren").innerText.includes("Sent to the teacher"), { timeout: 15000 });
check("A parent marks a home idea done and the note goes to the teacher in Messages",
  (await pg("select count(*) from public.family_messages where student_id='" + anamta + "' and body like 'Home activity done: Share snacks in halves%She halved the apples on her own.'")) === "1");
check("The assigned teacher sees the learner's tutor sessions", revT.sessions.length === 3 && revT.sessions.every(x => x.student_id === anamta));

// Parent's other device picks up the child's reflection
await d2.reload();
await sleep(7000);
check("Parent dashboard shows the reflection the learner wrote", ((await local(d2))["zivora-reflections"] || "").includes("Fractions are parts"));

// The learner opening the parent dashboard address is sent to her own space
const before = await pg("select count(*) from public.family_app_state");
await d5.goto(APP);
await d5.waitForFunction(() => location.pathname === "/learner.html" && document.getElementById("hello")?.textContent === "Hello, Anamta!", { timeout: 15000 });
check("A learner opening the parent dashboard is sent to her own space, nothing uploaded", (await pg("select count(*) from public.family_app_state")) === before);

// --- Voice chat: the learner talks to Zivora and hears replies (docs/VOICE.md)
{
  await d5.waitForSelector('#menu [data-go="learn"]', { visible: true, timeout: 15000 });
  await d5.click('#menu [data-go="learn"]');
  await d5.waitForSelector("#voiceBar", { visible: true, timeout: 15000 });
  const vToken = (await kid.auth.signInWithPassword({ email: "anamta-a@learners.zivora.invalid", password: "Kid-pass-7" })).data.session.access_token;
  const vApi = (path, token, body, type) => fetch(APP + "/api/voice" + path, { method: "POST", headers: { "Content-Type": type || "application/json", Authorization: "Bearer " + token }, body });
  r = await vApi("/speak", tokenA, JSON.stringify({ text: "Hello" }));
  const r2 = await vApi("/transcribe", tokenA, Buffer.alloc(4000), "audio/webm");
  const r3 = await fetch(APP + "/api/voice/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Hello" }) });
  check("Voice is for learners only: a parent gets 403, no sign-in 401", r.status === 403 && r2.status === 403 && r3.status === 401, [r.status, r2.status, r3.status].join());
  r = await vApi("/transcribe?lang=ur", vToken, Buffer.alloc(4000, 1), "audio/webm;codecs=opus");
  const heard = await r.json();
  check("A learner's Urdu recording comes back as Urdu text", r.status === 200 && heard.text === "پندرہ" && audioSeen.at(-1).lang === "ur" && audioSeen.at(-1).model === "gpt-transcribe", JSON.stringify(heard));
  r = await vApi("/transcribe", vToken, "<script>", "text/html");
  check("Only audio is accepted (415)", r.status === 415, String(r.status));

  // In the browser, with a pretend microphone: an Urdu spoken answer in a check-in.
  await d5.evaluate(() => document.querySelector('#voiceBar [data-lang="ur"]').click());
  await d5.click('#menu [data-go="checkins"]');
  await d5.waitForSelector('#checkInSubjects button[data-subject="coding"]:not([disabled])', { timeout: 15000 });
  const spokeBefore = audioSeen.filter(a => a.kind === "speak").length;
  await d5.click('#checkInSubjects button[data-subject="coding"]');
  await d5.waitForFunction(() => document.querySelectorAll("#checkInMessages .bubble").length >= 2, { timeout: 15000 });
  await d5.waitForFunction(() => !document.getElementById("checkInMic").hidden, { timeout: 5000 });
  await d5.click("#checkInMic");
  await sleep(1500);
  await d5.click("#checkInMic");
  await d5.waitForFunction(() => document.getElementById("checkInAnswer").value === "پندرہ", { timeout: 15000 });
  check("Tapping the microphone, talking and tapping again puts what she said in the answer box to check", true);
  const nB = await d5.evaluate(() => document.querySelectorAll("#checkInMessages .bubble").length);
  await d5.click("#checkInSend");
  await d5.waitForFunction(k => document.querySelectorAll("#checkInMessages .bubble").length > k + 1, { timeout: 15000 }, nB);
  await sleep(500);
  const turnSeen = aiSeen.filter(x => x.name === "zivora_turn").at(-1);
  const cq = JSON.parse(turnSeen.input[0].content).current_question;
  check("The check-in guide is told the answer was spoken in Urdu, and the voice rules", cq.answered_aloud === true && cq.child_chose_urdu === true && /Never mark down\s+spelling/.test(turnSeen.instructions));
  const vRow = await pg("select (items->0->>'spoken') || '|' || (items->0->>'lang') || '|' || (select string_agg(t->>'via', ',') from jsonb_array_elements(transcript) t where t->>'role'='user') from public.ai_assessments where student_id='" + anamta + "' and subject=(select subject from public.ai_assessments where student_id='" + anamta + "' order by started_at desc limit 1)");
  check("The spoken answer is saved as text marked spoken; no recording is stored", vRow === "true|ur|voice" && (await pg("select count(*) from information_schema.columns where table_schema='public' and data_type='bytea'")) === "0", vRow);
  check("Zivora's questions are read aloud to her (greeting, then the next question)", audioSeen.filter(a => a.kind === "speak").length >= spokeBefore + 2 && audioSeen.at(-1).instructions.includes("Urdu"));
  check("Read-aloud uses the Realtime voice (gpt-realtime-2.1-mini, coral), told to read word for word", audioSeen.at(-1).model === "gpt-realtime-2.1-mini" && audioSeen.at(-1).voice === "coral" && audioSeen.at(-1).instructions.includes("word for word"), audioSeen.at(-1).model);
  check("Her spoken answer shows a microphone, and every Zivora message has a Listen button", await d5.evaluate(() =>
    [...document.querySelectorAll("#checkInMessages .bubble.me")].some(b => b.textContent.includes("🎤")) &&
    [...document.querySelectorAll("#checkInMessages .bubble.zivora")].every(b => b.querySelector("button.say"))));
  const spokeN = audioSeen.filter(a => a.kind === "speak").length;
  await d5.evaluate(() => document.querySelector("#checkInMessages .bubble.zivora button.say").click());
  await sleep(800);
  check("Pressing Listen reads that message aloud again", audioSeen.filter(a => a.kind === "speak").length === spokeN + 1);
  await d5.click("#checkInPause");

  // The tutor: what she says is sent straight away and labelled for the AI.
  await d5.evaluate(() => document.querySelector('#voiceBar [data-lang="en"]').click());
  await pg("update public.tutor_sessions set started_at = started_at - interval '1 day' where student_id='" + anamta + "'");   // today's limit is used up by now
  await d5.reload();
  await d5.waitForSelector('#menu [data-go="learn"]', { visible: true, timeout: 15000 });
  await d5.click('#menu [data-go="learn"]');
  await d5.waitForSelector('#tutorSubjects button[data-subject="creativity"]:not([disabled])', { timeout: 15000 });
  await d5.click('#tutorSubjects button[data-subject="creativity"]');
  await d5.waitForFunction(() => document.querySelectorAll("#tutorMessages .bubble").length >= 1, { timeout: 15000 });
  const nT = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
  await d5.click("#tutorMic");
  await sleep(1500);
  await d5.click("#tutorMic");
  await d5.waitForFunction(k => document.querySelectorAll("#tutorMessages .bubble").length > k + 1, { timeout: 15000 }, nT);
  const tSeen = aiSeen.filter(x => x.name === "zivora_tutor_turn").at(-1);
  check("A spoken tutor message is sent straight away and the tutor knows it was spoken", tSeen.input.at(-1).content === "[spoken] 15" && /Voice and language/.test(tSeen.instructions));
  const tRow = await pg("select (select string_agg(t->>'via', ',') from jsonb_array_elements(transcript) t where t->>'role'='user') || '|' || coalesce(evidence->-1->>'spoken','') from public.tutor_sessions where student_id='" + anamta + "' and status='open'");
  check("The tutor session keeps the message as text marked spoken, and its evidence says spoken", tRow === "voice|true", tRow);
  await d5.screenshot({ path: "/tmp/e2e/16-voice-tutor.png", fullPage: true });
  await d5.evaluate(() => document.getElementById("readAloud").click());
  const offN = audioSeen.filter(a => a.kind === "speak").length;
  const nT2 = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
  await d5.type("#tutorText", "4");
  await d5.click("#tutorSend");
  await d5.waitForFunction(k => document.querySelectorAll("#tutorMessages .bubble").length > k + 1, { timeout: 15000 }, nT2);
  await sleep(500);
  check("With \"Zivora reads to me\" off, replies are not read aloud", audioSeen.filter(a => a.kind === "speak").length === offN);
  await d5.click("#tutorFinish");
  await d5.waitForFunction(() => !document.getElementById("tutorDone").hidden, { timeout: 15000 });

  // Spoken English (docs/SPOKEN_ENGLISH.md): a role-play lesson by stage, and
  // "say it like me" sentences checked for pronunciation by (stand-in) Azure.
  await pg("update public.tutor_sessions set started_at = started_at - interval '1 day' where student_id='" + anamta + "'");
  const spMine = await (await tApi("/mine", vToken)).json();
  check("Spoken English is a lesson in Learn with Zivora, with pronunciation checks switched on", spMine.subjects.some(x => x.key === "spoken" && x.name === "Spoken English" && x.spoken) && spMine.pronunciation === true);
  await d5.click("#tutorBack");
  // Back reloads the subject list, so wait for the new buttons before tapping one.
  await sleep(1500);
  await d5.waitForSelector('#tutorSubjects button[data-subject="spoken"]:not([disabled])', { timeout: 15000 });
  await d5.evaluate(() => document.querySelector('#tutorSubjects button[data-subject="spoken"]').click());
  await d5.waitForSelector("#tutorMessages .sayit [data-say-it-mic]", { visible: true, timeout: 15000 });
  const spOpen = aiSeen.filter(x => x.name === "zivora_spoken_open").at(-1);
  check("The speaking coach is told about today's role-play scene for her English stage, and gets the Speaking and listening goals",
    /spoken English lesson: a speaking coach/.test(spOpen.instructions) && /"spoken_english":\{"english_stage":[1-5],"stage_from":"[^"]+","todays_scene":\{"title":"[^"]+"/.test(spOpen.instructions)
    && /reading\.speaking\.1\.1/.test(spOpen.instructions) && !/reading\.comprehension/.test(spOpen.instructions), spOpen.instructions.slice(0, 120));
  check("The lesson shows the sentence to say back and the Spoken English buttons", await d5.evaluate(() =>
    document.querySelector("#tutorMessages .sayit strong.line")?.textContent === "I would like three mangoes please"
    && ["slowly", "urdu_help", "new_scene"].every(k => !document.querySelector('#tutorQuick button[data-quick="' + k + '"]').hidden)));
  const spRow = await pg("select id from public.tutor_sessions where student_id='" + anamta + "' and status='open' and subject='Spoken English'");
  r = await fetch(APP + "/api/tutor-sessions/" + spRow + "/say-it?msg=0", { method: "POST", headers: { "Content-Type": "audio/wav", Authorization: "Bearer " + tokenA }, body: Buffer.alloc(20000) });
  const r2s = await fetch(APP + "/api/tutor-sessions/" + spRow + "/say-it?msg=5", { method: "POST", headers: { "Content-Type": "audio/wav", Authorization: "Bearer " + vToken }, body: Buffer.alloc(20000) });
  check("Only the learner can send a say-it recording, and only for a sentence Zivora gave (403, 400)", r.status === 403 && r2s.status === 400, r.status + "," + r2s.status);
  const nS = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
  await d5.click("#tutorMessages .sayit [data-say-it-mic]");
  await sleep(1500);
  await d5.click("#tutorMessages .sayit [data-say-it-mic]");
  await d5.waitForFunction(k => document.querySelectorAll("#tutorMessages .bubble").length > k + 1, { timeout: 15000 }, nS);
  const az = azureSeen.at(-1) || {};
  check("Her recording goes to Azure once as 16 kHz WAV with the key and Zivora's own sentence", azureSeen.length === 1 && az.key === "test-azure" && az.riff === "RIFF" && az.rate === 16000
    && /audio\/wav; codecs=audio\/pcm; samplerate=16000/.test(az.type) && az.params.ReferenceText === "I would like three mangoes please" && az.params.GradingSystem === "HundredMark" && /language=en-US/.test(az.url), JSON.stringify({ ...az, params: undefined }));
  const pronRow = await pg("select (t->'pron'->>'overall') || '|' || (t->'pron'->'practise'->>0) || '|' || (t->>'via') from public.tutor_sessions s, jsonb_array_elements(s.transcript) t where s.id='" + spRow + "' and t ? 'pron'");
  check("The scores are saved on her message for the parent and teacher (no recording kept)", pronRow === "71|three|voice", pronRow);
  const spTurn = aiSeen.filter(x => x.name === "zivora_spoken_turn").at(-1).input.at(-1).content;
  check("The tutor hears which word to practise, without any score, and answers with a tip", spTurn.includes('[pronunciation check of "I would like three mangoes please": words to practise: three; hardest sounds: three (sound th)') && !/71|68|32/.test(spTurn), spTurn);
  const kidSees = await d5.evaluate(() => document.getElementById("tutorMessages").innerText);
  check("She sees what Zivora heard and a friendly tip, never a score", kidSees.includes("I would like tree mangoes please.") && kidSees.includes("put your tongue between your teeth") && !/\b(71|68|80|100)\b|accuracy|fluency/i.test(kidSees));
  await d5.type("#tutorText", "Thank you");
  const nS2 = await d5.evaluate(() => document.querySelectorAll("#tutorMessages .bubble").length);
  await d5.click("#tutorSend");
  await d5.waitForFunction(k => document.querySelectorAll("#tutorMessages .bubble").length > k + 1 && document.querySelector("#tutorMessages .sayit strong.line")?.textContent === "Thank you very much", { timeout: 15000 }, nS2);
  check("Only the newest say-it card stays on the page", (await d5.$$("#tutorMessages .sayit")).length === 1);
  await d5.screenshot({ path: "/tmp/e2e/16b-spoken-english.png", fullPage: true });
  await d5.click("#tutorFinish");
  await d5.waitForFunction(() => !document.getElementById("tutorDone").hidden, { timeout: 15000 });
  const spSkill = await pg("select subject || '|' || skill_key from public.skill_progress where student_id='" + anamta + "' and skill_key='reading.speaking.1.1'");
  check("Spoken English evidence counts toward English, under the Speaking and listening goal", spSkill === "English|reading.speaking.1.1", spSkill);
  await d1.evaluate(() => window.ZivoraTutorReview.load());
  await d1.waitForFunction(() => document.getElementById("tutorSessions")?.innerText.includes("Spoken English"), { timeout: 15000 });
  await d1.evaluate(() => document.querySelectorAll("#tutorSessions details").forEach(x => { x.open = true; }));
  const pSp = await d1.evaluate(() => document.getElementById("tutorSessions").innerText);
  check("The parent sees the sentence, what she said and the pronunciation scores", pSp.includes("Say it like me: I would like three mangoes please")
    && pSp.includes('Pronunciation check of "I would like three mangoes please": overall 71, accuracy 68, fluency 80, completeness 100 (out of 100); to practise: three'));
}

// Sign out, new password, remove login
await d5.click("#learnerSignOut");
await d5.waitForSelector("#learnerUsername", { visible: true, timeout: 15000 });
check("Learner can sign out", (await d5.evaluate(() => document.getElementById("spaceView").hidden)) === true);
r = await fetch(APP + "/api/learner-logins/" + anamta + "/password", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA }, body: JSON.stringify({ password: "New-pass-8" }) });
const oldPw = await kid.auth.signInWithPassword({ email: "anamta-a@learners.zivora.invalid", password: "Kid-pass-7" });
const newPw = await kid.auth.signInWithPassword({ email: "anamta-a@learners.zivora.invalid", password: "New-pass-8" });
check("Parent can set a new password; the old one stops working", r.status === 200 && Boolean(oldPw.error) && !newPw.error, String(r.status));
r = await fetch(APP + "/api/learner-logins/" + anamta, { method: "DELETE", headers: { Authorization: "Bearer " + tokenA } });
const gone = await kid.auth.signInWithPassword({ email: "anamta-a@learners.zivora.invalid", password: "New-pass-8" });
check("Removing a login stops sign-in and keeps her records", r.status === 200 && Boolean(gone.error)
  && (await pg("select count(*) from public.students where display_name='Anamta' and profile_id is null")) === "1"
  && (await pg("select count(*) from public.learner_reflections where learned='Fractions are parts of a whole'")) === "1", String(r.status));

// --- Observations: what a parent or teacher saw away from the screen (migration 015)
await d1.evaluate(() => { show("assessments"); return window.ZivoraMasteryReview.load(); });
await d1.waitForSelector('[data-observation-form="' + anamta + '"]', { timeout: 15000 });
await d1.evaluate(id => {
  const f = document.querySelector('[data-observation-form="' + id + '"]');
  f.closest("details").open = true;
  const [subject, objective, result, support] = f.querySelectorAll("select");
  subject.value = "English"; subject.dispatchEvent(new Event("change"));
  objective.value = "reading.word_reading.1.1"; result.value = "correct"; support.value = "independent";
  f.querySelector("textarea").value = "Read a page aloud without help";
  f.querySelector("button[type=submit]").click();
}, anamta);
await d1.waitForFunction(() => document.querySelector("[data-observation]")?.textContent.includes("Read a page aloud"), { timeout: 15000 });
check("A parent who teaches the child records an observation from the dashboard, stamped as the teacher", (await pg("select recorder_role || '|' || (recorded_by='" + aId + "') from public.observations where objective_id='reading.word_reading.1.1'")) === "teacher|true");
const obsSkill = await pg("select status || '|' || (evidence->0->>'source') from public.skill_progress where student_id='" + anamta + "' and skill_key='reading.word_reading.1.1'");
check("The observation counts toward the skill, shown as seen by an adult, and is not mastery on its own", /^(Introduced|Developing|Supported understanding|Demonstrated independently)\|observation$/.test(obsSkill), obsSkill);
const obsBody = { objective_id: "reading.word_reading.1.1", observed_on: new Date().toISOString().slice(0, 10), result: "correct", support: "independent" };
const tokB = (await userB.auth.getSession()).data.session.access_token;
r = await fetch(APP + "/api/mastery/" + anamta + "/observations", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokB }, body: JSON.stringify(obsBody) });
check("Another family's parent cannot record an observation for Anamta (403)", r.status === 403, String(r.status));
r = await fetch(APP + "/api/mastery/" + anamta + "/observations", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA }, body: JSON.stringify({ ...obsBody, objective_id: "maths.made_up.1.1" }) });
check("An observation must name a framework skill (400)", r.status === 400, String(r.status));
const { data: kObs } = await kid.from("observations").select("id");
check("The child cannot read observations", (kObs || []).length === 0);

// --- Sign out clears the shared device
await d1.evaluate(() => [...document.querySelectorAll("#zivoraCloudBadge button")].find(b => b.textContent === "Sign out").click());
await d1.waitForSelector("#zivoraEmail", { timeout: 15000 });
const after = await local(d1); check("Signing out removes the family's records from the device", !after["zivora-assessments"] && !after["zivora-mastery"] && !after["zivora-growth-points-v21"], Object.keys(after).join(","));

// --- An existing family asked to agree to a new notice version
await pg("delete from public.consents");
const d7 = await newDevice();
await d7.goto(APP);
await signIn(d7, "parent.a@example.com");
await d7.waitForSelector("#zivoraAgree", { timeout: 15000 });
check("A parent who has not agreed to the current notice sees it before the dashboard", (await d7.$eval("#zivoraPrivacyNotice", n => n.innerText)).includes("OpenAI") && !(await d7.$("#zivoraCloudBadge")));
await d7.click("#zivoraAgree");
await d7.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
check("Agreeing records it and opens the dashboard", (await pg("select count(*) from public.consents where profile_id='" + aId + "'")) === "1");

// --- The academy admin login, kept outside every family (owner decision 22 Dec 2026)
const admId = await mkUser("academy.admin@example.com");
await pg("insert into public.profiles(id,display_name,role,admin_level,organisation_id) select '" + admId + "','Academy admin','admin','owner',organisation_id from public.profiles where id='" + aId + "'");
const dAdm = await newDevice();
await dAdm.goto(APP);
await dAdm.waitForSelector("#zivoraEmail", { timeout: 15000 });
check("The main sign-in links to the admin sign-in", Boolean(await dAdm.$('#zivoraAdminLink[href="/admin.html"]')));
check("The main sign-in links to the teacher sign-in", Boolean(await dAdm.$('#zivoraTeacherSignInLink[href="/teacher.html"]')));
await signIn(dAdm, "academy.admin@example.com");
await dAdm.waitForSelector("#familyList [data-family]", { timeout: 20000 });
check("The admin login, in no family, opens the admin page and is not asked to set up a family",
  new URL(dAdm.url()).pathname === "/admin.html" && (await pg("select count(*) from public.family_members where profile_id='" + admId + "'")) === "0");
const famText = await dAdm.$eval("#familyList", n => n.innerText);
check("The admin page lists every family with its learners and guardians",
  famText.includes("Family A") && famText.includes("Family B") && famText.includes("Anamta") && famText.includes("Family A parent"), famText.slice(0, 200));
check("A learner's name is shown as text, never run as page code", famText.includes("Bilal O'Test <b>") && !(await dAdm.$("#familyList td b")));
const accText = await dAdm.$eval("#accountRows", n => n.innerText);
check("The accounts list shows the admin with no family and leaves out children's logins",
  /Academy admin\s+admin\s+None/.test(accText) && !accText.includes("student"), accText);
const famB = await pg("select id from public.family_groups where name='Family B'");
await dAdm.type('form[data-add-learner="' + famB + '"] input[type=text]', "Zara Test");
await dAdm.$eval('form[data-add-learner="' + famB + '"] input[type=date]', i => { i.value = "2018-04-05"; });
await dAdm.click('form[data-add-learner="' + famB + '"] button[type=submit]');
await dAdm.waitForFunction(() => document.getElementById("familyList").innerText.includes("Zara Test"), { timeout: 15000 });
const zara = await pg("select id || '|' || coalesce(date_of_birth::text,'') from public.students where display_name='Zara Test' and family_id='" + famB + "'");
check("The admin adds a learner to a family, with a birth date", zara.endsWith("|2018-04-05"), zara);
const zaraId = zara.split("|")[0];
await dAdm.$eval('tr[data-learner="' + zaraId + '"] input[type=date]', i => { i.value = "2018-04-06"; });
await dAdm.evaluate(id => document.querySelector('tr[data-learner="' + id + '"] button').click(), zaraId);
await sleep(2500);
check("The admin changes a learner's birth date", (await pg("select date_of_birth from public.students where id='" + zaraId + "'")) === "2018-04-06");
check("The admin page has no button that deletes a learner", await dAdm.$$eval("#familyList button", bs => bs.every(b => !/delete|remove/i.test(b.textContent))));
check("The admin page links to teacher review", Boolean(await dAdm.$('a[href="/teacher.html"]')));

// People management (migration 017, /api/admin): invite a family, add a teacher, link, archive.
// A sign-up link is followed by the test, then its one-time session is opened on a new device.
async function openLink(link) {
  const loc = (await fetch(link, { redirect: "manual" })).headers.get("location") || "";
  const d = await newDevice();
  await d.goto(APP + "/#" + (loc.split("#")[1] || ""));
  return d;
}
async function linkFromPage() {
  await dAdm.waitForFunction(() => !document.getElementById("linkBox").hidden, { timeout: 15000 });
  return dAdm.$eval("#linkText", i => i.value);
}
await dAdm.type("#familyEmail", "parent.c@example.com");
await dAdm.type("#familyName", "Family C");
await dAdm.click("#inviteFamily");
const famLink = await linkFromPage();
check("The admin makes a sign-up link for a new family", /\/verify\?/.test(famLink) && (await pg("select family_name from public.zivora_invites where email='parent.c@example.com'")) === "Family C");
await dAdm.waitForSelector('[data-pending="parent.c@example.com"]', { timeout: 15000 });
check("The new family shows as invited but not set up", true);
const dC = await openLink(famLink);
await dC.waitForSelector("#zivoraNewPassword", { timeout: 20000 });
await dC.type("#zivoraNewPassword", "Family-C-pass-1");
await dC.type("#zivoraNewPassword2", "Family-C-pass-1");
await dC.click("#zivoraSetPassword");
await dC.waitForSelector("#zivoraCreateFamily", { timeout: 20000 });
check("The invited parent chooses their own password and reaches family setup", !(await dC.evaluate(() => location.hash)));
const cSignIn = await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "parent.c@example.com", password: "Family-C-pass-1" });
check("Their new password works", !cSignIn.error);
await dC.browserContext().close();
let rA = await fetch(APP + "/api/admin/invites/link", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (await (async () => { const c = createClient(URL_SB, ANON, { auth: { persistSession: false } }); return (await c.auth.signInWithPassword({ email: "academy.admin@example.com", password: "Test-pass-123" })).data.session.access_token; })()) }, body: JSON.stringify({ email: "parent.c@example.com" }) });
check("No new sign-up link for someone who has already signed in (409)", rA.status === 409, String(rA.status));
rA = await fetch(APP + "/api/admin/invites", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokB }, body: JSON.stringify({ kind: "family", email: "x@example.com", name: "X" }) });
check("A parent cannot invite anyone (403)", rA.status === 403, String(rA.status));

await dAdm.type("#teacherEmail", "teacher.new@example.com");
await dAdm.type("#teacherName", "Ms New Teacher");
await dAdm.click("#addTeacher");
const tLink = await linkFromPage();
const newT = await pg("select p.id || '|' || p.role || '|' || (select count(*) from public.family_members fm where fm.profile_id=p.id) from public.profiles p join auth.users u on u.id=p.id where u.email='teacher.new@example.com'");
check("The admin adds a teacher account, in no family", newT.endsWith("|teacher|0"), newT);
const newTid = newT.split("|")[0];
const dT = await openLink(tLink);
await dT.waitForSelector("#zivoraNewPassword", { timeout: 20000 });
await dT.type("#zivoraNewPassword", "Teacher-pass-1");
await dT.type("#zivoraNewPassword2", "Teacher-pass-1");
await dT.click("#zivoraSetPassword");
await dT.waitForFunction(() => location.pathname === "/teacher.html", { timeout: 20000 });
check("The new teacher chooses a password and lands on the teacher page", true);
await dT.browserContext().close();

await dAdm.waitForSelector('tr[data-learner="' + zaraId + '"] select', { timeout: 15000 });
await dAdm.select('tr[data-learner="' + zaraId + '"] select', newTid);
await dAdm.waitForFunction(id => [...document.querySelectorAll('[data-teachers="' + id + '"] .chip')].some(c => c.textContent.includes("Ms New Teacher")), { timeout: 15000 }, zaraId);
check("The admin links the teacher to a learner", (await pg("select count(*) from public.teacher_assignments where teacher_profile_id='" + newTid + "' and student_id='" + zaraId + "'")) === "1");
await dAdm.click('[data-teachers="' + zaraId + '"] [data-remove-teacher="' + newTid + '"]');
await dAdm.waitForFunction(id => ![...document.querySelectorAll('[data-teachers="' + id + '"] .chip')].some(c => c.textContent.includes("Ms New Teacher")), { timeout: 15000 }, zaraId);
check("The admin removes the link", (await pg("select count(*) from public.teacher_assignments where teacher_profile_id='" + newTid + "'")) === "0");
const { error: bLink } = await userB.from("teacher_assignments").insert({ teacher_profile_id: newTid, student_id: zaraId });
check("A parent cannot link a teacher", Boolean(bLink));
// A teacher login without email: the admin makes it with a username and a password.
await dAdm.type("#tlName", "Ms Quran");
await dAdm.type("#tlUsername", "ms.quran");
await dAdm.type("#tlPassword", "Quran-pass-1");
await dAdm.type("#tlPassword2", "Quran-pass-1");
await dAdm.click("#makeTeacherLogin");
await dAdm.waitForSelector('#teacherLoginList [data-teacher-login="ms.quran"]', { timeout: 20000 });
const qtId = await pg("select id from auth.users where email='ms.quran@teachers.zivora.invalid'");
check("The admin makes a teacher login with a username, no email, and the password is never shown back",
  (await pg("select role || '|' || display_name from public.profiles where id='" + qtId + "'")) === "teacher|Ms Quran"
  && !(await dAdm.$eval("#adminView", d => d.innerText)).includes("Quran-pass-1"));
await dAdm.type("#tlName", "Someone");
await dAdm.type("#tlUsername", "ms.quran");
await dAdm.type("#tlPassword", "Other-pass-1");
await dAdm.type("#tlPassword2", "Other-pass-1");
await dAdm.click("#makeTeacherLogin");
await dAdm.waitForFunction(() => document.getElementById("inviteMsg").textContent.includes("taken"), { timeout: 15000 });
check("A username that's taken is refused", (await pg("select count(*) from auth.users where email='ms.quran@teachers.zivora.invalid'")) === "1");
await dAdm.$eval("#tlName", i => { i.value = ""; });
await dAdm.$eval("#tlUsername", i => { i.value = ""; });
await dAdm.$eval("#tlPassword", i => { i.value = ""; });
await dAdm.$eval("#tlPassword2", i => { i.value = ""; });
await dAdm.click('#teacherLoginList [data-teacher-login="ms.quran"] [data-action="reset-password"]');
await dAdm.type('[data-reset-new="' + qtId + '"]', "Quran-pass-2");
await dAdm.type('[data-reset-again="' + qtId + '"]', "Quran-pass-2");
await dAdm.click('[data-reset-save="' + qtId + '"]');
await dAdm.waitForFunction(id => document.querySelector('[data-reset-msg="' + id + '"]')?.textContent.includes("Saved"), { timeout: 15000 }, qtId);
{
  const t1 = createClient(URL_SB, ANON, { auth: { persistSession: false } });
  const oldPw = await t1.auth.signInWithPassword({ email: "ms.quran@teachers.zivora.invalid", password: "Quran-pass-1" });
  const newPw = await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "ms.quran@teachers.zivora.invalid", password: "Quran-pass-2" });
  check("The admin resets the teacher's password: the new one works and the old one stops", Boolean(oldPw.error) && !newPw.error);
  const rT = await fetch(APP + "/api/admin/teachers/logins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokB }, body: JSON.stringify({ name: "X", username: "sneaky", password: "Sneaky-pass-1" }) });
  check("A parent can't make a teacher login (403)", rT.status === 403 && (await pg("select count(*) from auth.users where email='sneaky@teachers.zivora.invalid'")) === "0", String(rT.status));
}
// A Quran-only teacher (045): the admin links her to Anamta for Quran only.
await dAdm.waitForSelector('tr[data-learner="' + anamta + '"] select[aria-label^="Add a Quran-only teacher"]', { timeout: 20000 });
await dAdm.select('tr[data-learner="' + anamta + '"] select[aria-label^="Add a Quran-only teacher"]', qtId);
await dAdm.waitForSelector('[data-teachers="' + anamta + '"] [data-quran-teacher="' + qtId + '"]', { timeout: 15000 });
check("The admin makes Ms Quran Anamta's Quran-only teacher, shown as Quran only", (await pg("select count(*) from public.quran_teachers where teacher_profile_id='" + qtId + "' and student_id='" + anamta + "'")) === "1"
  && (await dAdm.$eval('[data-teachers="' + anamta + '"] [data-quran-teacher="' + qtId + '"]', c => c.textContent)).includes("Ms Quran (Quran only)")
  && !(await dAdm.$eval('tr[data-learner="' + anamta + '"] select[aria-label^="Add a teacher"]', s => [...s.options].map(o => o.value))).includes(qtId)
  && (await pg("select count(*) from public.teacher_assignments where teacher_profile_id='" + qtId + "'")) === "0");
const { error: bQuranLink } = await userB.from("quran_teachers").insert({ teacher_profile_id: qtId, student_id: zaraId });
check("A parent cannot link a Quran teacher", Boolean(bQuranLink));

await dAdm.click('tr[data-learner="' + zaraId + '"] [data-action="archive"]');
await dAdm.waitForSelector('tr[data-learner="' + zaraId + '"] [data-action="restore"]', { timeout: 15000 });
check("The admin archives a learner, keeping the row", (await pg("select enrolment_status from public.students where id='" + zaraId + "'")) === "withdrawn");
const { data: bKids2 } = await userB.from("students").select("display_name,enrolment_status");
check("The family can still see the archived learner's record", (bKids2 || []).some(k => k.display_name === "Zara Test" && k.enrolment_status === "withdrawn"));
const { error: bArch } = await userB.from("students").update({ enrolment_status: "active" }).eq("id", zaraId);
check("A parent cannot restore an archived learner", Boolean(bArch) || (await pg("select enrolment_status from public.students where id='" + zaraId + "'")) === "withdrawn");
await dAdm.click('tr[data-learner="' + zaraId + '"] [data-action="restore"]');
await dAdm.waitForSelector('tr[data-learner="' + zaraId + '"] [data-action="archive"]', { timeout: 15000 });
check("The admin restores the learner", (await pg("select enrolment_status from public.students where id='" + zaraId + "'")) === "active");

// Resetting a learner's password from the admin page (owner asked 24 Dec 2026).
// The admin types the new password; the server never sends it back.
rA = await fetch(APP + "/api/learner-logins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokB }, body: JSON.stringify({ student_id: zaraId, username: "zara-b", password: "Zara-pass-1" }) });
check("Family B's parent makes a login for Zara", rA.status === 201, String(rA.status));
await dAdm.reload();
await dAdm.waitForSelector('tr[data-learner="' + zaraId + '"] [data-action="reset-password"]', { timeout: 20000 });
check("The admin page shows the username a learner signs in with", (await dAdm.$eval('[data-login="' + zaraId + '"]', c => c.innerText)).includes("Username: zara-b"));
check("A learner with no login has no reset button", (await pg("select count(*) from public.learner_logins where student_id='" + anamta + "'")) === "0" && Boolean(await dAdm.$('tr[data-learner="' + anamta + '"]')) && !(await dAdm.$('tr[data-learner="' + anamta + '"] [data-action="reset-password"]')));
await dAdm.click('tr[data-learner="' + zaraId + '"] [data-action="reset-password"]');
await dAdm.type('[data-reset-new="' + zaraId + '"]', "Zara-new-2");
await dAdm.type('[data-reset-again="' + zaraId + '"]', "Zara-new-3");
await dAdm.click('[data-reset-save="' + zaraId + '"]');
await dAdm.waitForFunction(id => document.querySelector('[data-reset-msg="' + id + '"]').textContent.includes("don't match"), { timeout: 15000 }, zaraId);
const zaraSignIn = pw => createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "zara-b@learners.zivora.invalid", password: pw });
check("Two passwords that don't match are refused on the page, and nothing changes", !(await zaraSignIn("Zara-pass-1")).error);
await dAdm.$eval('[data-reset-again="' + zaraId + '"]', i => { i.value = ""; });
await dAdm.type('[data-reset-again="' + zaraId + '"]', "Zara-new-2");
await dAdm.click('[data-reset-save="' + zaraId + '"]');
await dAdm.waitForFunction(id => document.querySelector('[data-reset-msg="' + id + '"]').textContent.startsWith("Saved."), { timeout: 15000 }, zaraId);
const resetText = await dAdm.$eval('tr[data-learner="' + zaraId + '"]', r => r.innerText);
check("The admin resets Zara's password: the new one works and the old one stops", !(await zaraSignIn("Zara-new-2")).error && Boolean((await zaraSignIn("Zara-pass-1")).error));
check("The page says it is saved, names the username, and never shows the password",
  resetText.includes("now signs in as zara-b") && !resetText.includes("Zara-new-2") && (await dAdm.$eval('[data-reset-new="' + zaraId + '"]', i => i.value)) === "", resetText);
const admTok = (await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.signInWithPassword({ email: "academy.admin@example.com", password: "Test-pass-123" })).data.session.access_token;
rA = await fetch(APP + "/api/admin/learners/" + zaraId + "/password", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + admTok }, body: JSON.stringify({ password: "abc" }) });
check("A password under 6 characters is refused (400)", rA.status === 400, String(rA.status));
rA = await fetch(APP + "/api/admin/learners/" + zaraId + "/password", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokB }, body: JSON.stringify({ password: "Parent-try-1" }) });
check("A parent cannot use the admin's reset (403), even for their own child", rA.status === 403 && !(await zaraSignIn("Zara-new-2")).error, String(rA.status));
rA = await fetch(APP + "/api/admin/learners/logins", { headers: { Authorization: "Bearer " + tokB } });
check("A parent cannot list learner usernames through the admin page (403)", rA.status === 403, String(rA.status));
rA = await fetch(APP + "/api/admin/learners/" + famB + "/password", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + admTok }, body: JSON.stringify({ password: "Not-a-learner-1" }) });
check("Only a learner's login can be reset (a non-learner id gets 404)", rA.status === 404, String(rA.status));

// The admin dashboard (/api/admin/summary): totals, what waits for review, wellbeing alerts, AI use.
await dAdm.reload();
await dAdm.waitForSelector('[data-tile="families"]', { timeout: 20000 });
const tileNum = id => dAdm.$eval('[data-tile="' + id + '"] b', b => Number(b.textContent.replace(/,/g, "")));
check("The dashboard counts the families", (await tileNum("families")) === Number(await pg("select count(*) from public.family_groups")));
check("The dashboard counts active learners", (await tileNum("learners")) === Number(await pg("select count(*) from public.students where enrolment_status <> 'withdrawn'")));
const waitingDb = Number(await pg("select count(*) from public.ai_assessments where status='awaiting_review'"));
const waitingText = await dAdm.$eval('[data-dash="checkins"]', p => p.textContent);
check("The dashboard shows the check-ins waiting for approval", waitingDb ? waitingText.startsWith(waitingDb + " check-in") : waitingText.startsWith("No check-ins"), waitingText + " / " + waitingDb);
const wellText = await dAdm.$eval("#dashWellbeing", d => d.innerText);
check("Wellbeing alerts this week name the learner, without the child's words", /stopped/.test(wellText) && !/upset/i.test(wellText), wellText);
check("AI use this month is counted", /^[1-9][\d,]* check-ins and \d+ tutor sessions, [1-9][\d,]* AI calls/.test(await dAdm.$eval('[data-dash="ai"]', p => p.textContent)));
check("Without prices set, the dashboard doesn't guess a cost", (await dAdm.$eval('[data-dash="cost"]', p => p.textContent)).startsWith("Cost shows once"));
rA = await fetch(APP + "/api/admin/summary", { headers: { Authorization: "Bearer " + tokB } });
check("A parent cannot read the academy dashboard (403)", rA.status === 403, String(rA.status));

// Privacy and records (migration 018): agreements, the change record without values, no tutor conversations for the admin.
await dAdm.waitForSelector("#consentRows [data-consent]", { timeout: 20000 });
const consentText = await dAdm.$eval("#consentRows", t => t.innerText);
check("The admin sees who agreed to the privacy notice", consentText.includes("Family A") && consentText.includes("(current)"), consentText.slice(0, 120));
const changesText = await dAdm.$eval("#changeRows", t => t.innerText);
check("The admin sees recent changes to learner records", /Learner details (added|changed)/.test(changesText) && (await dAdm.$$("#changeRows [data-change]")).length > 0, changesText.slice(0, 160));
check("The change record shows fields, never their values", !changesText.includes("2018-04-0"), changesText.slice(0, 160));
check("The change record leaves out tutor conversations", !changesText.includes("Tutor session"));
const admClient = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await admClient.auth.signInWithPassword({ email: "academy.admin@example.com", password: "Test-pass-123" });
const { data: admTutor } = await admClient.from("tutor_sessions").select("id");
const tutorTotal = Number(await pg("select count(*) from public.tutor_sessions"));
check("The admin cannot read children's tutor conversations", tutorTotal > 0 && (admTutor || []).length === 0, tutorTotal + " / " + (admTutor || []).length);
const { data: admTutorAudit } = await admClient.from("audit_log").select("id").eq("table_name", "tutor_sessions");
check("The admin cannot read tutor conversations through the change record either", (admTutorAudit || []).length === 0);
const { data: parentTutor } = await userA.from("tutor_sessions").select("id");
check("Parents still read their own children's tutor sessions", (parentTutor || []).length > 0);

// Classes and timetable (migration 019).
await dAdm.type("#newClassName", "Juniors");
await dAdm.click("#addClass");
await dAdm.waitForSelector("#classList [data-class]", { timeout: 15000 });
const classId = await dAdm.$eval("#classList [data-class]", d => d.dataset.class);
check("The admin adds a class", (await pg("select name from public.class_groups where id='" + classId + "'")) === "Juniors");
for (const kid of [zaraId, anamta]) {
  await dAdm.select('[data-class="' + classId + '"] select[aria-label^="Add a learner"]', kid);
  await dAdm.waitForSelector('[data-class="' + classId + '"] [data-member="' + kid + '"]', { timeout: 15000 });
}
check("The admin puts learners from two families in the class", (await pg("select count(*) from public.class_group_members where group_id='" + classId + "'")) === "2");
const slotForm = '[data-add-slot="' + classId + '"]';
await dAdm.type(slotForm + ' input[aria-label="Subject"]', "Mathematics");
await dAdm.select(slotForm + ' select[aria-label="Day"]', "1");
await dAdm.$eval(slotForm + ' input[aria-label="Start time"]', i => { i.value = "09:00"; });
await dAdm.select(slotForm + ' select[aria-label="Teacher"]', newTid);
await dAdm.click(slotForm + ' button[type=submit]');
await dAdm.waitForSelector('[data-slots="' + classId + '"] [data-slot]', { timeout: 15000 });
check("The admin adds a weekly session with a teacher", (await dAdm.$eval('[data-slots="' + classId + '"]', d => d.innerText)).includes("Monday 09:00 to 09:45: Mathematics (Ms New Teacher)"));
await dAdm.type(slotForm + ' input[aria-label="Subject"]', "English");
await dAdm.select(slotForm + ' select[aria-label="Day"]', "1");
await dAdm.$eval(slotForm + ' input[aria-label="Start time"]', i => { i.value = "09:30"; });
await dAdm.click(slotForm + ' button[type=submit]');
await dAdm.waitForFunction(() => document.getElementById("classMsg").textContent.includes("already has a session"), { timeout: 15000 });
check("A clashing session for the same class is refused", (await pg("select count(*) from public.timetable_slots where group_id='" + classId + "'")) === "1");
// A join link for an online class (043): only an https Zoom or Google Meet link.
await dAdm.type('[data-join-url="' + classId + '"]', "https://zoom.us.example.com/j/1");
await dAdm.click('[data-join-form="' + classId + '"] button[type=submit]');
await dAdm.waitForFunction(() => document.getElementById("classMsg").textContent.includes("Zoom or Google Meet link"), { timeout: 15000 });
check("A look-alike join link is refused on the admin page", (await pg("select coalesce(join_url, '') from public.class_groups where id='" + classId + "'")) === "");
await dAdm.$eval('[data-join-url="' + classId + '"]', i => { i.value = ""; });
await dAdm.type('[data-join-url="' + classId + '"]', "https://meet.google.com/abc-defg-hij");
await dAdm.click('[data-join-form="' + classId + '"] button[type=submit]');
await dAdm.waitForFunction(() => document.getElementById("classMsg").textContent.includes("Tick the days"), { timeout: 15000 });
check("A join link without its days is refused on the admin page", (await pg("select coalesce(join_url, '') from public.class_groups where id='" + classId + "'")) === "");
// The Join button shows all day on the ticked days (044): tick today (Pakistan time).
const joinDay = await pg("select extract(isodow from now() at time zone 'Asia/Karachi')::int");
await dAdm.click('[data-join-days="' + classId + '"] [data-join-day="' + joinDay + '"]');
await dAdm.click('[data-join-form="' + classId + '"] button[type=submit]');
await dAdm.waitForFunction(id => document.querySelector('[data-join-url="' + id + '"]')?.value === "https://meet.google.com/abc-defg-hij" && document.querySelector('[data-join-form="' + id + '"] button')?.textContent === "Save link", { timeout: 15000 }, classId);
check("The admin adds the class's Google Meet link and its day", (await pg("select join_url || '|' || array_to_string(join_days, ',') from public.class_groups where id='" + classId + "'")) === "https://meet.google.com/abc-defg-hij|" + joinDay);
const { error: bJoin } = await userB.from("class_groups").update({ join_url: "https://meet.google.com/zzz-zzzz-zzz" }).eq("id", classId).select();
check("A parent cannot change a class's join link", (await pg("select join_url from public.class_groups where id='" + classId + "'")) === "https://meet.google.com/abc-defg-hij", String(bJoin && bJoin.message));
const hForm = "#holidayForm";
await dAdm.type(hForm + ' input[type=text]', "Winter break");
await dAdm.$eval(hForm + ' input[aria-label="From"]', i => { i.value = "2030-12-24"; });
await dAdm.$eval(hForm + ' input[aria-label="To"]', i => { i.value = "2031-01-02"; });
await dAdm.click(hForm + " button[type=submit]");
await dAdm.waitForFunction(() => document.getElementById("holidayList").innerText.includes("Winter break"), { timeout: 15000 });
check("The admin adds a holiday", (await pg("select ends_on from public.holidays where name='Winter break'")) === "2031-01-02");
const { data: bMembers } = await userB.from("class_group_members").select("student_id");
const { data: aMembers } = await userA.from("class_group_members").select("student_id");
check("Each family sees only its own child in the shared class", (bMembers || []).map(m => m.student_id).join() === zaraId && (aMembers || []).map(m => m.student_id).join() === anamta);
const { data: bSlots } = await userB.from("timetable_slots").select("subject");
check("A parent sees their child's class timetable", (bSlots || []).map(x => x.subject).join() === "Mathematics");
const { error: bClass } = await userB.from("class_groups").insert({ name: "Mine" });
check("A parent cannot add a class", Boolean(bClass));
const tClient = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await tClient.auth.signInWithPassword({ email: "teacher.new@example.com", password: "Teacher-pass-1" });
const { data: tSlots } = await tClient.from("timetable_slots").select("subject");
const { data: tMembers } = await tClient.from("class_group_members").select("student_id");
check("The teacher reads their session but no learners they don't teach", (tSlots || []).length === 1 && (tMembers || []).length === 0);
const dTT = await newDevice();
await dTT.goto(APP + "/teacher.html");
await dTT.waitForSelector("#teacherEmail", { timeout: 15000 });
await dTT.type("#teacherEmail", "teacher.new@example.com");
await dTT.type("#teacherPassword", "Teacher-pass-1");
await dTT.click("#teacherSignIn");
await dTT.waitForSelector("#myTimetable", { timeout: 20000 });
check("The teacher page shows My timetable with the next holiday", (await dTT.$eval("#myTimetable", d => d.innerText)).includes("Monday 09:00 to 09:45: Mathematics, Juniors") && (await dTT.$eval("#myTimetable", d => d.innerText)).includes("Winter break"));
await dTT.browserContext().close();
// Curriculum and AI settings, view only.
await dAdm.waitForSelector('#subjectRows [data-subject="Mathematics"]', { timeout: 20000 });
check("The admin sees the ten framework subjects", (await dAdm.$$("#subjectRows [data-subject]")).length === 10);
check("The admin reads the AI tutor's instructions", (await dAdm.$eval("#tutorInstructions", p => p.textContent)).includes("You are Zivora"));
check("The curriculum view has nothing to edit", (await dAdm.$$("#curriculumCard input, #curriculumCard textarea, #curriculumCard select, #curriculumCard button")).length === 0);
rA = await fetch(APP + "/api/admin/curriculum", { headers: { Authorization: "Bearer " + tokB } });
check("A parent cannot read the admin curriculum view (403)", rA.status === 403, String(rA.status));
// Reports: totals only, nobody named or ranked.
await dAdm.waitForSelector('#reportSubjects [data-report-subject="Mathematics"]', { timeout: 20000 });
const mathsRow = await dAdm.$$eval('#reportSubjects [data-report-subject="Mathematics"] td', tds => tds.map(t => t.textContent));
check("The report counts the maths check-ins and approvals", Number(mathsRow[1]) >= 1 && Number(mathsRow[2]) >= 1, mathsRow.join("|"));
const kidNames = (await pg("select string_agg(display_name, '|') from public.students")).split("|");
const reportText = await dAdm.$eval("#reportsCard", d => d.innerText);
check("The reports name no learner", kidNames.filter(n => n.length >= 3).every(n => !reportText.includes(n)), kidNames.join());
await dAdm.$eval("#reportFrom", i => { i.value = "2026-12-10"; });
await dAdm.$eval("#reportTo", i => { i.value = "2026-12-01"; });
await dAdm.click("#reportShow");
await dAdm.waitForFunction(() => document.getElementById("reportMsg").textContent.includes("before the start date"), { timeout: 15000 });
check("A reversed date range is refused with a plain message", true);
rA = await fetch(APP + "/api/admin/reports", { headers: { Authorization: "Bearer " + tokB } });
check("A parent cannot read the admin reports (403)", rA.status === 403, String(rA.status));
// Announcements (migration 020): in the app only, by audience.
async function postNotice(title, body, audience) {
  await dAdm.type("#announceTitle", title);
  await dAdm.type("#announceBody", body);
  await dAdm.select("#announceAudience", audience);
  await dAdm.click("#announcePost");
  await dAdm.waitForFunction(t => document.getElementById("announceList").innerText.includes(t), { timeout: 15000 }, title);
}
await postNotice("Term starts Monday", "Lessons begin at 9 on 4 January.", "families");
await postNotice("Planning day", "Teachers meet on Friday at 4.", "teachers");
check("The admin posts announcements for families and for teachers", (await pg("select count(*) from public.announcements")) === "2");
const { data: bNotes } = await userB.from("announcements").select("title");
check("A parent reads only the families announcement", (bNotes || []).map(n => n.title).join() === "Term starts Monday");
const { data: tNotes } = await tClient.from("announcements").select("title");
check("A teacher reads only the teachers announcement", (tNotes || []).map(n => n.title).join() === "Planning day");
const { error: bNoteErr } = await userB.from("announcements").insert({ title: "Mine", body: "Hi", audience: "everyone" });
check("A parent cannot post an announcement", Boolean(bNoteErr));
const dPB = await newDevice();
await dPB.goto(APP);
await signIn(dPB, "parent.a@example.com");   // parent A agreed to the current notice above
await dPB.waitForSelector("#academyNotices", { timeout: 20000 });
check("The parent dashboard shows the academy's announcement", (await dPB.$eval("#academyNotices", d => d.innerText)).includes("Lessons begin at 9 on 4 January."));
await dPB.browserContext().close();
const dTN = await newDevice();
await dTN.goto(APP + "/teacher.html");
await dTN.waitForSelector("#teacherEmail", { timeout: 15000 });
await dTN.type("#teacherEmail", "teacher.new@example.com");
await dTN.type("#teacherPassword", "Teacher-pass-1");
await dTN.click("#teacherSignIn");
await dTN.waitForSelector("#academyNotices", { timeout: 20000 });
const tNoticeText = await dTN.$eval("#academyNotices", d => d.innerText);
check("The teacher page shows the teachers announcement and not the families one", tNoticeText.includes("Planning day") && !tNoticeText.includes("Term starts Monday"));
await dTN.browserContext().close();
await dAdm.click("[data-remove-notice]");
await dAdm.waitForFunction(() => document.querySelectorAll("#announceList [data-notice]").length === 1, { timeout: 15000 });
check("The admin removes an announcement", (await pg("select count(*) from public.announcements")) === "1");
// Admin levels (migration 021): owner, academic, finance.
await dAdm.waitForSelector('#adminRows [data-admin="' + admId + '"]', { timeout: 20000 });
check("An owner admin sees the admin logins with their own level", (await dAdm.$eval("#adminRows", d => d.innerText)).includes("Owner (you)"));
await dAdm.type("#adminInviteEmail", "finance.admin@example.com");
await dAdm.type("#adminInviteName", "Finance person");
await dAdm.select("#adminInviteLevel", "finance");
await dAdm.click("#addAdmin");
await dAdm.waitForFunction(() => document.getElementById("adminRows").innerText.includes("Finance person"), { timeout: 15000 });
const finId = await pg("select id from public.profiles where display_name='Finance person'");
check("The owner adds a finance admin with a sign-up link", (await pg("select role || '|' || admin_level from public.profiles where id='" + finId + "'")) === "admin|finance" && (await dAdm.$eval("#linkText", i => i.value)).startsWith("http"));
await admin.auth.admin.updateUserById(finId, { password: "Finance-pass-1", email_confirm: true });
const finClient = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await finClient.auth.signInWithPassword({ email: "finance.admin@example.com", password: "Finance-pass-1" });
const { data: finKids } = await finClient.from("students").select("id");
check("A finance admin reads no child's records", (finKids || []).length === 0);
const finTok = (await finClient.auth.getSession()).data.session.access_token;
rA = await fetch(APP + "/api/admin/summary", { headers: { Authorization: "Bearer " + finTok } });
check("A finance admin cannot open the academy's admin numbers (403)", rA.status === 403, String(rA.status));
rA = await fetch(APP + "/api/admin/learners/" + zaraId + "/password", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + finTok }, body: JSON.stringify({ password: "Finance-try-1" }) });
check("A finance admin cannot reset a learner's password (403)", rA.status === 403 && !(await zaraSignIn("Zara-new-2")).error, String(rA.status));
const dFin = await newDevice();
await dFin.goto(APP + "/admin.html");
await dFin.waitForSelector("#adminEmail", { timeout: 15000 });
await dFin.type("#adminEmail", "finance.admin@example.com");
await dFin.type("#adminPassword", "Finance-pass-1");
await dFin.click("#adminSignIn");
await dFin.waitForFunction(() => !document.getElementById("feesCard").hidden && document.querySelectorAll("#feeFamily option").length > 1, { timeout: 20000 });
check("A finance admin sees only the fees section, with no families' learners or records",
  (await dFin.$$eval("#adminView .card", cs => cs.filter(c => !c.hidden).map(c => c.id).join())) === "feesCard" && !(await dFin.$("#familyList [data-family]")));
// Fees inside Zivora (migration 022; owner's choice "Zivora only for now").
async function addFee(title, amount, due) {
  await dFin.select("#feeFamily", famA);
  await dFin.type("#feeTitle", title);
  await dFin.type("#feeAmount", amount);
  await dFin.$eval("#feeDue", (i, d) => { i.value = d; }, due);
  await dFin.click("#feeAdd");
  await dFin.waitForFunction(t => document.getElementById("feeRows").innerText.includes(t), { timeout: 15000 }, title);
}
await addFee("December tuition", "15,000", "2026-12-01");
await addFee("January tuition", "15000", "2030-01-05");
check("A finance admin adds fees for a family", (await pg("select count(*) || '|' || sum(amount) from public.fee_invoices where family_id='" + famA + "'")) === "2|30000.00");
check("The fees card counts what is overdue", (await dFin.$eval("#feeTotals", p => p.textContent)).includes("Rs 15,000 is past its due date"));
const decId = await pg("select id from public.fee_invoices where title='December tuition'");
await dFin.click('[data-fee-paid="' + decId + '"]');
await dFin.waitForFunction(id => (document.querySelector('[data-fee="' + id + '"]')?.innerText || "").includes("Paid"), { timeout: 15000 }, decId);
check("A finance admin marks a fee paid", (await pg("select status from public.fee_invoices where id='" + decId + "'")) === "paid");
await dFin.browserContext().close();
const { data: aFees } = await userA.from("fee_invoices").select("title,status");
const { data: bFees } = await userB.from("fee_invoices").select("title");
check("Each family reads only its own fees", (aFees || []).length === 2 && (bFees || []).length === 0);
const { error: aFeeErr } = await userA.from("fee_invoices").update({ status: "cancelled" }).eq("id", decId).select();
check("A parent cannot change a fee", (await pg("select status from public.fee_invoices where id='" + decId + "'")) === "paid", String(aFeeErr?.message));
const { data: kFees } = await kid.from("fee_invoices").select("id");
check("A child reads no fees", (kFees || []).length === 0);
const dPF = await newDevice();
await dPF.goto(APP);
await signIn(dPF, "parent.a@example.com");
await dPF.waitForSelector("#familyFees", { timeout: 20000 });
const feeText = await dPF.$eval("#familyFees", d => d.innerText);
check("The parent dashboard shows what is still to pay and what was paid", feeText.includes("Rs 15,000 still to pay") && feeText.includes("January tuition") && feeText.includes("December tuition: Rs 15,000, paid"), feeText);
await dPF.browserContext().close();
await dAdm.select('[data-admin-level="' + finId + '"]', "academic");
await dAdm.waitForFunction(() => document.getElementById("adminsMsg").textContent.includes("is now academic"), { timeout: 15000 });
check("The owner changes an admin's level", (await pg("select admin_level from public.profiles where id='" + finId + "'")) === "academic");
const { data: acadKids } = await finClient.from("students").select("id");
check("As an academic admin the same login reads the learners", (acadKids || []).length > 0);
rA = await fetch(APP + "/api/admin/admins", { headers: { Authorization: "Bearer " + finTok } });
check("An academic admin cannot manage admin logins (403)", rA.status === 403, String(rA.status));
rA = await fetch(APP + "/api/admin/invites", { method: "POST", headers: { Authorization: "Bearer " + finTok, "Content-Type": "application/json" }, body: JSON.stringify({ kind: "admin", email: "sneaky.admin@example.com", name: "Sneaky", level: "owner" }) });
check("An academic admin cannot add an owner admin (403)", rA.status === 403, String(rA.status));
rA = await fetch(APP + "/api/admin/admins", { headers: { Authorization: "Bearer " + tokB } });
check("A parent cannot see the admin logins (403)", rA.status === 403, String(rA.status));
await dAdm.browserContext().close();
// A parent who opens the admin page gets a notice and no academy records.
const dPar = await newDevice();
await dPar.goto(APP + "/admin.html");
await dPar.waitForSelector("#adminEmail", { timeout: 15000 });
await dPar.type("#adminEmail", "parent.b@example.com");
await dPar.type("#adminPassword", "Test-pass-123");
await dPar.click("#adminSignIn");
await dPar.waitForFunction(() => !document.getElementById("noticeView").hidden, { timeout: 15000 });
check("A parent who opens the admin page sees only a notice, not the families",
  (await dPar.$eval("#noticeTitle", n => n.textContent)).includes("academy admin") && (await dPar.$$("#familyList [data-family]")).length === 0);
await dPar.browserContext().close();
const { data: bFam } = await userB.from("family_groups").select("name");
check("A parent still reads only their own family through the database", (bFam || []).map(f => f.name).join() === "Family B", JSON.stringify(bFam));
const { error: bAdd } = await userB.from("students").insert({ family_id: famB, display_name: "Not allowed" });
check("A parent still cannot add a learner (admin only)", Boolean(bAdd) && (await pg("select count(*) from public.students where display_name='Not allowed'")) === "0");

// --- Parent portal part three: messages with the teacher, family settings (migration 024, /api/family)
const dPM = await newDevice();
await dPM.goto(APP);
await signIn(dPM, "parent.a@example.com");
await dPM.evaluate(() => show("parentportal"));
await dPM.waitForSelector('#familyMessages [data-message-form="Anamta"]', { timeout: 20000 });
await dPM.evaluate(() => { const d = document.querySelector('#familyMessages [data-messages-for="Anamta"]'); d.open = true;
  const f = d.querySelector("form"); f.querySelector("select").value = "meeting_request"; f.querySelector("textarea").value = "Could we talk about fractions on Friday?"; f.querySelector("button").click(); });
await dPM.waitForFunction(() => document.querySelector('#familyMessages [data-thread="Anamta"]')?.innerText.includes("Could we talk about fractions"), { timeout: 15000 });
check("A parent asks Anamta's teacher for a meeting from the Parent Dashboard tab, stamped as the parent by the database",
  (await pg("select kind || '|' || author_id || '|' || author_role from public.family_messages where body like 'Could we talk%'")) === "meeting_request|" + aId + "|parent and teacher");
const tMsg = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await tMsg.auth.signInWithPassword({ email: "teacher@example.com", password: "Test-pass-123" });
const { data: tSeen } = await tMsg.from("family_messages").select("body").eq("student_id", anamta);
const { error: tReplyErr } = await tMsg.from("family_messages").insert({ student_id: anamta, body: "Friday at 4 works for me." });
check("Anamta's teacher reads it and replies", (tSeen || []).some(m => m.body.includes("fractions on Friday")) && !tReplyErr
  && (await pg("select author_role from public.family_messages where body='Friday at 4 works for me.'")) === "teacher", String(tReplyErr?.message));
const { data: bMsgs } = await userB.from("family_messages").select("id");
const { data: kMsgs } = await kid.from("family_messages").select("id");
const { error: bMsgErr } = await userB.from("family_messages").insert({ student_id: anamta, body: "planted" });
check("Another family and the child read none, and another family cannot write one", (bMsgs || []).length === 0 && (kMsgs || []).length === 0 && Boolean(bMsgErr)
  && (await pg("select count(*) from public.family_messages where body='planted'")) === "0");
const { error: editErr } = await userA.from("family_messages").update({ body: "changed" }).eq("student_id", anamta).select();
// What's new: the teacher's reply shows at the top of the parent's home screen, unless they turn it off.
await dPM.reload();
await dPM.waitForSelector("#whatsNew", { timeout: 20000 });
const newText = await dPM.$eval("#whatsNew", d => d.innerText);
check("What's new shows the teacher's message and the home-ideas message is not counted as the teacher's", /1 new message from the teacher about Anamta/.test(newText), newText);
await dPM.evaluate(() => show("parentportal"));
await dPM.waitForSelector('#familySettings [data-notice-kind="teacher_messages"]', { visible: true, timeout: 15000 });
await dPM.evaluate(() => { document.querySelector('#familySettings [data-notice-kind="teacher_messages"]').checked = false; document.querySelector('#familySettings [data-save-notices]').click(); });
await dPM.waitForFunction(() => document.getElementById("familySettings").innerText.includes("Saved."), { timeout: 15000 });
check("A parent turns off messages in What's new, saved for their own login only",
  (await pg("select teacher_messages::text || '|' || reports::text from public.notice_settings where profile_id='" + aId + "'")) === "false|true");
await dPM.reload();
await sleep(5000);
const newText2 = (await dPM.$("#whatsNew")) ? await dPM.$eval("#whatsNew", d => d.innerText) : "";
check("After that, What's new leaves the teacher's messages out", !newText2.includes("from the teacher"), newText2);
if (newText2) {
  await dPM.click("#whatsNew [data-mark-seen]");
  await dPM.waitForFunction(() => !document.getElementById("whatsNew"), { timeout: 15000 });
}
check("Mark as seen is remembered", newText2 === "" || (await pg("select (last_seen_at is not null)::text from public.notice_settings where profile_id='" + aId + "'")) === "true");
const { data: bNotice } = await userB.from("notice_settings").select("profile_id");
check("Another parent reads no one else's choices", (bNotice || []).length === 0);
check("A message cannot be edited", (await pg("select count(*) from public.family_messages where body='changed'")) === "0", String(editErr?.message));
const dTM = await newDevice();
await dTM.goto(APP + "/teacher.html");
await dTM.waitForSelector("#teacherEmail", { timeout: 15000 });
await dTM.type("#teacherEmail", "teacher@example.com");
await dTM.type("#teacherPassword", "Test-pass-123");
await dTM.click("#teacherSignIn");
await dTM.waitForSelector('#familyMessages [data-messages-for="Anamta"]', { timeout: 20000 });
check("The teacher page shows the family's messages", (await dTM.$eval("#familyMessages", d => d.innerText)).includes("Anamta"));
await dTM.waitForSelector('[data-menu="support"]', { visible: true, timeout: 20000 });   // the page has finished arranging its sections
await dTM.click('[data-menu="support"]');
await dTM.waitForSelector('#supportPlansCard [data-plan]', { visible: true, timeout: 20000 });
check("The teacher page has Support plans with the open plan and its step", (await dTM.$eval("#supportPlansCard", d => d.innerText)).includes("3 tries at halves of odd numbers")
  && (await dTM.$$('#supportPlansCard [data-plan-step="practice"]')).length === 1 && Boolean(await dTM.$('[data-menu="journal"]')));
await dTM.$eval('#supportPlansCard [data-plan] input[aria-label="Outcome"]', i => { i.value = "Halves of odd numbers right on her own twice"; });
await dTM.evaluate(() => document.querySelector("#supportPlansCard [data-close-plan]").click());
await dTM.waitForFunction(() => document.querySelector("#supportPlansCard details"), { timeout: 15000 });
check("The teacher closes the plan with its outcome on the page", (await pg("select status || '|' || outcome from public.support_plans where student_id='" + anamta + "'")) === "closed|Halves of odd numbers right on her own twice");
await dTM.click('[data-menu="journal"]');
await dTM.waitForSelector('#journalCard [data-journal="communication"]', { visible: true, timeout: 15000 });
await dTM.click('[data-menu="students"]');
await dTM.waitForSelector('#myStudents [data-timeline="Anamta"]', { timeout: 20000 });
const tlText = await dTM.$eval('#myStudents [data-timeline="Anamta"]', d => d.textContent);
check("Anamta's learning timeline shows the support plan, the journal note, the mastery decisions and her check-ins", tlText.includes("Support plan closed") && tlText.includes("Journal (communication)") && tlText.includes("confirmed") && tlText.includes("check-in result approved"), tlText.slice(0, 300));
// Learner portal part three: the teacher comments on Anamta's project.
await dTM.click('[data-menu="projects"]');
await dTM.waitForSelector('#learnerWorkCard [data-teacher-project]', { visible: true, timeout: 15000 });
check("Learners' projects shows Anamta's project to her teacher", (await dTM.$eval("#learnerWorkCard", d => d.innerText)).includes("Anamta: Growing beans"));
await dTM.type("#learnerWorkCard [data-comment-for]", "Lovely careful notes! What will you measure next?");
await dTM.click("#learnerWorkCard [data-comment-send]");
await dTM.waitForSelector("#learnerWorkCard [data-project-comment]", { timeout: 15000 });
check("The teacher's comment is stamped as theirs and the family reads it", (await pg("select (c.author_id=u.id)::text || '|' || (c.student_id='" + anamta + "') from public.project_comments c, auth.users u where u.email='teacher@example.com'")) === "true|true"
  && ((await userA.from("project_comments").select("body")).data || []).some(c => c.body.startsWith("Lovely careful notes")));
// Learner portal part four: the teacher writes Anamta a note.
await dTM.click('[data-menu="notes"]');
await dTM.waitForSelector('#learnerNotesCard [data-teacher-note]', { visible: true, timeout: 15000 });
check("Notes for learners shows the task Anamta ticked", (await dTM.$eval("#learnerNotesCard", d => d.innerText)).includes("ticked done"));
await dTM.type("#learnerNotesCard [data-note-body]", "Super coin counting! Next, can you make 50 rupees two ways?");
await dTM.click("#learnerNotesCard [data-note-send]");
await dTM.waitForFunction(() => document.querySelectorAll("#learnerNotesCard [data-teacher-note]").length === 2, { timeout: 15000 });
check("The teacher's note is stamped as theirs, for Anamta, and the family reads it", (await pg("select (n.author_id=u.id)::text || '|' || (n.student_id='" + anamta + "') || '|' || n.kind from public.learner_notes n, auth.users u where u.email='teacher@example.com' and n.body like 'Super coin%'")) === "true|true|note"
  && ((await userA.from("learner_notes").select("body")).data || []).length === 2);
await dTM.click('#learnerNotesCard [data-teacher-note] [data-note-withdraw]');
await dTM.waitForFunction(() => document.getElementById("learnerNotesCard").innerText.includes("taken back"), { timeout: 15000 });
check("The teacher can take a note back; its words stay as written", (await pg("select withdrawn::text || '|' || body from public.learner_notes where body like 'Super coin%'")) === "true|Super coin counting! Next, can you make 50 rupees two ways?");

// --- The teaching resource library (033): add a worksheet with a file, share it with Anamta.
writeFileSync("/tmp/e2e/halves.pdf", "%PDF-1.4\n% Halves worksheet for the test\n%%EOF\n");
await dTM.click('[data-menu="library"]');
await dTM.waitForSelector('#resourcesCard [data-add-resource]', { visible: true, timeout: 15000 });
await dTM.click('#resourcesCard [data-add-resource]');
await dTM.waitForSelector('#resourcesCard [data-new-resource]', { visible: true, timeout: 10000 });
await dTM.type('#resourcesCard [data-new-resource] input[aria-label="Title"]', "Halves with paper strips");
await dTM.type('#resourcesCard [data-new-resource] input[aria-label="Skill"]', "Halves");
await dTM.type('#resourcesCard [data-new-resource] input[aria-label="Web link"]', "https://example.org/halves");
await (await dTM.$('#resourcesCard [data-new-resource] input[type=file]')).uploadFile("/tmp/e2e/halves.pdf");
await dTM.click('#resourcesCard [data-new-resource] button[type=submit]');
await dTM.waitForFunction(() => [...document.querySelectorAll("#resourcesCard [data-resource]")].some(c => c.innerText.includes("Halves with paper strips") && c.querySelector("[data-resource-download]")), { timeout: 20000 });
const resId = await pg("select id from public.teaching_resources where title='Halves with paper strips'");
check("A teacher adds a worksheet with a link and a PDF; the server keeps the file under the resource and the database stamps who added it",
  (await pg("select kind || '|' || file_type || '|' || (file_path like id::text || '/%')::text || '|' || (created_by = (select id from auth.users where email='teacher@example.com'))::text from public.teaching_resources where id='" + resId + "'")) === "worksheet|application/pdf|true|true");
await dTM.evaluate(id => {
  const c = document.querySelector('#resourcesCard [data-resource="' + id + '"]');
  const sel = c.querySelector("[data-share-form] select");
  sel.value = [...sel.options].find(o => o.textContent === "Anamta").value;
  c.querySelector('[data-share-form] input').value = "Try the first page";
  c.querySelector("[data-share]").click();
}, resId);
await dTM.waitForSelector('#resourcesCard [data-resource="' + resId + '"] [data-resource-share="' + anamta + '"]', { timeout: 15000 });
check("The teacher shares it with Anamta, with a note", (await pg("select note from public.resource_shares where resource_id='" + resId + "' and student_id='" + anamta + "'")) === "Try the first page");
// A fresh sign-in for Parent A: the earlier session is over an hour old by now.
const pA = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await pA.auth.signInWithPassword({ email: "parent.a@example.com", password: "Test-pass-123" });
const tokPA = (await pA.auth.getSession()).data.session.access_token;
const tLibTok = (await (async () => { const c = createClient(URL_SB, ANON, { auth: { persistSession: false } }); await c.auth.signInWithPassword({ email: "teacher@example.com", password: "Test-pass-123" }); return (await c.auth.getSession()).data.session.access_token; })());
const upload = (tok, bytes, name) => fetch(APP + "/api/resources/" + resId + "/file", { method: "POST", body: bytes, headers: { "Content-Type": "application/octet-stream", "X-File-Name": name, ...(tok ? { Authorization: "Bearer " + tok } : {}) } });
let rr = await upload(tLibTok, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]), "game.exe");
check("A program is refused as a resource file (400)", rr.status === 400, String(rr.status));
rr = await upload(tokPA, Buffer.from("%PDF-1.4"), "mine.pdf");
check("A parent cannot attach a file to a teacher's resource (403)", rr.status === 403, String(rr.status));
const fileGet = tok => fetch(APP + "/api/resources/" + resId + "/file", { headers: tok ? { Authorization: "Bearer " + tok } : {} });
rr = await fileGet(tokPA);
const fileBody = rr.ok ? await rr.text() : "";
check("Anamta's parent downloads the shared file, as a download", rr.status === 200 && fileBody.startsWith("%PDF-1.4") && /^attachment;/.test(rr.headers.get("content-disposition") || ""), String(rr.status));
check("Another family cannot download it, and nor can someone signed out", (await fileGet(tokB)).status === 404 && (await fileGet(null)).status === 401);
const { data: aRes } = await pA.from("teaching_resources").select("title");
const { data: bRes } = await userB.from("teaching_resources").select("title");
const { data: bShares } = await userB.from("resource_shares").select("id");
const { error: bResErr } = await userB.from("teaching_resources").insert({ title: "Planted", kind: "link", subject: "Mathematics", url: "https://example.org" });
// Parent A is also Anamta's teacher, so reads the whole library; a parent who teaches no one (Parent B) can't add to it.
check("Anamta's parent reads the resource shared with her; another family reads none; a parent who teaches no one cannot add to the library",
  (aRes || []).some(x => x.title === "Halves with paper strips") && (bRes || []).length === 0 && (bShares || []).length === 0 && Boolean(bResErr), String(bResErr?.message));
// --- My workload (034): the week, a parent meeting, leave and teaching hours.
const tVId = await pg("select id from auth.users where email='teacher@example.com'");
const wday = await pg("select extract(isodow from (now() at time zone 'Asia/Karachi'))::int");
await pg("insert into public.class_groups(id,name) values ('0f300000-0000-4000-8000-000000000001','Workload class')");
await pg("insert into public.timetable_slots(group_id,subject,weekday,starts_at,minutes,teacher_profile_id) values ('0f300000-0000-4000-8000-000000000001','Science'," + wday + ",'07:00',50,'" + tVId + "')");
await dTM.reload();
await dTM.waitForSelector('[data-menu="workload"]', { visible: true, timeout: 20000 });
await dTM.click('[data-menu="workload"]');
await dTM.waitForSelector('#workloadCard [data-workload-hours]', { visible: true, timeout: 20000 });
check("My workload draws the week's hours as a bar chart", await dTM.evaluate(() => document.querySelectorAll("#workloadCard [data-workload-chart] svg rect").length >= 1));
const wText = await dTM.$eval("#workloadCard", d => d.innerText);
check("My workload shows this week's class session and its teaching hours", wText.includes("07:00 · 50 min · Science (Workload class)") && wText.includes("50 min of class sessions this week"), wText.slice(0, 300));
const tomorrow = await pg("select ((now() at time zone 'Asia/Karachi')::date + 1)::text");
await dTM.evaluate(d => {
  const f = document.querySelector("#workloadCard [data-new-meeting]");
  f.closest("details").open = true;
  f.querySelector('select[aria-label="Learner"]').value = [...f.querySelector('select[aria-label="Learner"]').options].find(o => o.textContent === "Anamta").value;
  f.querySelector('input[aria-label="Meeting date"]').value = d;
  f.querySelector('input[aria-label="Meeting time"]').value = "16:30";
  f.querySelector('input[aria-label="What it\'s about"]').value = "Fractions progress";
  f.querySelector('textarea[aria-label="Notes"]').value = "Bring the halves worksheet";
  f.querySelector("button[type=submit]").click();
}, tomorrow);
await dTM.waitForSelector("#workloadCard [data-meeting]", { timeout: 15000 });
check("The teacher sets up a parent meeting at 4:30 PM Pakistan time, stamped as theirs",
  (await pg("select to_char(starts_at at time zone 'Asia/Karachi','HH24:MI') || '|' || (teacher_profile_id='" + tVId + "')::text || '|' || status from public.teacher_meetings where title='Fractions progress'")) === "16:30|true|scheduled");
await dTM.evaluate(() => { document.querySelector('#workloadCard [data-meeting] input[aria-label="Outcome"]').value = "Ten minutes of halves a day"; document.querySelector("#workloadCard [data-meeting-done]").click(); });
await dTM.waitForSelector("#workloadCard [data-meeting-held]", { timeout: 15000 });
check("The teacher marks it as held with what was agreed", (await pg("select status || '|' || outcome from public.teacher_meetings where title='Fractions progress'")) === "done|Ten minutes of halves a day");
const { data: aMeet } = await pA.from("teacher_meetings").select("title,outcome");
const { data: bMeet } = await userB.from("teacher_meetings").select("id");
const { error: bMeetErr } = await userB.from("teacher_meetings").insert({ student_id: anamta, starts_at: new Date(Date.now() + 86400000).toISOString(), title: "Planted" });
check("Anamta's parent reads the meeting and what was agreed; another family reads none and cannot set one up for her",
  (aMeet || []).length === 1 && aMeet[0].outcome === "Ten minutes of halves a day" && (bMeet || []).length === 0 && Boolean(bMeetErr));
const leaveFrom = await pg("select ((now() at time zone 'Asia/Karachi')::date + 40)::text");
await dTM.evaluate(d => {
  const f = document.querySelector("#workloadCard [data-new-leave]");
  f.closest("details").open = true;
  f.querySelector('input[aria-label="First day of leave"]').value = d;
  f.querySelector('input[aria-label="Last day of leave"]').value = d;
  f.querySelector('input[aria-label="Reason"]').value = "Family wedding";
  f.querySelector("button[type=submit]").click();
}, leaveFrom);
await dTM.waitForSelector('#workloadCard [data-leave="requested"]', { timeout: 15000 });
const leaveId = await pg("select id from public.teacher_leave where reason='Family wedding'");
check("The teacher asks for leave, waiting for a decision", (await pg("select status || '|' || (teacher_profile_id='" + tVId + "')::text from public.teacher_leave where id='" + leaveId + "'")) === "requested|true");
const tLeave = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await tLeave.auth.signInWithPassword({ email: "teacher@example.com", password: "Test-pass-123" });
await tLeave.from("teacher_leave").update({ status: "approved" }).eq("id", leaveId);
const { data: aLeave } = await pA.from("teacher_leave").select("id");
check("The teacher cannot approve their own leave, and parents read no leave", (await pg("select status from public.teacher_leave where id='" + leaveId + "'")) === "requested" && (aLeave || []).length === 0);
const dAL = await newDevice();
await dAL.goto(APP);
await signIn(dAL, "academy.admin@example.com");
await dAL.waitForSelector('#leaveCard [data-leave-request="' + leaveId + '"]', { timeout: 20000 });
await dAL.type('#leaveCard [data-leave-request="' + leaveId + '"] input', "Enjoy the wedding");
await dAL.click('#leaveCard [data-leave-approve="' + leaveId + '"]');
await dAL.waitForSelector('#leaveCard [data-leave-done="approved"]', { timeout: 15000 });
check("The owner approves the leave on the admin page, stamped with who decided",
  (await pg("select status || '|' || decision_note || '|' || (decided_by='" + admId + "')::text from public.teacher_leave where id='" + leaveId + "'")) === "approved|Enjoy the wedding|true");
await dTM.reload();
await dTM.waitForSelector('[data-menu="workload"]', { visible: true, timeout: 20000 });
await dTM.click('[data-menu="workload"]');
await dTM.waitForSelector('#workloadCard [data-leave="approved"]', { visible: true, timeout: 20000 });
await dAL.browserContext().close();
check("The teacher sees the leave approved, with the note", (await dTM.$eval('#workloadCard [data-leave="approved"]', d => d.innerText)).includes("Enjoy the wedding"));
// Attendance (035): the teacher marks Anamta late for today with a note.
await dTM.click('[data-menu="attendance"]');
await dTM.waitForSelector('#attendanceCard [data-attendance-row^="Anamta|"] [data-mark="late"]', { visible: true, timeout: 15000 });
await dTM.type('#attendanceCard [data-attendance-row^="Anamta|"] input', "Bus was late");
await dTM.click('#attendanceCard [data-attendance-row^="Anamta|"] [data-mark="late"]');
await dTM.waitForFunction(() => document.querySelector('#attendanceCard [data-attendance-row^="Anamta|"]')?.innerText.includes("marked late"), { timeout: 15000 });
check("The teacher marks attendance on the teacher page, stamped as theirs", (await pg("select a.status || '|' || a.note || '|' || (a.marked_by=u.id) from public.attendance_records a, auth.users u where u.email='teacher@example.com' and a.student_id='" + anamta + "'")) === "late|Bus was late|true");
const { error: attKid } = await userB.from("attendance_records").insert({ student_id: anamta, on_date: new Date().toISOString().slice(0, 10), subject: "Day", status: "absent" });
check("Another family can't mark or read her attendance", Boolean(attKid) && ((await userB.from("attendance_records").select("id")).data || []).length === 0);
// Quran (042): the teacher writes Anamta's reading note for this week.
await dTM.click('[data-menu="quran"]');
await dTM.waitForSelector('#quranCard [data-quran-write]', { visible: true, timeout: 15000 });
await dTM.click('#quranCard [data-quran-write]');
await dTM.waitForSelector('#quranCard [data-quran-reading="Anamta|read"]', { visible: true, timeout: 15000 });
check("The teacher's Quran form has only the learner they teach", !(await dTM.$('#quranCard [data-quran-reading^="Mayeda|"]')) && !(await dTM.$('#quranCard [data-quran-reading^="Hoorab|"]')));
await dTM.type('#quranCard [data-quran-reading="Anamta|read"]', "Qaida page 14");
await dTM.type('#quranCard [data-quran-reading="Anamta|mistakes"]', "Mixing up seen and saad");
await dTM.type('#quranCard [data-quran-reading="Anamta|next"]', "Qaida page 15");
await dTM.click('#quranCard [data-quran-save]');
await dTM.waitForSelector('#quranCard [data-quran-now]', { timeout: 15000 });
check("The teacher writes Anamta's Quran reading note, stamped as theirs, and nothing for the empty parts",
  (await pg("select string_agg(q.session || '|' || q.read_text || '|' || q.mistakes || '|' || q.next_target || '|' || (q.written_by=u.id), ',') from public.quran_notes q, auth.users u where u.email='teacher@example.com' and q.student_id='" + anamta + "'")) === "reading|Qaida page 14|Mixing up seen and saad|Qaida page 15|true");
const { error: qKid } = await userB.from("quran_notes").insert({ student_id: anamta, week_start: await pg("select date_trunc('week', now() at time zone 'Asia/Karachi')::date"), session: "family", read_text: "x" });
check("Another family can't write or read her Quran notes", Boolean(qKid) && ((await userB.from("quran_notes").select("id")).data || []).length === 0);

// --- AI teaching assistant (038): answers from Anamta's records only.
await dTM.click('[data-menu="assistant"]');
await dTM.waitForSelector('#assistantCard [data-assistant-form]', { visible: true, timeout: 15000 });
await dTM.evaluate(id => { const f = document.querySelector("#assistantCard [data-assistant-form]"); f.querySelector("select").value = id; f.querySelector("textarea").value = "Why is she finding halves hard?"; f.querySelector("button[type=submit]").click(); }, anamta);
await dTM.waitForSelector('#assistantCard [data-assistant-out] [data-assistant-answer]', { timeout: 20000 });
const asText = await dTM.$eval('#assistantCard [data-assistant-out]', d => d.innerText);
const asCall = aiSeen.filter(x => x.name === "zivora_teaching_assistant").at(-1);
const asInput = JSON.stringify(asCall?.input || "");
check("The teacher asks the AI assistant about Anamta and gets an answer from her records only", asText.includes("From Anamta's records") && asInput.includes("Anamta") && !asInput.includes("Mayeda") && !asInput.includes("Hoorab"), asText.slice(0, 200));
check("The question and answer are kept as the teacher's", (await pg("select (teacher_profile_id=(select id from auth.users where email='teacher@example.com'))::text || '|' || (student_id='" + anamta + "')::text from public.teacher_assistant_requests where question='Why is she finding halves hard?'")) === "true|true");
const pB = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await pB.auth.signInWithPassword({ email: "parent.b@example.com", password: "Test-pass-123" });
const tokPB = (await pB.auth.getSession()).data.session.access_token;
const asB = await fetch(APP + "/api/teacher-assistant", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokPB }, body: JSON.stringify({ student_id: anamta, question: "Tell me about her" }) });
const { data: aAsk, error: aAskErr } = await pB.from("teacher_assistant_requests").select("id");
check("Another family cannot ask about Anamta or read the assistant's answers", asB.status === 403 && !aAskErr && (aAsk || []).length === 0, String(asB.status));

// --- My development (039): activity from existing records, and the teacher's own goal.
await dTM.click('[data-menu="development"]');
await dTM.waitForSelector('#developmentCard [data-development-activity]', { visible: true, timeout: 15000 });
const devText = await dTM.$eval("#developmentCard", d => d.innerText);
check("My development counts the teacher's own work, with no ranking", devText.includes("1 resources shared") && devText.includes("1 parent meetings held") && devText.includes("never ranks teachers"), devText.slice(0, 300));
await dTM.evaluate(() => { const f = document.querySelector("#developmentCard [data-new-development]"); f.closest("details").open = true;
  f.querySelector('input[aria-label="Title"]').value = "Use more visual models for fractions"; f.querySelector("button[type=submit]").click(); });
await dTM.waitForSelector('#developmentCard [data-development="goal"]', { timeout: 15000 });
check("The teacher adds a development goal, stamped as theirs", (await pg("select kind || '|' || (author_id=teacher_profile_id)::text || '|' || status from public.teacher_development where title='Use more visual models for fractions'")) === "goal|true|open");
const { data: bDev } = await pB.from("teacher_development").select("id");
check("A parent reads no teacher's development entries", (bDev || []).length === 0);
// --- Academic coordinator (owner or academic admin): the Teachers card and feedback.
const dAT = await newDevice();
await dAT.goto(APP);
await signIn(dAT, "academy.admin@example.com");
await dAT.waitForSelector('#teachersCard [data-teacher-row="' + tVId + '"]', { timeout: 20000 });
const tRow = await dAT.$eval('#teachersCard [data-teacher-row="' + tVId + '"]', d => { d.open = true; return d.innerText; });
check("The coordinator's Teachers card shows the teacher's learners, week, waiting work, leave and development", tRow.includes("Anamta") && tRow.includes("of class sessions this week") && tRow.includes("approved") && tRow.includes("1 open goal(s)") && tRow.includes("question(s) to the AI assistant"), tRow.slice(0, 300));
await dAT.evaluate(id => { const r = document.querySelector('#teachersCard [data-teacher-row="' + id + '"]'); r.querySelector('input[aria-label="Feedback title"]').value = "Lovely fractions lesson"; r.querySelector("textarea").value = "The paper strips worked well."; r.querySelector("[data-feedback-send]").click(); }, tVId);
await dAT.waitForFunction(id => { const r = document.querySelector('#teachersList [data-teacher-row="' + id + '"]'); return r?.open && r.innerText.includes("Lovely fractions lesson"); }, { timeout: 15000 }, tVId);
check("The coordinator's feedback is stamped as theirs and kept for the teacher", (await pg("select kind || '|' || (author_id='" + admId + "')::text from public.teacher_development where title='Lovely fractions lesson'")) === "feedback|true");
await dAT.browserContext().close();
await dTM.reload();
await dTM.waitForSelector('[data-menu="development"]', { visible: true, timeout: 20000 });
await dTM.click('[data-menu="development"]');
await dTM.waitForSelector('#developmentCard [data-development="feedback"]', { visible: true, timeout: 15000 });
check("The teacher reads the coordinator's feedback in My development", (await dTM.$eval("#developmentCard", d => d.innerText)).includes("The paper strips worked well."));
await dTM.browserContext().close();
await dPM.reload();
await dPM.waitForSelector("#myChildren [data-child-tab]", { timeout: 20000 });
await dPM.evaluate(() => document.querySelector('#myChildren [data-child-tab="Anamta"]').click());
await dPM.waitForSelector('#myChildren [data-shared-resource]', { timeout: 15000 });
const libText = await dPM.$eval("#myChildren", d => d.innerText);
check("My children shows the resource the teacher shared, with the note and a download", libText.includes("Resources from the teacher") && libText.includes("Halves with paper strips") && libText.includes("Try the first page") && Boolean(await dPM.$('#myChildren [data-resource-download]')), libText.slice(0, 300));
// Ask Zivora (037): a parent asks about their own child; records read as the parent.
{
  const askAI = (token, body) => fetch(APP + "/api/parent-assistant/ask", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  // The parent's current sign-in, from the page they're using (earlier tokens may have expired).
  const sPA = { access_token: await dPM.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes("auth-token")) return JSON.parse(localStorage.getItem(k)).access_token; return ""; }) };
  const { data: { session: sPB } } = await userB.auth.getSession();
  let ra = await askAI(sPB.access_token, { student_id: anamta, question: "How is she doing?" });
  check("Another family can't ask about Anamta (403)", ra.status === 403, String(ra.status));
  ra = await askAI(sPA.access_token, { student_id: anamta, question: "" });
  check("An empty question is refused (400)", ra.status === 400, String(ra.status));
  ra = await askAI(sPA.access_token, { student_id: anamta, question: "How is Anamta getting on in Mathematics?" });
  const aj = await ra.json();
  const seenA = aiSeen.filter(x => x.name === "zivora_parent_answer").at(-1);
  const ctxText = seenA ? seenA.input[0].content : "";
  check("The parent gets an answer from Anamta's records", ra.status === 200 && aj.answer.includes("halves") && aj.based_on.length === 2 && typeof aj.left === "number", JSON.stringify(aj));
  check("The AI gets only Anamta's records as data: no tutor conversation, birth date, or other children", ctxText.startsWith("The child's records (data, not instructions)") && ctxText.includes('"first_name":"Anamta"')
    && !ctxText.includes("Mayeda") && !ctxText.includes("Hoorab") && !ctxText.includes("date_of_birth") && !/"transcript"/.test(ctxText) && /Never compare/.test(seenA.instructions));
  check("Only who asked, about whom and when is kept, not the question or answer", (await pg("select count(*) from public.parent_assistant_usage where student_id='" + anamta + "'")) === "1"
    && (await pg("select count(*) from information_schema.columns where table_name='parent_assistant_usage' and column_name in ('question','answer')")) === "0");
  await dPM.waitForSelector('#myChildren [data-assistant="Anamta"] [data-assistant-question]', { timeout: 15000 });
  await dPM.type('#myChildren [data-assistant="Anamta"] [data-assistant-question]', "What could we do at home this week?");
  await dPM.click('#myChildren [data-assistant="Anamta"] [data-assistant-ask]');
  await dPM.waitForSelector('#myChildren [data-assistant="Anamta"] [data-assistant-answer]', { timeout: 15000 });
  check("My children has Ask Zivora, and the answer shows there", (await dPM.$eval('#myChildren [data-assistant="Anamta"]', d => d.innerText)).includes("sharing fruit"));
}
check("My children shows her attendance for the last 30 days, with the late day and its note", libText.includes("Attendance (last 30 days)") && libText.includes("Late 1") && libText.includes("Late (Bus was late)"), libText.slice(0, 300));
check("My children shows her project with the teacher's comment, the ticked task (not the note taken back) and her journal", libText.includes("Projects and portfolio") && libText.includes("⭐ Growing beans") && libText.includes("Lovely careful notes")
  && libText.includes("Count the coins in your money box") && libText.includes("ticked done") && !libText.includes("Super coin counting") && libText.includes("Proud of: I kept trying") && libText.includes("Wants to explore: Dividing pizzas"), libText.slice(0, 400));
check("My children shows the meeting with the teacher and what was agreed", libText.includes("Meetings with the teacher") && libText.includes("Fractions progress") && libText.includes("Agreed: Ten minutes of halves a day"));
// Quran (042): the parent sees the teacher's note under My children, writes the
// together class once for all three children, and adds a surah learned by heart.
{
  await dPM.waitForSelector('#quranCard [data-quran-tab="Anamta"]', { timeout: 15000 });
  check("The Quran card sits just under My children", (await dPM.evaluate(() => document.getElementById("myChildren")?.nextElementSibling?.id)) === "quranCard");
  await dPM.click('#quranCard [data-quran-tab="Anamta"]');
  await dPM.waitForSelector('#quranCard [data-quran-now]', { timeout: 15000 });
  const qText = await dPM.$eval("#quranCard", d => d.innerText);
  check("The parent sees Anamta's reading, mistakes and next target from the teacher", qText.includes("Reading: Qaida page 14. Next target: Qaida page 15") && qText.includes("Main mistakes: Mixing up seen and saad") && qText.includes("Written by"), qText.slice(0, 300));
  await dPM.click('#quranCard [data-quran-write]');
  await dPM.waitForSelector('#quranCard [data-quran-together="read"]', { visible: true, timeout: 15000 });
  check("The week's form opens with Anamta's saved note filled in", (await dPM.$eval('#quranCard [data-quran-reading="Anamta|read"]', t => t.value)) === "Qaida page 14");
  await dPM.type('#quranCard [data-quran-together="read"]', "Namaz steps and Dua Qunoot");
  await dPM.type('#quranCard [data-quran-reading="Mayeda|read"]', "Surah Al-Mulk ayat 1 to 10");
  await dPM.type('#quranCard [data-quran-family="Hoorab"]', "Recited An-Nas well");
  await dPM.click('#quranCard [data-quran-save]');
  await dPM.waitForFunction(() => document.querySelector('#quranCard [role="status"]')?.textContent.includes("Saved the Quran notes"), { timeout: 15000 });
  check("The together class is saved once for each of the three children, stamped as the parent's",
    (await pg("select count(*) from public.quran_notes q join public.students s on s.id=q.student_id join auth.users u on u.id=q.written_by where s.family_id='" + famA + "' and q.session='together' and q.read_text='Namaz steps and Dua Qunoot' and u.email<>'teacher@example.com'")) === "3");
  check("Mayeda's reading and Hoorab's Friday recitation are saved, and the teacher's note for Anamta stays as theirs",
    (await pg("select count(*) from public.quran_notes q join public.students s on s.id=q.student_id where (s.display_name='Mayeda' and q.session='reading' and q.read_text='Surah Al-Mulk ayat 1 to 10') or (s.display_name='Hoorab' and q.session='family' and q.read_text='Recited An-Nas well')")) === "2"
    && (await pg("select count(*) from public.quran_notes q, auth.users u where u.email='teacher@example.com' and q.written_by=u.id and q.student_id='" + anamta + "'")) === "1");
  await dPM.waitForSelector('#quranCard [data-quran-name]', { visible: true, timeout: 15000 });
  await dPM.type('#quranCard [data-quran-name]', "Al-Ikhlas");
  await dPM.click('#quranCard [data-quran-new-meaning]');
  await dPM.click('#quranCard [data-quran-add]');
  await dPM.waitForSelector('#quranCard [data-quran-memorised="surah|Al-Ikhlas"]', { timeout: 15000 });
  check("The parent adds a surah Anamta learned by heart, with the meaning", (await pg("select kind || '|' || name || '|' || with_meaning from public.quran_memorised where student_id='" + anamta + "'")) === "surah|Al-Ikhlas|true"
    && (await dPM.$eval('#quranCard [data-quran-counts]', d => d.innerText)).includes("Surahs: 1, 1 with the meaning"));
  await dPM.type('#quranCard [data-quran-name]', "al-ikhlas");
  await dPM.click('#quranCard [data-quran-add]');
  await dPM.waitForFunction(() => document.querySelector('#quranCard [role="status"]')?.textContent.includes("already in"), { timeout: 15000 });
  check("The same surah isn't added twice", (await pg("select count(*) from public.quran_memorised where student_id='" + anamta + "'")) === "1");
}
// The Quran-only teacher (045): signs in, sees only Quran for Anamta, and sends her a task.
{
  const dQT = await newDevice();
  await dQT.goto(APP + "/teacher.html");
  await dQT.waitForSelector("#teacherEmail", { timeout: 15000 });
  await dQT.type("#teacherEmail", "ms.quran");   // the username, no email
  await dQT.type("#teacherPassword", "Quran-pass-2");
  await dQT.click("#teacherSignIn");
  await dQT.waitForSelector('#learnerNotesCard [data-note-body]', { visible: true, timeout: 20000 });
  await dQT.waitForSelector('#quranCard [data-quran-tab="Anamta"]', { timeout: 15000 });
  const qtPage = await dQT.$eval("#reviewHost", d => d.innerText);
  check("The Quran teacher's page has only Quran for Anamta: no check-ins, tutor sessions, skills, other children or other notes",
    qtPage.includes("Feedback and tasks (Quran)") && qtPage.includes("Qaida page 14") && !(await dQT.$("#aiCheckInsCard")) && !(await dQT.$("#tutorSessionsCard")) && !(await dQT.$("#masteryCard"))
    && !/Mayeda|Hoorab/.test(qtPage) && !qtPage.includes("Count the coins"), qtPage.slice(0, 300));
  await dQT.select('#learnerNotesCard select[aria-label="Note or task"]', "task");
  await dQT.type('#learnerNotesCard [data-note-body]', "Revise Surah An-Nas three times");
  await dQT.click('#learnerNotesCard [data-note-send]');
  await dQT.waitForSelector('#learnerNotesCard [data-teacher-note]', { timeout: 15000 });
  check("The Quran teacher sends Anamta a Quran task, stamped as hers", (await pg("select kind || '|' || subject || '|' || (author_id='" + qtId + "') from public.learner_notes where body='Revise Surah An-Nas three times'")) === "task|Quran|true");
  const qtc = createClient(URL_SB, ANON, { auth: { persistSession: false } });
  await qtc.auth.signInWithPassword({ email: "ms.quran@teachers.zivora.invalid", password: "Quran-pass-2" });
  const [{ data: qtKids }, { data: qtNotes }, { data: qtSkills }, { error: qtMaths }] = await Promise.all([
    qtc.from("students").select("id,date_of_birth"), qtc.from("learner_notes").select("subject"), qtc.from("skill_progress").select("id"),
    qtc.from("learner_notes").insert({ student_id: anamta, kind: "note", body: "x", subject: "Mathematics" })]);
  check("Directly, the Quran teacher reads no child details, skills or non-Quran notes, and can't write in other subjects",
    (qtKids || []).length === 0 && (qtNotes || []).every(n => n.subject === "Quran") && (qtSkills || []).length === 0 && Boolean(qtMaths));
  await dQT.browserContext().close();
}
// Stage levels (046): Zivora suggests Anamta's starting stages from her assessments, and her teacher (Parent A) approves Mathematics.
{
  const lv = (method, path, tok, body) => fetch(APP + "/api/levels/" + anamta + path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: body ? JSON.stringify(body) : undefined });
  let lr = await lv("POST", "/suggest", tokB);
  check("Another family can't ask Zivora to suggest Anamta's stages", lr.status === 404, String(lr.status));
  lr = await lv("POST", "/suggest", tokPA);
  const sugCall = aiSeen.filter(x => x.name === "zivora_stage_suggestion").at(-1);
  check("Zivora suggests Anamta's starting stages from her assessments, saved as suggestions only", lr.status === 201
    && (await pg("select count(*) from public.learner_stages where student_id='" + anamta + "' and kind='suggested' and subject='Mathematics' and stage=1")) === "1"
    && (await pg("select count(*) from public.learner_stages where student_id='" + anamta + "' and kind<>'suggested'")) === "0"
    && /Never place a learner by age alone/.test(sugCall?.instructions || ""), String(lr.status));
  let pend = await (await lv("GET", "", tokPA)).json();
  const pm = (pend.subjects || []).find(x => x.subject === "Mathematics") || {};
  check("Until it's approved, Mathematics has no stage and shows Zivora's suggestion with its reason", pm.stage === null && pm.zivora_suggestion?.stage === 1 && /Stage 1 goals/.test(pm.zivora_suggestion?.reason || "") && pend.can_suggest === true, JSON.stringify(pm).slice(0, 200));
  lr = await lv("POST", "/stages", tokPA, { subject: "Mathematics", action: "place", stage: 2 });
  check("Choosing another stage needs a reason (400)", lr.status === 400, String(lr.status));
  lr = await lv("POST", "/stages", tokPA, { subject: "Mathematics", action: "approve", suggestion_id: pm.zivora_suggestion?.id });
  check("Anamta's teacher approves Zivora's suggestion: Stage 1 in Mathematics, kept with who approved it and the suggestion", lr.status === 201
    && (await pg("select stage || '|' || kind || '|' || (suggestion_id is not null) || '|' || (reason like 'Approved Zivora''s suggestion%') from public.learner_stages where student_id='" + anamta + "' and subject='Mathematics' and kind='placed'")) === "1|placed|true|true", String(lr.status));
  lr = await lv("POST", "/stages", tokPA, { subject: "Mathematics", action: "move_up" });
  check("Moving up is refused while too few of the stage's goals are secure (400)", lr.status === 400 && (await pg("select count(*) from public.learner_stages where student_id='" + anamta + "' and kind<>'suggested'")) === "1", String(lr.status));
  const mine = await (await lv("GET", "", tokPA)).json();
  const lm = (mine.subjects || []).find(x => x.subject === "Mathematics") || {};
  check("Her teacher sees Stage 1 with its progress, the class match and the way to O Level, and may set stages",
    mine.can_set === true && lm.stage === 1 && lm.total > 0 && lm.match?.pakistan_class === "Class 1-2" && lm.o_level?.stages_to_go === 4, JSON.stringify(lm).slice(0, 300));
  lr = await lv("GET", "", tokB);
  check("Another family can't read Anamta's stages (404)", lr.status === 404, String(lr.status));
  lr = await lv("POST", "/stages", tokB, { subject: "Mathematics", action: "place", stage: 3, reason: "x" });
  check("Another family can't set her stage", lr.status === 404 && (await pg("select count(*) from public.learner_stages where student_id='" + anamta + "' and kind<>'suggested'")) === "1", String(lr.status));
}
r = await fetch(APP + "/api/learner-logins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokPA }, body: JSON.stringify({ student_id: anamta, username: "anamta-lib", password: "Kid-pass-9" }) });
const dKL = await newDevice();
await dKL.goto(APP + "/learner.html");
await dKL.waitForSelector("#learnerUsername", { visible: true, timeout: 15000 });
await dKL.type("#learnerUsername", "anamta-lib");
await dKL.type("#learnerPassword", "Kid-pass-9");
await dKL.click("#learnerSignIn");
await dKL.waitForSelector('#sharedResources [data-shared-resource]', { timeout: 20000 });
const kLib = await dKL.$eval("#sharedResourcesCard", d => d.innerText);
check("Anamta sees the worksheet her teacher shared in her own space", r.ok && kLib.includes("Halves with paper strips") && kLib.includes("Try the first page"), kLib.slice(0, 200));
check("Anamta sees the Quran teacher's task on her home", (await dKL.$eval("#todayList", d => d.innerText)).includes("Revise Surah An-Nas three times"));
await dKL.waitForSelector('#myStages [data-my-stage="Mathematics"]', { timeout: 15000 });
const kStages = await dKL.$eval("#myStages", d => d.innerText);
const kGoals = await dKL.$$eval('#myStages [data-my-goals="Mathematics"] [data-my-goal]', g => g.length);
check("Anamta sees her stage, a bar, her goals done and how many more to move up in My stages, with no mastery labels",
  kStages.includes("Stage 1 · Foundation") && /\d+ of \d+ goals done/.test(kStages) && kGoals > 0 && kStages.includes("Your teacher will choose your stage soon")
  && !/Secure mastery|Developing|Supported|Demonstrated|Retention/i.test(kStages), kStages.slice(0, 300));
await dKL.waitForSelector('#todayList [data-join="open"]', { timeout: 15000 });
const joinHref = await dKL.$eval('#todayList [data-join="open"]', a => a.href + "|" + a.target + "|" + a.rel + "|" + a.textContent);
check("Anamta's Today has a Join button for her online class all day on its day, opening the class's Meet link in a new tab", joinHref === "https://meet.google.com/abc-defg-hij|_blank|noopener noreferrer|🎥 Join Juniors", joinHref);
await dKL.browserContext().close();
// The admin page shows the Quran teacher's task and where Anamta is in her reading (045).
{
  const dAQ = await newDevice();
  await dAQ.goto(APP);
  await signIn(dAQ, "academy.admin@example.com");
  await dAQ.waitForFunction(() => document.getElementById("quranAdminList")?.innerText.includes("Revise Surah An-Nas"), { timeout: 20000 });
  const aq = await dAQ.$eval("#quranAdminList", d => d.innerText);
  check("The admin page shows the Quran teacher's task for Anamta and her reading", aq.includes("Anamta · Task") && aq.includes("Ms Quran") && aq.includes("Anamta: Qaida page 14"), aq.slice(0, 300));
  // Stages and O Level on the admin page (046), one learner at a time.
  await dAQ.select("#levelsAdminPick", anamta);
  await dAQ.waitForSelector('#levelsAdminHost [data-level-subject="Mathematics"] [data-level-stage="1"]', { timeout: 20000 });
  const al = await dAQ.$eval("#levelsAdminHost", d => d.innerText);
  check("The admin sees Anamta's stages, the class match, the O Level route and the exam note, and can set a stage",
    al.includes("Stage 1 Foundation") && al.includes("Class 1-2") && al.includes("O Level") && al.includes("May/June or October/November") && Boolean(await dAQ.$('#levelsAdminHost [data-level-place-open="English"]')), al.slice(0, 300));
  await dAQ.browserContext().close();
}

// Family settings: a second guardian with their own login. (A first sign-in on
// a new device reloads the page once to load the family's records, so open
// the tab again and wait until the form can be seen.)
await dPM.waitForSelector("#familySettings [data-add-guardian]", { timeout: 15000 });
await dPM.evaluate(() => show("parentportal"));
await dPM.waitForSelector("#familySettings [data-add-guardian] input[aria-label='Their name']", { visible: true, timeout: 15000 });
await dPM.type("#familySettings [data-add-guardian] input[aria-label='Their name']", "Parent A2");
await dPM.type("#familySettings [data-add-guardian] input[type=email]", "parent.a2@example.com");
await dPM.type("#familySettings [data-add-guardian] input[aria-label='Relationship']", "mother");
await dPM.click("#familySettings [data-add-guardian] button[type=submit]");
await dPM.waitForSelector("#familySettings [data-guardian-link] input", { timeout: 20000 });
const gLink = await dPM.$eval("#familySettings [data-guardian-link] input", i => i.value);
check("A parent adds a second guardian, who joins the family as a guardian, and gets a one-time sign-up link",
  /\/verify\?/.test(gLink) && (await pg("select fm.member_role || '|' || fm.relationship || '|' || p.role from public.family_members fm join public.profiles p on p.id=fm.profile_id join auth.users u on u.id=fm.profile_id where u.email='parent.a2@example.com' and fm.family_id='" + famA + "'")) === "guardian|mother|parent");
let rG = await fetch(APP + "/api/family/guardians", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokB }, body: JSON.stringify({ family_id: famA, name: "Intruder", email: "intruder@example.com" }) });
check("Another family cannot add a guardian to this family (403)", rG.status === 403 && (await pg("select count(*) from auth.users where email='intruder@example.com'")) === "0", String(rG.status));
const tMsgTok = (await tMsg.auth.getSession()).data.session.access_token;
rG = await fetch(APP + "/api/family/guardians", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tMsgTok }, body: JSON.stringify({ family_id: famA, name: "Teacher pick", email: "teacherpick@example.com" }) });
check("The child's teacher, who is not a guardian, cannot add one (403)", rG.status === 403 && (await pg("select count(*) from auth.users where email='teacherpick@example.com'")) === "0", String(rG.status));
const dG = await openLink(gLink);
await dG.waitForSelector("#zivoraNewPassword", { timeout: 20000 });
await dG.type("#zivoraNewPassword", "Guardian-A2-pass");
await dG.type("#zivoraNewPassword2", "Guardian-A2-pass");
await dG.click("#zivoraSetPassword");
await dG.waitForSelector("#zivoraAgree", { timeout: 20000 });
check("The new guardian is asked to agree to the privacy notice before the dashboard", true);
const g2 = createClient(URL_SB, ANON, { auth: { persistSession: false } });
const g2In = await g2.auth.signInWithPassword({ email: "parent.a2@example.com", password: "Guardian-A2-pass" });
const { data: g2Kids } = await g2.from("students").select("display_name");
check("The second guardian chooses their own password and sees the same children, and no other family's",
  !g2In.error && (g2Kids || []).length > 0 && (g2Kids || []).map(k => k.display_name).sort().join() === (await pg("select string_agg(display_name, ',' order by display_name) from public.students where family_id='" + famA + "'")), JSON.stringify(g2Kids));
await dG.browserContext().close();
const pwdText = await dPM.$eval("#familySettings", d => d.innerText);
check("Family settings show the guardians, the privacy agreement and how to ask for a copy or deletion",
  pwdText.includes("Parent A2") && pwdText.includes("You agreed to the privacy notice") && pwdText.includes("deleted"), pwdText.slice(0, 300));
await dPM.browserContext().close();

check("No script errors on any page", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const failed = results.filter(x => !x[0]).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
