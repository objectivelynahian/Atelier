"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ImagePlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { slugify } from "@/lib/utils";

interface CsvImportModalProps {
  onClose: () => void;
  onImported: () => Promise<void>;
}

interface ParsedRow {
  rowNumber: number;
  brand: string;
  name: string;
  price5: number;
  price10: number;
  price15: number;
  price30: number;
  errors: string[];
  matchedImageUrl: string | null;
}

const TEMPLATE_CSV = [
  "brand,perfume_name,5ml,10ml,15ml,30ml",
  "Xerjoff,Naxos,1650,2650,3850,7400",
  "Nishane,Hacivat,1550,2480,3600,6950",
  "Giorgio Armani,Stronger With You Intensely,580,940,1360,2600",
].join("\n");

const TEMPLATE_COLUMNS = ["brand", "perfume_name", "5ml", "10ml", "15ml", "30ml"];

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function CsvImportModal({ onClose, onImported }: CsvImportModalProps) {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [uploadedMap, setUploadedMap] = useState<Record<string, string>>({});
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [importing, setImporting] = useState(false);

  const matchImageForRow = (
    brand: string,
    name: string,
    map: Record<string, string>
  ): string | null => {
    const nameSlug = slugify(name);
    const fullSlug = slugify(`${brand}-${name}`);
    for (const [base, url] of Object.entries(map)) {
      if (base === fullSlug || base === nameSlug || base.includes(nameSlug)) {
        return url;
      }
    }
    return null;
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([TEMPLATE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "atelier-products-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (file: File | null) => {
    if (!file) return;
    const text = (await file.text()).replace(/^\uFEFF/, "");
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      toast.error("CSV file must include a header row and at least one product row.");
      return;
    }

    const header = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    if (header.join(",") !== TEMPLATE_COLUMNS.join(",")) {
      setRows([]);
      toast.error(
        "Unsupported CSV header. Use the current 5ml template: brand, perfume_name, 5ml, 10ml, 15ml, 30ml."
      );
      return;
    }

    const parsed: ParsedRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const brand = cols[0] ?? "";
      const name = cols[1] ?? "";
      const price5 = Number(cols[2]);
      const price10 = Number(cols[3]);
      const price15 = Number(cols[4]);
      const price30 = Number(cols[5]);

      const errors: string[] = [];
      if (!brand) errors.push("Missing brand");
      if (!name) errors.push("Missing perfume name");
      if (!Number.isFinite(price5) || price5 <= 0) errors.push("Invalid 5ml price");
      if (!Number.isFinite(price10) || price10 <= 0) errors.push("Invalid 10ml price");
      if (!Number.isFinite(price15) || price15 <= 0) errors.push("Invalid 15ml price");
      if (!Number.isFinite(price30) || price30 <= 0) errors.push("Invalid 30ml price");

      parsed.push({
        rowNumber: i + 1,
        brand,
        name,
        price5,
        price10,
        price15,
        price30,
        errors,
        matchedImageUrl: matchImageForRow(brand, name, uploadedMap),
      });
    }

    setRows(parsed);
  };

  const handleBulkImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImgs(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        uploaded?: { url: string; originalName: string }[];
        error?: string;
      };
      if (!res.ok || !json.uploaded) {
        toast.error(json.error || "Bulk image upload failed.");
        return;
      }

      const nextMap = { ...uploadedMap };
      for (const item of json.uploaded) {
        const stem = slugify(item.originalName.replace(/\.[^.]+$/, ""));
        nextMap[stem] = item.url;
      }
      setUploadedMap(nextMap);

      // Re-match rows with newly uploaded images
      setRows((prev) =>
        prev.map((r) => ({
          ...r,
          matchedImageUrl: matchImageForRow(r.brand, r.name, nextMap),
        }))
      );
      toast.success(`Uploaded ${json.uploaded.length} image(s) for matching`);
    } finally {
      setUploadingImgs(false);
    }
  };

  const validRows = rows.filter((r) => r.errors.length === 0);
  const errorRows = rows.filter((r) => r.errors.length > 0);

  const handleConfirmImport = async () => {
    if (validRows.length === 0) {
      toast.error("No valid rows available to import.");
      return;
    }
    setImporting(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_import",
          rows: validRows.map((r) => ({
            brand: r.brand,
            name: r.name,
            price5: r.price5,
            price10: r.price10,
            price15: r.price15,
            price30: r.price30,
            imageUrl: r.matchedImageUrl,
          })),
        }),
      });
      const json = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) {
        toast.error(json.error || "Import failed.");
        return;
      }
      await onImported();
      toast.success(`Imported ${json.count ?? validRows.length} perfume(s) as In Stock`);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-[#F7F3EB] text-[#072E2B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#072E2B]/12 bg-white px-6 py-4">
          <div>
            <h2 className="font-serif text-2xl text-[#072E2B]">
              Bulk Import Perfumes via CSV
            </h2>
            <p className="text-xs text-[#072E2B]/60">
              Columns: brand, perfume_name, 5ml, 10ml, 15ml, 30ml · Imported
              perfumes start as In Stock.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import"
            className="rounded-lg p-1.5 text-[#072E2B]/60 hover:bg-[#072E2B]/8"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Step 1: Download template + Upload CSV + Upload Images */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4">
              <p className="text-xs font-semibold">1. Download Template</p>
              <p className="mt-1 text-[11px] text-[#072E2B]/60">
                Exact 6-column CSV template with brand, perfume name, and four
                size prices.
              </p>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#072E2B] px-3 text-xs font-semibold text-[#072E2B] hover:bg-[var(--brand-bg)] hover:text-brand-text"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4">
              <p className="text-xs font-semibold">2. Upload Filled CSV</p>
              <p className="mt-1 text-[11px] text-[#072E2B]/60">
                Validates every row before importing into the catalog.
              </p>
              <label className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-3 text-xs font-semibold text-brand-text hover:bg-[var(--brand-bg)]">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Select CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => handleCsvFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4">
              <p className="text-xs font-semibold">3. Bulk Product Images</p>
              <p className="mt-1 text-[11px] text-[#072E2B]/60">
                Name images by perfume name (e.g. <code>naxos.jpg</code>) to
                auto-match rows.
              </p>
              <label className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#C8A253] bg-[#F7F3EB] px-3 text-xs font-semibold text-[#072E2B] hover:border-[#072E2B]">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>
                  {uploadingImgs
                    ? "Uploading..."
                    : `Upload Images (${Object.keys(uploadedMap).length})`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingImgs}
                  onChange={(e) => handleBulkImages(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Step 2: Validation & Preview Table */}
          {rows.length > 0 && (
            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <p className="text-xs font-semibold">
                  Preview &amp; Validation ({rows.length} rows)
                </p>
                <div className="flex gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {validRows.length} Valid
                  </span>
                  {errorRows.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {errorRows.length} With Errors
                    </span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#072E2B]/10 text-[#072E2B]/60">
                      <th className="py-2 pr-2">Row</th>
                      <th className="py-2 pr-2">Image</th>
                      <th className="py-2 pr-2">Brand</th>
                      <th className="py-2 pr-2">Perfume</th>
                      <th className="py-2 pr-2 text-right">5ml</th>
                      <th className="py-2 pr-2 text-right">10ml</th>
                      <th className="py-2 pr-2 text-right">15ml</th>
                      <th className="py-2 pr-2 text-right">30ml</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#072E2B]/8 tabular-nums">
                    {rows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.errors.length > 0 ? "bg-red-50/70" : ""}
                      >
                        <td className="py-2 pr-2 text-[#072E2B]/55">
                          #{r.rowNumber}
                        </td>
                        <td className="py-2 pr-2">
                          {r.matchedImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={r.matchedImageUrl}
                              alt=""
                              className="h-8 w-7 rounded object-cover"
                            />
                          ) : (
                            <span className="text-[10px] text-[#072E2B]/40">
                              Default
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-2 font-medium">{r.brand || "—"}</td>
                        <td className="py-2 pr-2">{r.name || "—"}</td>
                        <td className="py-2 pr-2 text-right">
                          {Number.isFinite(r.price5) ? `৳${r.price5}` : "—"}
                        </td>
                        <td className="py-2 pr-2 text-right">
                          {Number.isFinite(r.price10) ? `৳${r.price10}` : "—"}
                        </td>
                        <td className="py-2 pr-2 text-right">
                          {Number.isFinite(r.price15) ? `৳${r.price15}` : "—"}
                        </td>
                        <td className="py-2 pr-2 text-right">
                          {Number.isFinite(r.price30) ? `৳${r.price30}` : "—"}
                        </td>
                        <td className="py-2">
                          {r.errors.length === 0 ? (
                            <span className="font-semibold text-emerald-800">
                              Ready
                            </span>
                          ) : (
                            <span className="font-medium text-red-700">
                              {r.errors.join("; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#072E2B]/12 bg-white px-6 py-4">
          <p className="text-[11px] text-[#072E2B]/60">
            Descriptions, collections, discounts, and cost prices can be edited
            anytime after import.
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-[#072E2B]/25 px-4 text-xs font-semibold text-[#072E2B]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || validRows.length === 0}
              onClick={handleConfirmImport}
              className="h-10 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-40"
            >
              {importing
                ? "Importing..."
                : `Import ${validRows.length} Valid Row${
                    validRows.length === 1 ? "" : "s"
                  }`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
