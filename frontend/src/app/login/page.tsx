"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useAuth } from "@/lib/auth-context";

const DEMO_ACCOUNTS = [
  { username: "admin", role: "ADMIN", label: "Admin", desc: "Approvals, Enquiry Pricing, Finance & Audit" },
  { username: "broker", role: "AGENT_BROKER", label: "Agent / Broker", desc: "Masked Enquiry Unlock, Sub-Agents & Commissions" },
  { username: "builder", role: "BUILDER", label: "Builder / Developer", desc: "Project Units Matrix & Enquiry Unlocks" },
  { username: "owner", role: "OWNER", label: "Property Owner", desc: "My Listings, Approvals & Owner Enquiries" },
  { username: "buyer", role: "BUYER", label: "Buyer / Tenant", desc: "Enquiries, Site Visits & Saved Searches" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleLogin = async (u: string, p: string) => {
    setError(null);
    setBusy(true);
    try {
      await login(u, p);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed. Ensure backend server is running.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-4xl w-full mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-xs space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0F172A]">Sign In to KeraNivas</h1>
            <p className="text-sm text-[#475569] mt-1">5-Role v1 Kerala Real Estate Portal</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(username, password);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. broker"
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
                required
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-[10px] bg-[#0B5D47] hover:bg-[#074434] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
            >
              {busy ? "Signing in..." : "Sign In"}
            </button>
          </form>
          {error && <div className="p-3 rounded-lg bg-[#FEE2E2] text-[#B91C1C] text-xs">{error}</div>}
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 text-[#0B5D47] font-display font-semibold">
            <ShieldCheck className="w-5 h-5" />
            <span>Quick Demo Login (All 5 Active Roles)</span>
          </div>
          <p className="text-xs text-[#475569]">
            Click any role below to sign in instantly (password: <code>demo1234</code>):
          </p>
          <div className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                disabled={busy}
                onClick={() => handleLogin(acc.username, "demo1234")}
                className="w-full text-left p-3.5 rounded-xl border border-[#E2E8F0] hover:border-[#0B5D47] hover:bg-[#ECFDF5]/40 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-semibold text-sm text-[#0F172A]">{acc.label}</span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0B5D47]">
                    @{acc.username}
                  </span>
                </div>
                <div className="text-xs text-[#475569] mt-0.5">{acc.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

