import { useQuery } from "@tanstack/react-query";
import { api } from "@/core/api/client";
import { authClient } from "@/features/auth/authClient";
import { parseMineList, type MineItem } from "./mine";

export function useMine() {
  const hasCookie = Boolean(authClient.getCookie());
  return useQuery<MineItem[]>({
    queryKey: ["recorder", "mine"],
    queryFn: async () =>
      parseMineList(
        await api<unknown>("/api/v1/recorder/recordings/mine?limit=50"),
      ),
    enabled: hasCookie,
    retry: false,
    networkMode: "always",
    staleTime: 30_000,
  });
}
