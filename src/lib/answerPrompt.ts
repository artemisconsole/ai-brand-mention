import { fetchAiOverview, mockAiOverview, serpConfigured } from "./aiOverview";
import { askChatGPT } from "./execute";
import { countMentions } from "./mentions";
import { mockChatResponse } from "./mock";
import { countSubjectMentions, type Subject } from "./subjectMatch";
import type { PromptResult } from "./types";
import type { UsageMeter } from "./chatgpt/usage";

export interface AnswerOptions {
  prompt: string;
  index: number;
  location: string;
  brand: string;
  subject: Subject | null;
  competitors: string[];
  model: string;
  mock: boolean;
  openaiApiKey?: string;
  serpApiKey?: string;
  meter?: UsageMeter;
  /** Where Google AI Overview is asked from (a country and a language code). */
  google?: { country?: string; language?: string };
  onSerpCredits?: (credits: number) => void;
}

/** Asks one prompt on ChatGPT and, for a brand, on Google AI Overview, and counts who is named. Throws if ChatGPT fails. */
export async function answerPrompt(o: AnswerOptions): Promise<PromptResult> {
  const { prompt, index, location, brand, subject, competitors, mock } = o;
  const response = mock ? mockChatResponse(prompt, brand, competitors, index, location) : await askChatGPT(prompt, o.model, o.openaiApiKey, o.meter);
  const count = (text: string) => Object.fromEntries(competitors.map((name) => [name, countMentions(text, name)]));
  const brandCount = subject ? countSubjectMentions(response, subject) : 0;
  // Second engine: Google AI Overview (brand mode only), when a SerpApi key is available or in mock mode.
  let aiOverview: PromptResult["aiOverview"];
  if (subject && (mock || serpConfigured(o.serpApiKey))) {
    try {
      const ov = mock ? mockAiOverview(prompt, brand, competitors, index) : await fetchAiOverview(prompt, { serpApiKey: o.serpApiKey, ...o.google });
      if (!mock) o.onSerpCredits?.(ov.serpCredits);
      const named = countSubjectMentions(ov.text, subject);
      aiOverview = { present: ov.present, text: ov.text, brandMentioned: named > 0, brandCount: named, competitorCounts: count(ov.text), sources: ov.sources };
    } catch {
      // AI Overview failed for this prompt (e.g. a SerpApi error); the run keeps the ChatGPT answer.
    }
  }
  return { index, prompt, response, brandMentioned: brandCount > 0, brandCount, competitorCounts: count(response), location, aiOverview };
}
