import { createContext, useContext } from "react";
import type { AccountValue } from "./useAccount";

export const AccountContext = createContext<AccountValue | null>(null);

export function useAccountContext(): AccountValue {
  const v = useContext(AccountContext);
  if (!v) throw new Error("useAccountContext must be used inside the root layout's AccountContext.Provider");
  return v;
}
