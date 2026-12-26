// Zivora Mastery Framework v1.1 (docs/MASTERY_FRAMEWORK.md), as data the
// server can use, with no network or database code.
//
// Ten subjects: the blueprint's seven assessment areas (4.1) plus Urdu and
// Islamic studies (added at the owner's request, 21 December 2026) and
// Pakistan Studies (added at the owner's request, 24 December 2026). Islamic
// studies is optional per learner (`optional: true`). Each subject is split into
// strands. Every strand describes what a learner can do at five stages, and
// each stage covers two of the check-in levels A-J:
//   Stage 1 Foundation  A-B  (about age 5-7)
//   Stage 2 Building    C-D  (about age 7-9)
//   Stage 3 Extending   E-F  (about age 9-11)
//   Stage 4 Advanced    G-H  (about age 11-13)
//   Stage 5 Secondary   I-J  (about age 13-15; added in v1.1, owner's
//                             decision of 21 December 2026)
// A stage is where the learner's evidence puts them, never a label from age.
// Each "can do" statement is one objective with a stable id, such as
// maths.number.2.1 (subject.strand.stage.number). Ids are never reused or
// renumbered: a statement that is dropped is retired, and a new one gets a
// new number.
//
// `checkin` says whether a typed check-in can give evidence for the strand.
// When it is false (reading aloud, speaking, making things), the evidence has
// to come from the tutor, a lesson record or a parent or teacher observation,
// and a report must say which.

export const FRAMEWORK_VERSION = "1.3";

export const STAGES = [
  { n: 1, name: "Foundation", levels: "AB", ages: "5-7" },
  { n: 2, name: "Building", levels: "CD", ages: "7-9" },
  { n: 3, name: "Extending", levels: "EF", ages: "9-11" },
  { n: 4, name: "Advanced", levels: "GH", ages: "11-13" },
  { n: 5, name: "Secondary", levels: "IJ", ages: "13-15" }
];

// Keys of the seven check-in subjects match assessment-core.js SUBJECTS and the
// dashboard's subject names. Urdu and Islamic studies are not yet in check-ins
// or the tutor; `checkin` says what a typed exchange could assess once they are.
export const SUBJECTS = {
  maths: {
    name: "Mathematics",
    evidence: [
      "A new example uses different numbers or a different context from the one taught.",
      "For calculation objectives, at least one independent success includes the learner saying how they worked it out.",
      "At least one independent success is a word problem or an everyday (rupees, time, measures) situation."
    ],
    strands: [
      { key: "number", name: "Number and place value", checkin: true, stages: [
        ["Counts, reads and writes numbers to 100 and counts on and back in ones, twos, fives and tens.",
         "Compares and orders numbers to 100 using more than, less than and equal to."],
        ["Reads, writes and orders numbers to 10,000 and says the value of each digit.",
         "Rounds numbers to the nearest 10 and 100 and estimates before calculating."],
        ["Reads, writes, orders and rounds numbers to 1,000,000 and works with negative numbers in context.",
         "Uses factors, multiples, prime numbers, square numbers and cube numbers."],
        ["Uses place value with large numbers and decimals to three places, including rounding to a given accuracy.",
         "Uses powers, roots, order of operations and negative numbers in calculations."],
        ["Uses standard form, the laws of indices and surds in simple cases.",
         "Rounds to significant figures, estimates answers and gives upper and lower bounds of a measurement."]
      ] },
      { key: "calculation", name: "Calculation", checkin: true, stages: [
        ["Adds and subtracts within 20 using facts and objects or drawings described in words.",
         "Recognises doubling, halving and sharing equally as early multiplication and division."],
        ["Adds and subtracts three- and four-digit numbers using a written method.",
         "Knows multiplication tables to 12 x 12 and the matching division facts."],
        ["Multiplies and divides multi-digit numbers using written methods, including remainders.",
         "Chooses a sensible method (mental or written) and checks an answer with the inverse operation."],
        ["Uses all four operations fluently, including long division and decimals.",
         "Solves multi-step problems and judges whether an answer is reasonable."],
        ["Calculates fluently with negative numbers, fractions, decimals and indices without a calculator, and uses a calculator efficiently for harder work.",
         "Chooses and checks methods for multi-step problems, including reverse percentage and compound changes."]
      ] },
      { key: "fractions", name: "Fractions, decimals and percentages", checkin: true, stages: [
        ["Finds a half and a quarter of a shape or a small amount."],
        ["Recognises, compares and finds simple fractions of amounts and adds fractions with the same denominator.",
         "Understands tenths and hundredths as decimals in money and measures."],
        ["Finds equivalent fractions, simplifies, and adds and subtracts fractions with related denominators.",
         "Connects fractions, decimals and percentages and finds simple percentages of amounts."],
        ["Calculates with fractions, decimals and percentages, including percentage increase, decrease, profit and loss.",
         "Works with ratio and proportion in recipes, maps and sharing problems."],
        ["Solves problems with compound interest, depreciation and reverse percentages.",
         "Uses direct and inverse proportion, including in rates and graphs."]
      ] },
      { key: "measures", name: "Measurement, money and time", checkin: true, stages: [
        ["Compares lengths, masses and capacities and recognises coins and notes.",
         "Tells the time to the hour and half hour and knows the days of the week."],
        ["Measures and converts standard units (cm, m, g, kg, ml, l) and finds change from rupee amounts.",
         "Tells the time to the minute and works out simple durations."],
        ["Converts between units, calculates perimeter and area of rectangles and uses timetables.",
         "Solves money problems with budgets, best value and change."],
        ["Calculates area and volume of common shapes and converts between metric units and scales.",
         "Solves rate problems such as speed, unit price and time across a day."],
        ["Calculates surface area and volume of prisms, cylinders, cones and spheres, and arc length and sector area.",
         "Uses compound measures (speed, density, pressure) and converts between them."]
      ] },
      { key: "geometry", name: "Shape, space and position", checkin: true, stages: [
        ["Names and describes common 2D and 3D shapes.",
         "Uses position and direction words (above, left, turn) to describe where something is."],
        ["Describes shapes by sides, corners, faces and lines of symmetry.",
         "Recognises right angles and turns as quarter, half and full turns."],
        ["Measures and classifies angles and uses properties of triangles and quadrilaterals.",
         "Uses coordinates and describes translations and reflections."],
        ["Uses angle facts (on a line, around a point, in a triangle) to find missing angles.",
         "Works with circles, nets, scale drawings and coordinates in four quadrants."],
        ["Uses Pythagoras' theorem and basic trigonometry in right-angled triangles.",
         "Uses congruence, similarity, angles in polygons and parallel lines, and simple circle facts to solve and prove."]
      ] },
      { key: "data", name: "Data and statistics", checkin: true, stages: [
        ["Sorts objects and reads a simple tally or pictogram described in words."],
        ["Reads and answers questions from tables, bar charts and pictograms."],
        ["Reads and interprets line graphs and timetables and finds the mean of a small set."],
        ["Chooses a suitable chart, compares sets with mean, median, mode and range, and uses simple probability."],
        ["Plans a statistical enquiry, uses grouped data, scatter graphs and correlation, and explains sampling bias.",
         "Calculates probabilities of combined events with tree diagrams and sample spaces."]
      ] },
      { key: "algebra", name: "Patterns and algebra", checkin: true, stages: [
        ["Continues and makes simple repeating and counting patterns."],
        ["Finds a missing number in a number sentence and describes a number pattern's rule."],
        ["Describes and continues linear sequences and uses simple formulas in words."],
        ["Uses letters for unknowns, writes and solves simple equations and finds the nth term of a linear sequence."],
        ["Expands and factorises expressions, rearranges formulas, and solves linear equations, simultaneous equations and simple quadratics.",
         "Plots and interprets straight-line and simple quadratic graphs, including gradient and intercept."]
      ] },
      { key: "reasoning", name: "Problem solving and mathematical reasoning", checkin: true, stages: [
        ["Explains an answer using objects, pictures or words and tries another way when stuck."],
        ["Picks out the important information in a word problem and says which operation fits and why."],
        ["Solves multi-step problems, checks results and explains a method so someone else could follow it."],
        ["Reasons about general statements (always, sometimes, never true), spots errors and proves simple claims."],
        ["Constructs a short algebraic proof and explains why a statement is true for all cases.",
         "Models a real problem mathematically, states assumptions and judges the limits of the answer."]
      ] }
    ]
  },

  reading: {
    name: "English",
    evidence: [
      "Comprehension is shown on at least two different passages, not by answering the same passage twice.",
      "Writing evidence is the learner's own words; text that was copied or written with the tutor is supported work.",
      "Reading aloud, handwriting and speaking need an observed record from the tutor, a lesson or a parent or teacher."
    ],
    strands: [
      { key: "word_reading", name: "Phonics, word reading and fluency", checkin: false, stages: [
        ["Blends sounds to read simple words and reads common exception words.",
         "Reads short sentences aloud with growing confidence."],
        ["Reads longer words using syllables, prefixes and suffixes and reads aloud with expression.",
         "Self-corrects when a word does not make sense."],
        ["Reads age-appropriate books fluently and accurately, including unfamiliar words.",
         "Uses punctuation to read aloud with meaning and pace."],
        ["Reads complex texts fluently and adjusts reading for purpose (skim, scan, study).",
         "Reads aloud to an audience with clear expression."],
        ["Reads demanding non-fiction and literature independently, using skimming, scanning and close reading as the task needs.",
         "Reads aloud a prepared text to an audience with fluency, pace and emphasis that bring out its meaning."]
      ] },
      { key: "comprehension", name: "Reading comprehension", checkin: true, stages: [
        ["Answers who, what and where questions about a short passage.",
         "Retells events in order and predicts what might happen next."],
        ["Finds information in a passage and answers why and how questions.",
         "Makes simple inferences about characters' feelings from what they say and do."],
        ["Infers meaning and gives evidence from the text, summarises main ideas and tells fact from opinion."],
        ["Analyses how a writer's choices create effect, compares texts and evaluates an argument."],
        ["Analyses language, structure and form across a whole text and supports interpretations with well-chosen quotations.",
         "Compares writers' viewpoints and methods across texts, and evaluates how convincing an argument is."]
      ] },
      { key: "vocabulary", name: "Vocabulary", checkin: true, stages: [
        ["Uses and understands everyday words and simple describing words."],
        ["Works out the meaning of new words from context and uses synonyms and antonyms."],
        ["Uses prefixes, suffixes and roots to understand words and chooses precise vocabulary."],
        ["Understands figurative language, shades of meaning and subject-specific vocabulary."],
        ["Uses and explains academic and subject vocabulary, connotation and register precisely."]
      ] },
      { key: "grammar", name: "Grammar and punctuation", checkin: true, stages: [
        ["Writes sentences with a capital letter and full stop and joins ideas with 'and'."],
        ["Uses past and present tense correctly and joins clauses with because, when, if and but.",
         "Uses commas in lists, question marks, exclamation marks and apostrophes for contractions."],
        ["Uses paragraphs, fronted adverbials, relative clauses and speech marks correctly."],
        ["Uses varied sentence structures, the active and passive voice, and semicolons, colons and dashes."],
        ["Controls complex sentences, paragraph cohesion and punctuation for clarity and effect, and explains the grammatical choices made."]
      ] },
      { key: "spelling", name: "Spelling", checkin: true, stages: [
        ["Spells simple phonetic words and common exception words."],
        ["Spells words with common prefixes, suffixes and spelling patterns."],
        ["Spells most words correctly and uses a dictionary or spelling rule to check."],
        ["Spells complex and subject-specific words and proofreads their own writing."],
        ["Spells accurately in extended writing, including technical vocabulary, and edits and proofreads without prompting."]
      ] },
      { key: "writing", name: "Writing composition", checkin: true, stages: [
        ["Writes a few sentences that make sense, in order."],
        ["Writes a short story or account with a beginning, middle and end and some interesting words."],
        ["Plans, drafts and edits writing for a purpose and reader (story, letter, report, instructions)."],
        ["Writes in a range of forms with a controlled structure, style suited to the audience, and a developed argument."],
        ["Writes an organised essay or argument with a clear thesis, evidence, counter-argument and conclusion.",
         "Adapts tone, structure and style for different audiences and purposes, such as reports, speeches and narratives."]
      ] },
      { key: "speaking", name: "Speaking and listening", checkin: false, stages: [
        ["Listens to and follows simple instructions and speaks in full sentences."],
        ["Retells and explains ideas clearly and asks relevant questions."],
        ["Gives a short talk, takes part in a discussion and builds on what others say."],
        ["Presents and debates a point of view with reasons and responds to challenge respectfully."],
        ["Gives a structured presentation, takes part in formal discussion or debate, and responds to questions with evidence."]
      ] }
    ]
  },

  science: {
    name: "Science",
    evidence: [
      "Knowledge and scientific thinking are recorded separately: knowing a fact is not the same as explaining or testing it.",
      "An independent explanation uses the learner's own words and an example not given in the question.",
      "Practical investigations done at home are observed evidence and are recorded with who saw them."
    ],
    strands: [
      { key: "enquiry", name: "Working scientifically", checkin: true, stages: [
        ["Observes closely, asks simple questions and describes what they notice."],
        ["Suggests how to find something out, makes a simple prediction and says what happened."],
        ["Plans a fair test (changing one thing), records results in a table and draws a conclusion."],
        ["Identifies variables, explains how to make results reliable and evaluates evidence and its limits."],
        ["Plans a fair investigation with a hypothesis, controls variables and chooses suitable equipment and sample size.",
         "Analyses results with tables and graphs, identifies anomalies and errors, and evaluates conclusions and improvements."]
      ] },
      { key: "living", name: "Living things and the human body", checkin: true, stages: [
        ["Names parts of the body, common animals and plants and says what living things need."],
        ["Describes life cycles, food chains, healthy eating and how plants grow."],
        ["Classifies living things and explains the digestive, circulatory and skeletal systems at a simple level."],
        ["Explains cells, adaptation, inheritance, ecosystems and the effects of lifestyle on health."],
        ["Explains cell structure and transport, the main body systems, genetics and variation at a simple level.",
         "Explains photosynthesis, respiration, food chains and webs, and how disease spreads and is prevented."]
      ] },
      { key: "materials", name: "Materials and matter", checkin: true, stages: [
        ["Names everyday materials and describes how they feel and look."],
        ["Compares materials by property (hard, waterproof, magnetic) and links properties to uses."],
        ["Explains solids, liquids and gases, changes of state, dissolving and separating mixtures."],
        ["Explains particles, reversible and irreversible changes, and simple chemical reactions."],
        ["Uses atomic structure, the periodic table and simple formulas to explain the properties of elements and compounds.",
         "Writes word and simple symbol equations for reactions, including acids, bases and rates of reaction."]
      ] },
      { key: "physical", name: "Forces, energy, light, sound and electricity", checkin: true, stages: [
        ["Describes pushes and pulls, light and dark, and loud and quiet sounds."],
        ["Explains magnets, friction, shadows, and how sounds are made by vibrations."],
        ["Explains gravity and air resistance, how we see, and builds and explains simple circuits in words."],
        ["Explains balanced and unbalanced forces, energy transfer, reflection and refraction, and current and voltage."],
        ["Calculates speed, acceleration, force, work, power and energy using formulas with correct units.",
         "Explains waves, simple circuits (series and parallel, Ohm's law) and magnetism, with calculations where appropriate."]
      ] },
      { key: "earth", name: "Earth, space and environment", checkin: true, stages: [
        ["Notices weather, seasons and day and night."],
        ["Describes rocks and soils, the water cycle and caring for the local environment."],
        ["Explains the Earth, Sun and Moon system, day and night, and seasons."],
        ["Explains the solar system, climate and weather patterns, and human impact on the environment."],
        ["Explains the structure of the Earth, the rock and carbon cycles, and the causes and effects of climate change.",
         "Evaluates ways of using resources and energy sustainably, including in Pakistan."]
      ] }
    ]
  },

  logic: {
    name: "Logical reasoning",
    evidence: [
      "A right answer counts as independent only if the learner can state the rule or reason; a right answer with no reason is partly correct.",
      "Mastery needs success on puzzles the learner has not seen, not a repeat of a practised type with new numbers only."
    ],
    strands: [
      { key: "patterns", name: "Patterns and sequences", checkin: true, stages: [
        ["Continues a repeating pattern of shapes, colours or numbers described in words."],
        ["Finds the rule in a growing number or letter sequence and the missing term."],
        ["Solves sequences with two-step or changing rules and explains the rule."],
        ["Generalises a pattern into a rule that works for any position and tests it."],
        ["Finds and proves general rules for linear, quadratic and recursive patterns, and explains why the rule holds."]
      ] },
      { key: "classification", name: "Classification and comparison", checkin: true, stages: [
        ["Sorts things by one property and finds the odd one out with a reason."],
        ["Sorts by two rules at once and explains analogies (cat is to kitten as dog is to ...)."],
        ["Uses Venn and Carroll diagrams in words and explains more abstract analogies."],
        ["Builds classification systems and compares several ways of grouping the same set."],
        ["Uses sets, Venn diagrams and decision trees to organise complex information and justifies the criteria chosen."]
      ] },
      { key: "deduction", name: "Deductive reasoning", checkin: true, stages: [
        ["Follows a simple if-then clue to find an answer."],
        ["Solves logic puzzles with two or three clues and explains each step."],
        ["Solves grid-style puzzles, spots what must, might or cannot be true, and eliminates options."],
        ["Builds chains of reasoning, spots flawed arguments and justifies a conclusion."],
        ["Identifies premises, conclusions, hidden assumptions and common fallacies in an argument.",
         "Uses simple formal logic (if-then, and, or, not) to test whether a conclusion follows."]
      ] },
      { key: "spatial", name: "Spatial reasoning", checkin: true, stages: [
        ["Follows and gives simple directions and describes positions."],
        ["Follows step-by-step movement on a grid described in words and imagines simple turns."],
        ["Visualises rotations, reflections and folding, and plans routes."],
        ["Visualises 3D shapes from descriptions and solves multi-step spatial problems."],
        ["Solves problems involving rotations, cross-sections, plans and elevations of 3D shapes, and mental transformations."]
      ] },
      { key: "strategy", name: "Problem-solving strategies", checkin: true, stages: [
        ["Tries a strategy, notices when it is not working and tries another."],
        ["Uses a systematic method such as listing, a table or working backwards."],
        ["Breaks a problem into parts, chooses a strategy and checks the answer makes sense."],
        ["Compares strategies, explains which is more efficient, and generalises the solution."],
        ["Tackles unfamiliar, open problems by choosing and adapting strategies, and explains why the solution is complete and correct."]
      ] }
    ]
  },

  coding: {
    name: "Coding & technology",
    evidence: [
      "Predicting and debugging are checked on programs the learner has not seen before.",
      "A project counts as evidence only with a record of what the learner built and explained; finished projects copied from a tutorial are supported work.",
      "Online safety is assessed by what the learner would do in a described situation and why."
    ],
    strands: [
      { key: "algorithms", name: "Algorithms and sequencing", checkin: true, stages: [
        ["Puts the steps of an everyday task in the right order."],
        ["Writes clear step-by-step instructions that someone else can follow exactly."],
        ["Designs an algorithm for a problem and improves it to use fewer steps."],
        ["Compares algorithms for efficiency and breaks a problem into reusable parts (decomposition)."],
        ["Describes and traces standard algorithms (searching, sorting) and compares their efficiency in simple terms.",
         "Designs algorithms with flowcharts or pseudocode for problems with several parts."]
      ] },
      { key: "programming", name: "Programming concepts", checkin: true, stages: [
        ["Predicts what a short sequence of commands will do (for example moving a robot)."],
        ["Uses and explains repeat loops and simple if-then choices."],
        ["Uses variables, conditions and loops together in a Scratch-style or block program described in words."],
        ["Reads and writes short text-based programs with variables, conditions, loops and functions."],
        ["Writes programs in a text language using lists, functions with parameters and input validation.",
         "Reads unfamiliar code and explains what it does and why."]
      ] },
      { key: "debugging", name: "Debugging", checkin: true, stages: [
        ["Spots a step in the wrong place in a short set of instructions."],
        ["Finds and fixes one bug in a short program and explains what was wrong."],
        ["Tests a program, finds bugs systematically and explains the fix."],
        ["Debugs logic errors, uses test cases and explains why the fix works."],
        ["Tests programs systematically with normal, boundary and wrong inputs, and fixes syntax, runtime and logic errors."]
      ] },
      { key: "digital_literacy", name: "Digital literacy and data", checkin: true, stages: [
        ["Names common devices and what they are used for."],
        ["Saves, finds and organises work and searches with simple keywords."],
        ["Judges whether online information is reliable and understands how data is collected and used."],
        ["Understands how the internet, search engines and AI tools work at a simple level and uses them critically."],
        ["Explains how data is stored and sent (binary, networks, encryption basics) and evaluates sources and AI output for accuracy and bias.",
         "Uses spreadsheets or simple databases to organise, analyse and present data."]
      ] },
      { key: "online_safety", name: "Online safety and responsible use", checkin: true, stages: [
        ["Knows to tell a trusted adult if something online is upsetting or strange."],
        ["Keeps personal information private and understands why passwords matter."],
        ["Recognises scams, unkind behaviour and strangers online and knows what to do."],
        ["Manages their digital footprint, screen time and respectful behaviour, and uses AI honestly."],
        ["Explains privacy, data protection, scams and misinformation, and acts safely and ethically online, including with AI tools."]
      ] },
      { key: "making", name: "Creating digital projects", checkin: false, stages: [
        ["Makes a simple drawing, animation or story with a guided digital tool."],
        ["Plans and builds a short animation or game with a block-based tool."],
        ["Designs, builds, tests and improves a project for an audience."],
        ["Builds a multi-part project, documents it and explains the design choices."],
        ["Plans, builds, tests and evaluates a project for a real user, iterating on feedback."]
      ] }
    ]
  },

  creativity: {
    name: "Creativity",
    evidence: [
      "Open tasks are judged against the stage's expectations for fluency (how many ideas), flexibility (how different), originality, elaboration (detail) and explanation, never against one right answer.",
      "Independent success means meeting the stage's expectation in at least three of those five qualities, on a different task each time.",
      "Never grade a child's taste or imagination as wrong; record what they produced and what would stretch it."
    ],
    strands: [
      { key: "ideas", name: "Generating ideas", checkin: true, stages: [
        ["Suggests two or three ideas for a simple prompt (uses for a cup)."],
        ["Suggests several ideas, including some that are unusual, and builds on one idea."],
        ["Generates many varied ideas, combines ideas and explains which is most promising."],
        ["Generates and evaluates ideas against criteria and develops the strongest one in depth."],
        ["Uses deliberate creative methods (such as constraints, analogy or combining ideas) to generate original ideas, and justifies the chosen one."]
      ] },
      { key: "storytelling", name: "Storytelling and expression", checkin: true, stages: [
        ["Tells or continues a simple story with a character and an event."],
        ["Creates a story with a problem and a solution and describes a setting."],
        ["Creates stories with developed characters, a twist or a different point of view."],
        ["Shapes a story or piece for a chosen effect, theme or audience."],
        ["Creates a sustained piece (story, script or performance) with a clear structure, voice and intended effect on the audience."]
      ] },
      { key: "design", name: "Design and making", checkin: false, stages: [
        ["Makes something from simple materials and says what it is for."],
        ["Plans a design for a purpose and explains the materials chosen."],
        ["Designs, makes, tests and improves something to solve a real problem."],
        ["Designs to a brief with constraints, prototypes and evaluates against the brief."],
        ["Works through a full design cycle for a real need: research, specification, prototype, testing and refinement."]
      ] },
      { key: "flexible_thinking", name: "Flexible problem solving", checkin: true, stages: [
        ["Finds another way to do something when the first way does not work."],
        ["Changes part of an idea to make it better and explains why."],
        ["Looks at a problem from someone else's point of view to find a new solution."],
        ["Questions assumptions in a problem and suggests original, workable solutions."],
        ["Reframes a problem from several viewpoints and combines ideas from different subjects into a workable solution."]
      ] },
      { key: "reflection", name: "Reflecting and improving", checkin: true, stages: [
        ["Says what they like about their own work."],
        ["Says one thing that went well and one thing to change."],
        ["Uses feedback to improve a piece of work and explains the change."],
        ["Critiques their own and others' work constructively against agreed criteria."],
        ["Evaluates their own creative process and outcome in depth, using feedback to set specific next steps."]
      ] }
    ]
  },

  life: {
    name: "Life skills",
    evidence: [
      "The reasoning is marked, not only the final answer: a sensible choice with a clear reason is correct even if another choice was possible.",
      "Real-life evidence (planning a day, paying in a shop, solving a disagreement) is observed evidence, recorded with who saw it.",
      "Situations use familiar settings for a child in Pakistan, with money in rupees."
    ],
    strands: [
      { key: "money", name: "Money sense", checkin: true, stages: [
        ["Recognises rupee coins and notes and knows that things cost money."],
        ["Works out costs and change and chooses what to buy within an amount."],
        ["Makes a simple budget, compares value for money and understands saving."],
        ["Plans a budget with income and spending, understands profit, loss and simple interest, and spots unfair deals."],
        ["Compares savings, borrowing and payment options, including interest and hidden costs, and plans for a goal over months.",
         "Explains how small businesses work (costs, pricing, profit) and how to avoid fraud and scams."]
      ] },
      { key: "time_planning", name: "Time and planning", checkin: true, stages: [
        ["Knows the order of the daily routine and what comes next."],
        ["Plans a short task with steps and estimates how long it takes."],
        ["Plans a day or a project with priorities, timings and a checklist."],
        ["Manages longer projects with deadlines, adjusts a plan when things change and reviews it."],
        ["Plans study and commitments across weeks, prioritises when demands clash, and keeps to the plan or adapts it with reasons."]
      ] },
      { key: "communication", name: "Communication and collaboration", checkin: true, stages: [
        ["Takes turns, shares and says how they feel."],
        ["Listens to others, explains their view and helps solve a small disagreement fairly."],
        ["Works in a team with a role, gives and takes feedback kindly and resolves conflict."],
        ["Leads or contributes to a group task, negotiates and communicates clearly in writing and speech."],
        ["Communicates formally and informally as the situation needs (emails, interviews, meetings) and resolves disagreements constructively."]
      ] },
      { key: "health_safety", name: "Health, safety and wellbeing", checkin: true, stages: [
        ["Knows basic hygiene, healthy food and how to stay safe at home and on the road."],
        ["Makes healthy choices and knows what to do in a simple emergency."],
        ["Understands balanced diet, sleep and exercise and recognises and manages feelings."],
        ["Makes informed choices about health and safety and knows where to find help."],
        ["Explains how sleep, diet, exercise and screen use affect health and learning, and handles risk and peer pressure with clear strategies.",
         "Knows basic first aid and how to get help in an emergency."]
      ] },
      { key: "self_management", name: "Self-management and responsibility", checkin: false, stages: [
        ["Looks after their own belongings and finishes small jobs with reminders."],
        ["Keeps to a routine and does agreed jobs with few reminders."],
        ["Sets a personal goal, tracks it and takes responsibility for mistakes."],
        ["Manages their own learning and responsibilities and reflects on how to improve."],
        ["Sets their own learning goals, tracks progress, seeks help when needed and takes responsibility for agreed tasks without reminders."]
      ] },
      { key: "decisions", name: "Everyday decisions and problem solving", checkin: true, stages: [
        ["Makes a simple choice between two options and says why."],
        ["Thinks about what might happen before choosing and asks for help when needed."],
        ["Weighs pros and cons of options in an everyday situation and explains the choice."],
        ["Makes reasoned decisions considering others, risks and longer-term effects."],
        ["Weighs options using evidence, values and consequences for themselves and others, and explains the decision made."]
      ] }
    ]
  },
  urdu: {
    name: "Urdu",
    evidence: [
      "Urdu is assessed in Urdu script (Nastaliq); a right answer typed in Roman Urdu counts for meaning but not for writing or spelling.",
      "Comprehension is shown on at least two different passages, as in English.",
      "Reading aloud, pronunciation and speaking need an observed record from the tutor, a lesson or a parent or teacher."
    ],
    strands: [
      { key: "letters_reading", name: "Letters, joining and word reading", checkin: false, stages: [
        ["Recognises and sounds the Urdu letters (haroof-e-tahajji) and the short vowel marks (aerab).",
         "Reads simple joined words aloud."],
        ["Reads joined words and short sentences aloud with growing fluency."],
        ["Reads age-appropriate stories and passages aloud fluently, including unfamiliar words."],
        ["Reads poetry and longer prose aloud with expression and correct pronunciation."],
        ["Reads classical and modern prose and poetry aloud fluently, with correct pronunciation, pauses and expression."]
      ] },
      { key: "comprehension", name: "Reading comprehension", checkin: true, stages: [
        ["Answers simple who, what and where questions about a very short Urdu passage."],
        ["Finds information in a short story or passage and retells it in their own words."],
        ["Infers meaning, explains a character's feelings and summarises the main idea of a passage."],
        ["Explains the message of a story, essay or poem and how the writer expresses it."],
        ["Analyses themes, style and literary devices (tashbeeh, isti'ara) in prose and poetry, and explains a verse in their own words (tashreeh)."]
      ] },
      { key: "vocabulary", name: "Vocabulary and expressions", checkin: true, stages: [
        ["Knows everyday Urdu words for family, home, school, food, colours and numbers."],
        ["Uses synonyms and opposites (mutaradif, mutazad) and common describing words."],
        ["Understands and uses common muhawaray and proverbs in context."],
        ["Chooses precise, formal or literary vocabulary to suit the purpose."],
        ["Uses idioms (muhawaray), proverbs (zarb-ul-amsaal) and formal vocabulary accurately in their own writing."]
      ] },
      { key: "grammar", name: "Grammar (qawaid)", checkin: true, stages: [
        ["Uses singular and plural and masculine and feminine forms in simple sentences."],
        ["Identifies ism, fail and harf and uses past, present and future tense correctly."],
        ["Uses sifat, zameer and correct word order, and punctuates sentences properly."],
        ["Uses complex sentences, active and passive forms, and corrects grammatical errors."],
        ["Analyses sentences (tarkeeb), uses all tenses and sentence types correctly, and corrects errors in others' writing."]
      ] },
      { key: "writing", name: "Writing", checkin: true, stages: [
        ["Writes letters and simple joined words correctly."],
        ["Writes simple sentences and a few lines about a picture or a familiar topic."],
        ["Writes a paragraph, a short story, an application or a letter with correct spelling."],
        ["Writes an essay (mazmoon), a formal letter or a summary with a clear structure and suitable style."],
        ["Writes a well-organised essay, application, letter, dialogue or story summary in a suitable style, with few errors."]
      ] },
      { key: "speaking", name: "Speaking and listening", checkin: false, stages: [
        ["Understands simple spoken Urdu instructions and answers in short sentences."],
        ["Speaks about familiar topics and retells a story in Urdu."],
        ["Takes part in conversation and discussion and recites a poem with understanding."],
        ["Gives a short speech or presentation in Urdu and responds to questions."],
        ["Speaks in a debate or gives a prepared speech in clear, formal Urdu and answers questions on the spot."]
      ] }
    ]
  },

  pakistan: {
    name: "Pakistan Studies",
    evidence: [
      "Follows the Punjab Textbook Board social studies books for the learner's class, heading to Cambridge O Level Pakistan Studies (2059); objectives are in Zivora's own words.",
      "A new example uses a different place, event, person or source from the one taught.",
      "At least one independent success explains a cause, a reason or a link, not only a fact.",
      "Map and data objectives are shown with a map, table or graph described in words. On questions where people's views differ, the learner is assessed on describing the views fairly with evidence, never on holding a particular opinion."
    ],
    strands: [
      { key: "community", name: "Me, my community and society", checkin: true, stages: [
        ["Names family members and community helpers (such as a doctor, teacher or police officer) and says how they help.",
         "Follows rules at home and school and says why rules matter."],
        ["Explains how families, neighbours and schools work together and what each member's duties are."],
        ["Describes ways people help their community, such as volunteering, and plans a small community action."],
        ["Discusses social issues such as education, health and equality and suggests how communities can respond."],
        ["Analyses social challenges in Pakistan, such as literacy, health and equal opportunities, and evaluates possible solutions."]
      ] },
      { key: "geography", name: "Maps, places and the environment", checkin: true, stages: [
        ["Describes their home, street and local area and uses direction words to say where places are."],
        ["Reads a simple map with a key and compass directions and names Pakistan's provinces and their capitals.",
         "Describes Pakistan's landforms, weather and seasons and how they affect daily life."],
        ["Uses scale, latitude and longitude and physical and political maps to locate Pakistan's regions, rivers, mountains and neighbouring countries.",
         "Explains Pakistan's climate zones, natural resources and environmental issues such as water shortage and pollution."],
        ["Explains population, migration and the growth of cities in Pakistan using maps, graphs and data.",
         "Explains the causes and effects of natural hazards such as floods and earthquakes in Pakistan and how people prepare for them."],
        ["Analyses Pakistan's land, climate, water, farming, minerals, energy and industry with data, and evaluates sustainable choices."]
      ] },
      { key: "history", name: "History of Pakistan and the region", checkin: true, stages: [
        ["Talks about then and now in their own family and knows that Pakistan is our country, made in 1947."],
        ["Retells in simple words how Pakistan was created, including the roles of Quaid-e-Azam Muhammad Ali Jinnah and Allama Muhammad Iqbal."],
        ["Describes the main events of the Pakistan Movement from 1857 to 1947 and the roles of its leaders.",
         "Places periods of the region's past (Indus Valley, Gandhara, Mughal times, British rule) in order on a timeline."],
        ["Explains the causes and results of key events in the history of the subcontinent and Pakistan, using sources.",
         "Compares what different sources say about an event and explains which is more reliable and why."],
        ["Explains, with evidence, key developments in the history of the subcontinent and Pakistan from the 18th century to the present, and weighs why they happened.",
         "Writes a structured historical answer that weighs several causes and uses sources."]
      ] },
      { key: "culture", name: "People, languages and culture", checkin: true, stages: [
        ["Names Pakistan's national flag, anthem and national language and some festivals and foods."],
        ["Describes the languages, dress, food and festivals of different regions of Pakistan and respects differences."],
        ["Explains how heritage sites, crafts and traditions show the history of the different peoples of Pakistan."],
        ["Explains what poets, Sufis, scientists and leaders contributed to the culture of the region."],
        ["Evaluates how culture, language and identity have shaped Pakistan and its regions, including its minorities."]
      ] },
      { key: "citizenship", name: "Citizenship, government and rights", checkin: true, stages: [
        ["Shows good manners, sharing and care for other people and for public places."],
        ["Explains the rights and duties of a citizen and why we follow laws, including traffic rules."],
        ["Describes the levels of government in Pakistan (federal, provincial and local), elections and the role of the constitution in simple terms."],
        ["Explains the main features of the constitution, fundamental rights and the work of the national and provincial assemblies."],
        ["Explains how Pakistan's constitution, institutions and relations with other countries have developed, describing different views fairly."]
      ] },
      { key: "economy", name: "Work, resources and the economy", checkin: true, stages: [
        ["Names common jobs and says that people work to earn money to buy what they need."],
        ["Describes farming, factories and services and how goods travel from a farm or factory to the market."],
        ["Explains Pakistan's main crops and industries, imports and exports, and why saving and paying taxes matter."],
        ["Explains the parts that farming, industry, energy and trade play in Pakistan's economy and the challenges each faces."],
        ["Evaluates trade, transport, communications and economic development in Pakistan using data."]
      ] }
    ]
  },

  islamic: {
    name: "Islamic studies",
    optional: true,
    evidence: [
      "Islamic studies is optional: the family chooses whether a learner takes it, and it is always labelled as faith-specific learning. Learners who do not take it are not disadvantaged anywhere else in Zivora.",
      "Assess knowledge, understanding and skills (recitation, explaining a teaching, applying it to a described situation), never a child's faith, sincerity or personal practice. Do not ask whether a child prays, fasts or believes.",
      "Character (akhlaq) is assessed only as understanding of the teaching and how it could apply in a situation; a child's moral worth is never graded (blueprint 6).",
      "Recitation and memorisation need an observed record from the tutor, a lesson or a parent or teacher. Where teachings differ between schools of thought, the AI says so and follows the family's guidance."
    ],
    strands: [
      { key: "quran_reading", name: "Quran reading and recitation", checkin: false, stages: [
        ["Recognises the Arabic letters and short vowels and reads simple words from the Qaida."],
        ["Reads from the Quran with correct letters and basic tajweed, with support."],
        ["Recites fluently with the main tajweed rules."],
        ["Recites with tajweed independently and can name the rule being applied."],
        ["Recites longer passages with tajweed fluently and corrects their own mistakes."]
      ] },
      { key: "memorisation", name: "Memorisation (surahs and duas)", checkin: false, stages: [
        ["Recites short surahs and everyday duas from memory."],
        ["Recites more short surahs and the words of salah from memory."],
        ["Recites longer selected surahs from memory with understanding of their main meaning."],
        ["Keeps an agreed memorisation plan and revises earlier surahs accurately."],
        ["Memorises longer surahs or passages on a plan and recites them accurately with revision of earlier memorisation."]
      ] },
      { key: "quran_meaning", name: "Understanding the Quran and Hadith", checkin: true, stages: [
        ["Tells in simple words what a familiar short surah or saying is about."],
        ["Explains the main message of short surahs and well-known hadith."],
        ["Explains the meaning and lessons of selected passages and hadith in their own words."],
        ["Discusses the context and teachings of selected passages and how they apply to life today."],
        ["Explains themes of selected surahs and hadith with their context, and how scholars have understood them."]
      ] },
      { key: "beliefs_practices", name: "Beliefs and practices", checkin: true, stages: [
        ["Names the five pillars of Islam and knows what wudu and salah are."],
        ["Describes the steps of wudu and salah and the meaning of the main beliefs (iman)."],
        ["Explains the five pillars, the articles of faith and the purpose of fasting, zakat and Hajj."],
        ["Explains beliefs and practices in more depth, including their wisdom and the rulings of everyday worship."],
        ["Explains the main beliefs and pillars in depth, including their purpose, conditions and common questions about them."]
      ] },
      { key: "seerah_history", name: "Seerah and Islamic history", checkin: true, stages: [
        ["Retells simple stories of the Prophet Muhammad (peace be upon him) and other prophets."],
        ["Describes the main events of the Prophet's life in Makkah and Madinah."],
        ["Explains key events and figures of early Islam and what can be learned from them."],
        ["Explains major periods of Islamic history and contributions of Muslim scholars to science and learning."],
        ["Explains the key events of the Prophet's life and later Muslim history, including the subcontinent, and what can be learned from them."]
      ] },
      { key: "akhlaq", name: "Character and conduct (akhlaq and adab)", checkin: true, stages: [
        ["Says what kindness, honesty and good manners look like in a simple story."],
        ["Explains the teaching on honesty, respect for parents, sharing and kindness to others with an example."],
        ["Applies teachings on character to a described everyday situation and explains the choice."],
        ["Discusses how Islamic teachings on justice, rights of others and responsibility apply to real situations."],
        ["Discusses ethical questions using Islamic teaching on honesty, justice, rights of others and the environment, respecting other views."]
      ] }
    ]
  }
};

// Mastery labels (blueprint 4.3), in order.
export const STATUSES = ["Not assessed", "Introduced", "Developing", "Supported understanding", "Demonstrated independently", "Secure mastery", "Retention confirmed"];
const rank = s => Math.max(0, STATUSES.indexOf(s));

export const stageForLevel = level => {
  const i = "ABCDEFGHIJ".indexOf(String(level || "").toUpperCase());
  return i < 0 ? null : Math.floor(i / 2) + 1;
};

// Every objective, flattened, with its id.
export function objectives(subjectKey) {
  const subjects = subjectKey ? [[subjectKey, SUBJECTS[subjectKey]]] : Object.entries(SUBJECTS);
  const out = [];
  for (const [sk, subject] of subjects) {
    if (!subject) continue;
    for (const strand of subject.strands) {
      strand.stages.forEach((list, si) => list.forEach((text, i) => out.push({
        id: `${sk}.${strand.key}.${si + 1}.${i + 1}`, subject: subject.name, subject_key: sk,
        strand: strand.name, strand_key: strand.key, stage: si + 1, checkin: strand.checkin, text
      })));
    }
  }
  return out;
}

export const findObjective = id => objectives(String(id || "").split(".")[0]).find(o => o.id === id) || null;

// Tutor lessons whose evidence counts toward another subject: a Spoken
// English lesson (server/tutor-core.js) gives English evidence.
export const LESSON_SUBJECTS = { "Spoken English": "English" };
export const recordSubjectOf = name => LESSON_SUBJECTS[name] || name;

export const subjectKeyByName = name => Object.keys(SUBJECTS).find(k => SUBJECTS[k].name === name) || null;

// The objective with this id, if it belongs to the subject (by name).
export function objectiveFor(subjectName, id) {
  const key = subjectKeyByName(subjectName);
  if (!key || typeof id !== "string" || !id.startsWith(key + ".")) return null;
  return findObjective(id.trim());
}

// The strands and objectives the AI should work from for a learner at a
// check-in level: by default the level's own stage, the one below (for gaps)
// and the one above (a check-in can move up), only strands a typed exchange
// can give evidence for unless all are asked for.
export function frameworkForAi(subjectKey, level, { all = false, below = 1, above = 1 } = {}) {
  const subject = SUBJECTS[subjectKey];
  if (!subject) return null;
  const stage = stageForLevel(level) || 1;
  const stages = STAGES.map(s => s.n).filter(n => n >= stage - below && n <= stage + above);
  return {
    framework_version: FRAMEWORK_VERSION,
    subject: subject.name,
    stages: stages.map(n => `Stage ${n} ${STAGES[n - 1].name} = levels ${STAGES[n - 1].levels.split("").join("-")}`),
    evidence_rules: subject.evidence,
    strands: subject.strands.filter(s => all || s.checkin).map(s => ({
      strand: s.name,
      objectives: stages.flatMap(n => s.stages[n - 1].map((text, i) => ({ id: `${subjectKey}.${s.key}.${n}.${i + 1}`, text })))
    }))
  };
}

// Rolls objective statuses up to a strand. `statuses` maps objective id to a
// mastery label; a missing id is "Not assessed".
//   A stage is secure when every objective in it is at least Demonstrated
//   independently and at least half are Secure mastery or Retention confirmed.
//   The working stage is the first stage that is not yet secure.
//   Evidence is "none", "partial" (some objectives at the working stage not
//   assessed) or "full".
export function strandSummary(subjectKey, strandKey, statuses = {}) {
  const strand = SUBJECTS[subjectKey]?.strands.find(s => s.key === strandKey);
  if (!strand) return null;
  const stageInfo = strand.stages.map((list, si) => {
    const st = list.map((_, i) => statuses[`${subjectKey}.${strandKey}.${si + 1}.${i + 1}`] || "Not assessed");
    const secure = st.every(s => rank(s) >= rank("Demonstrated independently")) &&
      st.filter(s => rank(s) >= rank("Secure mastery")).length * 2 >= st.length;
    return { stage: si + 1, statuses: st, secure, assessed: st.filter(s => s !== "Not assessed").length };
  });
  const working = stageInfo.find(s => !s.secure) || null;
  const anyEvidence = stageInfo.some(s => s.assessed > 0);
  return {
    strand: strand.name,
    secure_stages: stageInfo.filter(s => s.secure).map(s => s.stage),
    working_stage: working ? working.stage : null,       // null: all four stages secure
    evidence: !anyEvidence ? "none" : working && working.assessed < working.statuses.length ? "partial" : "full"
  };
}

// Strand summaries for one learner from their skill_progress rows. Only rows
// whose skill_key is a framework objective id count; a subject appears only if
// it has at least one such row. Returns [{ subject, strands: [...] }].
export function strandsFromProgress(rows = []) {
  const bySubject = new Map();
  for (const r of rows) {
    const o = findObjective(r.skill_key);
    if (!o || o.subject !== r.subject) continue;
    if (!bySubject.has(o.subject_key)) bySubject.set(o.subject_key, {});
    bySubject.get(o.subject_key)[o.id] = r.status;
  }
  return [...bySubject.entries()].map(([key, statuses]) => ({
    subject: SUBJECTS[key].name,
    strands: SUBJECTS[key].strands.map(st => ({ key: st.key, checkin: st.checkin, ...strandSummary(key, st.key, statuses) }))
  }));
}

// Structural checks, run by the tests: ids unique, four stages per strand,
// every stage has at least one objective, subject keys and names as expected.
export function validate() {
  const problems = [];
  const ids = new Set();
  for (const [sk, subject] of Object.entries(SUBJECTS)) {
    if (!subject.name || !Array.isArray(subject.evidence) || !subject.evidence.length) problems.push(`${sk}: name and evidence rules required`);
    if ("optional" in subject && typeof subject.optional !== "boolean") problems.push(`${sk}: optional must be true or false`);
    const keys = new Set();
    for (const s of subject.strands) {
      if (keys.has(s.key)) problems.push(`${sk}.${s.key}: duplicate strand`);
      keys.add(s.key);
      if (typeof s.checkin !== "boolean") problems.push(`${sk}.${s.key}: checkin must be true or false`);
      if (s.stages.length !== STAGES.length) problems.push(`${sk}.${s.key}: needs ${STAGES.length} stages`);
      s.stages.forEach((list, i) => { if (!list.length) problems.push(`${sk}.${s.key}.${i + 1}: no objectives`); });
    }
  }
  for (const o of objectives()) {
    if (ids.has(o.id)) problems.push(`${o.id}: duplicate id`);
    ids.add(o.id);
    if (!/[.]$/.test(o.text)) problems.push(`${o.id}: statement should end with a full stop`);
  }
  return problems;
}
