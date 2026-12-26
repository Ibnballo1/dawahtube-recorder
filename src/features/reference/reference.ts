// Offline reference data (scholars, series, categories, languages) from GET /api/v1/recorder/reference. Pure.

export interface Scholar {
  id: string;
  slug: string;
  name: string;
  honorifics: string | null;
  arabicName: string | null;
  displayName: string;
}
export interface Series {
  id: string;
  slug: string;
  title: string;
  scholarId: string | null;
  itemCount: number;
}
export interface Category {
  id: string;
  slug: string;
  name: string;
}
export interface Language {
  code: string;
  name: string;
  native: string;
  rtl: boolean;
}

export interface ReferenceCache {
  version: string;
  serverTime: string;
  fetchedAt: number;
  scholars: Scholar[];
  series: Series[];
  categories: Category[];
  languages: Language[];
}

export type ReferenceResponse =
  | { changed: false; version: string; serverTime: string }
  | {
      changed: true;
      version: string;
      serverTime: string;
      scholars: Scholar[];
      series: Series[];
      categories: Category[];
      languages: Language[];
    };

// Used when nothing has ever been downloaded: the form still works with free-text speakers.
export const FALLBACK_LANGUAGES: Language[] = [
  { code: "en", name: "English", native: "English", rtl: false },
  { code: "ar", name: "Arabic", native: "العربية", rtl: true },
  { code: "ha", name: "Hausa", native: "Hausa", rtl: false },
  { code: "yo", name: "Yoruba", native: "Yorùbá", rtl: false },
  { code: "fr", name: "French", native: "Français", rtl: false },
];

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string";
const sOrNull = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;

/** Keeps the valid rows and drops the broken ones, so one bad row never hides the whole list. */
function rows<T>(
  v: unknown,
  f: (r: Record<string, unknown>) => T | null,
): T[] | null {
  if (!Array.isArray(v)) return null;
  const out: T[] = [];
  for (const x of v) {
    const r = isRec(x) ? f(x) : null;
    if (r) out.push(r);
  }
  return out;
}

export function parseReferenceResponse(raw: unknown): ReferenceResponse | null {
  if (!isRec(raw) || !str(raw.version) || !str(raw.serverTime)) return null;
  if (raw.changed === false)
    return { changed: false, version: raw.version, serverTime: raw.serverTime };
  if (raw.changed !== true) return null;
  const scholars = rows<Scholar>(raw.scholars, (r) =>
    str(r.id) && str(r.name) && str(r.slug)
      ? {
          id: r.id,
          slug: r.slug,
          name: r.name,
          honorifics: sOrNull(r.honorifics),
          arabicName: sOrNull(r.arabicName),
          displayName:
            str(r.displayName) && r.displayName ? r.displayName : r.name,
        }
      : null,
  );
  const series = rows<Series>(raw.series, (r) =>
    str(r.id) && str(r.title) && str(r.slug)
      ? {
          id: r.id,
          slug: r.slug,
          title: r.title,
          scholarId: sOrNull(r.scholarId),
          itemCount: typeof r.itemCount === "number" ? r.itemCount : 0,
        }
      : null,
  );
  const categories = rows<Category>(raw.categories, (r) =>
    str(r.id) && str(r.name) && str(r.slug)
      ? { id: r.id, slug: r.slug, name: r.name }
      : null,
  );
  const languages = rows<Language>(raw.languages, (r) =>
    str(r.code) && str(r.name)
      ? {
          code: r.code,
          name: r.name,
          native: str(r.native) ? r.native : r.name,
          rtl: r.rtl === true,
        }
      : null,
  );
  if (!scholars || !series || !categories || !languages) return null;
  return {
    changed: true,
    version: raw.version,
    serverTime: raw.serverTime,
    scholars,
    series,
    categories,
    languages,
  };
}

/** Returns the cache to store, or null when there is nothing to store. */
export function applyResponse(
  prev: ReferenceCache | null,
  resp: ReferenceResponse,
  now: number,
): ReferenceCache | null {
  if (resp.changed)
    return {
      version: resp.version,
      serverTime: resp.serverTime,
      fetchedAt: now,
      scholars: resp.scholars,
      series: resp.series,
      categories: resp.categories,
      languages: resp.languages,
    };
  return prev
    ? {
        ...prev,
        version: resp.version,
        serverTime: resp.serverTime,
        fetchedAt: now,
      }
    : null;
}

/** Lower-case, strip Latin diacritics (Yoruba, Hausa, French) and Arabic marks, unify Arabic letter variants. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase()
    .replace(/[!-/:-@[-`{-~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function score(hay: string[], q: string): number {
  let best = 0;
  for (const h of hay) {
    if (h === q) best = Math.max(best, 4);
    else if (h.startsWith(q)) best = Math.max(best, 3);
    else if (h.split(" ").some((w) => w.startsWith(q)))
      best = Math.max(best, 2);
    else if (h.includes(q)) best = Math.max(best, 1);
  }
  return best;
}

export function searchScholars(
  list: Scholar[],
  query: string,
  limit = 8,
): Scholar[] {
  const q = normalize(query);
  if (!q) return list.slice(0, limit);
  return list
    .map((s) => ({
      s,
      sc: score(
        [
          normalize(s.displayName),
          normalize(s.name),
          s.arabicName ? normalize(s.arabicName) : "",
        ],
        q,
      ),
    }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc || a.s.name.localeCompare(b.s.name))
    .slice(0, limit)
    .map((x) => x.s);
}

export function searchByName<T>(
  list: T[],
  label: (t: T) => string,
  query: string,
  limit = 8,
): T[] {
  const q = normalize(query);
  if (!q) return list.slice(0, limit);
  return list
    .map((t) => ({ t, sc: score([normalize(label(t))], q) }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, limit)
    .map((x) => x.t);
}

/** Series by the chosen scholar first, then series with no scholar. No scholar chosen: everything. */
export function seriesFor(
  series: Series[],
  scholarId: string | null,
): Series[] {
  if (!scholarId) return series;
  return [
    ...series.filter((s) => s.scholarId === scholarId),
    ...series.filter((s) => s.scholarId === null),
  ];
}

export function parseCache(text: string): ReferenceCache | null {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRec(j) || typeof j.fetchedAt !== "number") return null;
  const r = parseReferenceResponse({ ...j, changed: true });
  return r && r.changed
    ? {
        version: r.version,
        serverTime: r.serverTime,
        fetchedAt: j.fetchedAt,
        scholars: r.scholars,
        series: r.series,
        categories: r.categories,
        languages: r.languages,
      }
    : null;
}
