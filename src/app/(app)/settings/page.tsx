"use client";

import Link from "next/link";
import { KeyRound, Moon, Shield, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTheme } from "@/components/ui/theme-provider";

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Customize appearance and security settings.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
          <CardDescription>
            Switch between light and dark themes across Campus Find.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-sm">
            {theme === "dark" ? (
              <Moon className="h-5 w-5 text-indigo-400" />
            ) : (
              <Sun className="h-5 w-5 text-amber-500" />
            )}
            <span>Current theme: {theme === "dark" ? "Dark Mode" : "Light Mode"}</span>
          </div>
          <Button variant="outline" onClick={toggleTheme}>
            Toggle Theme
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-teal-600" />
            Security &amp; Password
          </CardTitle>
          <CardDescription>
            Update your account password or review privacy protections.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link href="/auth/reset-password">
            <Button variant="outline" size="sm">
              <KeyRound className="h-4 w-4" />
              Change Password
            </Button>
          </Link>
          <Link href="/privacy">
            <Button variant="ghost" size="sm">
              View Privacy Policy
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
