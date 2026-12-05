"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, LogOut, Menu, Plus, UserCircle2, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { DICT, Lang } from "@/lib/i18n";

const ROLE_LABELS: Record<string, string> = {
  AGENT_BROKER: "Broker Portal",
  OWNER: "Owner Portal",
  BUILDER: "Builder Portal",
  ADMIN: "Admin Portal",
  BUYER: "Buyer Portal",
};

export function LanguageSwitcher() {
  const { lang, setLang } = useAuth();
  const options: { code: Lang; label: string }[] = [
    { code: "en", label: "EN" },
    { code: "ml", label: "മലയാളം" },
    { code: "hi", label: "हिन्दी" },
  ];
  return (
    <div className="inline-flex items-center gap-0.5 rounded-full bg-[#F1F5F9] p-0.5 border border-[#E2E8F0] shrink-0">
      {options.map((opt) => (
        <button
          key={opt.code}
          onClick={() => setLang(opt.code)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
            lang === opt.code
              ? "bg-white text-[#0B5D47] shadow-xs"
              : "text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Navbar({ onCategorySelect }: { onCategorySelect?: (cat: string) => void }) {
  const { user, lang, logout } = useAuth();
  const router = useRouter();
  const t = DICT[lang];
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleCategoryClick = (key: string) => {
    setMobileOpen(false);
    if (onCategorySelect) {
      onCategorySelect(key);
    } else {
      router.push(`/?category=${encodeURIComponent(key)}`);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand + Single-line Category Nav */}
        <div className="flex items-center gap-6 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 font-display font-bold text-lg text-[#0B5D47] whitespace-nowrap shrink-0"
          >
            <Building2 className="w-5 h-5 text-[#C88A24] shrink-0" />
            <span>KeraNivas</span>
            <span className="hidden xl:inline-block text-[11px] font-medium text-[#0B5D47]/80 bg-[#ECFDF5] px-2 py-0.5 rounded-full">
              കേരളം
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-5 text-[13px] font-medium text-[#475569]">
            {Object.entries(t.categories).map(([key, val]) => (
              <button
                key={key}
                onClick={() => handleCategoryClick(key)}
                className="whitespace-nowrap hover:text-[#0B5D47] transition cursor-pointer"
              >
                {val.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Right: Language + Post Property + Portal */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>

          <Link
            href={user ? "/dashboard/listings/new" : "/login"}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#0B5D47]/25 bg-[#ECFDF5]/60 text-[13px] font-semibold text-[#0B5D47] hover:bg-[#ECFDF5] whitespace-nowrap transition"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{t.postProperty}</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-1.5">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#0B5D47] text-white text-[13px] font-semibold hover:bg-[#074434] whitespace-nowrap transition"
              >
                <UserCircle2 className="w-4 h-4 shrink-0" />
                <span>{ROLE_LABELS[user.active_role] || t.portal}</span>
              </Link>
              <button
                onClick={logout}
                title="Sign out"
                className="p-2 rounded-[10px] border border-[#E2E8F0] text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center px-4 py-2 rounded-[10px] bg-[#0B5D47] text-white text-[13px] font-semibold hover:bg-[#074434] whitespace-nowrap transition"
            >
              {t.signIn}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
            className="lg:hidden p-2 rounded-[10px] border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            {Object.entries(t.categories).map(([key, val]) => (
              <button
                key={key}
                onClick={() => handleCategoryClick(key)}
                className="px-3 py-1.5 rounded-full bg-[#F1F5F9] text-xs font-semibold text-[#334155] hover:bg-[#ECFDF5] hover:text-[#0B5D47]"
              >
                {val.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
            <LanguageSwitcher />
            <Link
              href={user ? "/dashboard/listings/new" : "/login"}
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-xs font-semibold text-[#0B5D47]"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.postProperty}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
