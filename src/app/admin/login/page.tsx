"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Lock, Terminal } from "lucide-react";
import { toast } from "sonner";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const expired = params.get("expired") === "1";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoSrc, setLogoSrc] = useState("/images/atelier-logo.png");
  const [storeName, setStoreName] = useState("Atelier");

  useEffect(() => {
    fetch("/api/admin/setup")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        setSetupRequired(data?.configured === false);
      })
      .catch(() => setSetupRequired(false));

    fetch("/api/storefront")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            homepage?: { logoSrc?: string };
            settings?: { storeName?: string };
          } | null
        ) => {
          if (data?.homepage?.logoSrc) {
            setLogoSrc(data.homepage.logoSrc);
          }
          if (data?.settings?.storeName?.trim()) {
            setStoreName(data.settings.storeName.trim());
          }
        }
      )
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        setupRequired?: boolean;
      };
      if (!res.ok) {
        if (data.setupRequired) {
          setSetupRequired(true);
        } else {
          setError(data.error || "Sign in failed.");
        }
        return;
      }
      toast.success(`Welcome back to ${storeName} Admin`);
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-bg px-4 py-12 text-brand-text">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link href="/" aria-label={`${storeName} storefront`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt={storeName}
              width={570}
              height={313}
              className="h-16 w-auto object-contain sm:h-[72px]"
            />
          </Link>
        </div>

        <div className="rounded-xl border border-brand-accent/25 bg-[#F7F3EB] p-7 text-brand-bg shadow-2xl sm:p-8">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-brand-accent-dark" />
            <h1 className="font-serif text-2xl font-medium text-brand-bg">
              {setupRequired ? "Administrator Setup" : "Admin Sign In"}
            </h1>
          </div>

          {setupRequired === null && (
            <p className="mt-4 text-xs text-brand-bg/65">
              Checking administrator configuration...
            </p>
          )}

          {setupRequired && (
            <div className="mt-5 space-y-4">
              <p className="text-sm leading-relaxed text-brand-bg/80">
                No administrator account is configured for this store.
              </p>

              <div className="rounded-lg border border-brand-bg/15 bg-white p-4">
                <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-brand-bg/65">
                  <Terminal className="h-3.5 w-3.5" />
                  CLI SETUP
                </p>
                <code className="mt-2.5 block rounded-md bg-brand-bg px-3 py-2.5 font-mono text-xs text-brand-text">
                  bun run admin:create
                </code>
              </div>

              <p className="text-xs leading-relaxed text-brand-bg/65">
                Run this command from the project directory with database
                access. If you do not have CLI access, contact the site
                administrator.
              </p>
            </div>
          )}

          {setupRequired === false && (
            <>
              {expired && (
                <div className="mt-4 rounded-lg border border-amber-800/20 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  Your admin session expired. Please sign in again.
                </div>
              )}

              {error && (
                <div className="mt-4 rounded-lg border border-red-800/20 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="admin-id"
                    className="block text-xs font-semibold text-brand-bg"
                  >
                    Email or Username
                  </label>
                  <input
                    id="admin-id"
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@atelier.example or admin"
                    className="mt-1.5 h-11 w-full rounded-lg border border-brand-bg/20 bg-white px-3.5 text-sm text-brand-bg focus:border-brand-bg focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-pw"
                    className="block text-xs font-semibold text-brand-bg"
                  >
                    Password
                  </label>
                  <input
                    id="admin-pw"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="mt-1.5 h-11 w-full rounded-lg border border-brand-bg/20 bg-white px-3.5 text-sm text-brand-bg focus:border-brand-bg focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 w-full rounded-lg bg-brand-bg text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-brand-bg disabled:opacity-60"
                >
                  {submitting ? "SIGNING IN..." : "SIGN IN TO CONSOLE"}
                </button>
              </form>
            </>
          )}
        </div>

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-brand-text/80 transition hover:text-brand-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to {storeName} Storefront</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-brand-bg" />}>
      <LoginForm />
    </Suspense>
  );
}
