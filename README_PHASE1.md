Apply (PowerShell, repo root):
  mkdir app\lab
  git mv app\index.tsx   app\lab\index.tsx
  git mv app\capture.tsx app\lab\capture.tsx
  git mv app\takes.tsx   app\lab\takes.tsx
  git mv app\blind.tsx   app\lab\blind.tsx
  Expand-Archive recorder-phase1.zip -DestinationPath . -Force
Then: .gitignore must contain  !.env.example  below  .env*
Copy .env.example to .env and set EXPO_PUBLIC_API_URL.
Add to package.json scripts:  "test": "vitest run"
