import Anthropic from "@anthropic-ai/sdk";
import type { AnalysisResult, Factor, FactorKey, Penalty } from "./types";
import type { ScrapedPage } from "./scrape";

const DEEPSEEK_MODEL = "deepseek/deepseek-v4-flash-0731";
const CLAUDE_MODEL = "claude-sonnet-5";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const FACTOR_META: Record<FactorKey, { label: string; researchNote: string }> = {
  statistics: {
    label: "Statistics & hard numbers",
    researchNote:
      "The strongest single lever in the Princeton GEO-bench study (Aggarwal et al., KDD 2024) — up to +40% visibility in generative engine answers.",
  },
  citations: {
    label: "External citations",
    researchNote:
      "Citing outside sources produced the largest 'equalizer effect' in GEO-bench — up to +115% visibility for lower-ranked pages.",
  },
  quotes: {
    label: "Expert quotes",
    researchNote:
      "Direct, attributable quotes were the second-strongest factor in GEO-bench, giving AI engines a discrete, citable unit of text.",
  },
  fluency: {
    label: "Fluency & directness",
    researchNote:
      "GEO-bench found generative engines reward direct, plainly-stated claims over persuasive or jargon-heavy tone.",
  },
  entityClarity: {
    label: "Entity & fact clarity",
    researchNote:
      "AI engines extract concrete entities (products, categories, specific claims) far more readily than generic marketing language.",
  },
};

const GEO_FACTOR_BRIEF = `1. statistics — presence of concrete numbers, percentages, dates, measurable claims (not vague superlatives)
2. citations — references to outside sources, studies, named authorities
3. quotes — direct, attributable quotes from named people
4. fluency — how direct and plain the writing is vs. vague marketing jargon ("supercharge your synergy" = low; "processes 50,000 transactions per second" = high)
5. entityClarity — how clearly specific entities are named: product name, category, concrete capabilities, specific claims vs generic fluff

Also two penalty patterns:
- keywordStuffing — unnatural repetition of keywords/phrases clearly aimed at search engines rather than readers
- vagueAuthorityClaims — unsupported superlatives like "industry-leading," "best-in-class," "world-class" with no evidence backing them`;

// ---------- Stage 1 (DeepSeek): parse the page, formulate the evaluation questions ----------

interface Stage1Out {
  trimmedText: string;
  questions: string[];
}

function buildStage1Prompt(page: ScrapedPage): string {
  return `You are preparing a web page for a Generative Engine Optimization (GEO) audit that another model will perform, based on the Princeton GEO-bench study (Aggarwal et al., KDD 2024).

Your job has two parts:

1. Trim the raw scraped page text down to its substantive content: remove leftover boilerplate, nav/footer debris, repeated menu items, and filler the scraper didn't catch. Keep everything that carries actual information — do not summarize or paraphrase, only cut noise. Cap it around 3000 words.

2. Read the trimmed content and write a set of specific, page-grounded questions (aim for 6-10) that an auditor should answer to evaluate this exact page against these GEO factors:

${GEO_FACTOR_BRIEF}

The questions must reference what's actually on THIS page (e.g. "Does the claim about X in the pricing section cite any source?") rather than being generic. This is what focuses the auditor's judgment.

Return ONLY valid JSON, no markdown fences, no preamble, matching exactly this shape:

{
  "trimmedText": string,
  "questions": [string, ...]
}

PAGE TITLE: ${page.title}
PAGE URL: ${page.url}

RAW PAGE TEXT:
"""
${page.text}
"""`;
}

function parseStage1Json(raw: string): Stage1Out {
  const cleaned = stripFences(raw);
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed.trimmedText || !Array.isArray(parsed.questions)) {
      throw new Error("missing fields");
    }
    return parsed;
  } catch {
    console.error(`[geo] stage 1/3 raw output (first 500 chars): ${cleaned.slice(0, 500)}`);
    throw new Error("Couldn't parse the page-prep step's output. Try again.");
  }
}

// ---------- Stage 2 (Claude): the core GEO-bench analysis ----------

function buildStage2Prompt(page: ScrapedPage, stage1: Stage1Out): string {
  return `You are a Generative Engine Optimization (GEO) auditor. You evaluate web page text for how likely it is to be extracted, quoted, and cited by AI answer engines (Claude, ChatGPT, Perplexity), based on the findings of the Princeton GEO-bench study (Aggarwal et al., KDD 2024).

Analyze ONLY the page text provided below. Do not assume anything not present in the text.

Write a thorough prose analysis that clearly addresses, in order:

1. For each of these five factors, a 0-100 score, a one-sentence finding in plain English for a marketer (not a developer), and up to 2 short paraphrased pieces of evidence from the page:
${GEO_FACTOR_BRIEF}

2. Whether each penalty pattern (keywordStuffing, vagueAuthorityClaims) is detected, with a short note.

3. An overall 0-100 score and a one-or-two sentence plain-English summary of how AI-citation-ready this page is and the single biggest fix.

4. 3-5 short, factual, standalone sentences (no marketing tone) that best represent what this page is about — accurate and information-dense, suitable for publishing in an llms.txt file.

5. 3-5 key named entities on the page (product name, category, specific named things).

Use these page-specific questions to focus your judgment — answer them implicitly through your analysis, don't just restate them:
${stage1.questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}

Write in clear prose with labeled sections (e.g. "Statistics:", "Citations:", "Overall score:", "Summary:", "Key facts:", "Key entities:") so each piece of information is unambiguous. Do not output JSON.

PAGE TITLE: ${page.title}
PAGE URL: ${page.url}

PAGE TEXT:
"""
${stage1.trimmedText}
"""`;
}

// ---------- Stage 3 (DeepSeek): structure Claude's prose into our schema ----------

interface ModelFactorOut {
  score: number;
  finding: string;
  evidence: string[];
}

interface ModelAnalysisOut {
  overallScore: number;
  summary: string;
  factors: Record<FactorKey, ModelFactorOut>;
  penalties: {
    keywordStuffing: { detected: boolean; note: string };
    vagueAuthorityClaims: { detected: boolean; note: string };
  };
  keyEntities: string[];
  llmsSummaryFacts: string[];
}

function buildStage3Prompt(analysisProse: string): string {
  return `Below is a GEO (Generative Engine Optimization) audit written as prose. Extract its content into the following JSON schema exactly. Do not invent information that isn't in the text — if something is genuinely missing, use your best reading of the surrounding context.

Return ONLY valid JSON, no markdown fences, no preamble, matching exactly this shape:

{
  "overallScore": number,
  "summary": "one or two plain-English sentences summarizing how AI-citation-ready this page is and the single biggest fix",
  "factors": {
    "statistics": { "score": number, "finding": string, "evidence": [string, string] },
    "citations": { "score": number, "finding": string, "evidence": [string, string] },
    "quotes": { "score": number, "finding": string, "evidence": [string, string] },
    "fluency": { "score": number, "finding": string, "evidence": [string, string] },
    "entityClarity": { "score": number, "finding": string, "evidence": [string, string] }
  },
  "penalties": {
    "keywordStuffing": { "detected": boolean, "note": string },
    "vagueAuthorityClaims": { "detected": boolean, "note": string }
  },
  "keyEntities": [string, string, string],
  "llmsSummaryFacts": [string, string, string, string, string]
}

AUDIT TEXT:
"""
${analysisProse}
"""`;
}

function parseStage3Json(raw: string): ModelAnalysisOut {
  const cleaned = stripFences(raw);
  let parsed: ModelAnalysisOut;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    console.error(`[geo] stage 3/3 raw output (first 800 chars): ${cleaned.slice(0, 800)}`);
    throw new Error("Couldn't structure the model's analysis. Try again.");
  }
  if (typeof parsed.overallScore !== "number" || !parsed.factors) {
    console.error(`[geo] stage 3/3 unexpected shape (first 800 chars): ${cleaned.slice(0, 800)}`);
    throw new Error("The model's analysis was structured incorrectly. Try again.");
  }
  return parsed;
}

function stripFences(raw: string): string {
  return raw.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
}

function buildLlmsTxt(page: ScrapedPage, out: ModelAnalysisOut): string {
  const lines = [
    `# ${page.title}`,
    ``,
    `> Source: ${page.url}`,
    `> Generated by DiscoverabilityOS on ${new Date().toISOString().slice(0, 10)}`,
    ``,
    `## Summary`,
    ``,
    out.summary,
    ``,
    `## Key facts`,
    ``,
    ...out.llmsSummaryFacts.map((f) => `- ${f}`),
    ``,
    `## Key entities`,
    ``,
    ...out.keyEntities.map((e) => `- ${e}`),
    ``,
  ];
  return lines.join("\n");
}

// ---------- Provider calls ----------

async function callDeepSeek(prompt: string, maxTokens: number): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Server is missing OPENROUTER_API_KEY. Add it in your Vercel project's environment variables."
    );
  }

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://discoverability-os.vercel.app",
      "X-Title": "DiscoverabilityOS",
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      // These calls are mechanical parsing/structuring, not judgment (Claude owns
      // judgment in stage 2) — reasoning mode just burns the token budget on
      // chain-of-thought and can starve the actual JSON output entirely.
      reasoning: { enabled: false },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(
      `OpenRouter request failed (${res.status}): ${errBody || res.statusText}`
    );
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text || typeof text !== "string") {
    throw new Error("DeepSeek didn't return a text response.");
  }
  return text;
}

async function callClaude(prompt: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Server is missing ANTHROPIC_API_KEY. Add it in your Vercel project's environment variables."
    );
  }

  const client = new Anthropic({ apiKey });
  const message = await client.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 3000,
    messages: [{ role: "user", content: prompt }],
  });

  const textBlock = message.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Claude didn't return a text response.");
  }
  return textBlock.text;
}

// ---------- Orchestration ----------

export async function analyzePage(page: ScrapedPage): Promise<AnalysisResult> {
  console.log(`[geo] stage 1/3 (deepseek) — parsing page + formulating questions for "${page.url}"`);
  let t = Date.now();
  const stage1Raw = await callDeepSeek(buildStage1Prompt(page), 6000);
  const stage1 = parseStage1Json(stage1Raw);
  console.log(
    `[geo] stage 1/3 done in ${Date.now() - t}ms — ${stage1.questions.length} questions, trimmed to ~${stage1.trimmedText.split(/\s+/).length} words`
  );

  console.log("[geo] stage 2/3 (claude) — core GEO-bench analysis");
  t = Date.now();
  const stage2Prose = await callClaude(buildStage2Prompt(page, stage1));
  console.log(`[geo] stage 2/3 done in ${Date.now() - t}ms — ${stage2Prose.length} chars of analysis`);

  console.log("[geo] stage 3/3 (deepseek) — structuring analysis into schema");
  t = Date.now();
  const stage3Raw = await callDeepSeek(buildStage3Prompt(stage2Prose), 4000);
  const out = parseStage3Json(stage3Raw);
  console.log(`[geo] stage 3/3 done in ${Date.now() - t}ms — overallScore=${out.overallScore}`);

  const factors: Factor[] = (Object.keys(FACTOR_META) as FactorKey[]).map((key) => {
    const f = out.factors[key];
    return {
      key,
      label: FACTOR_META[key].label,
      score: clamp(f.score),
      finding: f.finding,
      evidence: f.evidence ?? [],
      researchNote: FACTOR_META[key].researchNote,
    };
  });

  const penalties: Penalty[] = [
    {
      label: "Keyword stuffing",
      detected: out.penalties.keywordStuffing.detected,
      note: out.penalties.keywordStuffing.note,
    },
    {
      label: "Vague authority claims",
      detected: out.penalties.vagueAuthorityClaims.detected,
      note: out.penalties.vagueAuthorityClaims.note,
    },
  ];

  return {
    url: page.url,
    title: page.title,
    overallScore: clamp(out.overallScore),
    summary: out.summary,
    factors,
    penalties,
    llmsTxt: buildLlmsTxt(page, out),
    wordCount: page.wordCount,
    scannedAt: new Date().toISOString(),
  };
}

function clamp(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}
