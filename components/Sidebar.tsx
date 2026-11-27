"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  PiggyBank,
  Landmark,
  TrendingUp,
  Bot,
  History,
  LineChart,
} from "lucide-react";

const links = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/profil", label: "Profil & Bilan", icon: Wallet },
  { href: "/budget", label: "Budget & Poches", icon: PiggyBank },
  { href: "/credit", label: "Crédits", icon: Landmark },
  { href: "/investissement", label: "Investissement", icon: TrendingUp },
  { href: "/conseiller", label: "Conseiller IA", icon: Bot },
  { href: "/journal", label: "Journal patrimonial", icon: History },
  { href: "/projections", label: "Projections & Exports", icon: LineChart },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-brand-100 bg-white min-h-screen px-4 py-6">
      <div className="mb-8 px-2">
        <p className="text-lg font-semibold text-brand-800 leading-tight">Intelligence Financière</p>
        <p className="text-xs text-brand-500">Côte d&apos;Ivoire · XOF</p>
      </div>
      <nav className="flex flex-col gap-1">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active ? "bg-brand-500 text-white" : "text-brand-800 hover:bg-brand-50"
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
