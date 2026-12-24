**ZIVORA ACADEMY**

Mastery Framework (ten subjects)

*Project reference document | Version 1.3 | 24 December 2026*

**Status: version 1.0 content agreed with Razwan on 21 December 2026 (all four open questions decided). Version 1.1 adds Stage 5 Secondary, as Razwan decided (section 10); he approved its wording as written on 21 December 2026. Version 1.2 moves from five mastery labels to seven, with the mapping Razwan agreed on 23 December 2026 (section 4). Version 1.3 adds Pakistan Studies, at Razwan's request on 24 December 2026.** This framework sits under the [AI Agent Blueprint v1.1](AI_AGENT_BLUEPRINT.md) and the [Assessment & Recording Guidelines](ASSESSMENT_GUIDELINES.md). Where they differ, those two documents win and this one is corrected. Decisions about it are also recorded in [DECISIONS.md](DECISIONS.md). The objective tables in the appendix are generated from `server/mastery-framework.js`, which is the copy the software uses; the two cannot drift apart (a test fails if they do).

# 1. Purpose

The framework is the shared map of what Zivora teaches and assesses in its ten subjects. It answers three questions for every learner:

1. What can this learner do on their own, in each part of each subject?
2. How strong is the evidence for that?
3. What should they learn next?

One map is used by every part of the AI agent, so that the tutor, the check-ins, the learning pathways, the lesson plans and the parent reports all talk about the same skills in the same words:

| Part of Zivora | How it uses the framework |
|---|---|
| AI tutor (blueprint 3.1) | Chooses a session goal from the learner's next objectives and records each attempt against an objective id. |
| AI check-ins (3.2) | Picks questions from the objectives at and just below the learner's level and tags every answer with an objective id. |
| Mastery labels and recall (4.3) | Holds one mastery label per objective, worked out from the tagged evidence, and rolls them up to strands. |
| Pathways and lesson plans (3.3, 3.4) | Sequences objectives from the learner's working stage in each strand, prerequisites first. |
| Parent and teacher reports (3.5, 12) | Report per strand: the working stage, the objectives secured, the evidence behind them and what is unknown. |

Section 8 says which of these connections are already live.

# 2. Structure

```
Subject (10) ->  Strand (5 to 8 per subject)  ->  Stage (1 to 5)  ->  Objective ("the learner can ...")
```

- **Subjects** are the seven assessment areas of blueprint 4.1 (Mathematics, English, Science, Logical reasoning, Coding & technology, Creativity and Life skills) plus **Urdu** and **Islamic studies**, added at Razwan's request on 21 December 2026, and **Pakistan Studies**, added at his request on 24 December 2026 (following the Punjab Textbook Board social studies books, heading to O Level Pakistan Studies 2059; see `docs/CURRICULUM_FRAMEWORK.md`). Islamic studies is optional for each learner (section 7). All ten subjects are in check-ins and the tutor.
- **Strands** are the lasting threads inside a subject, such as *Fractions, decimals and percentages* or *Online safety and responsible use*. A learner can be at different stages in different strands of the same subject, and usually is.
- **Stages** describe growth within a strand (section 3).
- **Objectives** are short, observable "can do" statements. Each has a permanent id of the form `subject.strand.stage.number`, for example `maths.fractions.3.2`. Records store the id, so wording can be improved later without losing history.

# 3. Stages

| Stage | Name | Check-in levels | About age |
|---|---|---|---|
| 1 | Foundation | A-B | 5-7 |
| 2 | Building | C-D | 7-9 |
| 3 | Extending | E-F | 9-11 |
| 4 | Advanced | G-H | 11-13 |
| 5 | Secondary | I-J | 13-15 |

The check-in levels A-J are the ones the AI check-ins use, so a check-in result can be read straight onto the framework. Levels I-J were added with Stage 5 in version 1.1.

The ages are a starting guide only (blueprint 2 and Guidelines 6). A learner's stage in a strand comes from their evidence, never from their age, and a learner can be at Stage 1 in one strand and Stage 3 in another. Stages are not school grades and reports must not present them as grade levels (blueprint 12).

Stage 5, Secondary (about 13-15), was added in version 1.1 (section 10, question 1). It broadly matches lower-secondary work (Pakistan grades 8-10, Cambridge Lower Secondary and early IGCSE/O level), as orientation only. A learner who is secure at Stage 5 in a strand is ready for exam-course work; a sixth stage can be appended the same way if needed.

# 4. Mastery of one objective

Each objective has one of seven labels (version 1.2), worked out from recorded attempts by the rules in `server/mastery-core.js`:

| Label | Rule |
|---|---|
| Not assessed | No attempts yet. |
| Introduced | Attempts, but none right yet. |
| Developing | Some right answers, but mixed, or missed recently. |
| Supported understanding | Right with help at least twice, the latest attempt right, no recent miss, but not yet right on their own twice. |
| Demonstrated independently | Right on their own at least twice, with no recent miss, but not yet shown to last a week or more. |
| Secure mastery | Right on their own at least 3 times, on at least 2 days a week or more apart, right on their own most recently and no miss in the latest attempts. |
| Retention confirmed | Secure mastery, and still right on their own on at least 3 days spread over 3 weeks or more. |

Until 23 December 2026 there were five labels. Razwan agreed the move to seven that day: *Practising* split into *Developing* and *Supported understanding*, *Nearly secure* became *Demonstrated independently*, *Mastered independently* became *Secure mastery*, and *Retention confirmed* was added above it. Migration 040 renamed any saved labels (Practising to Developing, Nearly secure to Demonstrated independently, Mastered independently to Secure mastery); the next recalculation from the evidence then puts each skill at its exact level. No evidence changed.

Every attempt carries a result (correct, partly correct, incorrect, not attempted) and a support level (independent, after a prompt, with a hint, after an explanation, not yet able), as in Guidelines 3 and 4. Only a correct, independent attempt counts toward independent mastery. A correct answer after a hint or explanation is supported learning (blueprint 4.3, Guidelines 5), and a recheck after an explanation in a check-in is always recorded as "after an explanation".

Each subject adds its own evidence rules, listed at the top of its appendix section. For example, in Logical reasoning a right answer counts as independent only if the learner can give the rule; in English, comprehension must be shown on at least two different passages; in Creativity, success is judged against the stage's expectations for fluency, flexibility, originality, elaboration and explanation, never against one right answer.

Spaced recall checks stay as they are: after each day of independent success the next check moves further away (2, 7, 21, then 60 days), and a miss brings it back to the next day.

# 5. From objectives to strands and subjects

- **A stage of a strand is secure** when every objective in that stage is at least *Demonstrated independently* and at least half are *Secure mastery* or *Retention confirmed*.
- **The working stage of a strand** is the first stage that is not yet secure. That is where teaching starts.
- **Evidence for a strand** is *none*, *partial* (some objectives at the working stage not yet assessed) or *full*. Reports show this next to the stage, and *none* or *partial* is stated plainly (blueprint 12, Guidelines 6).
- **There is no single grade for a subject.** A subject is reported as its strands, each with its working stage and evidence. This keeps strengths and gaps visible and avoids turning learning into one number.
- Stages below the working stage that were never assessed are not assumed secure. When a learner shows Stage 3 work in a strand, the AI checks one or two Stage 2 objectives before treating Stage 2 as secure, and records what it checked.

These rules are in `strandSummary()` in `server/mastery-framework.js`.

# 6. Where evidence comes from

| Source | Recorded as |
|---|---|
| AI check-in, approved by the learner's teacher | Attempts with result and support level per objective. |
| AI tutor session | Attempts with result and the help given. |
| Lesson record | What was actually taught and how the learner did. |
| Parent or teacher observation | A dated note with who saw it, for things a typed exchange cannot show. |
| External platforms (Khan Academy, Code.org, ReadTheory, Oak) | Not counted until imports are verified (blueprint 7); a parent may record what they saw as an observation. |

Some strands cannot be assessed through typed answers: reading aloud and fluency, speaking and listening, creating digital projects, design and making, and self-management. They are marked in the appendix as *tutor, lessons and observation only*. The AI must not claim evidence for them from a typed check-in, and reports must say where their evidence came from.

**Observations** (decided, section 10 question 2): a dated observation recorded by a parent or the learner's teacher, with its support level, counts like any other attempt. *Secure mastery* (and above) additionally needs at least one independent success from an AI check (an approved check-in or a tutor session), so mastery never rests on observation alone.

# 7. What the framework does not grade

- **Values and character** (blueprint 6): honesty, empathy, responsibility and the other values are explored through stories, reflection and practical challenges, but a child's moral worth is never graded and there are no points for claiming to be virtuous.
- **Faith and practice.** Islamic studies is a framework subject because Razwan asked for it, within the inclusive approach of blueprint 6: it is optional for each learner (the family chooses), always labelled as faith-specific learning, and no other subject depends on it. It assesses knowledge, understanding and skills such as recitation, never a child's faith, sincerity or personal practice, and the AI never asks whether a child prays, fasts or believes. Character (akhlaq) is assessed only as understanding of a teaching and how it applies to a described situation. Where teachings differ between schools of thought, the AI says so and follows the family's guidance.
- **Effort, confidence and engagement** are recorded as observations alongside the evidence, not as mastery labels.
- **Comparisons between children**: every learner is measured only against their own starting point. The framework never produces rankings.

# 8. Connection to the software

| Connection | State |
|---|---|
| Framework data with stable objective ids (`server/mastery-framework.js`) | Built and tested. |
| This document generated from the same data (`scripts/framework-doc.mjs`) | Built; `npm test` fails if they differ. |
| Strand roll-up rules (`strandSummary()`, `strandsFromProgress()`) | Built and tested. |
| Check-ins: the AI gets the subject's objectives for the stage of the question level and one stage either side, with the evidence rules, and tags each question with an objective id (`objective_id` on each item) | Built and tested with a stand-in AI; not yet tried with the real model. An id from another subject or one that does not exist is dropped. |
| Tutor: the AI gets the subject's objectives around the learner's age band, chooses the session goal from them and tags each attempt with an objective id | Built and tested with a stand-in AI; not yet tried with the real model. |
| Mastery labels: tagged attempts are grouped under the objective id (`skill_progress.skill_key` holds the id, `skill` the objective's words), so they roll up to strands. Mastered independently needs at least one independent success from an AI check, so a future observation record cannot make mastery on its own | Built and tested. No database change was needed. |
| Parent and teacher skills view: each learner's strands with working stage, secure stages and evidence; the objective id under each tagged skill | Built and tested. Children never see it. |
| Pathways: the AI gets the strand stages and the framework, starts from each strand's working stage and starts every unit outcome with its objective id; lesson plans keep the id | Built; real-model output not yet reviewed. |
| Weekly reports: progress per strand with working stage and amount of evidence, never one grade per subject | Built; real-model output not yet reviewed. |
| Skills recorded before this connection (named in the AI's own words) | Kept as they are and still shown. They are not matched to objective ids automatically; matching them would change learner records and needs a reviewed plan and a fresh backup first. |
| Recording observations by a parent or teacher | Built and tested (migration 015, `observations`): a parent or the learner's teacher records a dated observation against a framework objective with the result and support level, under Skills and mastery. The database stamps who recorded it and in which role; records cannot be edited or deleted (add a new one to correct); children never see them. They count toward the skill, but Mastered independently still needs an AI-check success. |
| Urdu and Islamic studies in check-ins, the tutor and pathways | Built and tested with a stand-in AI; not yet tried with the real model, which matters most for Urdu script. Urdu is offered to every learner. Islamic studies is off for every learner until a parent ticks it for that child on the Assessments page (`students.optional_subjects`, migration 011; only a parent in the family can change it). Each has its own AI guidance: Urdu questions in Urdu script with Roman Urdu answers counting for meaning; Islamic studies teaches and checks knowledge and understanding, never asks about the child's own faith or practice, and does not quote Quran or hadith in Arabic from memory. Recitation, reading aloud and speaking still need observation. |
| Stage 5 Secondary | Built and tested in version 1.1: every strand has Stage 5 objectives (ids `subject.strand.5.n`), check-ins have levels I-J (a learner aged 14 starts at I, 15 or older at J; younger learners start where they did before), and the AI is given Stage 5 objectives when a learner works at Stage 4 (Level G) or above, so it can move up. Migration 016 lets the database store levels I and J (applied live 21 Dec 2026). Not yet tried with the real model. |

# 9. Changing the framework

- The data in `server/mastery-framework.js` is the single source. After changing it, run `node scripts/framework-doc.mjs` to refresh the appendix.
- Objective ids are permanent. Better wording keeps the id. A statement that is dropped is retired (its number is not reused) and a new statement gets the next free number, so old records always point at what they meant.
- Any change to strands, stages, mastery rules or evidence rules raises the version number and is recorded in this document. Razwan approves changes before they go live.
- Coverage is informed in broad terms by common primary and lower-secondary curricula (such as the England National Curriculum, Cambridge Primary and Pakistan's national curriculum). This is orientation, not a certified alignment; a formal alignment check is a later task.

# 10. Questions decided with Razwan

1. **Beyond Stage 4.** *Decided (Razwan, 21 December 2026): add Stage 5, Secondary (about age 13-15, new check-in levels I-J), within the next few months, before Mayeda is secure at Stage 4 in any strand.* It will cover work such as algebra with equations, ratio and proportion, essay writing and planned scientific investigations. It is added by appending a fifth stage to every strand (existing ids do not change) and raising the framework to version 1.1. *Done in version 1.1 and live (21 December 2026); Razwan approved the Stage 5 wording as written.*
2. **Observations.** *Decided (Razwan, 21 December 2026): what a parent or teacher saw can count toward Mastered independently (now Secure mastery), but only alongside at least one AI check.* See section 6.
3. **Further subjects.** *Decided (Razwan, 21 December 2026): include Urdu and Islamic studies.* Both are now in the framework; Islamic studies is optional per learner (section 7). Adding them to check-ins and the tutor is part of the planned wiring (section 8).
4. **Stage secure rule.** *Decided (Razwan, 21 December 2026): keep it.* A stage is secure when every objective in it is at least Nearly secure and at least half are Mastered independently (section 5). Since version 1.2 that reads: at least Demonstrated independently, and at least half at Secure mastery or above.
5. **Seven mastery labels.** *Decided (Razwan, 23 December 2026): move from five labels to seven, with the mapping in section 4.*

# Appendix: objectives by subject and strand

<!-- framework-tables:start (generated by scripts/framework-doc.mjs; edit server/mastery-framework.js instead) -->

*Generated from framework data version 1.3.*

## A1. Mathematics (`maths`)

**What counts as evidence in this subject**

- A new example uses different numbers or a different context from the one taught.
- For calculation objectives, at least one independent success includes the learner saying how they worked it out.
- At least one independent success is a word problem or an everyday (rupees, time, measures) situation.

### Number and place value (`maths.number`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.number.1.1` | Counts, reads and writes numbers to 100 and counts on and back in ones, twos, fives and tens. |
| 1 Foundation (A-B) | `maths.number.1.2` | Compares and orders numbers to 100 using more than, less than and equal to. |
| 2 Building (C-D) | `maths.number.2.1` | Reads, writes and orders numbers to 10,000 and says the value of each digit. |
| 2 Building (C-D) | `maths.number.2.2` | Rounds numbers to the nearest 10 and 100 and estimates before calculating. |
| 3 Extending (E-F) | `maths.number.3.1` | Reads, writes, orders and rounds numbers to 1,000,000 and works with negative numbers in context. |
| 3 Extending (E-F) | `maths.number.3.2` | Uses factors, multiples, prime numbers, square numbers and cube numbers. |
| 4 Advanced (G-H) | `maths.number.4.1` | Uses place value with large numbers and decimals to three places, including rounding to a given accuracy. |
| 4 Advanced (G-H) | `maths.number.4.2` | Uses powers, roots, order of operations and negative numbers in calculations. |
| 5 Secondary (I-J) | `maths.number.5.1` | Uses standard form, the laws of indices and surds in simple cases. |
| 5 Secondary (I-J) | `maths.number.5.2` | Rounds to significant figures, estimates answers and gives upper and lower bounds of a measurement. |

### Calculation (`maths.calculation`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.calculation.1.1` | Adds and subtracts within 20 using facts and objects or drawings described in words. |
| 1 Foundation (A-B) | `maths.calculation.1.2` | Recognises doubling, halving and sharing equally as early multiplication and division. |
| 2 Building (C-D) | `maths.calculation.2.1` | Adds and subtracts three- and four-digit numbers using a written method. |
| 2 Building (C-D) | `maths.calculation.2.2` | Knows multiplication tables to 12 x 12 and the matching division facts. |
| 3 Extending (E-F) | `maths.calculation.3.1` | Multiplies and divides multi-digit numbers using written methods, including remainders. |
| 3 Extending (E-F) | `maths.calculation.3.2` | Chooses a sensible method (mental or written) and checks an answer with the inverse operation. |
| 4 Advanced (G-H) | `maths.calculation.4.1` | Uses all four operations fluently, including long division and decimals. |
| 4 Advanced (G-H) | `maths.calculation.4.2` | Solves multi-step problems and judges whether an answer is reasonable. |
| 5 Secondary (I-J) | `maths.calculation.5.1` | Calculates fluently with negative numbers, fractions, decimals and indices without a calculator, and uses a calculator efficiently for harder work. |
| 5 Secondary (I-J) | `maths.calculation.5.2` | Chooses and checks methods for multi-step problems, including reverse percentage and compound changes. |

### Fractions, decimals and percentages (`maths.fractions`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.fractions.1.1` | Finds a half and a quarter of a shape or a small amount. |
| 2 Building (C-D) | `maths.fractions.2.1` | Recognises, compares and finds simple fractions of amounts and adds fractions with the same denominator. |
| 2 Building (C-D) | `maths.fractions.2.2` | Understands tenths and hundredths as decimals in money and measures. |
| 3 Extending (E-F) | `maths.fractions.3.1` | Finds equivalent fractions, simplifies, and adds and subtracts fractions with related denominators. |
| 3 Extending (E-F) | `maths.fractions.3.2` | Connects fractions, decimals and percentages and finds simple percentages of amounts. |
| 4 Advanced (G-H) | `maths.fractions.4.1` | Calculates with fractions, decimals and percentages, including percentage increase, decrease, profit and loss. |
| 4 Advanced (G-H) | `maths.fractions.4.2` | Works with ratio and proportion in recipes, maps and sharing problems. |
| 5 Secondary (I-J) | `maths.fractions.5.1` | Solves problems with compound interest, depreciation and reverse percentages. |
| 5 Secondary (I-J) | `maths.fractions.5.2` | Uses direct and inverse proportion, including in rates and graphs. |

### Measurement, money and time (`maths.measures`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.measures.1.1` | Compares lengths, masses and capacities and recognises coins and notes. |
| 1 Foundation (A-B) | `maths.measures.1.2` | Tells the time to the hour and half hour and knows the days of the week. |
| 2 Building (C-D) | `maths.measures.2.1` | Measures and converts standard units (cm, m, g, kg, ml, l) and finds change from rupee amounts. |
| 2 Building (C-D) | `maths.measures.2.2` | Tells the time to the minute and works out simple durations. |
| 3 Extending (E-F) | `maths.measures.3.1` | Converts between units, calculates perimeter and area of rectangles and uses timetables. |
| 3 Extending (E-F) | `maths.measures.3.2` | Solves money problems with budgets, best value and change. |
| 4 Advanced (G-H) | `maths.measures.4.1` | Calculates area and volume of common shapes and converts between metric units and scales. |
| 4 Advanced (G-H) | `maths.measures.4.2` | Solves rate problems such as speed, unit price and time across a day. |
| 5 Secondary (I-J) | `maths.measures.5.1` | Calculates surface area and volume of prisms, cylinders, cones and spheres, and arc length and sector area. |
| 5 Secondary (I-J) | `maths.measures.5.2` | Uses compound measures (speed, density, pressure) and converts between them. |

### Shape, space and position (`maths.geometry`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.geometry.1.1` | Names and describes common 2D and 3D shapes. |
| 1 Foundation (A-B) | `maths.geometry.1.2` | Uses position and direction words (above, left, turn) to describe where something is. |
| 2 Building (C-D) | `maths.geometry.2.1` | Describes shapes by sides, corners, faces and lines of symmetry. |
| 2 Building (C-D) | `maths.geometry.2.2` | Recognises right angles and turns as quarter, half and full turns. |
| 3 Extending (E-F) | `maths.geometry.3.1` | Measures and classifies angles and uses properties of triangles and quadrilaterals. |
| 3 Extending (E-F) | `maths.geometry.3.2` | Uses coordinates and describes translations and reflections. |
| 4 Advanced (G-H) | `maths.geometry.4.1` | Uses angle facts (on a line, around a point, in a triangle) to find missing angles. |
| 4 Advanced (G-H) | `maths.geometry.4.2` | Works with circles, nets, scale drawings and coordinates in four quadrants. |
| 5 Secondary (I-J) | `maths.geometry.5.1` | Uses Pythagoras' theorem and basic trigonometry in right-angled triangles. |
| 5 Secondary (I-J) | `maths.geometry.5.2` | Uses congruence, similarity, angles in polygons and parallel lines, and simple circle facts to solve and prove. |

### Data and statistics (`maths.data`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.data.1.1` | Sorts objects and reads a simple tally or pictogram described in words. |
| 2 Building (C-D) | `maths.data.2.1` | Reads and answers questions from tables, bar charts and pictograms. |
| 3 Extending (E-F) | `maths.data.3.1` | Reads and interprets line graphs and timetables and finds the mean of a small set. |
| 4 Advanced (G-H) | `maths.data.4.1` | Chooses a suitable chart, compares sets with mean, median, mode and range, and uses simple probability. |
| 5 Secondary (I-J) | `maths.data.5.1` | Plans a statistical enquiry, uses grouped data, scatter graphs and correlation, and explains sampling bias. |
| 5 Secondary (I-J) | `maths.data.5.2` | Calculates probabilities of combined events with tree diagrams and sample spaces. |

### Patterns and algebra (`maths.algebra`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.algebra.1.1` | Continues and makes simple repeating and counting patterns. |
| 2 Building (C-D) | `maths.algebra.2.1` | Finds a missing number in a number sentence and describes a number pattern's rule. |
| 3 Extending (E-F) | `maths.algebra.3.1` | Describes and continues linear sequences and uses simple formulas in words. |
| 4 Advanced (G-H) | `maths.algebra.4.1` | Uses letters for unknowns, writes and solves simple equations and finds the nth term of a linear sequence. |
| 5 Secondary (I-J) | `maths.algebra.5.1` | Expands and factorises expressions, rearranges formulas, and solves linear equations, simultaneous equations and simple quadratics. |
| 5 Secondary (I-J) | `maths.algebra.5.2` | Plots and interprets straight-line and simple quadratic graphs, including gradient and intercept. |

### Problem solving and mathematical reasoning (`maths.reasoning`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `maths.reasoning.1.1` | Explains an answer using objects, pictures or words and tries another way when stuck. |
| 2 Building (C-D) | `maths.reasoning.2.1` | Picks out the important information in a word problem and says which operation fits and why. |
| 3 Extending (E-F) | `maths.reasoning.3.1` | Solves multi-step problems, checks results and explains a method so someone else could follow it. |
| 4 Advanced (G-H) | `maths.reasoning.4.1` | Reasons about general statements (always, sometimes, never true), spots errors and proves simple claims. |
| 5 Secondary (I-J) | `maths.reasoning.5.1` | Constructs a short algebraic proof and explains why a statement is true for all cases. |
| 5 Secondary (I-J) | `maths.reasoning.5.2` | Models a real problem mathematically, states assumptions and judges the limits of the answer. |

## A2. English (`reading`)

**What counts as evidence in this subject**

- Comprehension is shown on at least two different passages, not by answering the same passage twice.
- Writing evidence is the learner's own words; text that was copied or written with the tutor is supported work.
- Reading aloud, handwriting and speaking need an observed record from the tutor, a lesson or a parent or teacher.

### Phonics, word reading and fluency (`reading.word_reading`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.word_reading.1.1` | Blends sounds to read simple words and reads common exception words. |
| 1 Foundation (A-B) | `reading.word_reading.1.2` | Reads short sentences aloud with growing confidence. |
| 2 Building (C-D) | `reading.word_reading.2.1` | Reads longer words using syllables, prefixes and suffixes and reads aloud with expression. |
| 2 Building (C-D) | `reading.word_reading.2.2` | Self-corrects when a word does not make sense. |
| 3 Extending (E-F) | `reading.word_reading.3.1` | Reads age-appropriate books fluently and accurately, including unfamiliar words. |
| 3 Extending (E-F) | `reading.word_reading.3.2` | Uses punctuation to read aloud with meaning and pace. |
| 4 Advanced (G-H) | `reading.word_reading.4.1` | Reads complex texts fluently and adjusts reading for purpose (skim, scan, study). |
| 4 Advanced (G-H) | `reading.word_reading.4.2` | Reads aloud to an audience with clear expression. |
| 5 Secondary (I-J) | `reading.word_reading.5.1` | Reads demanding non-fiction and literature independently, using skimming, scanning and close reading as the task needs. |
| 5 Secondary (I-J) | `reading.word_reading.5.2` | Reads aloud a prepared text to an audience with fluency, pace and emphasis that bring out its meaning. |

### Reading comprehension (`reading.comprehension`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.comprehension.1.1` | Answers who, what and where questions about a short passage. |
| 1 Foundation (A-B) | `reading.comprehension.1.2` | Retells events in order and predicts what might happen next. |
| 2 Building (C-D) | `reading.comprehension.2.1` | Finds information in a passage and answers why and how questions. |
| 2 Building (C-D) | `reading.comprehension.2.2` | Makes simple inferences about characters' feelings from what they say and do. |
| 3 Extending (E-F) | `reading.comprehension.3.1` | Infers meaning and gives evidence from the text, summarises main ideas and tells fact from opinion. |
| 4 Advanced (G-H) | `reading.comprehension.4.1` | Analyses how a writer's choices create effect, compares texts and evaluates an argument. |
| 5 Secondary (I-J) | `reading.comprehension.5.1` | Analyses language, structure and form across a whole text and supports interpretations with well-chosen quotations. |
| 5 Secondary (I-J) | `reading.comprehension.5.2` | Compares writers' viewpoints and methods across texts, and evaluates how convincing an argument is. |

### Vocabulary (`reading.vocabulary`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.vocabulary.1.1` | Uses and understands everyday words and simple describing words. |
| 2 Building (C-D) | `reading.vocabulary.2.1` | Works out the meaning of new words from context and uses synonyms and antonyms. |
| 3 Extending (E-F) | `reading.vocabulary.3.1` | Uses prefixes, suffixes and roots to understand words and chooses precise vocabulary. |
| 4 Advanced (G-H) | `reading.vocabulary.4.1` | Understands figurative language, shades of meaning and subject-specific vocabulary. |
| 5 Secondary (I-J) | `reading.vocabulary.5.1` | Uses and explains academic and subject vocabulary, connotation and register precisely. |

### Grammar and punctuation (`reading.grammar`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.grammar.1.1` | Writes sentences with a capital letter and full stop and joins ideas with 'and'. |
| 2 Building (C-D) | `reading.grammar.2.1` | Uses past and present tense correctly and joins clauses with because, when, if and but. |
| 2 Building (C-D) | `reading.grammar.2.2` | Uses commas in lists, question marks, exclamation marks and apostrophes for contractions. |
| 3 Extending (E-F) | `reading.grammar.3.1` | Uses paragraphs, fronted adverbials, relative clauses and speech marks correctly. |
| 4 Advanced (G-H) | `reading.grammar.4.1` | Uses varied sentence structures, the active and passive voice, and semicolons, colons and dashes. |
| 5 Secondary (I-J) | `reading.grammar.5.1` | Controls complex sentences, paragraph cohesion and punctuation for clarity and effect, and explains the grammatical choices made. |

### Spelling (`reading.spelling`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.spelling.1.1` | Spells simple phonetic words and common exception words. |
| 2 Building (C-D) | `reading.spelling.2.1` | Spells words with common prefixes, suffixes and spelling patterns. |
| 3 Extending (E-F) | `reading.spelling.3.1` | Spells most words correctly and uses a dictionary or spelling rule to check. |
| 4 Advanced (G-H) | `reading.spelling.4.1` | Spells complex and subject-specific words and proofreads their own writing. |
| 5 Secondary (I-J) | `reading.spelling.5.1` | Spells accurately in extended writing, including technical vocabulary, and edits and proofreads without prompting. |

### Writing composition (`reading.writing`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.writing.1.1` | Writes a few sentences that make sense, in order. |
| 2 Building (C-D) | `reading.writing.2.1` | Writes a short story or account with a beginning, middle and end and some interesting words. |
| 3 Extending (E-F) | `reading.writing.3.1` | Plans, drafts and edits writing for a purpose and reader (story, letter, report, instructions). |
| 4 Advanced (G-H) | `reading.writing.4.1` | Writes in a range of forms with a controlled structure, style suited to the audience, and a developed argument. |
| 5 Secondary (I-J) | `reading.writing.5.1` | Writes an organised essay or argument with a clear thesis, evidence, counter-argument and conclusion. |
| 5 Secondary (I-J) | `reading.writing.5.2` | Adapts tone, structure and style for different audiences and purposes, such as reports, speeches and narratives. |

### Speaking and listening (`reading.speaking`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `reading.speaking.1.1` | Listens to and follows simple instructions and speaks in full sentences. |
| 2 Building (C-D) | `reading.speaking.2.1` | Retells and explains ideas clearly and asks relevant questions. |
| 3 Extending (E-F) | `reading.speaking.3.1` | Gives a short talk, takes part in a discussion and builds on what others say. |
| 4 Advanced (G-H) | `reading.speaking.4.1` | Presents and debates a point of view with reasons and responds to challenge respectfully. |
| 5 Secondary (I-J) | `reading.speaking.5.1` | Gives a structured presentation, takes part in formal discussion or debate, and responds to questions with evidence. |

## A3. Science (`science`)

**What counts as evidence in this subject**

- Knowledge and scientific thinking are recorded separately: knowing a fact is not the same as explaining or testing it.
- An independent explanation uses the learner's own words and an example not given in the question.
- Practical investigations done at home are observed evidence and are recorded with who saw them.

### Working scientifically (`science.enquiry`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `science.enquiry.1.1` | Observes closely, asks simple questions and describes what they notice. |
| 2 Building (C-D) | `science.enquiry.2.1` | Suggests how to find something out, makes a simple prediction and says what happened. |
| 3 Extending (E-F) | `science.enquiry.3.1` | Plans a fair test (changing one thing), records results in a table and draws a conclusion. |
| 4 Advanced (G-H) | `science.enquiry.4.1` | Identifies variables, explains how to make results reliable and evaluates evidence and its limits. |
| 5 Secondary (I-J) | `science.enquiry.5.1` | Plans a fair investigation with a hypothesis, controls variables and chooses suitable equipment and sample size. |
| 5 Secondary (I-J) | `science.enquiry.5.2` | Analyses results with tables and graphs, identifies anomalies and errors, and evaluates conclusions and improvements. |

### Living things and the human body (`science.living`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `science.living.1.1` | Names parts of the body, common animals and plants and says what living things need. |
| 2 Building (C-D) | `science.living.2.1` | Describes life cycles, food chains, healthy eating and how plants grow. |
| 3 Extending (E-F) | `science.living.3.1` | Classifies living things and explains the digestive, circulatory and skeletal systems at a simple level. |
| 4 Advanced (G-H) | `science.living.4.1` | Explains cells, adaptation, inheritance, ecosystems and the effects of lifestyle on health. |
| 5 Secondary (I-J) | `science.living.5.1` | Explains cell structure and transport, the main body systems, genetics and variation at a simple level. |
| 5 Secondary (I-J) | `science.living.5.2` | Explains photosynthesis, respiration, food chains and webs, and how disease spreads and is prevented. |

### Materials and matter (`science.materials`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `science.materials.1.1` | Names everyday materials and describes how they feel and look. |
| 2 Building (C-D) | `science.materials.2.1` | Compares materials by property (hard, waterproof, magnetic) and links properties to uses. |
| 3 Extending (E-F) | `science.materials.3.1` | Explains solids, liquids and gases, changes of state, dissolving and separating mixtures. |
| 4 Advanced (G-H) | `science.materials.4.1` | Explains particles, reversible and irreversible changes, and simple chemical reactions. |
| 5 Secondary (I-J) | `science.materials.5.1` | Uses atomic structure, the periodic table and simple formulas to explain the properties of elements and compounds. |
| 5 Secondary (I-J) | `science.materials.5.2` | Writes word and simple symbol equations for reactions, including acids, bases and rates of reaction. |

### Forces, energy, light, sound and electricity (`science.physical`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `science.physical.1.1` | Describes pushes and pulls, light and dark, and loud and quiet sounds. |
| 2 Building (C-D) | `science.physical.2.1` | Explains magnets, friction, shadows, and how sounds are made by vibrations. |
| 3 Extending (E-F) | `science.physical.3.1` | Explains gravity and air resistance, how we see, and builds and explains simple circuits in words. |
| 4 Advanced (G-H) | `science.physical.4.1` | Explains balanced and unbalanced forces, energy transfer, reflection and refraction, and current and voltage. |
| 5 Secondary (I-J) | `science.physical.5.1` | Calculates speed, acceleration, force, work, power and energy using formulas with correct units. |
| 5 Secondary (I-J) | `science.physical.5.2` | Explains waves, simple circuits (series and parallel, Ohm's law) and magnetism, with calculations where appropriate. |

### Earth, space and environment (`science.earth`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `science.earth.1.1` | Notices weather, seasons and day and night. |
| 2 Building (C-D) | `science.earth.2.1` | Describes rocks and soils, the water cycle and caring for the local environment. |
| 3 Extending (E-F) | `science.earth.3.1` | Explains the Earth, Sun and Moon system, day and night, and seasons. |
| 4 Advanced (G-H) | `science.earth.4.1` | Explains the solar system, climate and weather patterns, and human impact on the environment. |
| 5 Secondary (I-J) | `science.earth.5.1` | Explains the structure of the Earth, the rock and carbon cycles, and the causes and effects of climate change. |
| 5 Secondary (I-J) | `science.earth.5.2` | Evaluates ways of using resources and energy sustainably, including in Pakistan. |

## A4. Logical reasoning (`logic`)

**What counts as evidence in this subject**

- A right answer counts as independent only if the learner can state the rule or reason; a right answer with no reason is partly correct.
- Mastery needs success on puzzles the learner has not seen, not a repeat of a practised type with new numbers only.

### Patterns and sequences (`logic.patterns`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `logic.patterns.1.1` | Continues a repeating pattern of shapes, colours or numbers described in words. |
| 2 Building (C-D) | `logic.patterns.2.1` | Finds the rule in a growing number or letter sequence and the missing term. |
| 3 Extending (E-F) | `logic.patterns.3.1` | Solves sequences with two-step or changing rules and explains the rule. |
| 4 Advanced (G-H) | `logic.patterns.4.1` | Generalises a pattern into a rule that works for any position and tests it. |
| 5 Secondary (I-J) | `logic.patterns.5.1` | Finds and proves general rules for linear, quadratic and recursive patterns, and explains why the rule holds. |

### Classification and comparison (`logic.classification`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `logic.classification.1.1` | Sorts things by one property and finds the odd one out with a reason. |
| 2 Building (C-D) | `logic.classification.2.1` | Sorts by two rules at once and explains analogies (cat is to kitten as dog is to ...). |
| 3 Extending (E-F) | `logic.classification.3.1` | Uses Venn and Carroll diagrams in words and explains more abstract analogies. |
| 4 Advanced (G-H) | `logic.classification.4.1` | Builds classification systems and compares several ways of grouping the same set. |
| 5 Secondary (I-J) | `logic.classification.5.1` | Uses sets, Venn diagrams and decision trees to organise complex information and justifies the criteria chosen. |

### Deductive reasoning (`logic.deduction`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `logic.deduction.1.1` | Follows a simple if-then clue to find an answer. |
| 2 Building (C-D) | `logic.deduction.2.1` | Solves logic puzzles with two or three clues and explains each step. |
| 3 Extending (E-F) | `logic.deduction.3.1` | Solves grid-style puzzles, spots what must, might or cannot be true, and eliminates options. |
| 4 Advanced (G-H) | `logic.deduction.4.1` | Builds chains of reasoning, spots flawed arguments and justifies a conclusion. |
| 5 Secondary (I-J) | `logic.deduction.5.1` | Identifies premises, conclusions, hidden assumptions and common fallacies in an argument. |
| 5 Secondary (I-J) | `logic.deduction.5.2` | Uses simple formal logic (if-then, and, or, not) to test whether a conclusion follows. |

### Spatial reasoning (`logic.spatial`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `logic.spatial.1.1` | Follows and gives simple directions and describes positions. |
| 2 Building (C-D) | `logic.spatial.2.1` | Follows step-by-step movement on a grid described in words and imagines simple turns. |
| 3 Extending (E-F) | `logic.spatial.3.1` | Visualises rotations, reflections and folding, and plans routes. |
| 4 Advanced (G-H) | `logic.spatial.4.1` | Visualises 3D shapes from descriptions and solves multi-step spatial problems. |
| 5 Secondary (I-J) | `logic.spatial.5.1` | Solves problems involving rotations, cross-sections, plans and elevations of 3D shapes, and mental transformations. |

### Problem-solving strategies (`logic.strategy`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `logic.strategy.1.1` | Tries a strategy, notices when it is not working and tries another. |
| 2 Building (C-D) | `logic.strategy.2.1` | Uses a systematic method such as listing, a table or working backwards. |
| 3 Extending (E-F) | `logic.strategy.3.1` | Breaks a problem into parts, chooses a strategy and checks the answer makes sense. |
| 4 Advanced (G-H) | `logic.strategy.4.1` | Compares strategies, explains which is more efficient, and generalises the solution. |
| 5 Secondary (I-J) | `logic.strategy.5.1` | Tackles unfamiliar, open problems by choosing and adapting strategies, and explains why the solution is complete and correct. |

## A5. Coding & technology (`coding`)

**What counts as evidence in this subject**

- Predicting and debugging are checked on programs the learner has not seen before.
- A project counts as evidence only with a record of what the learner built and explained; finished projects copied from a tutorial are supported work.
- Online safety is assessed by what the learner would do in a described situation and why.

### Algorithms and sequencing (`coding.algorithms`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `coding.algorithms.1.1` | Puts the steps of an everyday task in the right order. |
| 2 Building (C-D) | `coding.algorithms.2.1` | Writes clear step-by-step instructions that someone else can follow exactly. |
| 3 Extending (E-F) | `coding.algorithms.3.1` | Designs an algorithm for a problem and improves it to use fewer steps. |
| 4 Advanced (G-H) | `coding.algorithms.4.1` | Compares algorithms for efficiency and breaks a problem into reusable parts (decomposition). |
| 5 Secondary (I-J) | `coding.algorithms.5.1` | Describes and traces standard algorithms (searching, sorting) and compares their efficiency in simple terms. |
| 5 Secondary (I-J) | `coding.algorithms.5.2` | Designs algorithms with flowcharts or pseudocode for problems with several parts. |

### Programming concepts (`coding.programming`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `coding.programming.1.1` | Predicts what a short sequence of commands will do (for example moving a robot). |
| 2 Building (C-D) | `coding.programming.2.1` | Uses and explains repeat loops and simple if-then choices. |
| 3 Extending (E-F) | `coding.programming.3.1` | Uses variables, conditions and loops together in a Scratch-style or block program described in words. |
| 4 Advanced (G-H) | `coding.programming.4.1` | Reads and writes short text-based programs with variables, conditions, loops and functions. |
| 5 Secondary (I-J) | `coding.programming.5.1` | Writes programs in a text language using lists, functions with parameters and input validation. |
| 5 Secondary (I-J) | `coding.programming.5.2` | Reads unfamiliar code and explains what it does and why. |

### Debugging (`coding.debugging`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `coding.debugging.1.1` | Spots a step in the wrong place in a short set of instructions. |
| 2 Building (C-D) | `coding.debugging.2.1` | Finds and fixes one bug in a short program and explains what was wrong. |
| 3 Extending (E-F) | `coding.debugging.3.1` | Tests a program, finds bugs systematically and explains the fix. |
| 4 Advanced (G-H) | `coding.debugging.4.1` | Debugs logic errors, uses test cases and explains why the fix works. |
| 5 Secondary (I-J) | `coding.debugging.5.1` | Tests programs systematically with normal, boundary and wrong inputs, and fixes syntax, runtime and logic errors. |

### Digital literacy and data (`coding.digital_literacy`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `coding.digital_literacy.1.1` | Names common devices and what they are used for. |
| 2 Building (C-D) | `coding.digital_literacy.2.1` | Saves, finds and organises work and searches with simple keywords. |
| 3 Extending (E-F) | `coding.digital_literacy.3.1` | Judges whether online information is reliable and understands how data is collected and used. |
| 4 Advanced (G-H) | `coding.digital_literacy.4.1` | Understands how the internet, search engines and AI tools work at a simple level and uses them critically. |
| 5 Secondary (I-J) | `coding.digital_literacy.5.1` | Explains how data is stored and sent (binary, networks, encryption basics) and evaluates sources and AI output for accuracy and bias. |
| 5 Secondary (I-J) | `coding.digital_literacy.5.2` | Uses spreadsheets or simple databases to organise, analyse and present data. |

### Online safety and responsible use (`coding.online_safety`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `coding.online_safety.1.1` | Knows to tell a trusted adult if something online is upsetting or strange. |
| 2 Building (C-D) | `coding.online_safety.2.1` | Keeps personal information private and understands why passwords matter. |
| 3 Extending (E-F) | `coding.online_safety.3.1` | Recognises scams, unkind behaviour and strangers online and knows what to do. |
| 4 Advanced (G-H) | `coding.online_safety.4.1` | Manages their digital footprint, screen time and respectful behaviour, and uses AI honestly. |
| 5 Secondary (I-J) | `coding.online_safety.5.1` | Explains privacy, data protection, scams and misinformation, and acts safely and ethically online, including with AI tools. |

### Creating digital projects (`coding.making`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `coding.making.1.1` | Makes a simple drawing, animation or story with a guided digital tool. |
| 2 Building (C-D) | `coding.making.2.1` | Plans and builds a short animation or game with a block-based tool. |
| 3 Extending (E-F) | `coding.making.3.1` | Designs, builds, tests and improves a project for an audience. |
| 4 Advanced (G-H) | `coding.making.4.1` | Builds a multi-part project, documents it and explains the design choices. |
| 5 Secondary (I-J) | `coding.making.5.1` | Plans, builds, tests and evaluates a project for a real user, iterating on feedback. |

## A6. Creativity (`creativity`)

**What counts as evidence in this subject**

- Open tasks are judged against the stage's expectations for fluency (how many ideas), flexibility (how different), originality, elaboration (detail) and explanation, never against one right answer.
- Independent success means meeting the stage's expectation in at least three of those five qualities, on a different task each time.
- Never grade a child's taste or imagination as wrong; record what they produced and what would stretch it.

### Generating ideas (`creativity.ideas`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `creativity.ideas.1.1` | Suggests two or three ideas for a simple prompt (uses for a cup). |
| 2 Building (C-D) | `creativity.ideas.2.1` | Suggests several ideas, including some that are unusual, and builds on one idea. |
| 3 Extending (E-F) | `creativity.ideas.3.1` | Generates many varied ideas, combines ideas and explains which is most promising. |
| 4 Advanced (G-H) | `creativity.ideas.4.1` | Generates and evaluates ideas against criteria and develops the strongest one in depth. |
| 5 Secondary (I-J) | `creativity.ideas.5.1` | Uses deliberate creative methods (such as constraints, analogy or combining ideas) to generate original ideas, and justifies the chosen one. |

### Storytelling and expression (`creativity.storytelling`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `creativity.storytelling.1.1` | Tells or continues a simple story with a character and an event. |
| 2 Building (C-D) | `creativity.storytelling.2.1` | Creates a story with a problem and a solution and describes a setting. |
| 3 Extending (E-F) | `creativity.storytelling.3.1` | Creates stories with developed characters, a twist or a different point of view. |
| 4 Advanced (G-H) | `creativity.storytelling.4.1` | Shapes a story or piece for a chosen effect, theme or audience. |
| 5 Secondary (I-J) | `creativity.storytelling.5.1` | Creates a sustained piece (story, script or performance) with a clear structure, voice and intended effect on the audience. |

### Design and making (`creativity.design`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `creativity.design.1.1` | Makes something from simple materials and says what it is for. |
| 2 Building (C-D) | `creativity.design.2.1` | Plans a design for a purpose and explains the materials chosen. |
| 3 Extending (E-F) | `creativity.design.3.1` | Designs, makes, tests and improves something to solve a real problem. |
| 4 Advanced (G-H) | `creativity.design.4.1` | Designs to a brief with constraints, prototypes and evaluates against the brief. |
| 5 Secondary (I-J) | `creativity.design.5.1` | Works through a full design cycle for a real need: research, specification, prototype, testing and refinement. |

### Flexible problem solving (`creativity.flexible_thinking`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `creativity.flexible_thinking.1.1` | Finds another way to do something when the first way does not work. |
| 2 Building (C-D) | `creativity.flexible_thinking.2.1` | Changes part of an idea to make it better and explains why. |
| 3 Extending (E-F) | `creativity.flexible_thinking.3.1` | Looks at a problem from someone else's point of view to find a new solution. |
| 4 Advanced (G-H) | `creativity.flexible_thinking.4.1` | Questions assumptions in a problem and suggests original, workable solutions. |
| 5 Secondary (I-J) | `creativity.flexible_thinking.5.1` | Reframes a problem from several viewpoints and combines ideas from different subjects into a workable solution. |

### Reflecting and improving (`creativity.reflection`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `creativity.reflection.1.1` | Says what they like about their own work. |
| 2 Building (C-D) | `creativity.reflection.2.1` | Says one thing that went well and one thing to change. |
| 3 Extending (E-F) | `creativity.reflection.3.1` | Uses feedback to improve a piece of work and explains the change. |
| 4 Advanced (G-H) | `creativity.reflection.4.1` | Critiques their own and others' work constructively against agreed criteria. |
| 5 Secondary (I-J) | `creativity.reflection.5.1` | Evaluates their own creative process and outcome in depth, using feedback to set specific next steps. |

## A7. Life skills (`life`)

**What counts as evidence in this subject**

- The reasoning is marked, not only the final answer: a sensible choice with a clear reason is correct even if another choice was possible.
- Real-life evidence (planning a day, paying in a shop, solving a disagreement) is observed evidence, recorded with who saw it.
- Situations use familiar settings for a child in Pakistan, with money in rupees.

### Money sense (`life.money`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `life.money.1.1` | Recognises rupee coins and notes and knows that things cost money. |
| 2 Building (C-D) | `life.money.2.1` | Works out costs and change and chooses what to buy within an amount. |
| 3 Extending (E-F) | `life.money.3.1` | Makes a simple budget, compares value for money and understands saving. |
| 4 Advanced (G-H) | `life.money.4.1` | Plans a budget with income and spending, understands profit, loss and simple interest, and spots unfair deals. |
| 5 Secondary (I-J) | `life.money.5.1` | Compares savings, borrowing and payment options, including interest and hidden costs, and plans for a goal over months. |
| 5 Secondary (I-J) | `life.money.5.2` | Explains how small businesses work (costs, pricing, profit) and how to avoid fraud and scams. |

### Time and planning (`life.time_planning`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `life.time_planning.1.1` | Knows the order of the daily routine and what comes next. |
| 2 Building (C-D) | `life.time_planning.2.1` | Plans a short task with steps and estimates how long it takes. |
| 3 Extending (E-F) | `life.time_planning.3.1` | Plans a day or a project with priorities, timings and a checklist. |
| 4 Advanced (G-H) | `life.time_planning.4.1` | Manages longer projects with deadlines, adjusts a plan when things change and reviews it. |
| 5 Secondary (I-J) | `life.time_planning.5.1` | Plans study and commitments across weeks, prioritises when demands clash, and keeps to the plan or adapts it with reasons. |

### Communication and collaboration (`life.communication`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `life.communication.1.1` | Takes turns, shares and says how they feel. |
| 2 Building (C-D) | `life.communication.2.1` | Listens to others, explains their view and helps solve a small disagreement fairly. |
| 3 Extending (E-F) | `life.communication.3.1` | Works in a team with a role, gives and takes feedback kindly and resolves conflict. |
| 4 Advanced (G-H) | `life.communication.4.1` | Leads or contributes to a group task, negotiates and communicates clearly in writing and speech. |
| 5 Secondary (I-J) | `life.communication.5.1` | Communicates formally and informally as the situation needs (emails, interviews, meetings) and resolves disagreements constructively. |

### Health, safety and wellbeing (`life.health_safety`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `life.health_safety.1.1` | Knows basic hygiene, healthy food and how to stay safe at home and on the road. |
| 2 Building (C-D) | `life.health_safety.2.1` | Makes healthy choices and knows what to do in a simple emergency. |
| 3 Extending (E-F) | `life.health_safety.3.1` | Understands balanced diet, sleep and exercise and recognises and manages feelings. |
| 4 Advanced (G-H) | `life.health_safety.4.1` | Makes informed choices about health and safety and knows where to find help. |
| 5 Secondary (I-J) | `life.health_safety.5.1` | Explains how sleep, diet, exercise and screen use affect health and learning, and handles risk and peer pressure with clear strategies. |
| 5 Secondary (I-J) | `life.health_safety.5.2` | Knows basic first aid and how to get help in an emergency. |

### Self-management and responsibility (`life.self_management`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `life.self_management.1.1` | Looks after their own belongings and finishes small jobs with reminders. |
| 2 Building (C-D) | `life.self_management.2.1` | Keeps to a routine and does agreed jobs with few reminders. |
| 3 Extending (E-F) | `life.self_management.3.1` | Sets a personal goal, tracks it and takes responsibility for mistakes. |
| 4 Advanced (G-H) | `life.self_management.4.1` | Manages their own learning and responsibilities and reflects on how to improve. |
| 5 Secondary (I-J) | `life.self_management.5.1` | Sets their own learning goals, tracks progress, seeks help when needed and takes responsibility for agreed tasks without reminders. |

### Everyday decisions and problem solving (`life.decisions`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `life.decisions.1.1` | Makes a simple choice between two options and says why. |
| 2 Building (C-D) | `life.decisions.2.1` | Thinks about what might happen before choosing and asks for help when needed. |
| 3 Extending (E-F) | `life.decisions.3.1` | Weighs pros and cons of options in an everyday situation and explains the choice. |
| 4 Advanced (G-H) | `life.decisions.4.1` | Makes reasoned decisions considering others, risks and longer-term effects. |
| 5 Secondary (I-J) | `life.decisions.5.1` | Weighs options using evidence, values and consequences for themselves and others, and explains the decision made. |

## A8. Urdu (`urdu`)

**What counts as evidence in this subject**

- Urdu is assessed in Urdu script (Nastaliq); a right answer typed in Roman Urdu counts for meaning but not for writing or spelling.
- Comprehension is shown on at least two different passages, as in English.
- Reading aloud, pronunciation and speaking need an observed record from the tutor, a lesson or a parent or teacher.

### Letters, joining and word reading (`urdu.letters_reading`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `urdu.letters_reading.1.1` | Recognises and sounds the Urdu letters (haroof-e-tahajji) and the short vowel marks (aerab). |
| 1 Foundation (A-B) | `urdu.letters_reading.1.2` | Reads simple joined words aloud. |
| 2 Building (C-D) | `urdu.letters_reading.2.1` | Reads joined words and short sentences aloud with growing fluency. |
| 3 Extending (E-F) | `urdu.letters_reading.3.1` | Reads age-appropriate stories and passages aloud fluently, including unfamiliar words. |
| 4 Advanced (G-H) | `urdu.letters_reading.4.1` | Reads poetry and longer prose aloud with expression and correct pronunciation. |
| 5 Secondary (I-J) | `urdu.letters_reading.5.1` | Reads classical and modern prose and poetry aloud fluently, with correct pronunciation, pauses and expression. |

### Reading comprehension (`urdu.comprehension`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `urdu.comprehension.1.1` | Answers simple who, what and where questions about a very short Urdu passage. |
| 2 Building (C-D) | `urdu.comprehension.2.1` | Finds information in a short story or passage and retells it in their own words. |
| 3 Extending (E-F) | `urdu.comprehension.3.1` | Infers meaning, explains a character's feelings and summarises the main idea of a passage. |
| 4 Advanced (G-H) | `urdu.comprehension.4.1` | Explains the message of a story, essay or poem and how the writer expresses it. |
| 5 Secondary (I-J) | `urdu.comprehension.5.1` | Analyses themes, style and literary devices (tashbeeh, isti'ara) in prose and poetry, and explains a verse in their own words (tashreeh). |

### Vocabulary and expressions (`urdu.vocabulary`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `urdu.vocabulary.1.1` | Knows everyday Urdu words for family, home, school, food, colours and numbers. |
| 2 Building (C-D) | `urdu.vocabulary.2.1` | Uses synonyms and opposites (mutaradif, mutazad) and common describing words. |
| 3 Extending (E-F) | `urdu.vocabulary.3.1` | Understands and uses common muhawaray and proverbs in context. |
| 4 Advanced (G-H) | `urdu.vocabulary.4.1` | Chooses precise, formal or literary vocabulary to suit the purpose. |
| 5 Secondary (I-J) | `urdu.vocabulary.5.1` | Uses idioms (muhawaray), proverbs (zarb-ul-amsaal) and formal vocabulary accurately in their own writing. |

### Grammar (qawaid) (`urdu.grammar`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `urdu.grammar.1.1` | Uses singular and plural and masculine and feminine forms in simple sentences. |
| 2 Building (C-D) | `urdu.grammar.2.1` | Identifies ism, fail and harf and uses past, present and future tense correctly. |
| 3 Extending (E-F) | `urdu.grammar.3.1` | Uses sifat, zameer and correct word order, and punctuates sentences properly. |
| 4 Advanced (G-H) | `urdu.grammar.4.1` | Uses complex sentences, active and passive forms, and corrects grammatical errors. |
| 5 Secondary (I-J) | `urdu.grammar.5.1` | Analyses sentences (tarkeeb), uses all tenses and sentence types correctly, and corrects errors in others' writing. |

### Writing (`urdu.writing`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `urdu.writing.1.1` | Writes letters and simple joined words correctly. |
| 2 Building (C-D) | `urdu.writing.2.1` | Writes simple sentences and a few lines about a picture or a familiar topic. |
| 3 Extending (E-F) | `urdu.writing.3.1` | Writes a paragraph, a short story, an application or a letter with correct spelling. |
| 4 Advanced (G-H) | `urdu.writing.4.1` | Writes an essay (mazmoon), a formal letter or a summary with a clear structure and suitable style. |
| 5 Secondary (I-J) | `urdu.writing.5.1` | Writes a well-organised essay, application, letter, dialogue or story summary in a suitable style, with few errors. |

### Speaking and listening (`urdu.speaking`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `urdu.speaking.1.1` | Understands simple spoken Urdu instructions and answers in short sentences. |
| 2 Building (C-D) | `urdu.speaking.2.1` | Speaks about familiar topics and retells a story in Urdu. |
| 3 Extending (E-F) | `urdu.speaking.3.1` | Takes part in conversation and discussion and recites a poem with understanding. |
| 4 Advanced (G-H) | `urdu.speaking.4.1` | Gives a short speech or presentation in Urdu and responds to questions. |
| 5 Secondary (I-J) | `urdu.speaking.5.1` | Speaks in a debate or gives a prepared speech in clear, formal Urdu and answers questions on the spot. |

## A9. Pakistan Studies (`pakistan`)

**What counts as evidence in this subject**

- Follows the Punjab Textbook Board social studies books for the learner's class, heading to Cambridge O Level Pakistan Studies (2059); objectives are in Zivora's own words.
- A new example uses a different place, event, person or source from the one taught.
- At least one independent success explains a cause, a reason or a link, not only a fact.
- Map and data objectives are shown with a map, table or graph described in words. On questions where people's views differ, the learner is assessed on describing the views fairly with evidence, never on holding a particular opinion.

### Me, my community and society (`pakistan.community`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `pakistan.community.1.1` | Names family members and community helpers (such as a doctor, teacher or police officer) and says how they help. |
| 1 Foundation (A-B) | `pakistan.community.1.2` | Follows rules at home and school and says why rules matter. |
| 2 Building (C-D) | `pakistan.community.2.1` | Explains how families, neighbours and schools work together and what each member's duties are. |
| 3 Extending (E-F) | `pakistan.community.3.1` | Describes ways people help their community, such as volunteering, and plans a small community action. |
| 4 Advanced (G-H) | `pakistan.community.4.1` | Discusses social issues such as education, health and equality and suggests how communities can respond. |
| 5 Secondary (I-J) | `pakistan.community.5.1` | Analyses social challenges in Pakistan, such as literacy, health and equal opportunities, and evaluates possible solutions. |

### Maps, places and the environment (`pakistan.geography`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `pakistan.geography.1.1` | Describes their home, street and local area and uses direction words to say where places are. |
| 2 Building (C-D) | `pakistan.geography.2.1` | Reads a simple map with a key and compass directions and names Pakistan's provinces and their capitals. |
| 2 Building (C-D) | `pakistan.geography.2.2` | Describes Pakistan's landforms, weather and seasons and how they affect daily life. |
| 3 Extending (E-F) | `pakistan.geography.3.1` | Uses scale, latitude and longitude and physical and political maps to locate Pakistan's regions, rivers, mountains and neighbouring countries. |
| 3 Extending (E-F) | `pakistan.geography.3.2` | Explains Pakistan's climate zones, natural resources and environmental issues such as water shortage and pollution. |
| 4 Advanced (G-H) | `pakistan.geography.4.1` | Explains population, migration and the growth of cities in Pakistan using maps, graphs and data. |
| 4 Advanced (G-H) | `pakistan.geography.4.2` | Explains the causes and effects of natural hazards such as floods and earthquakes in Pakistan and how people prepare for them. |
| 5 Secondary (I-J) | `pakistan.geography.5.1` | Analyses Pakistan's land, climate, water, farming, minerals, energy and industry with data, and evaluates sustainable choices. |

### History of Pakistan and the region (`pakistan.history`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `pakistan.history.1.1` | Talks about then and now in their own family and knows that Pakistan is our country, made in 1947. |
| 2 Building (C-D) | `pakistan.history.2.1` | Retells in simple words how Pakistan was created, including the roles of Quaid-e-Azam Muhammad Ali Jinnah and Allama Muhammad Iqbal. |
| 3 Extending (E-F) | `pakistan.history.3.1` | Describes the main events of the Pakistan Movement from 1857 to 1947 and the roles of its leaders. |
| 3 Extending (E-F) | `pakistan.history.3.2` | Places periods of the region's past (Indus Valley, Gandhara, Mughal times, British rule) in order on a timeline. |
| 4 Advanced (G-H) | `pakistan.history.4.1` | Explains the causes and results of key events in the history of the subcontinent and Pakistan, using sources. |
| 4 Advanced (G-H) | `pakistan.history.4.2` | Compares what different sources say about an event and explains which is more reliable and why. |
| 5 Secondary (I-J) | `pakistan.history.5.1` | Explains, with evidence, key developments in the history of the subcontinent and Pakistan from the 18th century to the present, and weighs why they happened. |
| 5 Secondary (I-J) | `pakistan.history.5.2` | Writes a structured historical answer that weighs several causes and uses sources. |

### People, languages and culture (`pakistan.culture`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `pakistan.culture.1.1` | Names Pakistan's national flag, anthem and national language and some festivals and foods. |
| 2 Building (C-D) | `pakistan.culture.2.1` | Describes the languages, dress, food and festivals of different regions of Pakistan and respects differences. |
| 3 Extending (E-F) | `pakistan.culture.3.1` | Explains how heritage sites, crafts and traditions show the history of the different peoples of Pakistan. |
| 4 Advanced (G-H) | `pakistan.culture.4.1` | Explains what poets, Sufis, scientists and leaders contributed to the culture of the region. |
| 5 Secondary (I-J) | `pakistan.culture.5.1` | Evaluates how culture, language and identity have shaped Pakistan and its regions, including its minorities. |

### Citizenship, government and rights (`pakistan.citizenship`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `pakistan.citizenship.1.1` | Shows good manners, sharing and care for other people and for public places. |
| 2 Building (C-D) | `pakistan.citizenship.2.1` | Explains the rights and duties of a citizen and why we follow laws, including traffic rules. |
| 3 Extending (E-F) | `pakistan.citizenship.3.1` | Describes the levels of government in Pakistan (federal, provincial and local), elections and the role of the constitution in simple terms. |
| 4 Advanced (G-H) | `pakistan.citizenship.4.1` | Explains the main features of the constitution, fundamental rights and the work of the national and provincial assemblies. |
| 5 Secondary (I-J) | `pakistan.citizenship.5.1` | Explains how Pakistan's constitution, institutions and relations with other countries have developed, describing different views fairly. |

### Work, resources and the economy (`pakistan.economy`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `pakistan.economy.1.1` | Names common jobs and says that people work to earn money to buy what they need. |
| 2 Building (C-D) | `pakistan.economy.2.1` | Describes farming, factories and services and how goods travel from a farm or factory to the market. |
| 3 Extending (E-F) | `pakistan.economy.3.1` | Explains Pakistan's main crops and industries, imports and exports, and why saving and paying taxes matter. |
| 4 Advanced (G-H) | `pakistan.economy.4.1` | Explains the parts that farming, industry, energy and trade play in Pakistan's economy and the challenges each faces. |
| 5 Secondary (I-J) | `pakistan.economy.5.1` | Evaluates trade, transport, communications and economic development in Pakistan using data. |

## A10. Islamic studies (`islamic`)

*Optional: the family chooses whether a learner takes this subject.*

**What counts as evidence in this subject**

- Islamic studies is optional: the family chooses whether a learner takes it, and it is always labelled as faith-specific learning. Learners who do not take it are not disadvantaged anywhere else in Zivora.
- Assess knowledge, understanding and skills (recitation, explaining a teaching, applying it to a described situation), never a child's faith, sincerity or personal practice. Do not ask whether a child prays, fasts or believes.
- Character (akhlaq) is assessed only as understanding of the teaching and how it could apply in a situation; a child's moral worth is never graded (blueprint 6).
- Recitation and memorisation need an observed record from the tutor, a lesson or a parent or teacher. Where teachings differ between schools of thought, the AI says so and follows the family's guidance.

### Quran reading and recitation (`islamic.quran_reading`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `islamic.quran_reading.1.1` | Recognises the Arabic letters and short vowels and reads simple words from the Qaida. |
| 2 Building (C-D) | `islamic.quran_reading.2.1` | Reads from the Quran with correct letters and basic tajweed, with support. |
| 3 Extending (E-F) | `islamic.quran_reading.3.1` | Recites fluently with the main tajweed rules. |
| 4 Advanced (G-H) | `islamic.quran_reading.4.1` | Recites with tajweed independently and can name the rule being applied. |
| 5 Secondary (I-J) | `islamic.quran_reading.5.1` | Recites longer passages with tajweed fluently and corrects their own mistakes. |

### Memorisation (surahs and duas) (`islamic.memorisation`)

Evidence from: tutor, lessons and observation only (not typed check-ins).

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `islamic.memorisation.1.1` | Recites short surahs and everyday duas from memory. |
| 2 Building (C-D) | `islamic.memorisation.2.1` | Recites more short surahs and the words of salah from memory. |
| 3 Extending (E-F) | `islamic.memorisation.3.1` | Recites longer selected surahs from memory with understanding of their main meaning. |
| 4 Advanced (G-H) | `islamic.memorisation.4.1` | Keeps an agreed memorisation plan and revises earlier surahs accurately. |
| 5 Secondary (I-J) | `islamic.memorisation.5.1` | Memorises longer surahs or passages on a plan and recites them accurately with revision of earlier memorisation. |

### Understanding the Quran and Hadith (`islamic.quran_meaning`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `islamic.quran_meaning.1.1` | Tells in simple words what a familiar short surah or saying is about. |
| 2 Building (C-D) | `islamic.quran_meaning.2.1` | Explains the main message of short surahs and well-known hadith. |
| 3 Extending (E-F) | `islamic.quran_meaning.3.1` | Explains the meaning and lessons of selected passages and hadith in their own words. |
| 4 Advanced (G-H) | `islamic.quran_meaning.4.1` | Discusses the context and teachings of selected passages and how they apply to life today. |
| 5 Secondary (I-J) | `islamic.quran_meaning.5.1` | Explains themes of selected surahs and hadith with their context, and how scholars have understood them. |

### Beliefs and practices (`islamic.beliefs_practices`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `islamic.beliefs_practices.1.1` | Names the five pillars of Islam and knows what wudu and salah are. |
| 2 Building (C-D) | `islamic.beliefs_practices.2.1` | Describes the steps of wudu and salah and the meaning of the main beliefs (iman). |
| 3 Extending (E-F) | `islamic.beliefs_practices.3.1` | Explains the five pillars, the articles of faith and the purpose of fasting, zakat and Hajj. |
| 4 Advanced (G-H) | `islamic.beliefs_practices.4.1` | Explains beliefs and practices in more depth, including their wisdom and the rulings of everyday worship. |
| 5 Secondary (I-J) | `islamic.beliefs_practices.5.1` | Explains the main beliefs and pillars in depth, including their purpose, conditions and common questions about them. |

### Seerah and Islamic history (`islamic.seerah_history`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `islamic.seerah_history.1.1` | Retells simple stories of the Prophet Muhammad (peace be upon him) and other prophets. |
| 2 Building (C-D) | `islamic.seerah_history.2.1` | Describes the main events of the Prophet's life in Makkah and Madinah. |
| 3 Extending (E-F) | `islamic.seerah_history.3.1` | Explains key events and figures of early Islam and what can be learned from them. |
| 4 Advanced (G-H) | `islamic.seerah_history.4.1` | Explains major periods of Islamic history and contributions of Muslim scholars to science and learning. |
| 5 Secondary (I-J) | `islamic.seerah_history.5.1` | Explains the key events of the Prophet's life and later Muslim history, including the subcontinent, and what can be learned from them. |

### Character and conduct (akhlaq and adab) (`islamic.akhlaq`)

Evidence from: check-ins, tutor and observation.

| Stage | Id | The learner can ... |
|---|---|---|
| 1 Foundation (A-B) | `islamic.akhlaq.1.1` | Says what kindness, honesty and good manners look like in a simple story. |
| 2 Building (C-D) | `islamic.akhlaq.2.1` | Explains the teaching on honesty, respect for parents, sharing and kindness to others with an example. |
| 3 Extending (E-F) | `islamic.akhlaq.3.1` | Applies teachings on character to a described everyday situation and explains the choice. |
| 4 Advanced (G-H) | `islamic.akhlaq.4.1` | Discusses how Islamic teachings on justice, rights of others and responsibility apply to real situations. |
| 5 Secondary (I-J) | `islamic.akhlaq.5.1` | Discusses ethical questions using Islamic teaching on honesty, justice, rights of others and the environment, respecting other views. |

<!-- framework-tables:end -->

*Zivora Academy | Mastery Framework — working project document*
