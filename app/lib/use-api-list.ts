"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

type Resource = "courses" | "attendance" | "certificates";
type ListResponse<T> = { data?: T[]; meta?: { hasMore: boolean }; error?: { message: string } };
export const apiPageSize = 25;

export function useApiList<T>(resource: Resource) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      setItems([]);
      setHasMore(false);
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionError || !session) { location.href = "/login"; return; }
        const res = await fetch(`/api/v1/${resource}?limit=${apiPageSize}&offset=${offset}`, {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!active) return;
        if (res.status === 401) { location.href = "/login"; return; }
        const result = await res.json() as ListResponse<T>;
        if (!active) return;
        if (!res.ok || !Array.isArray(result.data)) {
          throw new Error("Unable to load records.");
        }
        setItems(result.data);
        setHasMore(result.meta?.hasMore === true && offset < 100000);
      } catch {
        if (active) setError("Unable to load records right now. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; controller.abort(); };
  }, [resource, offset, requestVersion]);

  return {
    items, loading, error, hasMore, offset,
    retry: () => setRequestVersion(n => n + 1),
    previous: () => setOffset(n => Math.max(0, n - apiPageSize)),
    next: () => setOffset(n => Math.min(100000, n + apiPageSize)),
  };
}
