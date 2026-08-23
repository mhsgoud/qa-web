/**
 * Translate published English answers to Dutch and publish them.
 *
 * Usage: npx tsx scripts/translate-answers-nl.ts
 */
import fs from "node:fs";
import path from "node:path";
import type { AnswerContent } from "../src/lib/types";

const ROOT = process.cwd();
const ANSWERS_DIR = path.join(ROOT, "data", "answers");
const MAP_FILE = path.join(ROOT, "data", "nl-translations.json");
const CSV_FILE = path.join(ROOT, "data", "tech_questions_10000.csv");

type MapRow = {
  enSlug: string;
  nlSlug: string;
  nlQuestion: string;
  category: string;
};

function loadEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

async function translateAnswer(
  en: AnswerContent,
  row: MapRow,
  model: string,
): Promise<AnswerContent> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY missing");

  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Translate this tech help answer into natural Dutch (Netherlands).

Dutch question to answer: ${row.nlQuestion}
Target slug: ${row.nlSlug}

English source JSON:
${JSON.stringify(
  {
    directAnswer: en.directAnswer,
    summary: en.summary,
    sections: en.sections,
    steps: en.steps ?? [],
    faqs: en.faqs ?? [],
    caveats: en.caveats ?? [],
    relatedToolIdeas: en.relatedToolIdeas ?? [],
  },
  null,
  2,
)}

Return ONLY valid JSON with this shape:
{
  "slug": "${row.nlSlug}",
  "directAnswer": "Dutch",
  "summary": "Dutch",
  "sections": [{ "id": "kebab-case", "heading": "Dutch", "body": "Dutch" }],
  "steps": [{ "title": "Dutch", "detail": "Dutch" }],
  "faqs": [{ "question": "Dutch", "answer": "Dutch" }],
  "caveats": ["Dutch"],
  "relatedToolIdeas": ["Dutch or keep product names"],
  "status": "published",
  "updatedAt": "${today}",
  "language": "nl",
  "translationOf": "${row.enSlug}"
}

Rules:
- Natural Dutch, not literal word-for-word.
- Keep product/UI names (Windows, Chrome, AirPrint, Settings) when users see them in English UIs; you may add Dutch in parentheses once if helpful.
- Keep the same number of sections/steps/faqs when present.
- Keep section ids in English kebab-case.
- Do NOT include images.`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a Dutch technical writer. Output only valid JSON. Prefer clear Netherlands Dutch.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) throw new Error(await response.text());
  const data = (await response.json()) as {
    choices: { message: { content: string } }[];
  };
  const answer = JSON.parse(data.choices[0]!.message.content!) as AnswerContent & {
    language?: string;
    translationOf?: string;
  };
  answer.slug = row.nlSlug;
  answer.status = "published";
  answer.updatedAt = today;
  answer.language = "nl";
  answer.translationOf = row.enSlug;
  delete answer.images;
  return answer;
}

function appendCsv(rows: MapRow[]) {
  const raw = fs.readFileSync(CSV_FILE, "utf8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  const lastId = Number(lines[lines.length - 1]?.split(",")[0] ?? "10000");
  let nextId = lastId + 1;
  const existing = new Set(
    lines.map((l) => {
      const parts = l.split(",");
      return parts[4]?.trim();
    }),
  );

  const additions: string[] = [];
  for (const row of rows) {
    if (existing.has(row.nlSlug)) continue;
    additions.push(
      `${nextId},${row.category},${row.nlQuestion},How-to,${row.nlSlug},How-to guide`,
    );
    nextId += 1;
  }
  if (additions.length) {
    const endsWithNewline = raw.endsWith("\n");
    fs.writeFileSync(
      CSV_FILE,
      (endsWithNewline ? raw.replace(/\s*$/, "\n") : raw + "\n") + additions.join("\n") + "\n",
    );
  }
  console.log(`csv +${additions.length} rows`);
}

async function main() {
  loadEnv();
  const model = process.env.OPENAI_WRITE_MODEL ?? "gpt-4o";
  const map = JSON.parse(fs.readFileSync(MAP_FILE, "utf8")) as MapRow[];
  appendCsv(map);

  for (const row of map) {
    const outPath = path.join(ANSWERS_DIR, `${row.nlSlug}.json`);
    if (fs.existsSync(outPath)) {
      console.log(`skip ${row.nlSlug}`);
      continue;
    }
    const enPath = path.join(ANSWERS_DIR, `${row.enSlug}.json`);
    if (!fs.existsSync(enPath)) throw new Error(`Missing EN answer: ${row.enSlug}`);
    const en = JSON.parse(fs.readFileSync(enPath, "utf8")) as AnswerContent;
    console.log(`nl   ${row.nlSlug} (${model})`);
    const nl = await translateAnswer(en, row, model);
    fs.writeFileSync(outPath, JSON.stringify(nl, null, 2) + "\n");
    console.log(`ok   ${row.nlSlug}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
