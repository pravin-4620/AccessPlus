import { Inbox } from "./features/notifications/Inbox";
import { Reports } from "./features/reports/Feed";
import { ReportDetail } from "./features/reports/ReportDetail";
import { Profile } from "./features/profile/Profile";
import { AccountGate, AuthForm } from "./features/auth/Accounts";

import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./app/queryClient";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Shell } from "./layouts/Shell";
import { Home } from "./pages/Home";
import { Guide } from "./pages/Guide";
import { How } from "./pages/How";
import { NextLink } from "./components/Controls";
import "./styles.css";
const Admin = lazy(() => import("./features/admin/Admin"));
const Readiness = lazy(() => import("./app/Readiness"));
const Explore = lazy(() => import("./features/facilities/Explore"));
const Details = lazy(() => import("./features/facilities/Details"));
const Composer = lazy(() => import("./features/reports/Composer"));
const Editor = lazy(() => import("./features/facilities/Editor"));
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Home />} />
            <Route path="reports" element={<Reports />} />
            <Route path="reports/:id" element={<ReportDetail />} />
            <Route
              path="explore"
              element={
                <Suspense fallback={<p role="status">Loading map…</p>}>
                  <Explore />
                </Suspense>
              }
            />
            <Route
              path="facilities/:id"
              element={
                <Suspense fallback={<p role="status">Loading facility…</p>}>
                  <Details />
                </Suspense>
              }
            />
            <Route element={<AccountGate guest />}>
              <Route path="login" element={<AuthForm key="login" />} />
              <Route
                path="register"
                element={<AuthForm key="register" register />}
              />
            </Route>
            <Route element={<AccountGate />}>
              <Route
                path="report"
                element={
                  <Suspense fallback="Loading…">
                    <Composer />
                  </Suspense>
                }
              />
              <Route
                path="reports/:id/edit"
                element={
                  <Suspense fallback="Loading…">
                    <Composer />
                  </Suspense>
                }
              />
              <Route path="notifications" element={<Inbox />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route element={<AccountGate admin />}>
              <Route
                path="admin/facilities/new"
                element={
                  <Suspense fallback="Loading…">
                    <Editor />
                  </Suspense>
                }
              />
              <Route
                path="admin/facilities/:id"
                element={
                  <Suspense fallback="Loading…">
                    <Editor />
                  </Suspense>
                }
              />
              {[
                "admin",
                "admin/reports",
                "admin/users",
                "admin/facilities",
                "admin/audit",
              ].map((path) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <Suspense
                      fallback={<p role="status">Loading administration…</p>}
                    >
                      <Admin />
                    </Suspense>
                  }
                />
              ))}
            </Route>
            <Route path="how-it-works" element={<How />} />
            <Route path="guide" element={<Guide />} />
            <Route
              path="status"
              element={
                <Suspense
                  fallback={
                    <p role="status" className="wrap article">
                      Loading service status…
                    </p>
                  }
                >
                  <Readiness />
                </Suspense>
              }
            />
            <Route
              path="*"
              element={
                <section className="wrap article">
                  <h1>Page not found</h1>
                  <NextLink to="/">Back home</NextLink>
                </section>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
import "./features/facilities/discovery.css";
