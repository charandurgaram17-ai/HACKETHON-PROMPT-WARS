"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, MapPin, Search, Tag } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";
import { formatRelativeTime, formatStatusLabel } from "@/lib/utils/cn";
import { CAMPUS_ZONES, ITEM_CATEGORIES, type ItemReport } from "@/types/database";

type EnrichedReport = ItemReport & { signedImageUrls?: string[] };

export default function BrowseItemsPage() {
  const [reports, setReports] = useState<EnrichedReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [location, setLocation] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        type: "FOUND",
        page: String(page),
        limit: "12",
      });
      if (query.trim()) params.set("q", query.trim());
      if (category !== "ALL") params.set("category", category);
      if (location !== "ALL") params.set("location", location);
      if (dateFrom) params.set("dateFrom", dateFrom);

      const res = await fetch(`/api/reports?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load found items.");
        return;
      }
      setReports(data.reports ?? []);
      setTotalPages(data.pagination?.totalPages ?? 1);
    } catch {
      setError("Network error while loading found items.");
    } finally {
      setLoading(false);
    }
  }, [page, query, category, location, dateFrom]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Browse Found Items
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Search publicly visible found-item summaries. Private verification notes and
          reporter identities are always protected.
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search found items"
              value={query}
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
              placeholder="Search title, description, brand..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
          >
            <option value="ALL">All Categories</option>
            {ITEM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by campus zone"
            value={location}
            onChange={(e) => {
              setPage(1);
              setLocation(e.target.value);
            }}
          >
            <option value="ALL">All Campus Zones</option>
            {CAMPUS_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </Select>

          <Input
            aria-label="Filter from date"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
          />
        </CardContent>
      </Card>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Card key={n} className="h-64 animate-pulse bg-slate-100 dark:bg-slate-900" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm text-slate-500">
              No found items match your current filters.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {reports.map((item) => (
            <Card key={item.id} className="flex flex-col overflow-hidden">
              {item.signedImageUrls && item.signedImageUrls[0] ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={item.signedImageUrls[0]}
                  alt={item.title}
                  className="h-44 w-full bg-slate-100 object-cover dark:bg-slate-950"
                />
              ) : (
                <div className="flex h-44 items-center justify-center bg-slate-100 text-xs text-slate-400 dark:bg-slate-950">
                  No photo attached
                </div>
              )}

              <CardContent className="flex flex-1 flex-col justify-between p-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="teal">{item.category}</Badge>
                    <Badge>{formatStatusLabel(item.status)}</Badge>
                  </div>
                  <h2 className="line-clamp-1 text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                    {item.public_description}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.location_zone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatRelativeTime(item.occurred_at)}
                    </span>
                    {item.colour && (
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3.5 w-3.5" />
                        {item.colour}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Link href={`/reports/${item.id}`}>
                    <Button variant="outline" size="sm" className="w-full">
                      View Details &amp; Claim
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
