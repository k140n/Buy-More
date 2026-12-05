"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch } from "./api";
import { Lang } from "./i18n";

export interface UserProfile {
  id: number;
  username: string;
  first_name: string;
  last_name?: string;
  email: string;
  phone: string;
  preferred_language: Lang;
  active_role: "ADMIN" | "AGENT_BROKER" | "BUILDER" | "OWNER" | "BUYER";
  k_rera_agent_no?: string;
  is_kyc_verified?: boolean;
  is_subordinate_agent?: boolean;
  organization?: {
    id: number;
    name: string;
    org_type: string;
    k_rera_reg_no: string;
    gstin?: string;
    logo_url?: string;
    banner_url?: string;
    tagline?: string;
    bio?: string;
    established_year?: number | null;
    completed_projects_count?: number;
    ongoing_projects_count?: number;
    total_sqft_delivered?: string;
    certifications?: string[];
    operating_districts?: string[];
    office_address?: string;
    public_phone?: string;
    public_email?: string;
    website_url?: string;
    is_verified?: boolean;
  } | null;
}

interface AuthCtx {
  user: UserProfile | null;
  lang: Lang;
  setLang: (l: Lang) => void;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const Context = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [lang, setLangState] = useState<Lang>("en");
  const [loading, setLoading] = useState(true);

  const refreshMe = async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("keranivas_access") : null;
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<UserProfile>("/auth/me/");
      setUser(me);
      if (me.preferred_language) setLangState(me.preferred_language);
    } catch {
      localStorage.removeItem("keranivas_access");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const savedLang = localStorage.getItem("keranivas_lang") as Lang | null;
    if (savedLang && ["en", "ml", "hi"].includes(savedLang)) setLangState(savedLang);
    refreshMe();
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem("keranivas_lang", l);
    if (user) {
      apiFetch("/auth/me/", { method: "PATCH", body: JSON.stringify({ preferred_language: l }) }).catch(() => {});
    }
  };

  const login = async (username: string, password: string) => {
    const tokens = await apiFetch<{ access: string; refresh: string }>("/auth/token/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    localStorage.setItem("keranivas_access", tokens.access);
    localStorage.setItem("keranivas_refresh", tokens.refresh);
    await refreshMe();
  };

  const logout = () => {
    localStorage.removeItem("keranivas_access");
    localStorage.removeItem("keranivas_refresh");
    setUser(null);
  };

  return (
    <Context.Provider value={{ user, lang, setLang, loading, login, logout, refreshMe }}>
      {children}
    </Context.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

