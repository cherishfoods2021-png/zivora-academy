// The one place that talks to an AI service. Everything else asks for
// "JSON that matches this schema" through generateJson, so moving from
// OpenAI to another provider means writing one more function here.
import OpenAI from "openai";
import { addUsage } from "./assessment-core.js";

// OpenAI Responses API with structured output.
export function openAiProvider({ apiKey, model, baseURL, client } = {}) {
  const openai = client ?? new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
  return {
    name: "openai",
    model,
    // `usage`, if given, is a running total that this call's token counts are added to.
    async generateJson({ instructions, input, schemaName, schema, maxOutputTokens = 900, usage }) {
      const response = await openai.responses.create({
        model,
        instructions,
        input,
        max_output_tokens: maxOutputTokens,
        // Children's messages: ask OpenAI not to keep the response for later retrieval.
        store: false,
        text: { format: { type: "json_schema", name: schemaName, schema, strict: true } }
      });
      if (usage) addUsage(usage, response.usage);
      const text = response.output_text || "";
      try { return JSON.parse(text); }
      catch { throw new Error("The AI answer was not valid JSON."); }
    }
  };
}

// Chooses the provider from the server settings. AI_PROVIDER defaults to openai.
export function providerFromEnv(env, deps = {}) {
  if (deps.aiProvider) return deps.aiProvider;
  const which = (env.AI_PROVIDER || "openai").toLowerCase();
  if (which === "openai") {
    if (!env.OPENAI_API_KEY && !deps.openai) return null;
    return openAiProvider({
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_ASSESSMENT_MODEL || env.OPENAI_MODEL || "gpt-6.3-astra",
      baseURL: env.OPENAI_BASE_URL,
      client: deps.openai
    });
  }
  return null;
}
