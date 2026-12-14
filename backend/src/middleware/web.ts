import { accessSync, constants } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import express from "express";

// Only the dedicated same-origin Vite build belongs on the API server.
export function webRoutes() {
  const root = fileURLToPath(
    new URL("../../../frontend/dist-release/", import.meta.url),
  );
  const index = join(root, "index.html");
  accessSync(index, constants.R_OK);
  const router = express.Router();
  router.use((req, res, next) => {
    if (/^\/(api|socket\.io)(\/|$)/i.test(req.path)) return next("router");
    res.set("Cache-Control", "no-cache");
    next();
  });
  router.use(
    "/assets",
    express.static(join(root, "assets"), {
      index: false,
      redirect: false,
      setHeaders(res) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  router.get(["/mark.svg", "/city.webp"], (req, res) =>
    res.sendFile(join(root, req.path)),
  );
  router.get(/^\/(?!assets(?:\/|$))[^.]*$/, (req, res, next) => {
    if (!req.accepts("html") || !req.get("accept")?.includes("text/html"))
      return next();
    res.sendFile(index);
  });
  return router;
}
