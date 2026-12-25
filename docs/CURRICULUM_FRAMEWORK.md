# Zivora Academy – Curriculum Architecture and Adaptive Learning Framework

Version 1.1, 24 December 2026. Owner's decision of 23 December 2026: option C,
**Zivora's own hybrid curriculum with Cambridge-style progression as its
spine**, keeping the Punjab Textbook Board books for Urdu, Islamiat and
Pakistan/Social Studies.

This document sits beside the [AI Agent Blueprint](AI_AGENT_BLUEPRINT.md)
(v1.1), the [Assessment Guidelines](ASSESSMENT_GUIDELINES.md) and the
[Mastery Framework](MASTERY_FRAMEWORK.md) (v1.2). The Mastery Framework says
*what* a learner should be able to do. This framework says how that becomes a
curriculum: where each objective sits on the Cambridge spine, what it builds
on, what counts as mastery, which resources support it, and how the AI tutor
chooses what comes next.

The data the software uses is in `server/curriculum-map.js` (Curriculum Map
v1.1), built on `server/mastery-framework.js`. As with the Mastery Framework,
the repository copy is the source of truth, and changes go through a tested
pull request the owner approves (decision of 22 December 2026).

## 1. Two parts that work together

| Part | Question it answers | Where |
|---|---|---|
| **Structured curriculum** | What should a child learn, and in what order? | Mastery Framework objectives + Curriculum Map |
| **Personal learning pathway** | What is the next suitable objective for *this* child, and how should it be taught? | Adaptive pathway (section 5), the AI tutor, the approved pathway |

Every child works toward the same objectives, by their own route and at their
own pace. Age gives a starting guide only; evidence decides where a child
actually is.

**Zivora owns the curriculum.** Outside platforms support it; none of them is
the syllabus. The AI tutor leads the learning and writes its own questions.

## 2. Which standards Zivora follows

### The Cambridge spine

Zivora's five stages line up with Cambridge programmes like this. Ages and
Pakistani classes are a guide, not a placement.

| Zivora stage | Levels | About age | Cambridge | Pakistan class |
|---|---|---|---|---|
| 1 Foundation | A-B | 5-7 | Cambridge Primary Stages 1-2 | Class 1-2 |
| 2 Building | C-D | 7-9 | Cambridge Primary Stages 3-4 | Class 3-4 |
| 3 Extending | E-F | 9-11 | Cambridge Primary Stages 5-6 | Class 5-6 |
| 4 Advanced | G-H | 11-13 | Cambridge Lower Secondary Stages 7-8 | Class 7-8 |
| 5 Secondary | I-J | 13-15 | Lower Secondary Stage 9 and the start of O Level | Class 9 |
| 6 O Level (planned) | | 15-16 | Cambridge O Level | Class 10-11 |
| 7 A Level (planned) | | 16-18 | Cambridge International AS and A Level | |

Stages 6 and 7 have no objectives yet. They are written before the first
learner reaches Stage 5.

### Each subject

Programmes are named by title and code only. **Zivora never copies Cambridge
syllabus text**: every objective is written in Zivora's own words.

| Zivora subject | Primary | Lower Secondary | O Level |
|---|---|---|---|
| Mathematics | Cambridge Primary Mathematics (0096) | Cambridge Lower Secondary Mathematics (0862) | Mathematics D (4024); Additional Mathematics (4037) optional |
| English | Cambridge Primary English (0058) | Cambridge Lower Secondary English (0861) | English Language (1123) |
| Science | Cambridge Primary Science (0097) | Cambridge Lower Secondary Science (0893) | Physics (5054), Chemistry (5070), Biology (5090) |
| Coding & technology | Cambridge Primary Computing (0059) and Digital Literacy (0072) | Lower Secondary Computing (0860) and Digital Literacy (0082) | Computer Science (2210) |
| Logical reasoning | Cambridge Primary Global Perspectives (0838) | Lower Secondary Global Perspectives (1129) | No O Level of its own; supports Mathematics, Computer Science and essay subjects |
| Creativity | Global Perspectives (0838) and Art & Design (0067) | Global Perspectives (1129) and Art & Design (0073) | No O Level of its own; supports English writing and projects |
| Life skills | Cambridge Primary Wellbeing (0034) and Global Perspectives | Lower Secondary Wellbeing (0859) and Global Perspectives | No O Level of its own; money work supports Mathematics |
| Urdu | Punjab Textbook Board Urdu books for the learner's class | Punjab Urdu books (Class 6-8) | First Language Urdu (3247) or Second Language Urdu (3248) |
| Islamic studies (optional) | Punjab Textbook Board Islamiat books | Punjab Islamiat books (Class 6-8) | Islamiyat (2058) |
| Pakistan Studies | Punjab Textbook Board social studies books for the learner's class (Cambridge Primary Humanities 0065 as a guide) | Punjab social studies, history and geography books (Class 6-8; Lower Secondary Humanities 0839 as a guide) | Pakistan Studies (2059) |

Pakistan Studies was added on 24 December 2026 at the owner's request: six
strands (community and society; maps, places and the environment; history of
Pakistan and the region; people, languages and culture; citizenship,
government and rights; work, resources and the economy), 37 objectives in
Zivora's own words, in the tutor, check-ins, pathways and the island (Heritage
Hills). Where people's views differ, on politics or history, the tutor and
check-ins describe the main views fairly with evidence and never ask a child
or their family which side they take.

## 3. Progression in every subject

Each subject is split into strands (for example Mathematics: number,
calculation, fractions, measures, geometry, data, algebra, reasoning). Each
strand has objectives at every stage, so learning grows strand by strand. The
objectives themselves are listed in the [Mastery Framework](MASTERY_FRAMEWORK.md).

For every objective, the Curriculum Map holds:

- **Cambridge stage** (or Punjab class) it lines up with.
- **Prerequisites**: by default every objective of the same strand at the
  stage before, plus the extra links that matter (often across strands, for
  example equivalent fractions build on multiplication tables). These are
  listed in `EXTRA_PREREQUISITES`; tests check there are no loops.
- **Leads to**: the objectives that build on it.
- **Mastery evidence** (section 6).
- **Assessment methods**: tutor conversation, teacher-approved check-in,
  recall questions and observation for strands a typed exchange can show;
  observation, lesson record and work samples for reading aloud, speaking and
  making.
- **Everyday use**: one practical application per strand.
- **Resources** (section 4).

Teachers and admins read the whole map, view only, under "Curriculum map" on
the teacher page and "The full curriculum map" on the admin page.

## 4. Outside resources

### How they fit

1. The **AI tutor teaches first**, with its own explanations, examples and
   questions. AI-made questions are the main practice and assessment.
2. When the child is still stuck after two tries, or asks for a video or
   activity, the tutor may offer **one** resource from the map that matches
   the objective. The child sees a card with the title and an "Open in a new
   tab" button, then comes back to the tutor.
3. The tutor then asks a **fresh question of its own**. Visiting a resource is
   never evidence of understanding; mastery is decided only by Zivora's own
   evidence.
4. Lesson plans and pathways may name resources from the map (by provider and
   title) when they add something to an outcome.

### Rules

- Only **links to public pages**. Zivora copies no questions, text or content
  from any outside site and assumes no integration or permission.
- Links are checked (https, on Khan Academy, Oak National Academy, Code.org or
  ReadTheory) by the tests. The title and link a child sees come from the map,
  never from the AI, and only for resources the tutor was given in that
  session.
- Each resource says who it is for: **learner** pages the tutor may offer,
  **teacher** pages for planning only (never shown to a child), and the
  family's own **Punjab books** (no link).
- Zivora cannot see whether a child finished an outside activity. Parents and
  teachers see in the conversation which resource was offered.

### What is mapped in v1.1 (113 resources)

| Provider | What | For |
|---|---|---|
| Khan Academy | Maths courses from Early math to Algebra 1, Geometry and Statistics | Learners |
| Oak National Academy | Maths units Year 3-6 and science units Year 3-6 (pupil pages) | Learners |
| Oak National Academy | Programme pages for English, maths, science, computing, digital literacy, financial education, PSHE, design and technology, geography and history (map, timeline and source skills) | Teachers |
| Code.org | Pre-reader Express, Courses A-F, Express | Learners |
| ReadTheory | Reading comprehension practice | Learners |
| Punjab Textbook Board | The family's Urdu, social studies and Islamiat books | Both |

Objectives with at least one resource: Mathematics 61 of 67, English 25 of
45, Science 15 of 30, Coding 23 of 33, Life skills 9 of 32, Urdu 21 of 31,
Pakistan Studies 30 of 37, Islamic studies 16 of 30, Creativity 2 of 25, Logical reasoning 0 of 26.
Objectives without one are taught with the tutor's own explanations and
practice. More resources are added through a pull request, each link checked
first.

## 5. How the AI decides the next objective

For each subject the server works out, from the learner's skill progress
(objective ids and mastery labels) and a starting stage from their age:

- **Working on**: objectives with evidence that are not yet done
  independently, each with its next step.
- **Ready next**: objectives at the starting stage or the one above, with no
  evidence yet, whose prerequisites are met. A prerequisite is met when the
  learner has shown it independently, or (with no evidence) when it sits
  below the starting stage. In that second case the tutor first checks it with
  a quick fresh question.
- **Gaps**: earlier objectives with evidence that are not yet secure and hold
  back an objective at the starting stage. They are taught first.

The tutor chooses its session goal from these when there is no approved
programme or carry-on point. The approved pathway still comes first.

What each mastery label means for the next step:

| Evidence (mastery label) | Next step |
|---|---|
| Not assessed | Find out what the learner knows with one fresh question before teaching |
| Introduced, Developing | Re-teach another way and check prerequisites; guided practice |
| Supported understanding | Practise with fewer and fewer hints, then a fresh question on their own |
| Demonstrated independently | Move on to the next objective; recall question in a later session |
| Secure mastery | Apply it in new problems and other subjects; check retention later |
| Retention confirmed | Treat as secure and keep using it |

A right answer after an explanation is **supported**, never independent
(CLAUDE.md, Assessment Guidelines).

## 6. How mastery and retention are verified

An objective counts as mastered only on evidence like this (strands a typed
exchange can show):

1. Done on their own (no prompt, hint or worked example) with a fresh example.
2. Explained in their own words.
3. Used in an unfamiliar problem or an everyday situation.
4. Still done on a recall question in a later session (spaced recall).

For reading aloud, speaking and making, a teacher or parent sees it and
records it (observation or lesson record), more than once on different days,
and again at a later check. Each subject's own evidence rules from the Mastery
Framework apply as well. Labels come from the existing mastery engine (seven
levels, spaced recall, support levels and teacher decisions); this framework
does not change how labels are worked out.

## 7. Who controls the curriculum

| Who | Role |
|---|---|
| Zivora Academy (owner) | Defines objectives, progression, mastery criteria and the resource list, through tested pull requests |
| AI tutor | Teaches, writes questions, offers resources from the map, records evidence |
| Teacher | Reviews evidence, approves pathway changes and check-ins, confirms or lowers mastery levels |
| Parent | Follows progress, supports learning, can ask for a review or a new pathway draft |

The AI never changes the official curriculum. Pathway changes still need the
teacher's approval, as before.

## 8. From primary to secondary and beyond

Learners move through Zivora stages 1 to 5 strand by strand, which follow
Cambridge Primary and Lower Secondary. The O Level course starts after Stage 4:
Stage 5 is its first year. Before a learner reaches Stage 5, Zivora adds
Stage 6 (O Level year 2) objectives for each O Level subject in the table
above, in Zivora's own words, and the exam entries are planned with the family. A Level (Stage 7) follows the same way.

### Each learner's stage per subject (v1.2, owner's decision of 25 Dec 2026)

Besides the strand-by-strand view, every learner has **one stage per subject**,
so a parent, the teacher, an admin and the child can all see where they are
(`server/levels-core.js`, migration 046):

- **Setting it.** Zivora assesses and suggests, as agreed when the project
  started: it reads the learner's assessments in each subject (baseline
  reports, approved check-ins and the level they reached, skill evidence by
  stage) and suggests a starting stage (1 to 5) with its reason, how sure it
  is and what to check first (one AI call per learner, asked for by the
  teacher or an admin). Age is context only, never the reason. The learner's
  teacher or an owner or academic admin then approves the suggestion, or
  chooses another stage with a reason. A suggestion never sets the stage by
  itself.
- **The syllabus follows the stage.** Once a stage is approved, new pathway
  drafts (the syllabus, which the teacher still approves) and check-ins in
  that subject start from that stage's level instead of the age band.
- **Progress in a stage** is how many of that stage's goals (every objective of
  the subject at that stage, all strands) are at Secure mastery or Retention
  confirmed, after the teacher's mastery decisions.
- **Moving up** is offered once at least **80%** of the stage's goals are
  secure. The teacher or admin confirms it, one stage at a time. Every
  placement and move is kept as history; nothing is changed or deleted.
- **School-year match**: each stage shows its row of the spine table above
  (for example Stage 3 = Cambridge Primary Stages 5-6, Class 5-6). A guide
  only: the evidence decides.
- **O Level readiness** (owner's choice "Start after Stage 4", 25 Dec 2026, to
  match Pakistani schools where O Level runs from Class 9): moving up from
  Stage 4 (Lower Secondary Stages 7-8) means the learner is ready to start the
  O Level course in that subject. Stage 5 (Secondary, Class 9) is O Level
  year 1, and moving up from it starts Stage 6, O Level year 2, the exam year
  (its goals are not written in Zivora yet; migration 046's comments still
  call Stage 6 "ready for the O Level course"). The course usually takes about
  two years. A child learning at home
  sits the exams as a private candidate through the British Council in the
  May/June or October/November series; a parent registers a child under 18, and
  there is no age limit (British Council Pakistan pages, checked 25 Dec 2026).
  Logical reasoning, Creativity and Life skills have no O Level of their own.
- **Who sees what.** Parents, the learner's teacher and admins see every
  subject's stage, Zivora's suggestion and its reason, the progress, the match,
  the goals still to secure (nearest first) and the O Level route. The child
  sees their stage, a progress bar, how many goals are done and how many more
  to move up, and the stage's goals each marked done (✅) or still growing (🌱),
  never the mastery labels. A Quran-only teacher sees none of it. Learners are
  never compared, and adults see counts rather than percentages.

## 9. The learning cycle

Curriculum → personal pathway → AI tutor and resources → assessment evidence →
mastery and retention → next pathway, and round again.

Example (made-up learner, Sara, 9): Sara's evidence shows fractions of amounts
at Developing. The map lists that as a gap holding back equivalent fractions,
so the tutor goes back to fractions of amounts, explains with a roti cut into
quarters, then a number line. Still stuck after two tries, she is offered Oak
National Academy's "Fractions of whole numbers (Year 5)". When she comes back,
the tutor asks a fresh question; she answers on her own and explains it. That
is recorded as independent evidence, and a recall question comes in a later
session. Once it holds, equivalent fractions become ready next.

## 10. Where this lives, and its cost

| Piece | File |
|---|---|
| Curriculum Map data and adaptive pathway | `server/curriculum-map.js` (tests: `server/curriculum-map.test.js`) |
| Tutor instructions and the resource card | `server/tutor-core.js`, `server/tutor-sessions.js`, `frontend/learner.js` |
| Pathway and lesson planner | `server/plans-core.js`, `server/plans.js` |
| Teacher and admin view | `server/curriculum-routes.js` (`/api/curriculum`), `frontend/curriculum-map-view.js` |

No database change. The tutor's instructions grow by about 600 tokens per
reply (about 17% of the instructions) for the curriculum and resource list.

## Changes
- v1.0 (23 Dec 2026): first version, option C on a Cambridge spine.
- v1.1 (24 Dec 2026): Pakistan Studies added as a subject (Mastery Framework v1.3).
- v1.2 (25 Dec 2026): one stage per learner per subject, suggested by Zivora from the assessments and approved by the teacher or an admin, moving up at 80% secure with the teacher's confirmation, and O Level readiness (section 8).
