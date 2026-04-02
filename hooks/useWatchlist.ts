"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "./useAuth";

interface WatchlistState {
  matchIds: Set<string>;
  loading: boolean;
  toggle: (matchId: string) => Promise<void>;
  isWatched: (matchId: string) => boolean;
  refresh: () => Promise<void>;
}

export function useWatchlist(): WatchlistState {
  const { user } = useAuth();
  const [matchIds, setMatchIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setMatchIds(new Set());
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/watchlist");
      if (res.ok) {
        const data = await res.json();
        setMatchIds(new Set(data.data.map((item: { matchId: string }) => item.matchId)));
      }
    } catch (err) {
      console.error("Failed to load watchlist:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggle = useCallback(
    async (matchId: string) => {
      if (!user) return;

      const isCurrentlyWatched = matchIds.has(matchId);

      // Optimistic update
      setMatchIds((prev) => {
        const next = new Set(prev);
        if (isCurrentlyWatched) {
          next.delete(matchId);
        } else {
          next.add(matchId);
        }
        return next;
      });

      try {
        if (isCurrentlyWatched) {
          await fetch(`/api/watchlist?matchId=${matchId}`, {
            method: "DELETE",
          });
        } else {
          await fetch("/api/watchlist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ matchId }),
          });
        }
      } catch (err) {
        // Revert optimistic update on error
        setMatchIds((prev) => {
          const next = new Set(prev);
          if (isCurrentlyWatched) {
            next.add(matchId);
          } else {
            next.delete(matchId);
          }
          return next;
        });
        console.error("Watchlist toggle failed:", err);
      }
    },
    [user, matchIds]
  );

  const isWatched = useCallback(
    (matchId: string) => matchIds.has(matchId),
    [matchIds]
  );

  return { matchIds, loading, toggle, isWatched, refresh };
}
