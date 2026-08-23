import fs from "node:fs";
import path from "node:path";

export type Locale = "en" | "nl";

export type TranslationPair = {
  enSlug: string;
  nlSlug: string;
  nlQuestion: string;
  category: string;
};

let pairs: TranslationPair[] | null = null;
let byEn: Map<string, TranslationPair> | null = null;
let byNl: Map<string, TranslationPair> | null = null;

function load() {
  if (pairs) return;
  const file = path.join(process.cwd(), "data", "nl-translations.json");
  if (!fs.existsSync(file)) {
    pairs = [];
    byEn = new Map();
    byNl = new Map();
    return;
  }
  pairs = JSON.parse(fs.readFileSync(file, "utf8")) as TranslationPair[];
  byEn = new Map(pairs.map((p) => [p.enSlug, p]));
  byNl = new Map(pairs.map((p) => [p.nlSlug, p]));
}

export function getTranslationPair(slug: string): TranslationPair | undefined {
  load();
  return byEn?.get(slug) ?? byNl?.get(slug);
}

export function getAlternateSlug(slug: string): { locale: Locale; slug: string } | undefined {
  load();
  const fromEn = byEn?.get(slug);
  if (fromEn) return { locale: "nl", slug: fromEn.nlSlug };
  const fromNl = byNl?.get(slug);
  if (fromNl) return { locale: "en", slug: fromNl.enSlug };
  return undefined;
}

export function isDutchSlug(slug: string): boolean {
  load();
  return byNl?.has(slug) ?? false;
}
