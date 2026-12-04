"use client";

import Link from "next/link";
import { Building2, LogOut, UserCircle2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { DICT, Lang } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { lang, setLang } = useAuth();
  const options: { code: Lang; label: string }[] = [
    { code: "en", label: "EN" },
    { code: "ml", label: "മലയാളം" },
    { code: "hi", label: "हिन्दी" },
  ];
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] p-1 border border-[#E2E8F0]">
      {options.map((opt) => (
        <button
          key={opt.code}
          onClick={() => setLang(opt.code)}
          className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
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
  const t = DICT[lang];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-7">
          <Link href="/" className="flex items-center gap-2 font-display font-bold text-lg text-[#0B5D47]">
            <Building2 className="w-5 h-5 text-[#C88A24]" />
            <span>{t.brandTag}</span>
          </Link>
          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#475569]">
            {Object.entries(t.categories).map(([key, val]) => (
              <button
                key={key}
                onClick={() => onCategorySelect?.(key)}
                className="hover:text-[#0B5D47] transition cursor-pointer"
              >
                {val.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link
            href={user ? "/dashboard/listings/new" : "/login"}
            className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-[10px] border border-[#E2E8F0] text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            {t.postProperty}
          </Link>
          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0B5D47] text-white text-sm font-semibold hover:bg-[#074434]"
              >
                <UserCircle2 className="w-4 h-4" />
                <span>{t.portal} ({user.active_role})</span>
              </Link>
              <button
                onClick={logout}
                title="Sign out"
                className="p-2 rounded-[10px] border border-[#E2E8F0] text-[#475569] hover:text-[#B91C1C] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center px-4 py-2 rounded-[10px] bg-[#0B5D47] text-white text-sm font-semibold hover:bg-[#074434]"
            >
              {t.signIn}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

