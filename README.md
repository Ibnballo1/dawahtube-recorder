# Da'wahTube Recorder: Phase 0 lab (Android only)

Throwaway-quality lab, production-quality measurements. Not the final app.

## Setup (from the monorepo root)
mkdir -p apps/recorder   # then copy this folder's contents in
cd apps/recorder
pnpm add expo@~57.0.9
pnpm exec expo install expo-router react react-native react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar expo-dev-client expo-audio expo-file-system expo-sharing expo-device expo-battery expo-sqlite expo-secure-store @react-native-community/netinfo
pnpm add -D typescript @types/react
pnpm exec expo install --check     # read the output; do not auto-accept blindly
pnpm -r why react                  # must show ONE react version for the whole workspace
pnpm typecheck
eas build --profile development --platform android
pnpm start                         # then open the dev client on the phone
