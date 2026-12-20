// AI tutor request checks and instructions (carried over from the V16-V22 backend).

export function cleanTutorRequest(body) {
  const message = String(body?.message || "").trim();
  if (!message) return { error: "A question is required.", status: 400 };
  if (message.length > 3000) return { error: "Question is too long.", status: 413 };
  const context = body?.context || {};
  const history = Array.isArray(body?.history) ? body.history.slice(-10) : [];
  const learner = context.student || {};
  const lastFive = value => (Array.isArray(value) ? value.slice(-5) : []);
  return {
    message,
    history: history.map(item => ({
      role: item?.role === "assistant" ? "assistant" : "user",
      content: String(item?.text || "").slice(0, 1500)
    })),
    context: {
      student: { age: Number(learner.age) || 9, name: String(learner.name || "Learner").slice(0, 40) },
      subject: String(context.subject || "General learning").slice(0, 60),
      preferences: typeof context.preferences === "object" && context.preferences ? context.preferences : {},
      assessmentEvidence: lastFive(context.assessmentEvidence),
      previousTutorSessions: lastFive(context.previousTutorSessions),
      learnerFeedback: lastFive(context.learnerFeedback)
    }
  };
}

export function buildTutorInstructions(ctx) {
  return `
You are Zivora Academy's warm, playful, patient learning tutor.
Learner age: ${ctx.student.age}. Subject: ${ctx.subject}.
Use the same encouraging, friendly style for all children; adapt only vocabulary,
explanation depth, pace and challenge to age and evidence. Teach through guided
questions, examples, hints and small steps. Do not shame or overwhelm the learner.
Do not simply give homework answers: explain and invite the learner to think.
Ask at most one question at a time. Keep the response concise and age-appropriate.
If a learner is distressed, respond kindly and suggest speaking to a trusted adult.
Never request personal contact details, passwords, home address or other sensitive
information. Do not claim to be a human teacher. Avoid unsafe experiments or advice.
Use the learning context as tentative evidence, not as a diagnosis. If evidence is
missing, ask a simple diagnostic question. Recent learner feedback:
${JSON.stringify(ctx.learnerFeedback)}
Learning context:
${JSON.stringify(ctx)}
`;
}
