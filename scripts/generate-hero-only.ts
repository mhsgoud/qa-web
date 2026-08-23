/**
 * Generate a single hero image for each slug.
 * Usage: npx tsx scripts/generate-hero-only.ts --slugs=a,b,c
 */
import fs from "node:fs";
import path from "node:path";
import type { AnswerContent } from "../src/lib/types";
import { generateImageFile, type ImagePlan } from "./lib/answer-images";

const ROOT = process.cwd();
const ANSWERS_DIR = path.join(ROOT, "data", "answers");
const QUESTIONS_CSV = path.join(ROOT, "data", "tech_questions_10000.csv");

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

function questionForSlug(slug: string): string {
  const csv = fs.readFileSync(QUESTIONS_CSV, "utf8");
  const line = csv.split(/\r?\n/).find((row) => row.includes(`,${slug},`) || row.endsWith(`,${slug}`));
  if (!line) return slug.replace(/-/g, " ");
  const parts = line.split(",");
  return (parts[2] ?? slug).replace(/^"|"$/g, "");
}

function heroPlan(slug: string, question: string, directAnswer: string): ImagePlan {
  return {
    id: "hero-illustration",
    attachTo: "hero",
    prompt: `Single clean editorial illustration for the help article "${question}". Show the core problem or fix conceptually from this answer: ${directAnswer}. Soft blue and white palette, minimal detail, no readable text or logos.`,
    alt: `Illustration for: ${question}`,
    caption: question.replace(/\?$/, ""),
  };
}

async function main() {
  loadEnv();
  const slugsArg = process.argv.find((a) => a.startsWith("--slugs="))?.split("=")[1] ?? "";
  const slugs = slugsArg.split(",").map((s) => s.trim()).filter(Boolean);
  if (!slugs.length) throw new Error("Pass --slugs=a,b,c");

  for (const slug of slugs) {
    const answerPath = path.join(ANSWERS_DIR, `${slug}.json`);
    if (!fs.existsSync(answerPath)) throw new Error(`Missing ${answerPath}`);
    const answer = JSON.parse(fs.readFileSync(answerPath, "utf8")) as AnswerContent;
    const question = questionForSlug(slug);
    const plan = heroPlan(slug, question, answer.directAnswer);
    console.log(`hero ${slug}...`);
    const image = await generateImageFile(slug, plan);
    answer.images = [image];
    answer.updatedAt = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(answerPath, JSON.stringify(answer, null, 2) + "\n");
    console.log(`  ok ${image.src}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
