import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SCENES, sceneFor, spokenContext, STAGE_FROM_AGE, cleanSayIt, checkWav, pronunciationResult, pronunciationNote, pronunciationLine, PRONUNCIATION_LIMITS
} from "./spoken-english-core.js";
import { TUTOR_SUBJECTS, recordSubject, isSpoken, SPOKEN_TURN_SCHEMA, SPOKEN_OPEN_SCHEMA, TURN_SCHEMA, turnInput, forChild, summaryInput, cleanMessage } from "./tutor-core.js";
import { recordSubjectOf, objectiveFor } from "./mastery-framework.js";
import { tutorAttempts } from "./mastery-core.js";

test("every stage has six scenes with words to use, and keys are unique", () => {
  for (const n of [1, 2, 3, 4, 5]) {
    assert.equal(SCENES[n].length, 6);
    for (const s of SCENES[n]) assert.ok(s.title && s.zivora && s.task && s.words.length >= 3);
  }
  const keys = Object.values(SCENES).flat().map(s => s.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("the same child gets the same scene all day, and a new scene on request", () => {
  const a = sceneFor(2, "2026-12-27", "kid-1"), b = sceneFor(2, "2026-12-27", "kid-1");
  assert.equal(a.key, b.key);
  assert.notEqual(sceneFor(2, "2026-12-27", "kid-1", 1).key, a.key);
  assert.ok(SCENES[2].includes(a));
  assert.ok(SCENES[5].includes(sceneFor(9, "d", "x")) && SCENES[1].includes(sceneFor(0, "d", "x")));
});

test("the stage comes from the approved English stage, else from age", () => {
  assert.deepEqual([7, 9, 12, 14, undefined].map(STAGE_FROM_AGE), [1, 2, 4, 5, 1]);
  const ctx = spokenContext({ stage: 3, stageSource: "approved", day: "2026-12-27", learnerId: "x" });
  assert.equal(ctx.english_stage, 3);
  assert.match(ctx.stage_from, /approved/);
  assert.ok(SCENES[3].some(s => s.title === ctx.todays_scene.title));
  assert.equal(ctx.other_scenes.length, 5);
  assert.ok(!ctx.other_scenes.includes(ctx.todays_scene.title));
});

test("a say-it sentence is short and plain, or nothing", () => {
  assert.equal(cleanSayIt("  I would like  one kilo of mangoes, please. "), "I would like one kilo of mangoes, please.");
  assert.equal(cleanSayIt(""), null);
  assert.equal(cleanSayIt("Hi"), null);
  assert.equal(cleanSayIt("I want 2 mangoes"), null);
  assert.equal(cleanSayIt("Say <b>this</b> now"), null);
  assert.equal(cleanSayIt("word ".repeat(20)), null);
  assert.equal(cleanSayIt("میں آم چاہتا ہوں"), null);
});

function wav({ rate = 16000, channels = 1, bits = 16, seconds = 1 } = {}) {
  const n = Math.round(rate * seconds) * channels * (bits / 8);
  const b = Buffer.alloc(44 + n);
  b.write("RIFF", 0, "latin1"); b.write("WAVE", 8, "latin1");
  b.writeUInt16LE(channels, 22); b.writeUInt32LE(rate, 24); b.writeUInt16LE(bits, 34);
  return b;
}

test("only a 16 kHz mono 16-bit WAV of up to 20 seconds is checked", () => {
  assert.equal(checkWav(wav()), null);
  assert.equal(checkWav(wav({ rate: 48000 })).status, 415);
  assert.equal(checkWav(wav({ channels: 2 })).status, 415);
  assert.equal(checkWav(wav({ seconds: 0.1 })).status, 400);
  assert.equal(checkWav(wav({ seconds: 21 })).status, 413);
  const notWav = wav(); notWav.write("OggS", 0, "latin1");
  assert.equal(checkWav(notWav).status, 415);
  assert.ok(PRONUNCIATION_LIMITS.checksPerDay >= 20);
});

const AZURE = {
  RecognitionStatus: "Success", DisplayText: "I would like tree mangoes.",
  NBest: [{
    Display: "I would like tree mangoes.", PronScore: 71.4, AccuracyScore: 68, FluencyScore: 80, CompletenessScore: 100,
    Words: [
      { Word: "I", AccuracyScore: 98, ErrorType: "None" },
      { Word: "would", AccuracyScore: 90, ErrorType: "None" },
      { Word: "like", AccuracyScore: 95, ErrorType: "None" },
      { Word: "three", AccuracyScore: 32, ErrorType: "Mispronunciation", Phonemes: [{ Phoneme: "th", AccuracyScore: 12 }, { Phoneme: "r", AccuracyScore: 80 }, { Phoneme: "iy", AccuracyScore: 90 }] },
      { Word: "mangoes", AccuracyScore: 85, ErrorType: "None" },
      { Word: "please", AccuracyScore: 0, ErrorType: "Omission" }
    ]
  }]
};

test("Azure's answer becomes scores, the words to practise and the hardest sound", () => {
  const p = pronunciationResult(AZURE, "I would like three mangoes please");
  assert.equal(p.status, "Success");
  assert.equal(p.heard, "I would like tree mangoes.");
  assert.deepEqual([p.overall, p.accuracy, p.fluency, p.completeness], [71, 68, 80, 100]);
  assert.deepEqual(p.practise, ["three", "please"]);
  assert.equal(p.words.find(w => w.word === "three").sound, "th");
  // The nested format (PronunciationAssessment objects) reads the same.
  const nested = { RecognitionStatus: "Success", NBest: [{ Display: "Hello.", PronunciationAssessment: { PronScore: 90, AccuracyScore: 91, FluencyScore: 92, CompletenessScore: 93 },
    Words: [{ Word: "hello", PronunciationAssessment: { AccuracyScore: 91, ErrorType: "None" } }] }] };
  const q = pronunciationResult(nested, "Hello");
  assert.deepEqual([q.overall, q.accuracy, q.words[0].accuracy, q.practise.length], [90, 91, 91, 0]);
  assert.equal(pronunciationResult({ RecognitionStatus: "NoMatch" }, "Hello").status, "NoMatch");
});

test("the tutor's note names words and sounds but never a number; parents get the scores", () => {
  const p = pronunciationResult(AZURE, "I would like three mangoes please");
  const note = pronunciationNote(p);
  assert.match(note, /words to practise: three, please/);
  assert.match(note, /three \(sound th\)/);
  assert.match(note, /words left out: please/);
  assert.doesNotMatch(note, /\d/);
  assert.match(pronunciationNote({ status: "NoMatch", ref: "Hello there" }), /try once more/);
  assert.match(pronunciationLine(p), /overall 71, accuracy 68, fluency 80, completeness 100 \(out of 100\); to practise: three, please/);
});

test("Spoken English is a tutor subject whose evidence counts toward English", () => {
  const s = TUTOR_SUBJECTS.spoken;
  assert.equal(s.name, "Spoken English");
  assert.equal(recordSubject("Spoken English"), "English");
  assert.equal(recordSubjectOf("Spoken English"), recordSubject("Spoken English"));
  assert.equal(recordSubject("Mathematics"), "Mathematics");
  assert.ok(isSpoken("Spoken English") && !isSpoken("English"));
  assert.ok(objectiveFor(recordSubject("Spoken English"), "reading.speaking.1.1"));
  const att = tutorAttempts([{ id: "t1", subject: "Spoken English", started_at: "2026-12-27T08:00:00Z", evidence: [{ objective: "x", objective_id: "reading.speaking.1.1", result: "correct", support: "independent" }] }]);
  assert.equal(att[0].subject, "English");
});

test("the spoken schemas add the say-it sentence, and the other subjects' schema is unchanged", () => {
  assert.ok(SPOKEN_TURN_SCHEMA.required.includes("say_it") && SPOKEN_TURN_SCHEMA.properties.say_it);
  assert.ok(SPOKEN_OPEN_SCHEMA.required.includes("say_it"));
  assert.ok(!TURN_SCHEMA.required.includes("say_it") && !TURN_SCHEMA.properties.say_it);
});

test("the tutor reads the pronunciation note; the child sees the sentence but no scores", () => {
  const p = pronunciationResult(AZURE, "I would like three mangoes please");
  const row = { id: "s1", subject: "Spoken English", status: "open", transcript: [
    { role: "assistant", text: "You could also say it like this.", say_it: "I would like three mangoes please" },
    { role: "user", text: "I would like tree mangoes.", via: "voice", pron: p }
  ] };
  const input = turnInput(row.transcript);
  assert.match(input[1].content, /^\[spoken\] I would like tree mangoes\. \[pronunciation check of/);
  const child = forChild(row);
  assert.equal(child.messages[0].say_it, "I would like three mangoes please");
  assert.equal(child.messages[0].i, 0);
  assert.ok(!JSON.stringify(child).includes("accuracy") && !JSON.stringify(child).includes("71"));
  assert.match(JSON.stringify(summaryInput(row)), /overall 71/);
  for (const q of ["slowly", "urdu_help", "new_scene"]) assert.ok(cleanMessage({ quick: q }).quick === q);
});
