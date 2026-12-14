import { createContext, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import {
  liveEvents,
  liveHint,
  livePath,
  type LiveScope,
} from "@accessplus/shared";
import type { Socket } from "socket.io-client";
import { http } from "../../services/http";
import { authApi } from "../../services/api/authApi";

function scopeFor(path: string): LiveScope {
  const match = /^\/(facilities|reports)\/([a-f0-9]{24})$/.exec(path);
  if (match)
    return {
      type: match[1] === "reports" ? "report" : "facility",
      id: match[2]!,
    };
  return path.startsWith("/admin") ||
    ["/", "/explore", "/reports", "/profile"].includes(path)
    ? { type: "feed" }
    : { type: "inbox" };
}
export const LiveContext = createContext(false);
export function useLive(user = "") {
  const cache = useQueryClient();
  const { pathname } = useLocation();
  const [connected, setConnected] = useState<string | null>(null);
  const socket = useRef<Socket | null>(null);
  const scope = useRef(scopeFor(pathname));
  useEffect(() => {
    scope.current = scopeFor(pathname);
    if (socket.current?.connected) socket.current.emit("watch", scope.current);
  }, [pathname]);
  useEffect(() => {
    if (!user) return;
    let disposed = false,
      renewing = false,
      dirty = false,
      inbox = false;
    const seen = new Set<string>();
    let retry: number | undefined, flush: number | undefined;
    function sync(content: boolean, notifications: boolean) {
      dirty ||= content;
      inbox ||= notifications;
      if (flush !== undefined) return;
      flush = window.setTimeout(() => {
        flush = undefined;
        const keys: string[][] = [];
        if (dirty)
          keys.push(
            ["reports"],
            ["checks"],
            ["facilities"],
            ["private", "contributions"],
            ["private", "reports"],
            ["private", "admin"],
          );
        if (inbox) keys.push(["private", "notifications", user]);
        dirty = inbox = false;
        for (const queryKey of keys) void cache.invalidateQueries({ queryKey });
      }, 80);
    }
    async function start() {
      const { io } = await import("socket.io-client");
      if (disposed) return;
      const client = io(new URL(http.defaults.baseURL!).origin, {
        path: livePath,
        // Same-origin polling GETs may omit Origin. WebSocket handshakes carry it.
        ...(new URL(http.defaults.baseURL!).origin === window.location.origin
          ? { transports: ["websocket"] }
          : {}),
        withCredentials: true,
        autoConnect: false,
        reconnectionDelayMax: 8000,
      });
      socket.current = client;
      const retryAuth = async () => {
        if (disposed || renewing) return;
        renewing = true;
        try {
          const current = await authApi.current();
          if (disposed) return;
          if (current?.id === user) client.connect();
          else {
            cache.removeQueries({ queryKey: ["private"] });
            cache.setQueryData(["account"], current);
          }
        } catch {
          if (!disposed)
            retry = window.setTimeout(() => void retryAuth(), 4000);
        } finally {
          renewing = false;
        }
      };
      client.on("connect", () => client.emit("watch", scope.current));
      client.on("watch:ready", () => {
        setConnected(user);
        sync(true, true);
      });
      client.on("sync:required", () => sync(true, true));
      client.on("disconnect", (reason) => {
        setConnected(null);
        if (reason === "io server disconnect") void retryAuth();
      });
      client.on("connect_error", () => {
        setConnected(null);
        if (!client.active) void retryAuth();
      });
      for (const name of liveEvents)
        client.on(name, (input: unknown) => {
          const payload = liveHint.safeParse(input);
          if (!payload.success) return;
          const personal = name.startsWith("notification:");
          // A report event and its facility event share the same committed transition.
          const key = (personal ? name : "change") + ":" + payload.data.id;
          if (seen.has(key)) return;
          seen.add(key);
          if (seen.size > 512) seen.delete(seen.values().next().value!);
          sync(!personal, personal);
        });
      client.connect();
    }
    void start().catch(() => {
      if (!disposed) setConnected(null);
    });
    return () => {
      disposed = true;
      window.clearTimeout(retry);
      window.clearTimeout(flush);
      socket.current?.removeAllListeners();
      socket.current?.disconnect();
      socket.current = null;
    };
  }, [cache, user]);
  return !!user && user === connected;
}
