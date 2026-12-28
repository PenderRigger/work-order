import { LoginForm } from "@/components/LoginForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isAuthConfigured, isProduction, safeNextPath } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const configured = isAuthConfigured();
  const production = isProduction();

  return (
    <div className="login-screen">
      <div className="login-theme">
        <ThemeToggle />
      </div>
      <div className="login-card">
        <div className="brand login-brand">
          <div className="brand-mark">PS</div>
          <div>
            <h1>Penders Sailing Solutions</h1>
            <p>Work orders & rigging jobs</p>
          </div>
        </div>
        <h2>Sign in</h2>
        <p className="muted">Enter the shop password to open jobs, customers, and files.</p>
        {!configured ? (
          <div className="login-setup">
            <strong>{production ? "This server is locked until login is configured." : "Login is not configured yet."}</strong>
            <p>
              Set <code>APP_PASSWORD</code> and <code>SESSION_SECRET</code> in the host environment, then restart the app.
            </p>
          </div>
        ) : (
          <LoginForm nextPath={nextPath} />
        )}
      </div>
    </div>
  );
}
