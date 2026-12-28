import { I18nManager } from "react-native";
import { detectLocale, translate, type Dicts } from "./i18n";
import { en } from "./locales/en";

// Register ar / ha / yo here when their translation files exist: { en, ar },
const dicts: Dicts = { en };
const locale = detectLocale(I18nManager.getConstants().localeIdentifier);

export type Key = keyof typeof en;
type PluralBase<K extends string> =
  K extends `${infer B}_${"zero" | "one" | "two" | "few" | "many" | "other"}`
    ? B
    : never;
export type TKey = Key | PluralBase<Key>;

export function t(key: TKey, params?: Record<string, string | number>): string {
  return translate(dicts, locale, key, params);
}

export const useT = (): typeof t => t;
