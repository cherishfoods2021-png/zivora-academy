// Spoken English (owner's choice, 26 Dec 2026, docs/SPOKEN_ENGLISH.md): a
// speaking coach in Learn with Zivora. Each day the child talks through a
// role-play scene that fits their English stage, Zivora models a better way
// to say things, and a few short "say it like me" sentences are checked for
// pronunciation (Microsoft Azure, server/pronunciation.js). The child hears a
// friendly tip; the scores are for parents and the teacher only.
// No network or database code here, so the rules can be tested on their own.

export const SPOKEN_SUBJECT = "Spoken English";

// Role-play scenes by English stage (Mastery Framework stages 1-5). Made-up
// everyday situations a child in Pakistan meets; nothing personal is asked.
export const SCENES = {
  1: [
    { key: "hello", title: "Meeting a new friend", zivora: "a friendly new classmate", task: "Say hello, say your name and your age, and ask the friend's name.", words: ["Hello", "My name is", "I am seven years old", "What is your name?"] },
    { key: "fruit_shop", title: "At the fruit shop", zivora: "a kind shopkeeper", task: "Ask for some fruit, ask how much it is, and say thank you.", words: ["I would like", "please", "How much is it?", "Thank you"] },
    { key: "my_family", title: "My family", zivora: "a curious pen pal", task: "Tell who is in your family and one thing each person likes.", words: ["This is my", "brother", "sister", "He likes", "She likes"] },
    { key: "colours_toys", title: "My favourite toy", zivora: "a toy-shop helper", task: "Describe your favourite toy: its colour, size and what it does.", words: ["My favourite", "It is big", "It is red", "It can"] },
    { key: "feelings", title: "How do you feel?", zivora: "a gentle teacher", task: "Say how you feel today and why, using a full sentence.", words: ["I feel happy", "because", "I am tired", "I am excited"] },
    { key: "classroom", title: "In the classroom", zivora: "a teacher giving instructions", task: "Listen to simple instructions and answer in full sentences.", words: ["May I", "Yes, please", "Can you help me?", "I understand"] }
  ],
  2: [
    { key: "restaurant", title: "Ordering food", zivora: "a waiter at a restaurant", task: "Order a meal and a drink, ask a question about the menu, and pay.", words: ["Could I have", "What do you recommend?", "the bill, please", "delicious"] },
    { key: "directions", title: "Asking the way", zivora: "a helpful person in the street", task: "Ask how to get to the park or the library, and repeat the directions back.", words: ["Excuse me", "Where is", "turn left", "go straight", "next to"] },
    { key: "phone_call", title: "A phone call to a friend", zivora: "a friend on the phone", task: "Invite your friend to play on Saturday and agree a time.", words: ["Would you like to", "What time?", "See you then", "That sounds fun"] },
    { key: "weekend", title: "My weekend", zivora: "a friend at school", task: "Tell what you did at the weekend, in order, using past tense.", words: ["First", "Then", "After that", "I went", "I played"] },
    { key: "doctor", title: "At the doctor's", zivora: "a friendly doctor", task: "Say what hurts and since when, and answer the doctor's questions.", words: ["My head hurts", "since yesterday", "I feel", "Thank you, doctor"] },
    { key: "pet_shop", title: "Choosing a pet", zivora: "a pet-shop owner", task: "Ask questions about two pets and explain which one you choose and why.", words: ["Which one", "because", "How much food", "I think"] }
  ],
  3: [
    { key: "story", title: "Telling a story", zivora: "a friend who loves stories", task: "Tell a short story with a beginning, a middle and an end.", words: ["Once upon a time", "Suddenly", "In the end", "was surprised"] },
    { key: "game_rules", title: "Explaining a game", zivora: "a new player who doesn't know the game", task: "Explain how to play a game you like, step by step, and answer questions.", words: ["The aim is", "First you", "If you", "the winner is"] },
    { key: "shop_complaint", title: "Returning something broken", zivora: "a shop assistant", task: "Politely explain that something you bought is broken and ask for help.", words: ["I bought this", "It doesn't work", "Could you", "exchange", "refund"] },
    { key: "short_talk", title: "A one-minute talk", zivora: "a classmate listening to your talk", task: "Give a short talk about an animal or a place you know, then answer one question.", words: ["Today I will talk about", "For example", "Did you know", "To sum up"] },
    { key: "planning_trip", title: "Planning a trip", zivora: "a family member planning a day out", task: "Suggest a place to visit, give reasons and agree a plan.", words: ["How about", "I suggest", "because", "Let's", "What do you think?"] },
    { key: "news", title: "Sharing good news", zivora: "a grandparent on a video call", task: "Share some good news from your week and answer questions about it.", words: ["Guess what", "I was proud", "It was", "Next time"] }
  ],
  4: [
    { key: "interview", title: "A club interview", zivora: "a club leader interviewing you", task: "Answer questions about yourself, your strengths and why you want to join.", words: ["I am good at", "One example is", "I would like to", "I'm interested in"] },
    { key: "opinion", title: "Giving my view", zivora: "a friend who disagrees with you", task: "Give your view on a simple question (for example: should children have more homework?) with reasons, and respond politely to the other view.", words: ["In my opinion", "On the other hand", "I see your point, but", "That's why"] },
    { key: "presentation", title: "Presenting a project", zivora: "a teacher at a project fair", task: "Present a project, explain how you made it and answer questions.", words: ["The purpose of", "We found that", "The biggest challenge", "If I did it again"] },
    { key: "problem_solving", title: "Solving a problem together", zivora: "a teammate", task: "Discuss a problem (a lost ball, a group task running late) and agree on a fair solution.", words: ["What if we", "That might work", "Let's agree", "fair"] },
    { key: "hotel", title: "At a hotel desk", zivora: "a hotel receptionist", task: "Check in, ask about breakfast times and report a small problem with the room.", words: ["I have a booking", "What time is", "There seems to be", "Would it be possible"] },
    { key: "describe_picture", title: "Describing a scene", zivora: "someone who can't see the picture", task: "Describe a busy market scene in detail so the listener can imagine it.", words: ["In the foreground", "On the left", "It looks like", "There are"] }
  ],
  5: [
    { key: "speech", title: "A short speech", zivora: "the audience at a school assembly", task: "Give a prepared two-minute speech on a topic you care about and answer questions.", words: ["Good morning, everyone", "I'd like to talk about", "Firstly", "In conclusion"] },
    { key: "debate", title: "A friendly debate", zivora: "the other team in a debate", task: "Argue for one side of a motion with evidence, then rebut a point.", words: ["The evidence shows", "My opponent said", "However", "I would argue"] },
    { key: "job_interview", title: "A work-experience interview", zivora: "a manager interviewing you", task: "Answer interview questions with examples and ask two good questions back.", words: ["A time when I", "I learned", "My strength is", "Could you tell me"] },
    { key: "news_report", title: "Reporting the news", zivora: "a news editor", task: "Report a made-up local event clearly: what, where, when, who and why it matters.", words: ["According to", "Residents say", "It is expected", "In other news"] },
    { key: "negotiation", title: "Agreeing a deal", zivora: "a seller at a market", task: "Negotiate politely for a fair price and agree terms.", words: ["Would you consider", "That's a bit more than", "How about we meet", "It's a deal"] },
    { key: "discussion", title: "A formal discussion", zivora: "a panel chair", task: "Take part in a formal discussion: give a view, build on others and summarise.", words: ["Building on that point", "I'd like to add", "To summarise", "From my perspective"] }
  ]
};

export const STAGE_FROM_AGE = age => !Number.isFinite(Number(age)) ? 1 : age <= 7 ? 1 : age <= 9 ? 2 : age <= 11 ? 3 : age <= 13 ? 4 : 5;
const clamp = n => Math.min(5, Math.max(1, Math.round(Number(n)) || 1));
const clip = (v, n) => String(v ?? "").slice(0, n);

// A small, stable number from text (the day and the learner), so each child
// gets the same scene all day and a different one the next day.
function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
}

// Today's scene for a learner at a stage; `skip` moves on (the child asked
// for a new scene).
export function sceneFor(stage, day, learnerId, skip = 0) {
  const list = SCENES[clamp(stage)];
  return list[(hash(day + "|" + learnerId) + skip) % list.length];
}

// What the tutor is told about today's lesson.
export function spokenContext({ stage, stageSource, day, learnerId }) {
  const s = clamp(stage);
  const scene = sceneFor(s, day, learnerId);
  return {
    english_stage: s,
    stage_from: stageSource === "approved" ? "the teacher's approved English stage" : "the child's age (no approved English stage yet)",
    todays_scene: { title: scene.title, you_play: scene.zivora, child_task: scene.task, useful_words: scene.words },
    other_scenes: SCENES[s].filter(x => x.key !== scene.key).map(x => x.title)
  };
}

// How the speaking coach works (added to the tutor's instructions).
export const SPOKEN_GUIDE = `This is a spoken English lesson: a speaking coach, not a reading or writing lesson. Most messages are spoken through the microphone.
- spoken_english in the context gives the child's English stage and today's role-play scene (todays_scene): you play the part in you_play, the child does child_task. Start with a one-line warm-up question, teach two or three useful_words with a quick example, then play the scene. Keep every reply short (1-3 short sentences), end with one question or a cue for the child to speak, and keep the conversation flowing like real talk.
- After the child speaks, reply in character, and when a sentence could be said better, model it once: "You could also say: ...". Do not correct every slip; pick the one that helps most.
- say_it: about every second reply, give one short sentence (3 to 12 words, plain words only, no names or numbers written as digits) for the child to say back, usually your better version of what the child tried to say or a useful line from the scene. The page shows it with a "Say it like me" button and checks the child's pronunciation. Leave say_it empty when it doesn't fit (a question, a greeting, the child is stuck).
- A child's message with [pronunciation check] is the child saying back the say_it sentence; it lists the words that came out clearly and the words to practise. Praise the effort first, then give ONE friendly, concrete tip on the hardest word or sound (for example where to put the tongue for "th", or that "v" uses the top teeth on the lip, not both lips like "w"), then carry on with the scene. Never mention scores, percentages or results.
- If the child asks for help in Urdu, explain briefly in simple Urdu, give the English line to say, and go back to English. Keep the English being practised in English.
- If the child asks to say it slowly, repeat your last line in shorter, slower pieces. If they ask for a new scene, pick one from other_scenes and start it.
- For evidence, use the Speaking and listening objectives in the framework (spoken language: full sentences, explaining, asking questions, discussion), and vocabulary or grammar objectives when a spoken answer shows them. Pronunciation checks are not evidence for these objectives.`;

// The sentence the page offers to say back: short plain words only, or null.
export function cleanSayIt(value) {
  const t = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!t) return null;
  const words = t.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 16 || t.length > 120) return null;
  if (!/^[A-Za-z][A-Za-z ,.'!?-]*$/.test(t)) return null;
  return t;
}

// Limits for pronunciation checks (Azure), per learner.
export const PRONUNCIATION_LIMITS = {
  checksPerDay: 40,          // about 5 minutes of checked speech at most
  maxSeconds: 20,            // one say-it recording (Azure allows 30)
  sampleRate: 16000,
  maxBytes: 44 + 20 * 16000 * 2 + 1024,
  minBytes: 44 + 16000 * 2 * 0.3   // under 0.3 s is a click, not speech
};

// A recording for the pronunciation check must be 16 kHz mono 16-bit WAV
// (what the page records), at most 20 seconds. Returns an error or null.
export function checkWav(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < PRONUNCIATION_LIMITS.minBytes) return { status: 400, error: "I didn't hear anything. Tap the button, say the sentence, then tap again." };
  if (buf.length > PRONUNCIATION_LIMITS.maxBytes) return { status: 413, error: "That was a long one! Just say the one sentence." };
  if (buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WAVE") return { status: 415, error: "That recording couldn't be read. Please try again." };
  const channels = buf.readUInt16LE(22), rate = buf.readUInt32LE(24), bits = buf.readUInt16LE(34);
  if (channels !== 1 || rate !== PRONUNCIATION_LIMITS.sampleRate || bits !== 16) return { status: 415, error: "That recording couldn't be read. Please try again." };
  return null;
}

const score = v => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);
const ERROR_TYPES = ["None", "Omission", "Insertion", "Mispronunciation", "UnexpectedBreak", "MissingBreak", "Monotone"];

// What Zivora keeps from Azure's answer: the sentence, what was heard, the
// overall scores, each word's score and error type, the hardest sounds, and
// the words to practise. Never the audio.
export function pronunciationResult(azure, reference) {
  const best = azure?.NBest?.[0];
  const status = clip(azure?.RecognitionStatus, 40);
  if (status !== "Success" || !best) return { ref: clip(reference, 120), heard: "", status: status || "Error", words: [], practise: [] };
  const words = (best.Words || []).slice(0, 40).map(w => {
    const pa = w.PronunciationAssessment || w;   // detailed format nests the scores
    const error = ERROR_TYPES.includes(pa.ErrorType) ? pa.ErrorType : "None";
    const phonemes = (w.Phonemes || []).map(p => ({ p: clip(p.Phoneme, 12), s: score((p.PronunciationAssessment || p).AccuracyScore) })).filter(p => p.p && p.s !== null);
    const weakest = phonemes.length ? phonemes.reduce((a, b) => (b.s < a.s ? b : a)) : null;
    return { word: clip(w.Word, 40), accuracy: score(pa.AccuracyScore), error, ...(weakest && weakest.s < 60 ? { sound: weakest.p } : {}) };
  });
  const pa = best.PronunciationAssessment || best;
  const practise = words.filter(w => w.error === "Mispronunciation" || w.error === "Omission" || (w.accuracy !== null && w.accuracy < 60)).map(w => w.word).slice(0, 3);
  return {
    ref: clip(reference, 120),
    heard: clip(best.Display || azure.DisplayText || best.Lexical, 200),
    status: "Success",
    overall: score(pa.PronScore), accuracy: score(pa.AccuracyScore), fluency: score(pa.FluencyScore), completeness: score(pa.CompletenessScore),
    words, practise
  };
}

// The note the tutor gets with the child's say-it message (no numbers, so the
// tutor can't pass scores on to the child).
export function pronunciationNote(p) {
  if (!p) return "";
  if (p.status !== "Success") return `[pronunciation check of "${p.ref}": the words couldn't be heard clearly; kindly ask the child to try once more, closer to the microphone]`;
  const missed = p.words.filter(w => w.error === "Omission").map(w => w.word);
  const clear = p.words.filter(w => !p.practise.includes(w.word) && w.error === "None").map(w => w.word);
  const sounds = p.words.filter(w => p.practise.includes(w.word) && w.sound).map(w => `${w.word} (sound ${w.sound})`);
  return `[pronunciation check of "${p.ref}": ` +
    (p.practise.length ? `words to practise: ${p.practise.join(", ")}` : "all words came out clearly") +
    (sounds.length ? `; hardest sounds: ${sounds.join(", ")}` : "") +
    (missed.length ? `; words left out: ${missed.join(", ")}` : "") +
    (clear.length && p.practise.length ? `; clear words: ${clear.slice(0, 8).join(", ")}` : "") + "]";
}

// The one line the parent and teacher see for a check.
export function pronunciationLine(p) {
  if (!p || p.status !== "Success") return "Pronunciation check: not heard clearly";
  return `Pronunciation check: overall ${p.overall ?? "-"}, accuracy ${p.accuracy ?? "-"}, fluency ${p.fluency ?? "-"}, completeness ${p.completeness ?? "-"} (out of 100)` +
    (p.practise.length ? `; to practise: ${p.practise.join(", ")}` : "");
}
