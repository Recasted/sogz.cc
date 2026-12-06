// NameMC discovery source — DISABLED.
// NameMC does not offer a public API and its terms do not permit automated
// scraping, so NameRadar does not fetch from it. This adapter documents the
// integration point: if NameMC grants you API access, implement fetchDrops()
// with that API and set ENABLED = true. Until then users can import drop lists
// they collected themselves (Discovery → Import list).
export interface DropInfo { name: string; releaseAt: string | null; searches: number | null }

export const ENABLED = false;
export const REASON = "NameMC has no public API and does not permit scraping. Import lists manually instead.";

export async function fetchDrops(): Promise<DropInfo[]> {
  throw new Error(`NameMC source disabled: ${REASON}`);
}
