// Zivora Curriculum Map v1.0 (docs/CURRICULUM_FRAMEWORK.md), as data the
// server can use, with no network or database code.
//
// The Mastery Framework (mastery-framework.js) says WHAT a learner should be
// able to do: subjects, strands, five stages and one-line objectives with
// stable ids. This map adds, for every objective:
//   - where it sits on the Cambridge spine (owner's decision of 23 December
//     2026: Zivora's own hybrid curriculum, Cambridge-style progression),
//   - its prerequisites and what it leads to,
//   - the mastery evidence and assessment methods that count,
//   - a practical, everyday use,
//   - outside resources the tutor, lesson planner and teachers may use.
//
// Objectives are written in Zivora's own words. Nothing here copies Cambridge
// syllabus text, or questions or content from any outside site. Outside
// resources are links to public pages only; Zivora has no integration with
// those sites, so it cannot see whether a learner finished an activity.
// Mastery is always decided by Zivora's own evidence, never by visiting a
// resource.

import { SUBJECTS, STAGES, STATUSES, objectives, findObjective, stageForLevel } from "./mastery-framework.js";

export const MAP_VERSION = "1.1";

// ---------- the Cambridge spine ----------

// How Zivora's stages line up with Cambridge programmes and Pakistani classes.
// Ages and classes are a starting guide only: evidence decides where a learner
// actually is.
export const SPINE = [
  { stage: 1, cambridge: "Cambridge Primary Stages 1-2", ages: "5-7", pakistan_class: "Class 1-2" },
  { stage: 2, cambridge: "Cambridge Primary Stages 3-4", ages: "7-9", pakistan_class: "Class 3-4" },
  { stage: 3, cambridge: "Cambridge Primary Stages 5-6", ages: "9-11", pakistan_class: "Class 5-6" },
  { stage: 4, cambridge: "Cambridge Lower Secondary Stages 7-8", ages: "11-13", pakistan_class: "Class 7-8" },
  { stage: 5, cambridge: "Cambridge Lower Secondary Stage 9 and the start of O Level", ages: "13-15", pakistan_class: "Class 9" }
];

// Stages after Stage 5. Their objectives are not written yet (the oldest
// learner reaches them in a few years); they are planned so the route is clear.
export const LATER_STAGES = [
  { stage: 6, name: "O Level", cambridge: "Cambridge O Level (exams usually at the end of Class 10 or 11)", ages: "15-16" },
  { stage: 7, name: "A Level", cambridge: "Cambridge International AS and A Level", ages: "16-18" }
];

// For each Zivora subject: the Cambridge programmes (or Punjab Textbook Board
// books) it follows, by name and code only.
export const ALIGNMENT = {
  maths: {
    spine: "Cambridge",
    primary: "Cambridge Primary Mathematics (0096)",
    lower_secondary: "Cambridge Lower Secondary Mathematics (0862)",
    o_level: ["Cambridge O Level Mathematics D (4024)", "Additional Mathematics (4037), optional"]
  },
  reading: {
    spine: "Cambridge",
    primary: "Cambridge Primary English (0058)",
    lower_secondary: "Cambridge Lower Secondary English (0861)",
    o_level: ["Cambridge O Level English Language (1123)"]
  },
  science: {
    spine: "Cambridge",
    primary: "Cambridge Primary Science (0097)",
    lower_secondary: "Cambridge Lower Secondary Science (0893)",
    o_level: ["Cambridge O Level Physics (5054)", "Chemistry (5070)", "Biology (5090)"]
  },
  logic: {
    spine: "Cambridge (skills)",
    primary: "Cambridge Primary Global Perspectives (0838), thinking and reasoning skills",
    lower_secondary: "Cambridge Lower Secondary Global Perspectives (1129)",
    o_level: ["No O Level of its own: the skills support Mathematics, Computer Science and every essay subject"]
  },
  coding: {
    spine: "Cambridge",
    primary: "Cambridge Primary Computing (0059) and Digital Literacy (0072)",
    lower_secondary: "Cambridge Lower Secondary Computing (0860) and Digital Literacy (0082)",
    o_level: ["Cambridge O Level Computer Science (2210)"]
  },
  creativity: {
    spine: "Cambridge (skills)",
    primary: "Cambridge Primary Global Perspectives (0838) and Art & Design (0067)",
    lower_secondary: "Cambridge Lower Secondary Global Perspectives (1129) and Art & Design (0073)",
    o_level: ["No O Level of its own: supports English writing and project work"]
  },
  life: {
    spine: "Cambridge (skills)",
    primary: "Cambridge Primary Wellbeing (0034) and Global Perspectives (0838)",
    lower_secondary: "Cambridge Lower Secondary Wellbeing (0859) and Global Perspectives (1129)",
    o_level: ["No O Level of its own: money work supports Mathematics"]
  },
  urdu: {
    spine: "Punjab Textbook Board",
    primary: "Punjab Textbook Board Urdu books for the learner's class",
    lower_secondary: "Punjab Textbook Board Urdu books (Class 6-8)",
    o_level: ["Cambridge O Level First Language Urdu (3247) or Second Language Urdu (3248)"]
  },
  pakistan: {
    spine: "Punjab Textbook Board",
    primary: "Punjab Textbook Board social studies books for the learner's class (Cambridge Primary Humanities 0065 as a guide)",
    lower_secondary: "Punjab Textbook Board social studies, history and geography books (Class 6-8; Cambridge Lower Secondary Humanities 0839 as a guide)",
    o_level: ["Cambridge O Level Pakistan Studies (2059)"]
  },
  islamic: {
    spine: "Punjab Textbook Board",
    primary: "Punjab Textbook Board Islamiat books for the learner's class",
    lower_secondary: "Punjab Textbook Board Islamiat books (Class 6-8)",
    o_level: ["Cambridge O Level Islamiyat (2058)"]
  }
};

// Subjects the family studies that are not yet in the Mastery Framework.
// Pakistan Studies was here until it was added on 24 December 2026.
export const NOT_YET_IN_FRAMEWORK = [];

// ---------- prerequisites ----------

// By default an objective needs every objective of the same strand at the stage
// before. These are the extra links that matter, often across strands or
// subjects. Each list is what the objective (the key) builds on.
export const EXTRA_PREREQUISITES = {
  "maths.fractions.2.1": ["maths.calculation.1.2"],
  "maths.fractions.3.1": ["maths.calculation.2.2"],
  "maths.fractions.3.2": ["maths.fractions.2.2"],
  "maths.fractions.4.2": ["maths.calculation.3.1"],
  "maths.measures.2.1": ["maths.calculation.1.1"],
  "maths.measures.3.1": ["maths.calculation.2.2"],
  "maths.measures.3.2": ["maths.fractions.2.2"],
  "maths.measures.4.2": ["maths.fractions.3.1"],
  "maths.data.3.1": ["maths.calculation.3.1"],
  "maths.algebra.4.1": ["maths.calculation.3.2"],
  "maths.algebra.5.1": ["maths.number.4.2"],
  "maths.geometry.5.1": ["maths.number.4.2", "maths.algebra.4.1"],
  "maths.reasoning.2.1": ["maths.calculation.1.1"],
  "reading.comprehension.2.1": ["reading.word_reading.1.1"],
  "reading.writing.2.1": ["reading.grammar.1.1", "reading.spelling.1.1"],
  "reading.writing.3.1": ["reading.grammar.2.1"],
  "science.enquiry.3.1": ["maths.data.2.1"],
  "science.enquiry.4.1": ["maths.data.3.1"],
  "science.physical.5.1": ["maths.algebra.4.1"],
  "logic.patterns.3.1": ["maths.algebra.2.1"],
  "coding.programming.2.1": ["coding.algorithms.1.1"],
  "coding.programming.3.1": ["coding.algorithms.2.1"],
  "coding.debugging.2.1": ["coding.programming.1.1"],
  "coding.making.2.1": ["coding.programming.1.1"],
  "coding.making.3.1": ["coding.programming.2.1"],
  "life.money.2.1": ["maths.calculation.1.1"],
  "life.money.3.1": ["maths.measures.2.1"],
  "life.money.4.1": ["maths.fractions.3.2"],
  "urdu.comprehension.1.1": ["urdu.letters_reading.1.1"],
  "urdu.writing.2.1": ["urdu.grammar.1.1"],
  "pakistan.geography.3.1": ["maths.geometry.3.2"],
  "pakistan.geography.4.1": ["maths.data.3.1"],
  "pakistan.history.4.2": ["reading.comprehension.3.1"]
};

export function prerequisitesOf(id) {
  const o = findObjective(id);
  if (!o) return [];
  const own = o.stage > 1
    ? SUBJECTS[o.subject_key].strands.find(s => s.key === o.strand_key).stages[o.stage - 2]
        .map((_, i) => `${o.subject_key}.${o.strand_key}.${o.stage - 1}.${i + 1}`)
    : [];
  return [...new Set([...own, ...(EXTRA_PREREQUISITES[id] || [])])];
}

let leadsCache = null;
export function leadsTo(id) {
  if (!leadsCache) {
    leadsCache = new Map();
    for (const o of objectives()) for (const p of prerequisitesOf(o.id)) {
      if (!leadsCache.has(p)) leadsCache.set(p, []);
      leadsCache.get(p).push(o.id);
    }
  }
  return leadsCache.get(id) || [];
}

// ---------- mastery evidence and assessment ----------

const EVIDENCE_TYPED = [
  "Does it on their own (no prompt, hint or worked example) with a fresh example they have not seen before.",
  "Explains how they did it, or why it works, in their own words.",
  "Uses it in an unfamiliar problem or an everyday situation.",
  "Still does it on a recall question in a later session (spaced recall)."
];
const EVIDENCE_OBSERVED = [
  "A teacher or parent sees the learner do it and records what they saw (an observation or lesson record).",
  "Does it without help more than once, on different days.",
  "Talks about or explains what they did.",
  "Still does it at a later check."
];
const ASSESS_TYPED = ["Tutor conversation (typed or voice)", "Check-in, approved by the teacher", "Recall question in a later tutor session", "Teacher observation"];
const ASSESS_OBSERVED = ["Teacher or parent observation", "Lesson record", "Work sample or project"];

// What each mastery label means for the next step (blueprint 4.3). The AI tutor
// and the lesson planner follow these; the child never sees the labels.
export const NEXT_STEPS = {
  "Not assessed": "Find out what the learner already knows with one fresh question before teaching.",
  "Introduced": "Re-teach in another way and check the prerequisites; guided practice.",
  "Developing": "Re-teach in another way and check the prerequisites; guided practice.",
  "Supported understanding": "Practise with fewer and fewer hints, then a fresh question on their own.",
  "Demonstrated independently": "Move on to the next objective, and ask a recall question in a later session.",
  "Secure mastery": "Apply it in new problems and other subjects; check retention later.",
  "Retention confirmed": "Treat as secure and keep using it."
};

// ---------- practical, everyday uses (one per strand) ----------

export const PRACTICAL = {
  "maths.number": "Reading prices, phone numbers, distances and dates.",
  "maths.calculation": "Adding a shopping bill, sharing sweets fairly, working out change.",
  "maths.fractions": "Sharing a roti or pizza, recipes, discounts in a sale.",
  "maths.measures": "Cooking, measuring a room, planning a journey, paying with rupees.",
  "maths.geometry": "Shapes in buildings, tiles and kites; giving directions.",
  "maths.data": "Cricket scores, weather charts, a family spending table.",
  "maths.algebra": "Spotting patterns, working out a missing amount, simple formulas like cost per item.",
  "maths.reasoning": "Explaining a plan and checking whether an answer makes sense.",
  "reading.word_reading": "Reading signs, labels, messages and story books.",
  "reading.comprehension": "Following instructions and understanding stories, news and notices.",
  "reading.vocabulary": "Finding the right word to explain an idea or describe a feeling.",
  "reading.grammar": "Writing a clear message, letter or story others can follow.",
  "reading.spelling": "Writing a note or message others can read easily.",
  "reading.writing": "Letters, stories, reports and messages for a real reader.",
  "reading.speaking": "Asking questions, telling news, giving a short talk to the family.",
  "science.enquiry": "Testing an idea fairly, like which cloth dries fastest.",
  "science.living": "Looking after plants, pets and their own health.",
  "science.materials": "Choosing the right material, cooking, keeping things dry or cool.",
  "science.physical": "Magnets, torches, switches, ramps and sounds around the home.",
  "science.earth": "Weather, seasons, water use and caring for the local environment.",
  "logic.patterns": "Spotting patterns in numbers, timetables and designs.",
  "logic.classification": "Sorting things at home, comparing choices.",
  "logic.deduction": "Puzzles, games and working out what must be true from clues.",
  "logic.spatial": "Packing a bag, reading a map, building with blocks.",
  "logic.strategy": "Board games and planning how to tackle a hard problem.",
  "coding.algorithms": "Writing step-by-step instructions, like making tea or a route to the shop.",
  "coding.programming": "Making a game, animation or a small program.",
  "coding.debugging": "Finding and fixing what went wrong in a set of steps.",
  "coding.digital_literacy": "Searching well, organising files and checking whether information is true.",
  "coding.online_safety": "Keeping personal information private and knowing who to tell.",
  "coding.making": "A digital project for the family, such as a quiz or a story.",
  "creativity.ideas": "Thinking of new uses, gifts, games or solutions.",
  "creativity.storytelling": "Telling and writing stories, scripts and speeches.",
  "creativity.design": "Making and improving something useful from everyday materials.",
  "creativity.flexible_thinking": "Finding another way when the first plan does not work.",
  "creativity.reflection": "Looking back on work and deciding how to make it better.",
  "life.money": "Pocket money, saving for something, comparing prices.",
  "life.time_planning": "Planning the day, homework and a family event.",
  "life.communication": "Working in a team, sorting out disagreements, writing a polite message.",
  "life.health_safety": "Healthy food, sleep, road safety and what to do in an emergency.",
  "life.self_management": "Daily routine, looking after belongings, keeping promises.",
  "life.decisions": "Thinking before choosing and weighing what could happen.",
  "urdu.letters_reading": "Reading Urdu signs, books and messages.",
  "urdu.comprehension": "Understanding Urdu stories, news and instructions.",
  "urdu.vocabulary": "Speaking and writing Urdu with the right words and muhawaray.",
  "urdu.grammar": "Writing correct Urdu sentences, letters and applications.",
  "urdu.writing": "Letters, applications, stories and essays in Urdu.",
  "urdu.speaking": "Talking with family and elders, speeches and discussions in Urdu.",
  "pakistan.community": "Knowing who helps in the neighbourhood and how to help others.",
  "pakistan.geography": "Reading a map of Pakistan, planning a trip, understanding floods and the weather.",
  "pakistan.history": "Understanding national days such as 14 August and 23 March and the stories behind them.",
  "pakistan.culture": "Enjoying and respecting the languages, food and festivals of every region.",
  "pakistan.citizenship": "Knowing your rights and duties, following traffic rules, understanding elections.",
  "pakistan.economy": "Knowing where food and goods come from and why prices and jobs change.",
  "islamic.quran_reading": "Daily Quran reading with a teacher.",
  "islamic.memorisation": "Surahs and duas for salah and daily life.",
  "islamic.quran_meaning": "Understanding what is recited and how it guides daily life.",
  "islamic.beliefs_practices": "Wudu, salah, fasting and charity in everyday life.",
  "islamic.seerah_history": "Learning from the life of the Prophet (peace be upon him) and Muslim history.",
  "islamic.akhlaq": "Honesty, kindness and good manners at home and outside."
};

// ---------- outside resources ----------
//
// Every link is a public page checked on 23 December 2026. `for` says who the
// page is meant for: "learner" pages the tutor may offer a child, "teacher"
// pages for lesson planning only, "both" for books the family already has.
// `covers` lists objective ids (subject.strand.stage.n) or whole strand stages
// (subject.strand.stage). Nothing from these sites is copied into Zivora.

const KHAN = "https://www.khanacademy.org/math/";
const OAK_PUPIL = "https://www.thenational.academy/pupils/programmes/";
const OAK_TEACH = "https://www.thenational.academy/teachers/programmes/";
const oakMaths = (year, slug) => `${OAK_PUPIL}maths-primary-year-${year}/units/${slug}/lessons`;
const oakScience = (year, slug) => `${OAK_PUPIL}science-primary-year-${year}/units/${slug}/lessons`;

const R = (id, provider, title, url, kind, audience, covers) => ({ id, provider, title, url, kind, for: audience, covers });

export const RESOURCES = [
  // Khan Academy maths courses (free; the learners already use Khan Academy).
  R("khan-early-math", "Khan Academy", "Early math", KHAN + "early-math", "course", "learner",
    ["maths.number.1", "maths.calculation.1", "maths.fractions.1", "maths.measures.1", "maths.geometry.1", "maths.data.1", "maths.algebra.1"]),
  R("khan-grade-1", "Khan Academy", "1st grade math", KHAN + "cc-1st-grade-math", "course", "learner",
    ["maths.number.1", "maths.calculation.1", "maths.measures.1", "maths.geometry.1", "maths.data.1"]),
  R("khan-grade-2", "Khan Academy", "2nd grade math", KHAN + "cc-2nd-grade-math", "course", "learner",
    ["maths.number.2.1", "maths.calculation.2.1", "maths.measures.2.2", "maths.geometry.2.1", "maths.data.2"]),
  R("khan-grade-3", "Khan Academy", "3rd grade math", KHAN + "cc-third-grade-math", "course", "learner",
    ["maths.calculation.2.2", "maths.fractions.2.1", "maths.measures.2.1", "maths.measures.2.2", "maths.number.2.2", "maths.data.2", "maths.algebra.2"]),
  R("khan-grade-4", "Khan Academy", "4th grade math", KHAN + "cc-fourth-grade-math", "course", "learner",
    ["maths.number.3.1", "maths.number.3.2", "maths.calculation.3.1", "maths.fractions.2.2", "maths.fractions.3.1", "maths.measures.3.1", "maths.geometry.3.1"]),
  R("khan-grade-5", "Khan Academy", "5th grade math", KHAN + "cc-fifth-grade-math", "course", "learner",
    ["maths.fractions.3.1", "maths.number.4.1", "maths.calculation.4.1", "maths.geometry.3.2", "maths.algebra.3"]),
  R("khan-grade-6", "Khan Academy", "6th grade math", KHAN + "cc-sixth-grade-math", "course", "learner",
    ["maths.fractions.3.2", "maths.fractions.4.2", "maths.number.4.2", "maths.algebra.4.1", "maths.measures.4.1", "maths.data.4"]),
  R("khan-grade-7", "Khan Academy", "7th grade math", KHAN + "cc-seventh-grade-math", "course", "learner",
    ["maths.fractions.4.1", "maths.fractions.4.2", "maths.number.4.2", "maths.algebra.4.1", "maths.geometry.4", "maths.data.4"]),
  R("khan-grade-8", "Khan Academy", "8th grade math", KHAN + "cc-eighth-grade-math", "course", "learner",
    ["maths.number.5.1", "maths.algebra.5", "maths.geometry.5", "maths.data.5.1", "maths.measures.5.1"]),
  R("khan-basic-geo", "Khan Academy", "Basic geometry and measurement", KHAN + "basic-geo", "course", "learner",
    ["maths.geometry.3", "maths.geometry.4", "maths.measures.4.1"]),
  R("khan-pre-algebra", "Khan Academy", "Pre-algebra", KHAN + "pre-algebra", "course", "learner",
    ["maths.number.3.2", "maths.number.4", "maths.fractions.4", "maths.algebra.4"]),
  R("khan-algebra-basics", "Khan Academy", "Algebra basics", KHAN + "algebra-basics", "course", "learner",
    ["maths.algebra.4.1", "maths.algebra.5.1"]),
  R("khan-algebra-1", "Khan Academy", "Algebra 1", KHAN + "algebra", "course", "learner", ["maths.algebra.5"]),
  R("khan-geometry", "Khan Academy", "High school geometry", KHAN + "geometry", "course", "learner", ["maths.geometry.5"]),
  R("khan-statistics", "Khan Academy", "Statistics and probability", KHAN + "statistics-probability", "course", "learner",
    ["maths.data.4", "maths.data.5"]),

  // Oak National Academy maths units, pupil pages (free lessons with videos).
  R("oak-m3-column-addition", "Oak National Academy", "Column addition (Year 3)", oakMaths(3, "column-addition"), "unit", "learner", ["maths.calculation.2.1"]),
  R("oak-m3-column-subtraction", "Oak National Academy", "Column subtraction (Year 3)", oakMaths(3, "column-subtraction"), "unit", "learner", ["maths.calculation.2.1"]),
  R("oak-m3-3-digit", "Oak National Academy", "Representing 3-digit numbers (Year 3)", oakMaths(3, "representing-3-digit-numbers-comparing-and-positioning-on-number-lines"), "unit", "learner", ["maths.number.2.1"]),
  R("oak-m3-tables-248", "Oak National Academy", "2, 4 and 8 times tables (Year 3)", oakMaths(3, "2-4-and-8-times-tables-using-times-tables-to-solve-problems"), "unit", "learner", ["maths.calculation.2.2"]),
  R("oak-m3-unit-fractions", "Oak National Academy", "Unit fractions as part of a whole (Year 3)", oakMaths(3, "unit-fractions-as-part-of-a-whole"), "unit", "learner", ["maths.fractions.2.1"]),
  R("oak-m3-compare-fractions", "Oak National Academy", "Compare and order unit fractions (Year 3)", oakMaths(3, "compare-and-order-unit-fractions"), "unit", "learner", ["maths.fractions.2.1"]),
  R("oak-m3-mass-capacity", "Oak National Academy", "Measures: mass and capacity (Year 3)", oakMaths(3, "measures-mass-and-capacity"), "unit", "learner", ["maths.measures.2.1"]),
  R("oak-m3-time", "Oak National Academy", "Telling the time to the nearest minute (Year 3)", oakMaths(3, "tell-the-time-to-the-nearest-minute-and-compare-units-of-time"), "unit", "learner", ["maths.measures.2.2"]),
  R("oak-m3-right-angles", "Oak National Academy", "Right angles (Year 3)", oakMaths(3, "right-angles"), "unit", "learner", ["maths.geometry.2.2"]),
  R("oak-m3-additive", "Oak National Academy", "Additive relationships and rearranging equations (Year 3)", oakMaths(3, "understand-additive-relationships-and-apply-them-to-rearrange-equations"), "unit", "learner", ["maths.algebra.2.1"]),
  R("oak-m4-rounding", "Oak National Academy", "Comparing, ordering and rounding 4-digit numbers (Year 4)", oakMaths(4, "comparing-ordering-and-rounding-4-digit-numbers"), "unit", "learner", ["maths.number.2.1", "maths.number.2.2"]),
  R("oak-m4-tables-36", "Oak National Academy", "3 and 6 times tables (Year 4)", oakMaths(4, "represent-counting-in-threes-and-sixes-as-the-3-and-6-times-tables"), "unit", "learner", ["maths.calculation.2.2"]),
  R("oak-m4-tables-9", "Oak National Academy", "9 times table (Year 4)", oakMaths(4, "represent-counting-in-nines-as-the-9-times-table"), "unit", "learner", ["maths.calculation.2.2"]),
  R("oak-m4-tables-7", "Oak National Academy", "7 times table (Year 4)", oakMaths(4, "7-times-table-odd-and-even-patterns-square-numbers-and-tests-of-divisibility"), "unit", "learner", ["maths.calculation.2.2"]),
  R("oak-m4-remainders", "Oak National Academy", "Division with remainders (Year 4)", oakMaths(4, "division-with-remainders"), "unit", "learner", ["maths.calculation.3.1"]),
  R("oak-m4-review-fractions", "Oak National Academy", "Review of fractions (Year 4)", oakMaths(4, "review-of-fractions"), "unit", "learner", ["maths.fractions.2.1"]),
  R("oak-m4-perimeter", "Oak National Academy", "Perimeter (Year 4)", oakMaths(4, "perimeter"), "unit", "learner", ["maths.measures.3.1"]),
  R("oak-m4-coordinates", "Oak National Academy", "Coordinates (Year 4)", oakMaths(4, "coordinates"), "unit", "learner", ["maths.geometry.3.2"]),
  R("oak-m4-symmetry", "Oak National Academy", "2D and 3D shapes and symmetry (Year 4)", oakMaths(4, "symmetry-in-2d-shapes"), "unit", "learner", ["maths.geometry.2.1"]),
  R("oak-m4-money", "Oak National Academy", "Calculating with money (Year 4)", oakMaths(4, "money-apply-efficient-strategies-when-calculating-with-money"), "unit", "learner", ["maths.measures.2.1", "maths.measures.3.2"]),
  R("oak-m4-24-hour", "Oak National Academy", "12 and 24 hour clocks (Year 4)", oakMaths(4, "time-convert-between-12-and-24-hour-clocks-analogue-and-digital"), "unit", "learner", ["maths.measures.2.2"]),
  R("oak-m5-tenths", "Oak National Academy", "Tenths as part of a whole (Year 5)", oakMaths(5, "understand-tenths-as-part-of-a-whole-represent-and-calculate-mentally"), "unit", "learner", ["maths.fractions.2.2"]),
  R("oak-m5-hundredths", "Oak National Academy", "Hundredths as parts of a whole (Year 5)", oakMaths(5, "understand-hundredths-as-parts-of-a-whole-and-represent"), "unit", "learner", ["maths.fractions.2.2"]),
  R("oak-m5-negative", "Oak National Academy", "Negative numbers (Year 5)", oakMaths(5, "negative-numbers"), "unit", "learner", ["maths.number.3.1"]),
  R("oak-m5-factorisation", "Oak National Academy", "Factors, square and prime numbers (Year 5)", oakMaths(5, "understand-and-use-the-concept-of-factorisation-square-and-prime-numbers"), "unit", "learner", ["maths.number.3.2"]),
  R("oak-m5-multiples", "Oak National Academy", "Common factors and multiples (Year 5)", oakMaths(5, "use-common-factors-and-multiples-to-solve-calculations-efficiently"), "unit", "learner", ["maths.number.3.2"]),
  R("oak-m5-short-division", "Oak National Academy", "Short division (Year 5)", oakMaths(5, "division-by-partitioning-leading-to-short-division-2-and-3-digits-by-1-digit"), "unit", "learner", ["maths.calculation.3.1"]),
  R("oak-m5-area", "Oak National Academy", "Area of rectangles (Year 5)", oakMaths(5, "link-area-of-rectangles-to-multiplication"), "unit", "learner", ["maths.measures.3.1"]),
  R("oak-m5-converting", "Oak National Academy", "Converting units (Year 5)", oakMaths(5, "converting-units"), "unit", "learner", ["maths.measures.3.1"]),
  R("oak-m5-volume", "Oak National Academy", "Volume (Year 5)", oakMaths(5, "understand-the-concept-of-volume"), "unit", "learner", ["maths.measures.4.1"]),
  R("oak-m5-angles", "Oak National Academy", "Measuring angles (Year 5)", oakMaths(5, "angles-compare-name-estimate-and-measure-angles"), "unit", "learner", ["maths.geometry.3.1"]),
  R("oak-m5-equivalence", "Oak National Academy", "Comparing fractions using equivalence and decimals (Year 5)", oakMaths(5, "comparing-fractions-using-equivalence-and-decimals"), "unit", "learner", ["maths.fractions.3.1", "maths.fractions.3.2"]),
  R("oak-m5-fractions-of", "Oak National Academy", "Fractions of whole numbers (Year 5)", oakMaths(5, "find-unit-and-non-unit-fractions-of-whole-numbers-exploring-parts-and-wholes"), "unit", "learner", ["maths.fractions.2.1"]),
  R("oak-m6-place-value", "Oak National Academy", "Place value up to 7 digits (Year 6)", oakMaths(6, "understand-place-value-within-numbers-with-up-to-7-digits"), "unit", "learner", ["maths.number.3.1"]),
  R("oak-m6-rounding", "Oak National Academy", "Rounding numbers up to 7 digits (Year 6)", oakMaths(6, "rounding-and-solving-problems-with-numbers-up-to-7-digits"), "unit", "learner", ["maths.number.3.1"]),
  R("oak-m6-2-digit", "Oak National Academy", "Multiplying and dividing by 2-digit numbers (Year 6)", oakMaths(6, "multiplying-and-dividing-by-2-digit-numbers"), "unit", "learner", ["maths.calculation.4.1"]),
  R("oak-m6-order-operations", "Oak National Academy", "Order of operations (Year 6)", oakMaths(6, "order-of-operations"), "unit", "learner", ["maths.number.4.2"]),
  R("oak-m6-add-fractions", "Oak National Academy", "Adding and subtracting fractions (Year 6)", oakMaths(6, "addition-and-subtraction-of-fractions"), "unit", "learner", ["maths.fractions.3.1"]),
  R("oak-m6-multiply-fractions", "Oak National Academy", "Multiplying and dividing fractions (Year 6)", oakMaths(6, "multiplication-and-division-of-fractions"), "unit", "learner", ["maths.fractions.4.1"]),
  R("oak-m6-percentages", "Oak National Academy", "Understanding percentages (Year 6)", oakMaths(6, "understanding-percentages"), "unit", "learner", ["maths.fractions.3.2"]),
  R("oak-m6-ratio", "Oak National Academy", "Ratio and proportion (Year 6)", oakMaths(6, "ratio-and-proportion"), "unit", "learner", ["maths.fractions.4.2"]),
  R("oak-m6-two-unknowns", "Oak National Academy", "Problems with two unknowns (Year 6)", oakMaths(6, "solving-problems-with-two-unknowns"), "unit", "learner", ["maths.algebra.4.1"]),
  R("oak-m6-area-position", "Oak National Academy", "Area, perimeter, position and direction (Year 6)", oakMaths(6, "area-perimeter-position-and-direction"), "unit", "learner", ["maths.geometry.4.2", "maths.measures.3.1"]),
  R("oak-m6-statistics", "Oak National Academy", "Statistics (Year 6)", oakMaths(6, "statistics"), "unit", "learner", ["maths.data.3.1"]),
  R("oak-m6-mean", "Oak National Academy", "Mean average (Year 6)", oakMaths(6, "mean-average"), "unit", "learner", ["maths.data.3.1"]),

  // Oak National Academy science units, pupil pages.
  R("oak-s3-rocks", "Oak National Academy", "Rocks and soils (Year 3)", oakScience(3, "rocks-and-soils"), "unit", "learner", ["science.earth.2.1"]),
  R("oak-s3-skeleton", "Oak National Academy", "The human skeleton and muscles (Year 3)", oakScience(3, "introduction-to-the-human-skeleton-and-muscles"), "unit", "learner", ["science.living.2.1", "science.living.3.1"]),
  R("oak-s3-magnets", "Oak National Academy", "Simple forces including magnets (Year 3)", oakScience(3, "simple-forces-including-magnets"), "unit", "learner", ["science.physical.2.1"]),
  R("oak-s3-healthy-eating", "Oak National Academy", "Healthy eating (Year 3)", oakScience(3, "healthy-eating"), "unit", "learner", ["science.living.2.1"]),
  R("oak-s3-plants", "Oak National Academy", "What plants do and what they need (Year 3)", oakScience(3, "what-plants-do-and-what-they-need"), "unit", "learner", ["science.living.2.1"]),
  R("oak-s3-shadows", "Oak National Academy", "Light and shadows (Year 3)", oakScience(3, "introduction-to-light-and-shadows"), "unit", "learner", ["science.physical.2.1"]),
  R("oak-s4-digestion", "Oak National Academy", "The human digestive system (Year 4)", oakScience(4, "introduction-to-the-human-digestive-system"), "unit", "learner", ["science.living.3.1"]),
  R("oak-s4-states", "Oak National Academy", "States of matter (Year 4)", oakScience(4, "introduction-to-states-of-matter-and-changing-states"), "unit", "learner", ["science.materials.3.1"]),
  R("oak-s4-circuits", "Oak National Academy", "Simple electrical circuits (Year 4)", oakScience(4, "simple-electrical-circuits"), "unit", "learner", ["science.physical.3.1"]),
  R("oak-s4-sound", "Oak National Academy", "Sound (Year 4)", oakScience(4, "introduction-to-sound"), "unit", "learner", ["science.physical.2.1"]),
  R("oak-s4-environment", "Oak National Academy", "Living things and the environment (Year 4)", oakScience(4, "living-things-and-the-environment"), "unit", "learner", ["science.living.2.1", "science.earth.2.1"]),
  R("oak-s4-food-chains", "Oak National Academy", "Food chains (Year 4)", oakScience(4, "more-about-food-chains"), "unit", "learner", ["science.living.2.1"]),
  R("oak-s5-materials", "Oak National Academy", "Properties, changes and separating materials (Year 5)", oakScience(5, "properties-changes-and-separating-materials"), "unit", "learner", ["science.materials.3.1"]),
  R("oak-s5-forces", "Oak National Academy", "Forces including simple machines (Year 5)", oakScience(5, "forces-including-simple-machines"), "unit", "learner", ["science.physical.3.1"]),
  R("oak-s5-earth-sun-moon", "Oak National Academy", "Earth, Sun and Moon (Year 5)", oakScience(5, "earth-sun-and-moon"), "unit", "learner", ["science.earth.3.1"]),
  R("oak-s5-plant-life-cycles", "Oak National Academy", "Life cycles: plants (Year 5)", oakScience(5, "reproduction-and-life-cycles-plants"), "unit", "learner", ["science.living.2.1", "science.living.3.1"]),
  R("oak-s5-animal-life-cycles", "Oak National Academy", "Life cycles: animals (Year 5)", oakScience(5, "reproduction-and-life-cycles-animals"), "unit", "learner", ["science.living.2.1", "science.living.3.1"]),
  R("oak-s6-circulation", "Oak National Academy", "The human circulatory system (Year 6)", oakScience(6, "the-human-circulatory-system"), "unit", "learner", ["science.living.3.1"]),
  R("oak-s6-changing-circuits", "Oak National Academy", "Changing circuits (Year 6)", oakScience(6, "changing-circuits"), "unit", "learner", ["science.physical.3.1"]),
  R("oak-s6-classify", "Oak National Academy", "Grouping and classifying living things (Year 6)", oakScience(6, "why-we-group-and-classify-living-things"), "unit", "learner", ["science.living.3.1"]),
  R("oak-s6-evolution", "Oak National Academy", "Evolution and inheritance (Year 6)", oakScience(6, "evolution-and-inheritance"), "unit", "learner", ["science.living.4.1"]),
  R("oak-s6-light", "Oak National Academy", "Light and how it travels (Year 6)", oakScience(6, "light-and-how-it-travels"), "unit", "learner", ["science.physical.3.1"]),
  R("oak-s6-climate", "Oak National Academy", "Climate change and sustainability (Year 6)", oakScience(6, "climate-change-and-sustainability-non-statutory"), "unit", "learner", ["science.earth.4.1"]),

  // Code.org computer science courses (free; a coding site the learners use).
  R("codeorg-pre-express", "Code.org", "Pre-reader Express", "https://studio.code.org/s/pre-express", "course", "learner",
    ["coding.algorithms.1", "coding.programming.1", "coding.debugging.1"]),
  R("codeorg-course-a", "Code.org", "Course A", "https://studio.code.org/s/coursea", "course", "learner",
    ["coding.algorithms.1", "coding.programming.1", "coding.debugging.1"]),
  R("codeorg-course-b", "Code.org", "Course B", "https://studio.code.org/s/courseb", "course", "learner",
    ["coding.algorithms.1", "coding.programming.1", "coding.debugging.1", "coding.making.1"]),
  R("codeorg-course-c", "Code.org", "Course C", "https://studio.code.org/s/coursec", "course", "learner",
    ["coding.algorithms.2", "coding.programming.2", "coding.debugging.2"]),
  R("codeorg-course-d", "Code.org", "Course D", "https://studio.code.org/s/coursed", "course", "learner",
    ["coding.algorithms.2", "coding.programming.2", "coding.debugging.2", "coding.making.2"]),
  R("codeorg-course-e", "Code.org", "Course E", "https://studio.code.org/s/coursee", "course", "learner",
    ["coding.algorithms.3", "coding.programming.3", "coding.debugging.3", "coding.making.3"]),
  R("codeorg-course-f", "Code.org", "Course F", "https://studio.code.org/s/coursef", "course", "learner",
    ["coding.algorithms.3", "coding.programming.3", "coding.debugging.3", "coding.making.3"]),
  R("codeorg-express", "Code.org", "Express Course", "https://studio.code.org/s/express", "course", "learner",
    ["coding.algorithms.2", "coding.algorithms.3", "coding.programming.2", "coding.programming.3", "coding.debugging.2", "coding.debugging.3"]),

  // ReadTheory reading comprehension (the learners already have it).
  R("readtheory", "ReadTheory", "Reading comprehension practice", "https://readtheory.org/", "practice", "learner",
    ["reading.comprehension.2", "reading.comprehension.3", "reading.comprehension.4", "reading.comprehension.5", "reading.vocabulary.2", "reading.vocabulary.3", "reading.vocabulary.4"]),

  // Oak National Academy programme pages for planning (teacher pages).
  R("oak-t-english-ks1", "Oak National Academy", "English, key stage 1 units", OAK_TEACH + "english-primary/units?keystages=ks1", "programme", "teacher",
    ["reading.word_reading.1", "reading.comprehension.1", "reading.grammar.1", "reading.spelling.1", "reading.writing.1"]),
  R("oak-t-english-ks2", "Oak National Academy", "English, key stage 2 units", OAK_TEACH + "english-primary/units?keystages=ks2", "programme", "teacher",
    ["reading.comprehension.2", "reading.comprehension.3", "reading.grammar.2", "reading.grammar.3", "reading.spelling.2", "reading.spelling.3", "reading.writing.2", "reading.writing.3"]),
  R("oak-t-english-ks3", "Oak National Academy", "English, key stage 3 units", OAK_TEACH + "english-secondary-aqa/units?keystages=ks3", "programme", "teacher",
    ["reading.comprehension.4", "reading.writing.4", "reading.grammar.4", "reading.vocabulary.4"]),
  R("oak-t-maths-ks2", "Oak National Academy", "Maths, key stage 2 units", OAK_TEACH + "maths-primary/units?keystages=ks2", "programme", "teacher",
    ["maths.number.2", "maths.number.3", "maths.calculation.2", "maths.calculation.3", "maths.fractions.2", "maths.fractions.3", "maths.measures.2", "maths.measures.3", "maths.geometry.2", "maths.geometry.3", "maths.data.3"]),
  R("oak-t-maths-ks3", "Oak National Academy", "Maths, key stage 3 units", OAK_TEACH + "maths-secondary/units?keystages=ks3", "programme", "teacher",
    ["maths.number.4", "maths.calculation.4", "maths.fractions.4", "maths.measures.4", "maths.geometry.4", "maths.data.4", "maths.algebra.4"]),
  R("oak-t-maths-ks4", "Oak National Academy", "Maths, key stage 4 units (higher)", OAK_TEACH + "maths-secondary/units?keystages=ks4&tiers=higher", "programme", "teacher",
    ["maths.number.5", "maths.calculation.5", "maths.fractions.5", "maths.measures.5", "maths.geometry.5", "maths.data.5", "maths.algebra.5"]),
  R("oak-t-science-ks2", "Oak National Academy", "Science, key stage 2 units", OAK_TEACH + "science-primary/units?keystages=ks2", "programme", "teacher",
    ["science.enquiry.2", "science.enquiry.3", "science.living.2", "science.living.3", "science.materials.2", "science.materials.3", "science.physical.2", "science.physical.3", "science.earth.2", "science.earth.3"]),
  R("oak-t-science-ks3", "Oak National Academy", "Science, key stage 3 units", OAK_TEACH + "science-secondary-aqa/units?keystages=ks3", "programme", "teacher",
    ["science.enquiry.4", "science.living.4", "science.materials.4", "science.physical.4", "science.earth.4"]),
  R("oak-t-computing-ks1", "Oak National Academy", "Computing, key stage 1 units", OAK_TEACH + "computing-primary/units?keystages=ks1", "programme", "teacher",
    ["coding.digital_literacy.1", "coding.online_safety.1", "coding.algorithms.1"]),
  R("oak-t-computing-ks2", "Oak National Academy", "Computing, key stage 2 units", OAK_TEACH + "computing-primary/units?keystages=ks2", "programme", "teacher",
    ["coding.digital_literacy.2", "coding.digital_literacy.3", "coding.online_safety.2", "coding.online_safety.3", "coding.programming.3"]),
  R("oak-t-computing-ks3", "Oak National Academy", "Computing, key stage 3 units", OAK_TEACH + "computing-secondary-ocr/units?keystages=ks3", "programme", "teacher",
    ["coding.algorithms.4", "coding.programming.4", "coding.debugging.4", "coding.digital_literacy.4", "coding.online_safety.4"]),
  R("oak-t-digital-literacy-ks2", "Oak National Academy", "Digital literacy, key stage 2 units", OAK_TEACH + "digital-literacy-primary/units?keystages=ks2", "programme", "teacher",
    ["coding.digital_literacy.2", "coding.digital_literacy.3", "coding.online_safety.2", "coding.online_safety.3"]),
  R("oak-t-financial-ks2", "Oak National Academy", "Financial education, key stage 2 units", OAK_TEACH + "financial-education-primary/units?keystages=ks2", "programme", "teacher",
    ["life.money.2", "life.money.3"]),
  R("oak-t-financial-ks3", "Oak National Academy", "Financial education, key stage 3 units", OAK_TEACH + "financial-education-secondary/units?keystages=ks3", "programme", "teacher",
    ["life.money.4", "life.money.5"]),
  R("oak-t-pshe-ks2", "Oak National Academy", "RSHE and PSHE, key stage 2 units", OAK_TEACH + "rshe-pshe-primary/units?keystages=ks2", "programme", "teacher",
    ["life.health_safety.2", "life.health_safety.3", "life.communication.2", "life.communication.3"]),
  R("oak-t-dt-ks2", "Oak National Academy", "Design and technology, key stage 2 units", OAK_TEACH + "design-technology-primary/units?keystages=ks2", "programme", "teacher",
    ["creativity.design.2", "creativity.design.3"]),

  R("oak-t-geography-ks2", "Oak National Academy", "Geography, key stage 2 units (map skills)", OAK_TEACH + "geography-primary/units?keystages=ks2", "programme", "teacher",
    ["pakistan.geography.2", "pakistan.geography.3"]),
  R("oak-t-history-ks2", "Oak National Academy", "History, key stage 2 units (timelines and sources)", OAK_TEACH + "history-primary/units?keystages=ks2", "programme", "teacher",
    ["pakistan.history.3.2"]),

  // The family's own Punjab Textbook Board books (no link: the copy at home).
  R("punjab-urdu", "Punjab Textbook Board", "Your Urdu book for your class", null, "book", "both",
    ["urdu.letters_reading.1", "urdu.letters_reading.2", "urdu.letters_reading.3", "urdu.letters_reading.4", "urdu.comprehension.1", "urdu.comprehension.2", "urdu.comprehension.3", "urdu.comprehension.4", "urdu.vocabulary.1", "urdu.vocabulary.2", "urdu.vocabulary.3", "urdu.vocabulary.4", "urdu.grammar.1", "urdu.grammar.2", "urdu.grammar.3", "urdu.grammar.4", "urdu.writing.1", "urdu.writing.2", "urdu.writing.3", "urdu.writing.4"]),
  R("punjab-social-studies", "Punjab Textbook Board", "Your social studies book for your class", null, "book", "both",
    ["pakistan.community.1", "pakistan.community.2", "pakistan.community.3", "pakistan.community.4", "pakistan.geography.1", "pakistan.geography.2", "pakistan.geography.3", "pakistan.geography.4", "pakistan.history.1", "pakistan.history.2", "pakistan.history.3", "pakistan.history.4", "pakistan.culture.1", "pakistan.culture.2", "pakistan.culture.3", "pakistan.culture.4", "pakistan.citizenship.1", "pakistan.citizenship.2", "pakistan.citizenship.3", "pakistan.citizenship.4", "pakistan.economy.1", "pakistan.economy.2", "pakistan.economy.3", "pakistan.economy.4"]),
  R("punjab-islamiat", "Punjab Textbook Board", "Your Islamiat book for your class", null, "book", "both",
    ["islamic.quran_meaning.1", "islamic.quran_meaning.2", "islamic.quran_meaning.3", "islamic.quran_meaning.4", "islamic.beliefs_practices.1", "islamic.beliefs_practices.2", "islamic.beliefs_practices.3", "islamic.beliefs_practices.4", "islamic.seerah_history.1", "islamic.seerah_history.2", "islamic.seerah_history.3", "islamic.seerah_history.4", "islamic.akhlaq.1", "islamic.akhlaq.2", "islamic.akhlaq.3", "islamic.akhlaq.4"])
];

// Hosts an outside link may use. A resource on any other host fails validate().
export const ALLOWED_HOSTS = ["www.khanacademy.org", "www.thenational.academy", "studio.code.org", "readtheory.org"];

const byId = new Map(RESOURCES.map(r => [r.id, r]));
export const findResource = id => (typeof id === "string" ? byId.get(id.trim()) || null : null);

// Does a cover entry (objective id or strand-stage id) include this objective?
const coversObjective = (cover, o) => cover === o.id || cover === `${o.subject_key}.${o.strand_key}.${o.stage}`;

export function resourcesFor(id, { audience = null } = {}) {
  const o = findObjective(id);
  if (!o) return [];
  return RESOURCES.filter(r => r.covers.some(c => coversObjective(c, o)))
    .filter(r => !audience || r.for === audience || r.for === "both");
}

// ---------- the full record for one objective ----------

export function record(id) {
  const o = findObjective(id);
  if (!o) return null;
  const subject = SUBJECTS[o.subject_key];
  const spine = SPINE[o.stage - 1];
  return {
    id: o.id,
    subject: o.subject,
    strand: o.strand,
    stage: o.stage,
    stage_name: STAGES[o.stage - 1].name,
    levels: STAGES[o.stage - 1].levels.split("").join("-"),
    ages: spine.ages,
    cambridge: ALIGNMENT[o.subject_key].spine === "Punjab Textbook Board"
      ? `Punjab Textbook Board books, ${spine.pakistan_class}`
      : `${spine.cambridge} (${spine.pakistan_class})`,
    objective: o.text,
    prerequisites: prerequisitesOf(o.id).map(p => ({ id: p, text: findObjective(p).text })),
    leads_to: leadsTo(o.id).map(p => ({ id: p, text: findObjective(p).text })),
    mastery_evidence: [...(o.checkin ? EVIDENCE_TYPED : EVIDENCE_OBSERVED), ...subject.evidence],
    assessment: o.checkin ? ASSESS_TYPED : ASSESS_OBSERVED,
    practical: PRACTICAL[`${o.subject_key}.${o.strand_key}`] || null,
    in_zivora: ["Zivora tutor explanation, examples and practice questions made for the learner", "Check-in and recall questions written by Zivora"],
    resources: resourcesFor(o.id).map(r => ({ id: r.id, provider: r.provider, title: r.title, url: r.url, kind: r.kind, for: r.for }))
  };
}

// The whole map for one subject, for the teacher and admin pages.
export function subjectMap(subjectKey) {
  const subject = SUBJECTS[subjectKey];
  if (!subject) return null;
  return {
    map_version: MAP_VERSION,
    key: subjectKey,
    name: subject.name,
    alignment: ALIGNMENT[subjectKey],
    strands: subject.strands.map(st => ({
      key: st.key, name: st.name, checkin: st.checkin,
      practical: PRACTICAL[`${subjectKey}.${st.key}`] || null,
      stages: st.stages.map((list, si) => ({
        stage: si + 1,
        objectives: list.map((_, i) => record(`${subjectKey}.${st.key}.${si + 1}.${i + 1}`))
      }))
    }))
  };
}

// A short overview: subjects, spine and counts.
export function overview() {
  const all = objectives();
  return {
    map_version: MAP_VERSION,
    spine: SPINE,
    later_stages: LATER_STAGES,
    not_yet_in_framework: NOT_YET_IN_FRAMEWORK,
    next_steps: NEXT_STEPS,
    subjects: Object.entries(SUBJECTS).map(([key, s]) => {
      const mine = all.filter(o => o.subject_key === key);
      return {
        key, name: s.name, alignment: ALIGNMENT[key],
        objectives: mine.length,
        with_resources: mine.filter(o => resourcesFor(o.id).length).length
      };
    }),
    resources: RESOURCES.length
  };
}

// ---------- the adaptive pathway ----------

const rank = s => Math.max(0, STATUSES.indexOf(s));
const SECURE = rank("Demonstrated independently");

// Where a learner is in one subject, worked out from their skill_progress rows
// (skill_key = objective id) and a starting stage (from age, a guide only):
//   working_on:  objectives with evidence that are not yet independent, with
//                the next step for their label;
//   ready_next:  objectives at the starting stage or the one above, with no
//                evidence yet, whose prerequisites in this subject are met. A prerequisite counts as met when the
//                learner has shown it independently, or when it has no
//                evidence and sits below the starting stage (assumed, so the
//                tutor checks it with a quick question first);
//   gaps:        prerequisites with evidence that are not yet independent and
//                that hold back an objective at the starting stage.
// Only strands a typed exchange can give evidence for, unless `all`.
export function adaptive(subjectKey, rows = [], { level = null, stage = null, all = false, limit = 6 } = {}) {
  const subject = SUBJECTS[subjectKey];
  if (!subject) return null;
  const start = stage || stageForLevel(level) || 1;
  const status = {};
  for (const r of rows) if (findObjective(r.skill_key)?.subject_key === subjectKey) status[r.skill_key] = r.status;
  const has = id => Boolean(status[id]) && status[id] !== "Not assessed";
  const secure = id => has(id) && rank(status[id]) >= SECURE;
  const met = id => secure(id) || (!has(id) && Number(id.split(".")[2]) < start);
  const inSubject = id => id.startsWith(subjectKey + ".");
  const list = objectives(subjectKey).filter(o => all || o.checkin);

  const working_on = list.filter(o => has(o.id) && !secure(o.id))
    .sort((a, b) => a.stage - b.stage)
    .slice(0, limit)
    .map(o => ({ id: o.id, text: o.text, status: status[o.id], next_step: NEXT_STEPS[status[o.id]] }));

  // Objectives below the starting stage with no evidence are assumed, not
  // offered: they come back as gaps if evidence later shows they are not secure.
  const ready = list.filter(o => !has(o.id) && o.stage >= start && o.stage <= start + 1 &&
    prerequisitesOf(o.id).filter(inSubject).every(met));
  // The lowest stage first, one per strand first, so the choice stays broad.
  ready.sort((a, b) => a.stage - b.stage);
  const seen = new Set(), first = [], rest = [];
  for (const o of ready) (seen.has(o.strand_key) ? rest : (seen.add(o.strand_key), first)).push(o);
  const ready_next = [...first, ...rest].slice(0, limit).map(o => ({
    id: o.id, text: o.text,
    prerequisites_checked: prerequisitesOf(o.id).filter(inSubject).every(secure)
  }));

  const gapIds = new Set();
  for (const o of list.filter(x => x.stage === start && !secure(x.id)))
    for (const p of prerequisitesOf(o.id).filter(inSubject)) if (has(p) && !secure(p)) gapIds.add(p);
  const gaps = [...gapIds].slice(0, limit).map(id => ({ id, text: findObjective(id).text, status: status[id] }));

  return { start_stage: start, working_on, ready_next, gaps };
}

// Resources for a set of objective ids, without repeats, learner pages only
// when `audience` is "learner".
export function resourcesForObjectives(ids, { audience = null, limit = 8 } = {}) {
  const out = new Map();
  for (const id of ids) for (const r of resourcesFor(id, { audience })) {
    if (!out.has(r.id)) out.set(r.id, { id: r.id, provider: r.provider, title: r.title, kind: r.kind, for_objectives: [] });
    out.get(r.id).for_objectives.push(id);
  }
  return [...out.values()].slice(0, limit);
}

// What the AI tutor gets: the adaptive pathway and the outside resources it may
// offer (learner pages and the family's books only; no links, the server adds
// those).
export function curriculumForTutor(subjectKey, rows, opts = {}) {
  const a = adaptive(subjectKey, rows, opts);
  if (!a) return null;
  const ids = [...a.working_on, ...a.ready_next, ...a.gaps].map(x => x.id);
  return { map_version: MAP_VERSION, ...a, resources: resourcesForObjectives(ids, { audience: "learner" }) };
}

// What the lesson planner and pathway designer get: the adaptive pathway, the
// prerequisite rule, and every resource (teacher pages too) for those objectives.
export function curriculumForPlanner(subjectKey, rows, opts = {}) {
  const a = adaptive(subjectKey, rows, { all: true, limit: 10, ...opts });
  if (!a) return null;
  const ids = [...a.working_on, ...a.ready_next, ...a.gaps].map(x => x.id);
  return {
    map_version: MAP_VERSION, ...a,
    cambridge: ALIGNMENT[subjectKey],
    prerequisite_rule: "An objective needs the same strand's objectives at the stage before, plus any extra links given.",
    extra_prerequisites: Object.fromEntries(ids.filter(id => EXTRA_PREREQUISITES[id]).map(id => [id, EXTRA_PREREQUISITES[id]])),
    resources: resourcesForObjectives(ids, { limit: 12 })
  };
}

// For a lesson plan: the map records of the objectives a pathway unit serves
// (unit outcomes start with "[objective id]"), cut down to what the planner
// needs. Unknown ids are skipped.
export function curriculumForLesson(unit) {
  const ids = [];
  for (const o of unit?.outcomes || []) {
    const m = /^\s*\[([a-z_]+\.[a-z_]+\.\d\.\d+)\]/.exec(String(o));
    if (m && findObjective(m[1]) && !ids.includes(m[1])) ids.push(m[1]);
  }
  return ids.slice(0, 6).map(id => {
    const r = record(id);
    return {
      id, cambridge: r.cambridge,
      prerequisites: r.prerequisites.map(p => p.id),
      mastery_evidence: r.mastery_evidence,
      practical: r.practical,
      resources: r.resources.map(x => ({ id: x.id, provider: x.provider, title: x.title, kind: x.kind, for: x.for }))
    };
  });
}

// The resource the tutor chose for this subject, as shown to the child, or
// null when the id is unknown, for another subject, or not a learner page.
export function resourceForChild(id, subjectName) {
  const r = findResource(id);
  if (!r || (r.for !== "learner" && r.for !== "both")) return null;
  const key = Object.keys(SUBJECTS).find(k => SUBJECTS[k].name === subjectName);
  if (!key || !r.covers.some(c => c.startsWith(key + "."))) return null;
  return { id: r.id, provider: r.provider, title: r.title, kind: r.kind, ...(r.url ? { url: r.url } : {}) };
}

// ---------- checks, run by the tests ----------

export function validate() {
  const problems = [];
  const ids = new Set(objectives().map(o => o.id));
  const strandStages = new Set(objectives().map(o => `${o.subject_key}.${o.strand_key}.${o.stage}`));
  for (const key of Object.keys(SUBJECTS)) if (!ALIGNMENT[key]) problems.push(`${key}: no Cambridge or Punjab alignment`);
  for (const [id, list] of Object.entries(EXTRA_PREREQUISITES)) {
    if (!ids.has(id)) problems.push(`${id}: unknown objective with extra prerequisites`);
    for (const p of list) if (!ids.has(p)) problems.push(`${id}: unknown prerequisite ${p}`);
  }
  for (const o of objectives()) if (!PRACTICAL[`${o.subject_key}.${o.strand_key}`]) problems.push(`${o.subject_key}.${o.strand_key}: no practical use`);
  // No prerequisite cycles.
  const state = new Map();
  const visit = id => {
    if (state.get(id) === 1) return true;
    if (state.get(id) === 2) return false;
    state.set(id, 1);
    for (const p of prerequisitesOf(id)) if (visit(p)) { problems.push(`cycle through ${id}`); return true; }
    state.set(id, 2);
    return false;
  };
  for (const id of ids) visit(id);
  const seen = new Set();
  for (const r of RESOURCES) {
    if (seen.has(r.id)) problems.push(`${r.id}: duplicate resource`);
    seen.add(r.id);
    if (!["learner", "teacher", "both"].includes(r.for)) problems.push(`${r.id}: for must be learner, teacher or both`);
    if (!r.covers.length) problems.push(`${r.id}: covers nothing`);
    for (const c of r.covers) if (!ids.has(c) && !strandStages.has(c)) problems.push(`${r.id}: unknown cover ${c}`);
    if (r.url !== null) {
      let u = null;
      try { u = new URL(r.url); } catch { problems.push(`${r.id}: bad url`); continue; }
      if (u.protocol !== "https:") problems.push(`${r.id}: url must be https`);
      if (!ALLOWED_HOSTS.includes(u.hostname)) problems.push(`${r.id}: host ${u.hostname} not allowed`);
    } else if (r.kind !== "book") problems.push(`${r.id}: only a book may have no link`);
  }
  return problems;
}
