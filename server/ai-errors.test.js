import { test } from "node:test";
import assert from "node:assert/strict";
import { aiOutOfCredits, AI_RESTING_MESSAGE, AI_RESTING_VOICE_MESSAGE } from "./ai-errors.js";

test("no credits left counts as out of credits", () => {
  assert.equal(aiOutOfCredits({ status: 429, code: "insufficient_quota", message: "429 You exceeded your current quota" }), true);
  assert.equal(aiOutOfCredits({ status: 429, message: "429 You have no credits remaining. Add credits to continue using the API." }), true);
  assert.equal(aiOutOfCredits({ status: 429, error: { code: "insufficient_quota" } }), true);
});

test("an ordinary rate limit or other failure does not", () => {
  assert.equal(aiOutOfCredits({ status: 429, code: "rate_limit_exceeded", message: "429 Rate limit reached" }), false);
  assert.equal(aiOutOfCredits({ status: 500, message: "Server error" }), false);
  assert.equal(aiOutOfCredits(new Error("The AI answer was not valid JSON.")), false);
  assert.equal(aiOutOfCredits(null), false);
  assert.equal(aiOutOfCredits("insufficient_quota"), false);
});

test("the child's messages don't ask them to send again", () => {
  for (const m of [AI_RESTING_MESSAGE, AI_RESTING_VOICE_MESSAGE]) {
    assert.doesNotMatch(m, /send (that|it) again|try again now/i);
    assert.match(m, /grown-up/);
  }
});
