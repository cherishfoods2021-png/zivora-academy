// End-to-end test against a local Supabase and the Zivora server.
import puppeteer from "puppeteer-core";
import { createClient } from "@supabase/supabase-js";

const URL_SB = "http://127.0.0.1:54321";
const ANON = process.env.ANON, SERVICE = process.env.SERVICE;
const APP = "http://localhost:3999";
const admin = createClient(URL_SB, SERVICE, { auth: { persistSession: false } });
const results = [];
const check = (name, ok, extra = "") => { results.push([ok, name]); console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"], headless: "new" });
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
check("Family setup is pre-filled with the three learners", names.join(",") === "Mayeda,Hoorab,Anamta", names.join(","));
await d1.click("#zivoraCreateFamily");
await d1.waitForSelector("#zivoraUploadYes", { timeout: 15000 });
await d1.screenshot({ path: "/tmp/e2e/3-upload.png" });
await d1.click("#zivoraUploadYes");
await d1.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
await d1.screenshot({ path: "/tmp/e2e/4-signed-in.png" });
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
  document.getElementById("masterStudent").value = "0";
  document.getElementById("masterSkill").value = "Long division";
  document.getElementById("masterEvidence").value = "Explained each step";
  saveMastery();
  document.getElementById("spaceStudent").value = "2";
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
const a2 = JSON.parse(l2["zivora-assessments"]).find(x => x.id === 2);
check("Records come back exactly as the dashboard saved them", JSON.stringify(a2) === JSON.stringify({ id: 2, student: "Anamta", subject: "English", notes: "added after sign-in" }), JSON.stringify(a2));

// --- Device 3: Parent B must see nothing of Family A
const d3 = await newDevice();
await d3.goto(APP);
await signIn(d3, "parent.b@example.com");
await d3.waitForSelector("#zivoraCreateFamily", { timeout: 15000 });
await d3.evaluate(() => { const i = document.querySelectorAll("#zivoraCloudOverlay input[type=text]"); i.forEach((x, n) => x.value = n === 0 ? "Bilal" : ""); });
await d3.click("#zivoraCreateFamily");
await d3.waitForFunction(() => document.querySelector("#zivoraCloudBadge")?.textContent.includes("Saved"), { timeout: 20000 });
const l3 = await local(d3);
check("Another family sees none of Family A's records", !JSON.stringify(l3).includes("added after sign-in"));
const userB = createClient(URL_SB, ANON, { auth: { persistSession: false } });
await userB.auth.signInWithPassword({ email: "parent.b@example.com", password: "Test-pass-123" });
const { data: bRows } = await userB.from("family_app_state").select("value");
const { data: bKids } = await userB.from("students").select("display_name");
const { data: bA } = await userB.from("assessment_records").select("id");
const { data: bM } = await userB.from("mastery_records").select("id");
const { data: bR } = await userB.from("learner_reflections").select("id");
check("Family B reads none of Family A's assessments, mastery or reflections", bA.length + bM.length + bR.length === 0);
check("Family B can read only its own data through the database", !JSON.stringify(bRows).includes("pre-cloud") && bKids.map(k => k.display_name).join() === "Bilal", JSON.stringify(bKids));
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
await d4.click("#zivoraCreateFamily");
await d4.waitForFunction(() => document.body.innerText.includes("has not been invited"), { timeout: 15000 });
check("Uninvited account cannot create a family", (await pg("select count(*) from public.family_groups")) === "2");

// --- Tutor with a family account
const { data: sa2 } = await userA.auth.signInWithPassword({ email: "parent.a@example.com", password: "Test-pass-123" });
r = await fetch(APP + "/api/tutor", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + sa2.session.access_token }, body: JSON.stringify({ message: "hi" }) });
check("Tutor accepts a family account (503 here only because no OpenAI key is set)", r.status === 503, String(r.status));

// --- Sign out clears the shared device
await d1.evaluate(() => [...document.querySelectorAll("#zivoraCloudBadge button")].find(b => b.textContent === "Sign out").click());
await d1.waitForSelector("#zivoraEmail", { timeout: 15000 });
const after = await local(d1); check("Signing out removes the family's records from the device", !after["zivora-assessments"] && !after["zivora-mastery"] && !after["zivora-growth-points-v21"], Object.keys(after).join(","));

check("No script errors on any page", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const failed = results.filter(x => !x[0]).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
