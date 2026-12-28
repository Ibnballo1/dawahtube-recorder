import { logEvent } from "./diagLog";

type Handler = (error: Error, isFatal?: boolean) => void;
interface ErrorUtilsLike {
  getGlobalHandler: () => Handler;
  setGlobalHandler: (h: Handler) => void;
}

let installed = false;

/**
 * Local crash reporting: uncaught JavaScript errors are written to the diagnostics log before the app's
 * normal handler runs. (A crash of the phone's own native layer cannot be seen from JavaScript; those show up
 * as a recording that needed recovery on the next launch, which is also logged.)
 */
export function installCrashLogger(): void {
  if (installed) return;
  installed = true;
  const eu = (globalThis as unknown as { ErrorUtils?: ErrorUtilsLike })
    .ErrorUtils;
  if (!eu) return;
  const previous = eu.getGlobalHandler();
  eu.setGlobalHandler((error, isFatal) => {
    logEvent(isFatal ? "js_fatal" : "js_error", {
      name: error?.name,
      message: error?.message,
      stack: (error?.stack ?? "").split("\n").slice(0, 8).join("\n"),
    });
    previous(error, isFatal);
  });
}
