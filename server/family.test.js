import test from "node:test";
import assert from "node:assert/strict";
import { checkGuardianInvite } from "./family.js";

const fam = "0f0a0000-0000-4000-8000-000000000001";

test("a second guardian needs the family, a full email and a name", () => {
  assert.equal(checkGuardianInvite({}).error, "Choose your family.");
  assert.equal(checkGuardianInvite({ family_id: fam, email: "nope", name: "A" }).error, "Type a full email address.");
  assert.equal(checkGuardianInvite({ family_id: fam, email: "a@example.com", name: "  " }).error, "Type their name.");
  assert.equal(checkGuardianInvite({ family_id: fam, email: "a@example.com", name: "x".repeat(61) }).error, "Keep the name under 60 letters.");
});

test("a learner login's address cannot become a guardian", () => {
  assert.equal(checkGuardianInvite({ family_id: fam, email: "kid@learners.zivora.invalid", name: "Kid" }).error, "That address belongs to a learner login.");
});

test("values are cleaned, and the relationship defaults to parent", () => {
  assert.deepEqual(checkGuardianInvite({ family_id: fam, email: " Mum@Example.com ", name: " Sara " }),
    { family: fam, email: "mum@example.com", name: "Sara", relationship: "parent" });
  assert.equal(checkGuardianInvite({ family_id: fam, email: "g@example.com", name: "G", relationship: "grandfather" }).relationship, "grandfather");
});
