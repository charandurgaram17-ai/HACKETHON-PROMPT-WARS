"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ImagePlus,
  Lock,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";
import { validateImageFileMeta } from "@/lib/validations/report";
import { CAMPUS_ZONES, ITEM_CATEGORIES, type ReportType } from "@/types/database";

const STEPS = [
  "Item Information",
  "Image Upload",
  "Location & Time",
  "Private Verification",
  "Review & Submit",
];

interface SubmissionOutcome {
  reportId: string;
  usedGemini: boolean;
  fallbackReason?: string;
  matchesFoundCount: number;
  topMatchId: string | null;
}

export function ReportWizard({ reportType }: { reportType: ReportType }) {
  const isLost = reportType === "LOST";
  const [step, setStep] = useState(0);

  // Step 1
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>("Bag");
  const [publicDescription, setPublicDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [colour, setColour] = useState("");
  const [visibleFeatures, setVisibleFeatures] = useState("");

  // Step 2
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [uploadedPath, setUploadedPath] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);

  // Step 3
  const [locationZone, setLocationZone] = useState<string>("Library");
  const [occurredDate, setOccurredDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [occurredTime, setOccurredTime] = useState("12:00");
  const [additionalLocation, setAdditionalLocation] = useState("");

  // Step 4
  const [privateNotes, setPrivateNotes] = useState("");

  // Submission
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<SubmissionOutcome | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const valid = validateImageFileMeta({
      size: file.size,
      type: file.type,
      name: file.name,
    });
    if (!valid.valid) {
      setError(valid.error);
      e.target.value = "";
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);
    setImageName(file.name);
    setUploading(true);
    setUploadProgress(10);

    try {
      const signRes = await fetch("/api/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
        }),
      });

      const signData = await signRes.json();
      if (!signRes.ok) {
        throw new Error(signData.error || "Could not prepare upload.");
      }

      // Upload with real XHR progress tracking matching Supabase signed-upload FormData protocol
      await new Promise<void>((resolve, reject) => {
        const formData = new FormData();
        formData.append("cacheControl", "3600");
        formData.append("", file);

        const xhr = new XMLHttpRequest();
        xhr.open("PUT", signData.signedUrl);

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.round((evt.loaded / evt.total) * 100);
            setUploadProgress(pct);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setUploadProgress(100);
            resolve();
          } else {
            reject(new Error("Image upload failed."));
          }
        };

        xhr.onerror = () => reject(new Error("Network error during upload."));
        xhr.send(formData);
      });

      setUploadedPath(signData.path);
    } catch (err) {
      setImagePreview(null);
      setImageName(null);
      setUploadedPath(null);
      setUploadProgress(0);
      setError(err instanceof Error ? err.message : "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  }

  function removeImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    setImageName(null);
    setUploadedPath(null);
    setUploadProgress(0);
  }

  function validateStep(currentStep: number): boolean {
    setError(null);
    if (currentStep === 0) {
      if (title.trim().length < 3) {
        setError("Please enter an item title (at least 3 characters).");
        return false;
      }
      if (publicDescription.trim().length < 10) {
        setError("Please provide a clear description (at least 10 characters).");
        return false;
      }
    }
    if (currentStep === 1 && uploading) {
      setError("Please wait for the image upload to finish.");
      return false;
    }
    if (currentStep === 2) {
      if (!occurredDate) {
        setError("Please select the date when the item was lost or found.");
        return false;
      }
      const iso = `${occurredDate}T${occurredTime || "12:00"}:00`;
      if (Date.parse(iso) > Date.now() + 1000 * 60 * 15) {
        setError("Date and time cannot be in the future.");
        return false;
      }
    }
    if (currentStep === 3) {
      if (privateNotes.trim().length < 5) {
        setError(
          "Please enter at least 5 characters of private verification notes to prevent false claims."
        );
        return false;
      }
    }
    return true;
  }

  function nextStep() {
    if (validateStep(step)) {
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    }
  }

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);

    try {
      const occurredAtIso = new Date(
        `${occurredDate}T${occurredTime || "12:00"}:00`
      ).toISOString();

      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportType,
          title: title.trim(),
          category,
          publicDescription: publicDescription.trim(),
          brand: brand.trim() || null,
          colour: colour.trim() || null,
          visibleFeatures: visibleFeatures.trim() || null,
          locationZone,
          additionalLocation: additionalLocation.trim() || null,
          occurredAt: occurredAtIso,
          privateVerificationNotes: privateNotes.trim(),
          imagePaths: uploadedPath ? [uploadedPath] : [],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit report.");
        return;
      }

      setOutcome({
        reportId: data.report.id,
        usedGemini: Boolean(data.usedGemini),
        fallbackReason: data.fallbackReason,
        matchesFoundCount: Number(data.matchesFoundCount ?? 0),
        topMatchId: data.topMatchId ?? null,
      });
    } catch {
      setError("Network error submitting your report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (outcome) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="space-y-5 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              {isLost ? "Lost Item Report Submitted" : "Found Item Report Submitted"}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Our Intake, Analysis, Matching, and Notification agents have processed
              your report.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                AI Analysis Mode
              </span>
              <Badge variant={outcome.usedGemini ? "indigo" : "amber"}>
                {outcome.usedGemini ? "Gemini Multimodal AI" : "Metadata Fallback"}
              </Badge>
            </div>
            {outcome.fallbackReason && (
              <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
                {outcome.fallbackReason}
              </p>
            )}
            <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Potential Matches Detected
              </span>
              <Badge variant={outcome.matchesFoundCount > 0 ? "emerald" : "default"}>
                {outcome.matchesFoundCount} match(es)
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href={`/reports/${outcome.reportId}`}>
              <Button>View Report &amp; Agent Timeline</Button>
            </Link>
            {outcome.topMatchId && (
              <Link href={`/matches/${outcome.topMatchId}`}>
                <Button variant="accent">
                  <Sparkles className="h-4 w-4" />
                  Inspect Top Match
                </Button>
              </Link>
            )}
            <Link href="/dashboard">
              <Button variant="outline">Back to Dashboard</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Badge variant={isLost ? "indigo" : "teal"}>
          {isLost ? "Report Lost Item" : "Report Found Item"}
        </Badge>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          {isLost ? "Report a Lost Belonging" : "Report a Found Belonging"}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isLost
            ? "Provide accurate details and private ownership proof so our AI agents can match it safely."
            : "Help return a found item by recording public traits and private verification observations."}
        </p>
      </div>

      {/* Stepper */}
      <nav aria-label="Form Steps" className="grid grid-cols-5 gap-2">
        {STEPS.map((label, idx) => (
          <div
            key={label}
            className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
              idx === step
                ? "border-indigo-700 bg-indigo-900 text-white dark:border-indigo-500 dark:bg-indigo-600"
                : idx < step
                  ? "border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
                  : "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
            }`}
          >
            <span className="block text-[10px] opacity-80">Step {idx + 1}</span>
            <span className="truncate block">{label}</span>
          </div>
        ))}
      </nav>

      <Card>
        <CardHeader>
          <CardTitle>
            Step {step + 1}: {STEPS[step]}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {error && <Alert variant="error">{error}</Alert>}

          {step === 0 && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="title">Item Title *</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    isLost
                      ? "e.g., Black Wildcraft Laptop Backpack"
                      : "e.g., Found Blue Campus ID Card Lanyard"
                  }
                  className="mt-1.5"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="category">Item Category *</Label>
                  <Select
                    id="category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5"
                  >
                    {ITEM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label htmlFor="colour">Primary Colour</Label>
                  <Input
                    id="colour"
                    value={colour}
                    onChange={(e) => setColour(e.target.value)}
                    placeholder="e.g., Black, Navy Blue, Silver"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="brand">Brand (if known)</Label>
                  <Input
                    id="brand"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g., Apple, Wildcraft, Hydro Flask"
                    className="mt-1.5"
                  />
                </div>

                <div>
                  <Label htmlFor="visibleFeatures">Distinctive Visible Features</Label>
                  <Input
                    id="visibleFeatures"
                    value={visibleFeatures}
                    onChange={(e) => setVisibleFeatures(e.target.value)}
                    placeholder="e.g., Front zip pocket, grey top handle"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="publicDescription">Public Description *</Label>
                <Textarea
                  id="publicDescription"
                  value={publicDescription}
                  onChange={(e) => setPublicDescription(e.target.value)}
                  placeholder="Describe non-sensitive visible details (shape, size, material, cover/case). Do NOT include passwords, ID numbers, or secret ownership proof here."
                  className="mt-1.5"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <Alert variant="warning" title="Privacy Warning for ID Cards & Documents">
                Before uploading photos of ID cards, wallets, or documents, please{" "}
                <strong>crop or cover readable personal information</strong> (ID
                numbers, phone numbers, barcodes, or QR codes). Images are kept in
                private storage and never exposed via permanent public URLs.
              </Alert>

              {!imagePreview ? (
                <label
                  htmlFor="item-image-input"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-indigo-500 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-950 dark:hover:border-indigo-400"
                >
                  <ImagePlus className="h-10 w-10 text-indigo-700 dark:text-indigo-400" />
                  <span className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                    Click to upload an item photo
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    JPG, JPEG, PNG, or WEBP &middot; Maximum 5 MB
                  </span>
                  <input
                    id="item-image-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileSelect}
                    className="sr-only"
                  />
                </label>
              ) : (
                <div className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                      {imageName}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={removeImage}
                      disabled={uploading}
                    >
                      <Trash2 className="h-4 w-4 text-rose-600" />
                      Remove
                    </Button>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imagePreview}
                    alt="Uploaded item preview"
                    className="max-h-64 w-full rounded-xl object-contain bg-slate-100 dark:bg-slate-950"
                  />
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{uploading ? "Uploading privately..." : "Uploaded safely"}</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full bg-teal-600 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              <Alert variant="info">
                Image upload is optional—you may continue without a photo, though
                image-based AI visual matching will be less effective.
              </Alert>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <Alert variant="info">
                Campus Find records approximate campus zones rather than live GPS
                coordinates to protect user privacy.
              </Alert>

              <div>
                <Label htmlFor="locationZone">Campus Location Zone *</Label>
                <Select
                  id="locationZone"
                  value={locationZone}
                  onChange={(e) => setLocationZone(e.target.value)}
                  className="mt-1.5"
                >
                  {CAMPUS_ZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="occurredDate">
                    {isLost ? "Lost Date *" : "Found Date *"}
                  </Label>
                  <Input
                    id="occurredDate"
                    type="date"
                    value={occurredDate}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setOccurredDate(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="occurredTime">Approximate Time *</Label>
                  <Input
                    id="occurredTime"
                    type="time"
                    value={occurredTime}
                    onChange={(e) => setOccurredTime(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="additionalLocation">Additional Location Details</Label>
                <Input
                  id="additionalLocation"
                  value={additionalLocation}
                  onChange={(e) => setAdditionalLocation(e.target.value)}
                  placeholder="e.g., 2nd floor study tables near east window"
                  className="mt-1.5"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <Alert variant="warning" title="Strictly Private Verification Data">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  These details are encrypted in a separate table and{" "}
                  <strong>never shown in public listings or to claimants</strong>.
                </span>
              </Alert>

              <div>
                <Label htmlFor="privateNotes">
                  {isLost
                    ? "Private Ownership Proof Details *"
                    : "Private Finder Verification Observations *"}
                </Label>
                <Textarea
                  id="privateNotes"
                  value={privateNotes}
                  onChange={(e) => setPrivateNotes(e.target.value)}
                  placeholder={
                    isLost
                      ? "Describe hidden marks, stickers, inner pocket items, lock-screen wallpaper, or unique wear only you know."
                      : "Record subtle marks, stickers, or inner contents that a true owner must describe to verify their claim."
                  }
                  className="mt-1.5 min-h-[130px]"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4 text-sm">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Report Type</dt>
                    <dd className="font-semibold">{reportType}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Title</dt>
                    <dd className="font-semibold">{title}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Category</dt>
                    <dd className="font-semibold">{category}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Colour / Brand</dt>
                    <dd className="font-semibold">
                      {colour || "Unspecified"} / {brand || "Unspecified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Campus Zone</dt>
                    <dd className="font-semibold">
                      {locationZone}
                      {additionalLocation ? ` (${additionalLocation})` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Date &amp; Time</dt>
                    <dd className="font-semibold">
                      {occurredDate} at {occurredTime}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Public Description</dt>
                    <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {publicDescription}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Image Attached</dt>
                    <dd className="font-semibold">
                      {uploadedPath ? `Yes (${imageName})` : "No photo attached"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Private Verification Notes (Stored Privately)
                    </dt>
                    <dd className="mt-1 text-xs text-amber-900 dark:text-amber-200">
                      {privateNotes}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button
              variant="outline"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0 || submitting}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            {step < STEPS.length - 1 ? (
              <Button onClick={nextStep} disabled={uploading}>
                Next
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                variant="accent"
                onClick={handleSubmit}
                disabled={submitting}
              >
                <Upload className="h-4 w-4" />
                {submitting ? "Running AI Agents..." : "Submit & Run AI Matching"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
