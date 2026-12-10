import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Bot,
  CheckCircle2,
  Eye,
  FileSearch,
  Lock,
  PackageCheck,
  PackagePlus,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { SetupBanner } from "@/components/layout/setup-banner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { getServerEnvStatus } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PublicStats } from "@/types/database";

export const dynamic = "force-dynamic";

async function loadRealStats(): Promise<PublicStats> {
  const zeroStats: PublicStats = {
    total_lost: 0,
    total_found: 0,
    potential_matches: 0,
    returned_items: 0,
  };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return zeroStats;

  try {
    const { data, error } = await supabase.rpc("get_public_stats");
    if (error || !data || !Array.isArray(data) || data.length === 0) {
      return zeroStats;
    }
    const row = data[0] as Partial<PublicStats>;
    return {
      total_lost: Number(row.total_lost ?? 0),
      total_found: Number(row.total_found ?? 0),
      potential_matches: Number(row.potential_matches ?? 0),
      returned_items: Number(row.returned_items ?? 0),
    };
  } catch {
    return zeroStats;
  }
}

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Report a lost or found item",
    description:
      "Submit item details, campus zone, time, optional photo, and private ownership verification notes.",
  },
  {
    step: "02",
    title: "AI analyses the image and description",
    description:
      "Google Gemini extracts structured visual attributes—category, colours, materials, and non-sensitive features.",
  },
  {
    step: "03",
    title: "AI identifies possible matches",
    description:
      "Our weighted matching engine compares visual cues, descriptions, category, time proximity, and campus zone.",
  },
  {
    step: "04",
    title: "Verify ownership",
    description:
      "Claimants answer private verification questions reviewed by the finder or an authorized campus admin.",
  },
  {
    step: "05",
    title: "Safely recover the item",
    description:
      "Coordinate pickup at a public campus zone and confirm safe return with full audit traceability.",
  },
];

const FEATURE_CARDS = [
  {
    icon: <Eye className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />,
    title: "AI Image Intelligence",
    description:
      "Gemini extracts structured visual traits from uploaded item photos while skipping OCR on sensitive IDs.",
  },
  {
    icon: <Sparkles className="h-5 w-5 text-violet-700 dark:text-violet-400" />,
    title: "Smart Matching",
    description:
      "Explainable 5-factor weighted scoring breaks down exactly why two reports match, with zero black-box claims.",
  },
  {
    icon: <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />,
    title: "Ownership Verification",
    description:
      "Private finder observations stay strictly hidden until human verification approves the rightful owner.",
  },
  {
    icon: <BellRing className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />,
    title: "Real-Time Notifications",
    description:
      "Instant in-app alerts notify owners and finders about potential matches, claims, and pickup instructions.",
  },
  {
    icon: <Lock className="h-5 w-5 text-teal-700 dark:text-teal-400" />,
    title: "Secure Recovery",
    description:
      "Private image buckets with short-lived signed URLs, Row Level Security, and public campus pickup coordination.",
  },
  {
    icon: <Workflow className="h-5 w-5 text-violet-700 dark:text-violet-400" />,
    title: "Multi-Agent Workflow",
    description:
      "Dedicated Intake, Analysis, Matching, Verification, Notification, and Recovery agents collaborate end-to-end.",
  },
];

export default async function LandingPage() {
  const env = getServerEnvStatus();
  const stats = await loadRealStats();

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = supabase ? await supabase.auth.getUser() : { data: { user: null } };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo />

          <nav
            aria-label="Primary Navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex"
          >
            <a
              href="#home"
              className="transition hover:text-indigo-900 dark:hover:text-white"
            >
              Home
            </a>
            <a
              href="#how-it-works"
              className="transition hover:text-indigo-900 dark:hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="transition hover:text-indigo-900 dark:hover:text-white"
            >
              Features
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {user ? (
              <Link href="/dashboard">
                <Button size="sm">
                  Go to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/auth/sign-in">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link href="/auth/sign-up">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="home">
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <SetupBanner
            supabaseConfigured={env.supabaseConfigured}
            supabaseSecretConfigured={env.supabaseSecretConfigured}
            geminiConfigured={env.geminiConfigured}
          />
        </div>

        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                <Bot className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span>Lost something? Let AI help you find it.</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
                Lost Something on Campus?
              </h1>

              <p className="max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                Our AI-powered Lost &amp; Found platform connects lost belongings
                with their rightful owners.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/report/lost">
                  <Button size="lg">
                    <FileSearch className="h-5 w-5" />
                    Report Lost Item
                  </Button>
                </Link>
                <Link href="/report/found">
                  <Button variant="accent" size="lg">
                    <PackagePlus className="h-5 w-5" />
                    Report Found Item
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Explainable match scores
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Private verification protection
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Human-approved recovery
                </span>
              </div>
            </div>

            {/* Agent Pipeline Preview Card */}
            <div className="lg:col-span-5">
              <Card className="border-indigo-100 bg-white p-6 shadow-md dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Coordinated Architecture
                    </p>
                    <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                      Multi-Agent Recovery Pipeline
                    </h2>
                  </div>
                  <Workflow className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
                </div>
                <ol className="mt-4 space-y-3 text-sm">
                  {[
                    ["Intake Agent", "Validates report & isolates private details"],
                    ["Gemini Vision", "Extracts structured colours, type & traits"],
                    ["Matching Agent", "Scores 5 weighted signals with explanation"],
                    ["Verification Agent", "Protects private proof until human review"],
                    ["Notification & Recovery", "Alerts users & confirms safe pickup"],
                  ].map(([title, desc], idx) => (
                    <li
                      key={title}
                      className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-900 text-xs font-bold text-white dark:bg-indigo-600">
                        {idx + 1}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {title}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          </div>
        </section>

        {/* Database-Driven Live Statistics Section */}
        <section
          aria-label="Platform Statistics"
          className="border-y border-slate-200 bg-white py-12 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Live Campus Activity
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Real counts queried directly from the Campus Find database.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Active Lost Reports", value: stats.total_lost },
                { label: "Active Found Reports", value: stats.total_found },
                { label: "Potential Matches Identified", value: stats.potential_matches },
                { label: "Items Successfully Returned", value: stats.returned_items },
              ].map((stat) => (
                <Card key={stat.label} className="bg-slate-50 dark:bg-slate-950">
                  <CardContent className="p-5">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {stat.label}
                    </p>
                    <p className="mt-2 text-3xl font-extrabold text-indigo-900 dark:text-indigo-400">
                      {stat.value}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              How It Works
            </p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              From lost report to verified recovery in five clear steps
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <Card key={item.step} className="flex flex-col justify-between">
                <CardContent className="p-5">
                  <span className="inline-flex rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-300">
                    Step {item.step}
                  </span>
                  <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-400">
                Platform Capabilities
              </p>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Built for accuracy, privacy, and campus trust
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {FEATURE_CARDS.map((feature) => (
                <Card key={feature.title} className="bg-slate-50/70 dark:bg-slate-950">
                  <CardContent className="p-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-xs dark:bg-slate-900">
                      {feature.icon}
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-indigo-900 p-8 text-white shadow-lg dark:bg-indigo-950 sm:flex-row sm:items-center sm:p-10">
            <div className="space-y-2">
              <h2 className="text-2xl font-bold">
                Ready to search or submit an item?
              </h2>
              <p className="max-w-xl text-sm text-indigo-100">
                Sign in with your campus account to upload private photos, track
                real-time AI matches, and coordinate safe returns.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/auth/sign-up">
                <Button variant="accent" size="lg">
                  <PackageCheck className="h-5 w-5" />
                  Get Started Free
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-10 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="space-y-1">
            <BrandLogo size="sm" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              &copy; {new Date().getFullYear()} Campus Find. Built for The Lost &amp; Found Detective.
            </p>
          </div>
          <nav aria-label="Footer Navigation" className="flex flex-wrap gap-6 text-sm text-slate-600 dark:text-slate-400">
            <a href="#how-it-works" className="hover:text-indigo-800 dark:hover:text-white">
              About
            </a>
            <a href="#features" className="hover:text-indigo-800 dark:hover:text-white">
              Features
            </a>
            <Link href="/privacy" className="hover:text-indigo-800 dark:hover:text-white">
              Privacy
            </Link>
            <Link href="/auth/sign-in" className="hover:text-indigo-800 dark:hover:text-white">
              Contact &amp; Support
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
