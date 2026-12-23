import { useEffect, useState, type FormEvent } from "react";
import { PasswordInput } from '../components/PasswordInput'
import { ArrowRight } from "lucide-react";
import { useAuth } from "../lib/auth";
import { InstallButton } from "../components/InstallButton";
import { ForgotPasswordPage } from "./ForgotPasswordPage";
import { Req } from '../components/ui'

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const { login, error, status } = useAuth();
  // Too many wrong passwords: the time it may try again, counted down on the page
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= lockedUntil) { setLockedUntil(0); window.clearInterval(timer); }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (left) return;
    try {
      await login(email, password);
    } catch (e) {
      const wait = Number((e as { data?: { wait_seconds?: number } }).data?.wait_seconds);
      if (wait > 0) { setNow(Date.now()); setLockedUntil(Date.now() + wait * 1000); }
    }
  };

  if (showForgot) {
    return <ForgotPasswordPage onBack={() => setShowForgot(false)} />;
  }

  return (
    <main className="login-screen">
      <section className="login-art">
        <img className="login-logo" src={`${import.meta.env.BASE_URL}namotech-logo.png`} alt="Namotech Consultancy" />
        <div className="login-art__body">
          <h1>NCRC <em>Lab</em> Management</h1>
          <p>
            From intake to certified report — registrations, lab observations,
            approvals, and billing, all in one record per job.
          </p>
        </div>
        <span className="login-art__foot">Internal software · Authorized personnel only</span>
      </section>

      <form className="auth-panel" onSubmit={handleSubmit}>
        <div>
          <h2>Sign in</h2>
          <p className="auth-panel__sub">Use your work account to continue.</p>
        </div>
        <label>
          <span>Username, email or mobile number<Req /></span>
          <input type="text" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Password<Req /></span>
            <button type="button" className="link" style={{ fontSize: "0.8rem" }} onClick={() => setShowForgot(true)}>
              Forgot password?
            </button>
          </span>
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {left ? (
          <div className="error-banner" role="status">Too many wrong passwords. Try again in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}.</div>
        ) : error && !/^Too many wrong passwords/.test(error) ? <div className="error-banner">{error}</div> : null}
        <button type="submit" disabled={status === "Signing in" || left > 0}>
          {status === "Signing in" ? "Signing in…" : left ? "Please wait" : "Sign in"}
          <ArrowRight size={17} />
        </button>
        <InstallButton className="auth-install" label="Install the app on this device" />
      </form>
    </main>
  );
}
