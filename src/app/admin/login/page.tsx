"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { toast } from "sonner";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const expired = params.get("expired") === "1";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

    if (setupRequired) {
      if (password.length < 10) {
        setError("Password must be at least 10 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);

    try {
      const endpoint = setupRequired
        ? "/api/admin/setup"
        : "/api/admin/auth/login";
      const payload = setupRequired
        ? { identifier, password, confirmPassword }
        : { identifier, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        setupRequired?: boolean;
      };
      if (!res.ok) {
        if (data.setupRequired) setSetupRequired(true);
        setError(data.error || "Sign in failed.");
        return;
      }
      toast.success(
        setupRequired
          ? `Admin account created. Welcome to ${storeName} Admin.`
          : `Welcome back to ${storeName} Admin`
      );
      router.replace("/admin");
      router.refresh();
    } catch {
      setError(
        setupRequired
          ? "Network error while creating admin account."
          : "Network error while signing in."
      );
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
              {setupRequired ? "First-Run Admin Setup" : "Admin Sign In"}
            </h1>
          </div>

          {setupRequired && (
            <div className="mt-4 rounded-lg border border-brand-bg/15 bg-white px-3.5 py-2.5 text-xs text-brand-bg/80">
              No admin account exists yet. Create your administrator credentials
              to unlock the console.
            </div>
          )}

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
                autoComplete={setupRequired ? "new-password" : "current-password"}
                required
                minLength={setupRequired ? 10 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  setupRequired
                    ? "At least 10 characters"
                    : "Enter password"
                }
                className="mt-1.5 h-11 w-full rounded-lg border border-brand-bg/20 bg-white px-3.5 text-sm text-brand-bg focus:border-brand-bg focus:outline-none"
              />
            </div>

            {setupRequired && (
              <div>
                <label
                  htmlFor="admin-pw-confirm"
                  className="block text-xs font-semibold text-brand-bg"
                >
                  Confirm Password
                </label>
                <input
                  id="admin-pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="mt-1.5 h-11 w-full rounded-lg border border-brand-bg/20 bg-white px-3.5 text-sm text-brand-bg focus:border-brand-bg focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || setupRequired === null}
              className="h-11 w-full rounded-lg bg-brand-bg text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-brand-bg disabled:opacity-60"
            >
              {setupRequired === null
                ? "Checking setup..."
                : submitting
                  ? setupRequired
                    ? "Creating Admin..."
                    : "Signing In..."
                  : setupRequired
                    ? "CREATE ADMIN ACCOUNT"
                    : "SIGN IN TO CONSOLE"}
            </button>
          </form>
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
