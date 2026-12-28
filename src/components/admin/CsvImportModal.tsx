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
import { formatBDT, slugify } from "@/lib/utils";

interface CsvImportModalProps {
  onClose: () => void;
  onImported: () => Promise<void>;
}

interface ParsedSize {
  name: string;
  price: number;
  valid: boolean;
}

interface ParsedRow {
  rowNumber: number;
  brand: string;
  name: string;
  sizes: ParsedSize[];
  errors: string[];
  matchedImageUrl: string | null;
}

const TEMPLATE_SIZE_COLUMNS = ["size1", "size2", "size3", "size4", "size5"];

const TEMPLATE_CSV = [
  ["brand", "product_name", ...TEMPLATE_SIZE_COLUMNS].join(","),
  ["Atelier Studio", "Ceramic Vessel 01", 650, 1150, 1850, 3200, 4200].join(","),
  ["Atelier Studio", "Glass Carafe 02", 780, 1380, 2200, 3900, 5100].join(","),
  ["Atelier Home", "Linen Throw 03", 920, 1650, 2600, 4400, 5800].join(","),
].join("\n");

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
  const [sizeColumns, setSizeColumns] = useState<string[]>([]);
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
    a.download = "products-template.csv";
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
      toast.error(
        "CSV file must include a header row and at least one product row."
      );
      return;
    }

    const rawHeader = parseCsvLine(lines[0]);
    if (
      rawHeader.length < 3 ||
      rawHeader[0].toLowerCase() !== "brand" ||
      rawHeader[1].toLowerCase() !== "product_name"
    ) {
      setRows([]);
      setSizeColumns([]);
      toast.error(
        "Unsupported CSV header. Start with brand, product_name, followed by one or more size columns (e.g. brand, product_name, size1, size2, size3, size4, size5)."
      );
      return;
    }

    const sizeNames = rawHeader.slice(2).map((column) => column.trim());
    if (sizeNames.some((name) => !name)) {
      setRows([]);
      setSizeColumns([]);
      toast.error("Every size column needs a header name.");
      return;
    }
    if (new Set(sizeNames).size !== sizeNames.length) {
      setRows([]);
      setSizeColumns([]);
      toast.error("Size column names must be unique.");
      return;
    }

    setSizeColumns(sizeNames);

    const parsed: ParsedRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const brand = cols[0] ?? "";
      const name = cols[1] ?? "";
      const errors: string[] = [];
      if (!brand) errors.push("Missing brand");
      if (!name) errors.push("Missing product name");

      const sizes: ParsedSize[] = sizeNames.map((sizeName, index) => {
        const raw = (cols[index + 2] ?? "").trim();
        const parsedPrice = Number(raw);
        const valid =
          raw !== "" && Number.isFinite(parsedPrice) && parsedPrice > 0;
        if (!valid) errors.push(`Invalid price for ${sizeName}`);
        return {
          name: sizeName,
          price: Math.round(parsedPrice),
          valid,
        };
      });

      parsed.push({
        rowNumber: i + 1,
        brand,
        name,
        sizes,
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
            variants: r.sizes.map((size) => ({
              size: size.name,
              price: size.price,
              costPrice: null,
            })),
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
      toast.success(
        `Imported ${json.count ?? validRows.length} product(s) as In Stock`
      );
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-[#F7F3EB] text-brand-bg shadow-2xl">
        <div className="flex items-center justify-between border-b border-brand-bg/[0.12] bg-white px-6 py-4">
          <div>
            <h2 className="font-serif text-2xl text-brand-bg">
              Bulk Import Products via CSV
            </h2>
            <p className="text-xs text-brand-bg/60">
              Columns: brand, product_name, followed by size columns. Each size
              column header becomes the size name. Imported products start as
              In Stock.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import"
            className="rounded-lg p-1.5 text-brand-bg/60 hover:bg-brand-bg/[0.08]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Step 1: Download template + Upload CSV + Upload Images */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4">
              <p className="text-xs font-semibold">1. Download Template</p>
              <p className="mt-1 text-[11px] text-brand-bg/60">
                Example CSV with brand, product_name, and size columns. Rename
                or add as many size columns as needed.
              </p>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand-bg px-3 text-xs font-semibold text-brand-bg hover:bg-brand-bg hover:text-brand-text"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4">
              <p className="text-xs font-semibold">2. Upload Filled CSV</p>
              <p className="mt-1 text-[11px] text-brand-bg/60">
                Validates every row before importing into the catalog.
              </p>
              <label className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-bg px-3 text-xs font-semibold text-brand-text hover:bg-brand-bg">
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

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4">
              <p className="text-xs font-semibold">3. Bulk Product Images</p>
              <p className="mt-1 text-[11px] text-brand-bg/60">
                Name images by product name (e.g.{" "}
                <code>ceramic-vessel.jpg</code>) to auto-match rows.
              </p>
              <label className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-brand-accent bg-[#F7F3EB] px-3 text-xs font-semibold text-brand-bg hover:border-brand-bg">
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
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4">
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
                    <tr className="border-b border-brand-bg/10 text-brand-bg/60">
                      <th className="py-2 pr-2">Row</th>
                      <th className="py-2 pr-2">Image</th>
                      <th className="py-2 pr-2">Brand</th>
                      <th className="py-2 pr-2">Product</th>
                      {sizeColumns.map((sizeName) => (
                        <th key={sizeName} className="py-2 pr-2 text-right">
                          {sizeName}
                        </th>
                      ))}
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-bg/[0.08] tabular-nums">
                    {rows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.errors.length > 0 ? "bg-red-50/70" : ""}
                      >
                        <td className="py-2 pr-2 text-brand-bg/55">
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
                            <span className="text-[10px] text-brand-bg/40">
                              Default
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-2 font-medium">{r.brand || "—"}</td>
                        <td className="py-2 pr-2">{r.name || "—"}</td>
                        {r.sizes.map((size, index) => (
                          <td
                            key={`${r.rowNumber}-${sizeColumns[index] ?? index}`}
                            className="py-2 pr-2 text-right"
                          >
                            {size.valid ? formatBDT(size.price) : "—"}
                          </td>
                        ))}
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

        <div className="flex items-center justify-between border-t border-brand-bg/[0.12] bg-white px-6 py-4">
          <p className="text-[11px] text-brand-bg/60">
            Descriptions, collections, discounts, and cost prices can be edited
            anytime after import.
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-brand-bg/25 px-4 text-xs font-semibold text-brand-bg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || validRows.length === 0}
              onClick={handleConfirmImport}
              className="h-10 rounded-lg bg-brand-bg px-5 text-xs font-semibold text-brand-text transition hover:bg-brand-bg disabled:opacity-40"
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
