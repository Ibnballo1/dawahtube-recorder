// Pure. English is the source language; other languages may be partial and fall back to English key by key.

export type Locale = "en" | "ar" | "ha" | "yo";
export type Dict = Record<string, string>;
export type Dicts = { en: Dict } & Partial<Record<Exclude<Locale, "en">, Dict>>;

export function pluralCategory(
  locale: Locale,
  n: number,
): "zero" | "one" | "two" | "few" | "many" | "other" {
  if (locale === "ar") {
    const m = n % 100;
    return n === 0
      ? "zero"
      : n === 1
        ? "one"
        : n === 2
          ? "two"
          : m >= 3 && m <= 10
            ? "few"
            : m >= 11
              ? "many"
              : "other";
  }
  return n === 1 ? "one" : "other"; // English, Hausa; Yoruba has no plural forms and always uses "other"-style text
}

/**
 * t("recordings", { count: 3 }) looks up recordings_few / recordings_other ... then recordings.
 * {name} placeholders are filled from params. A key found nowhere is returned as is (visible in testing).
 */
export function translate(
  dicts: Dicts,
  locale: Locale,
  key: string,
  params: Record<string, string | number> = {},
): string {
  const order: Dict[] = [
    dicts[locale as Exclude<Locale, "en">] ?? {},
    dicts.en,
  ];
  const candidates =
    typeof params.count === "number"
      ? [`${key}_${pluralCategory(locale, params.count)}`, `${key}_other`, key]
      : [key];
  let text: string | undefined;
  for (const d of order) {
    for (const c of candidates) {
      const v = d[c];
      if (v !== undefined) {
        text = v;
        break;
      }
    }
    if (text !== undefined) break;
  }
  return (text ?? key).replace(/\{(\w+)\}/g, (_, name: string) =>
    name in params ? String(params[name]) : `{${name}}`,
  );
}

export function detectLocale(identifier: string | null | undefined): Locale {
  const l = (identifier ?? "").toLowerCase();
  return l.startsWith("ar")
    ? "ar"
    : l.startsWith("ha")
      ? "ha"
      : l.startsWith("yo")
        ? "yo"
        : "en";
}

export const isRtl = (l: Locale): boolean => l === "ar";
