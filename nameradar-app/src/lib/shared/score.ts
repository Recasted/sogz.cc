// Heuristic rarity score (0–100). This is an estimate of how sought-after a
// name *looks*; it is NOT a verified valuation and must never be shown as one.
import { COMMON_SET, COMMON_WORDS, MINECRAFT_SET, RECOGNIZABLE_SET } from "./words";

export type Category =
  | "dictionary"
  | "short"
  | "three-char"
  | "semi-og"
  | "minecraft"
  | "recognizable"
  | "popular";

export const CATEGORY_LABEL: Record<Category, string> = {
  dictionary: "Dictionary word",
  short: "Rare short",
  "three-char": "Clean 3-char",
  "semi-og": "Semi-OG",
  minecraft: "Minecraft term",
  recognizable: "Recognizable",
  popular: "Highly searched",
};

export interface ScoreBreakdown {
  length: number;
  dictionary: number;
  frequency: number;
  composition: number;
  recognizability: number;
  popularity: number;
}

export interface ScoredName {
  name: string;
  score: number;
  breakdown: ScoreBreakdown;
  categories: Category[];
}

// Minecraft usernames: 3–16 chars, letters, digits, underscore.
export const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const isValidName = (n: string) => NAME_RE.test(n);

const rank = new Map(COMMON_WORDS.map((w, i) => [w, i] as const));

/** searches: NameMC-style monthly search count when a permitted source provides it, else null. */
export function scoreName(raw: string, searches: number | null = null): ScoredName {
  const name = raw.trim();
  const lower = name.toLowerCase();
  const len = name.length;

  const length = len <= 3 ? 30 : len === 4 ? 24 : len === 5 ? 18 : len === 6 ? 12 : len === 7 ? 7 : len === 8 ? 4 : 1;

  const isWord = COMMON_SET.has(lower) || MINECRAFT_SET.has(lower);
  const dictionary = isWord ? 22 : 0;
  const r = rank.get(lower);
  const frequency = r === undefined ? 0 : Math.round(12 * (1 - Math.log10(r + 1) / Math.log10(COMMON_WORDS.length + 1)));

  let composition = 0;
  if (/^[a-z]+$/i.test(name)) composition += 12;
  else if (/^[0-9]+$/.test(name)) composition += len <= 3 ? 8 : 2;
  else if (/^[a-z0-9]+$/i.test(name)) composition -= 4;
  if (name.includes("_")) composition -= 8;
  if (/^(.)\1+$/.test(lower)) composition += 6;
  if (/[aeiou]/i.test(name) && /[^aeiou0-9_]/i.test(name) && len <= 5) composition += 3; // pronounceable short

  const recognizability = RECOGNIZABLE_SET.has(lower) ? 12 : MINECRAFT_SET.has(lower) ? 10 : 0;
  const popularity = searches == null ? 0 : Math.min(10, Math.round(Math.log10(searches + 1) * 3));

  const breakdown = { length, dictionary, frequency, composition, recognizability, popularity };
  const score = Math.max(0, Math.min(100, Object.values(breakdown).reduce((a, b) => a + b, 0)));

  const categories: Category[] = [];
  if (isWord && COMMON_SET.has(lower)) categories.push("dictionary");
  if (len <= 4) categories.push("short");
  if (len === 3 && /^[a-z0-9]{3}$/i.test(name)) categories.push("three-char");
  if ((len === 4 && /^[a-z]+$/i.test(name)) || (isWord && len <= 5 && len > 3)) categories.push("semi-og");
  if (MINECRAFT_SET.has(lower)) categories.push("minecraft");
  if (RECOGNIZABLE_SET.has(lower)) categories.push("recognizable");
  if (searches != null && searches >= 50) categories.push("popular");

  return { name, score, breakdown, categories };
}

export const rarityTier = (s: number) => (s >= 75 ? "S" : s >= 60 ? "A" : s >= 45 ? "B" : s >= 30 ? "C" : "D");
