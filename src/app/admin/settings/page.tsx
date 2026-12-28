"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import {
  applyBrandThemeToDocument,
  DEFAULT_BRAND_ACCENT,
  DEFAULT_BRAND_BG,
  DEFAULT_BRAND_TEXT,
  deriveDarkAccent,
} from "@/lib/theme";
import type { BestSellerMode } from "@/types/store";

export default function AdminSettingsPage() {
  const router = useRouter();
  const { state, refresh } = useAdmin();
  const s = state!.settings;

  const [storeName, setStoreName] = useState(s.storeName);
  const [bkashNumber, setBkashNumber] = useState(s.bkashNumber);
  const [deliveryInsideDhaka, setDeliveryInsideDhaka] = useState(
    String(s.deliveryInsideDhaka)
  );
  const [deliveryOutsideDhaka, setDeliveryOutsideDhaka] = useState(
    String(s.deliveryOutsideDhaka)
  );
  const [bestSellerMode, setBestSellerMode] = useState<BestSellerMode>(
    s.bestSellerMode
  );
  const [contactPhone, setContactPhone] = useState(s.contactPhone);
  const [contactEmail, setContactEmail] = useState(s.contactEmail);
  const [address, setAddress] = useState(s.address);
  const [businessHours, setBusinessHours] = useState(s.businessHours);
  const [facebookUrl, setFacebookUrl] = useState(s.facebookUrl);
  const [instagramUrl, setInstagramUrl] = useState(s.instagramUrl);
  const [whatsappNumber, setWhatsappNumber] = useState(s.whatsappNumber);
  const [brandBackground, setBrandBackground] = useState(
    s.brandBackground || DEFAULT_BRAND_BG
  );
  const [brandTextColor, setBrandTextColor] = useState(
    s.brandTextColor || DEFAULT_BRAND_TEXT
  );
  const [brandAccentColor, setBrandAccentColor] = useState(
    s.brandAccentColor || DEFAULT_BRAND_ACCENT
  );
  const [logoSrc, setLogoSrc] = useState(
    state!.homepage.logoSrc || "/images/atelier-logo.png"
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  // Password Change state (PRD §4.9)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPw, setUpdatingPw] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          bkashNumber,
          deliveryInsideDhaka: Number(deliveryInsideDhaka),
          deliveryOutsideDhaka: Number(deliveryOutsideDhaka),
          bestSellerMode,
          contactPhone,
          contactEmail,
          address,
          businessHours,
          facebookUrl,
          instagramUrl,
          whatsappNumber,
          brandBackground,
          brandTextColor,
          brandAccentColor,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save settings.");
        return;
      }
      applyBrandThemeToDocument({
        brandBackground,
        brandTextColor,
        brandAccentColor,
      });
      await refresh();
      router.refresh();
      toast.success("Store settings saved");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowed = new Set([
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/avif",
      "image/svg+xml",
    ]);
    if (!allowed.has(file.type)) {
      toast.error("Please select a PNG, JPG, WebP, AVIF, or SVG image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be 5 MB or smaller.");
      return;
    }

    setUploadingLogo(true);
    try {
      const presignRes = await fetch("/api/admin/logo/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      const presignData = (await presignRes.json()) as {
        key?: string;
        uploadUrl?: string;
        error?: string;
      };
      if (!presignRes.ok || !presignData.key || !presignData.uploadUrl) {
        toast.error(presignData.error || "Could not start logo upload.");
        return;
      }

      const uploadRes = await fetch(presignData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!uploadRes.ok) {
        toast.error("Direct upload to storage failed.");
        return;
      }

      const completeRes = await fetch("/api/admin/logo/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: presignData.key }),
      });
      const completeData = (await completeRes.json()) as {
        url?: string;
        deleteUrl?: string;
        error?: string;
      };
      if (!completeRes.ok || !completeData.url) {
        toast.error(completeData.error || "Failed to finalize logo upload.");
        return;
      }

      if (completeData.deleteUrl) {
        fetch(completeData.deleteUrl, { method: "DELETE" }).catch(() => {});
      }

      setLogoSrc(completeData.url);
      await refresh();
      toast.success("Brand logo updated across header, footer, and admin.");
    } catch {
      toast.error("Network error while uploading logo.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setUpdatingPw(true);
    try {
      const res = await fetch("/api/admin/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error || "Password update failed.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Admin password updated securely");
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-brand-bg/[0.12] pb-5">
        <h1 className="font-serif text-3xl font-normal text-brand-bg sm:text-4xl">
          Store Settings
        </h1>
        <p className="mt-1 text-xs text-brand-bg/65">
          Configure owner bKash number, delivery charges, best-seller mode,
          storefront contact details, social links, and admin security (PRD §4.9).
        </p>
      </div>

      {/* Brand Logo */}
      <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl text-brand-bg">Brand Logo</h2>
            <p className="mt-0.5 text-xs text-brand-bg/65">
              Displayed in the header, footer, admin sidebar, and login screen • Transparent PNG Logo
            </p>
            <p className="mt-1 font-mono text-[11px] text-brand-bg/50">
              {logoSrc.startsWith("/api/images/")
                ? logoSrc.slice("/api/images/".length)
                : logoSrc}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
              onChange={handleLogoFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-brand-bg/20 bg-white px-4 text-xs font-semibold text-brand-bg transition hover:bg-brand-bg/5 disabled:opacity-50"
            >
              {uploadingLogo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
            </button>
          </div>
        </div>
        <div className="flex items-center justify-center rounded-lg bg-brand-bg p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoSrc}
            alt="Current brand logo"
            className="h-16 w-auto object-contain"
          />
        </div>
      </div>

      {/* Store Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-brand-bg">
            Payments, Delivery &amp; Store Identity
          </h2>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-bg px-5 text-xs font-semibold text-brand-text transition hover:bg-brand-bg disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save Settings"}</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold">Store Name</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">
              Owner bKash Number
            </label>
            <input
              type="text"
              value={bkashNumber}
              onChange={(e) => setBkashNumber(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">
              Inside Dhaka Delivery (৳)
            </label>
            <input
              type="number"
              min={0}
              value={deliveryInsideDhaka}
              onChange={(e) => setDeliveryInsideDhaka(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">
              Outside Dhaka Delivery (৳)
            </label>
            <input
              type="number"
              min={0}
              value={deliveryOutsideDhaka}
              onChange={(e) => setDeliveryOutsideDhaka(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        {/* Best-Seller Mode (PRD §3.2 & §4.9) */}
        <div className="rounded-lg border border-brand-bg/[0.12] bg-[#F7F3EB]/60 p-4">
          <p className="text-xs font-semibold text-brand-bg">
            Homepage Best-Seller Selection Mode
          </p>
          <div className="mt-2.5 flex flex-wrap gap-4 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="bestSellerMode"
                checked={bestSellerMode === "auto"}
                onChange={() => setBestSellerMode("auto")}
                className="h-4 w-4 accent-brand-bg"
              />
              <span>
                <strong>Automatic</strong> — Calculated from Delivered order
                counts
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="bestSellerMode"
                checked={bestSellerMode === "manual"}
                onChange={() => setBestSellerMode("manual")}
                className="h-4 w-4 accent-brand-bg"
              />
              <span>
                <strong>Manual</strong> — Hand-picked in Homepage Control
              </span>
            </label>
          </div>
        </div>

        {/* Contact & Social Links */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Contact Phone</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Store Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Business Hours</label>
            <input
              type="text"
              value={businessHours}
              onChange={(e) => setBusinessHours(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Facebook URL</label>
            <input
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Instagram URL</label>
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">WhatsApp Number</label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
        </div>

        {/* Brand Theme Colors */}
        <div className="border-t border-brand-bg/10 pt-5 space-y-3">
          <div>
            <h3 className="font-serif text-xl text-brand-bg">
              Brand Theme Colors
            </h3>
            <p className="mt-0.5 text-xs text-brand-bg/65">
              Controls the signature color (headers, buttons, cards, headings,
              borders), text on signature surfaces, and accent highlights
              (badges, discount bubbles, active states, icons).
            </p>
          </div>
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-5 py-3 text-xs font-semibold"
            style={{ backgroundColor: brandBackground, color: brandTextColor }}
          >
            <span className="flex items-center gap-2.5">
              <span>{storeName || "Brand"} — Signature Preview</span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: brandAccentColor,
                  color: brandBackground,
                }}
              >
                20% OFF
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span
                className="rounded px-2 py-0.5 text-[10px] font-semibold bg-white"
                style={{ color: deriveDarkAccent(brandAccentColor).hex }}
              >
                Accent on Light
              </span>
              <span className="font-mono text-[11px] opacity-80">
                {brandBackground} / {brandTextColor} / {brandAccentColor}
              </span>
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex items-center justify-between rounded-lg border border-brand-bg/15 px-4 py-2.5 text-xs">
              <span className="font-semibold">Signature Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={brandBackground}
                  onChange={(e) => setBrandBackground(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border-0"
                />
                <span className="font-mono text-[11px]">{brandBackground}</span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-brand-bg/15 px-4 py-2.5 text-xs">
              <span className="font-semibold">Signature Text Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={brandTextColor}
                  onChange={(e) => setBrandTextColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border-0"
                />
                <span className="font-mono text-[11px]">{brandTextColor}</span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-brand-bg/15 px-4 py-2.5 text-xs">
              <span className="font-semibold">Accent Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={brandAccentColor}
                  onChange={(e) => setBrandAccentColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border-0"
                />
                <span className="font-mono text-[11px]">{brandAccentColor}</span>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Admin Password Change (PRD §4.9) */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-brand-accent-dark" />
          <h2 className="font-serif text-2xl text-brand-bg">
            Change Admin Password
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold">
              Current Password *
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">
              New Password (min 8 chars) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">
              Confirm New Password *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={updatingPw}
          className="h-10 rounded-lg border border-brand-bg px-5 text-xs font-semibold text-brand-bg transition hover:bg-brand-bg hover:text-brand-text disabled:opacity-50"
        >
          {updatingPw ? "Updating Password..." : "Update Password"}
        </button>
      </form>
    </div>
  );
}
