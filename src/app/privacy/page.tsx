import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <BrandLogo />
          <Link href="/">
            <Button variant="outline" size="sm">
              Back to Home
            </Button>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-12">
        <Card>
          <CardContent className="space-y-5 p-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Privacy &amp; Safety Architecture
            </h1>
            <p>
              Campus Find is designed with privacy-first data isolation to protect
              students, faculty, and staff when reporting lost or found belongings.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>Private Verification Notes:</strong> Ownership verification
                observations are stored in a separate RLS-protected table and are
                never exposed to public listings or claimants.
              </li>
              <li>
                <strong>Private Image Storage:</strong> Uploaded item images live
                in a private storage bucket and are accessed strictly via short-lived
                signed URLs for authenticated users.
              </li>
              <li>
                <strong>No Sensitive OCR:</strong> Gemini image intelligence extracts
                general physical traits only and is instructed never to extract ID
                numbers, barcodes, QR payloads, or personal details.
              </li>
              <li>
                <strong>Approximate Campus Zones:</strong> Reports record general
                campus zones (e.g., Library, Main Block) rather than live GPS
                coordinates.
              </li>
              <li>
                <strong>Human-in-the-Loop Recovery:</strong> AI scores never auto-approve
                ownership; every claim requires review by the finder or an authorized
                campus administrator.
              </li>
            </ul>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
