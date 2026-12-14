import { Poster } from "../../components/Sticker";
import { ShieldCheck } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { Overview } from "./Overview";
import { Moderation, Members, Facilities, Audit } from "./Records";
import "./admin.css";

const sections = [
  { path: "/admin", title: "Overview", sticker: "admin", component: Overview },
  {
    path: "/admin/reports",
    title: "Moderation",
    sticker: "reports",
    component: Moderation,
  },
  {
    path: "/admin/users",
    title: "User directory",
    sticker: "star",
    component: Members,
  },
  {
    path: "/admin/facilities",
    title: "Facilities",
    sticker: "map",
    component: Facilities,
  },
  {
    path: "/admin/audit",
    title: "Audit log",
    sticker: "journal",
    component: Audit,
  },
] as const;
export default function Admin() {
  const { pathname } = useLocation();
  const current =
    sections.find((s) => s.path === pathname.replace(/\/$/, "")) ??
    sections[0]!;
  const Page = current.component;
  return (
    <section className="wrap operations">
      <Poster kind={current.sticker}>
        <div className="eyebrow">
          <ShieldCheck />
          Administration
        </div>
        <h1>{current.title}</h1>
      </Poster>
      <div role="navigation" aria-label="Administration" className="ops-tabs">
        {sections.map((s) => (
          <NavLink key={s.path} to={s.path} end>
            {s.title}
          </NavLink>
        ))}
      </div>
      <Page />
    </section>
  );
}
