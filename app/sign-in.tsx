import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Btn, Muted, Notice, Screen, TextField, Title } from "@/core/ui";
import { authClient } from "@/features/auth/authClient";
import { ME_KEY } from "@/features/auth/useAccount";

function friendly(message: string | undefined, status: number | undefined): string {
  if (status === 403 || /verif/i.test(message ?? "")) return "Please verify your email first. Open the link we sent you, then sign in.";
  if (status === 401 || /invalid/i.test(message ?? "")) return "Wrong email or password.";
  if (status === 429) return "Too many attempts. Wait a minute and try again.";
  return message ?? "Could not sign in. Try again.";
}

export default function SignIn() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await authClient.signIn.email({ email: email.trim(), password });
      if (err) setError(friendly(err.message, err.status));
      else await queryClient.invalidateQueries({ queryKey: ME_KEY });
    } catch (e) {
      console.error("[sign-in] failed", e);
      setError("No connection to the server. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={["top", "bottom", "left", "right"]}>
      <Title>Da'wahTube Recorder</Title>
      <Muted>Sign in with the account an admin approved for recording.</Muted>
      <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="password" textContentType="password" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Btn label={busy ? "Signing in..." : "Sign in"} disabled={busy || !email.trim() || !password} onPress={submit} />
    </Screen>
  );
}
