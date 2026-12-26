// What the admin page shows under "Curriculum and AI settings" (owner
// decision 22 Dec 2026: view only). It reads the copies the software actually
// uses (the Mastery Framework, the tutor and check-in rules) and never changes
// them: changes go through a reviewed, tested pull request, as CLAUDE.md says.
// No secrets: model names and switches only, never keys.
import { createRequire } from "node:module";
import { chooseSpeechModel, chooseTranscribeModel } from "./voice-models.js";
import { SUBJECTS as FRAMEWORK } from "./mastery-framework.js";
import { TUTOR_SUBJECTS, TUTOR_LIMITS, tutorContext, tutorInstructions } from "./tutor-core.js";
import { SUBJECTS as CHECKIN_SUBJECTS, LIMITS as CHECKIN_LIMITS, LEVEL_AGES, OPTIONAL_SUBJECTS } from "./assessment-core.js";

const require = createRequire(import.meta.url);
const REPO = "https://github.com/cherishfoods2021-png/zivora-academy";

export function curriculumView(env = {}) {
  const checkinNames = new Set(Object.values(CHECKIN_SUBJECTS).map(s => s.name));
  const tutorNames = new Set(Object.values(TUTOR_SUBJECTS).map(s => s.name));
  const subjects = Object.values(FRAMEWORK).map(s => {
    const strands = s.strands.map(st => ({
      name: st.name,
      stages: st.stages.length,
      objectives: st.stages.reduce((n, stage) => n + stage.length, 0)
    }));
    return {
      name: s.name,
      strands,
      objectives: strands.reduce((n, st) => n + st.objectives, 0),
      inTutor: tutorNames.has(s.name),
      inCheckins: checkinNames.has(s.name),
      optional: OPTIONAL_SUBJECTS.includes(s.name)
    };
  });
  // The tutor's instructions for a made-up 9-year-old in Mathematics, so the
  // admin reads the same rules every child's tutor follows.
  const example = tutorInstructions(tutorContext({ student: { display_name: "Sample" }, age: 9, subject: "maths" }));
  const commit = (env.RAILWAY_GIT_COMMIT_SHA || "").slice(0, 40);
  return {
    version: require("../package.json").version,
    commit: commit || null,
    models: {
      provider: env.AI_PROVIDER || "openai",
      tutor: env.OPENAI_MODEL || "(default)",
      checkins: env.OPENAI_ASSESSMENT_MODEL || env.OPENAI_MODEL || "(default)",
      listening: chooseTranscribeModel(env.OPENAI_TRANSCRIBE_MODEL),
      speaking: chooseSpeechModel(env.OPENAI_TTS_MODEL),
      autoApprove: env.ZIVORA_AI_AUTO_APPROVE === "true"
    },
    subjects,
    tutor: { limits: TUTOR_LIMITS, exampleInstructions: example },
    checkins: { limits: CHECKIN_LIMITS, levels: LEVEL_AGES },
    links: {
      history: REPO + "/commits/main/server/tutor-core.js",
      checkinHistory: REPO + "/commits/main/server/assessment-core.js",
      framework: REPO + "/blob/main/docs/MASTERY_FRAMEWORK.md",
      curriculum: REPO + "/blob/main/docs/CURRICULUM_FRAMEWORK.md",
      curriculumHistory: REPO + "/commits/main/server/curriculum-map.js",
      frameworkHistory: REPO + "/commits/main/server/mastery-framework.js",
      blueprint: REPO + "/blob/main/docs/AI_AGENT_BLUEPRINT.md",
      changelog: REPO + "/blob/main/CHANGELOG.md",
      ...(commit ? { live: REPO + "/commit/" + commit } : {})
    }
  };
}
