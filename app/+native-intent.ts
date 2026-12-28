// Android hands a share to the app as a special link (host "expo-sharing"). Send it to the import screen.
export async function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): Promise<string> {
  try {
    if (new URL(path).hostname === "expo-sharing") return "/handle-share";
    return path;
  } catch {
    return "/";
  }
}
