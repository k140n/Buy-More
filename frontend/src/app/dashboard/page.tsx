"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Lock,
  PlusCircle,
  ShieldCheck,
  Unlock,
  Wallet,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/Navbar";
import { AdminReviewModal, StatusPill } from "@/components/AdminReviewModal";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatINR } from "@/lib/i18n";
import { PropertyItem } from "@/app/page";

interface EnquiryItem {
  id: number;
  property: number;
  property_title: string;
  district_name: string;
  budget_inr: string;
  message: string;
  otp_verified: boolean;
  status: string;
  is_unlocked: boolean;
  unlock_fee_inr: string;
  buyer_display_name: string;
  buyer_display_phone: string;
  buyer_display_email: string;
}

interface WalletSummary {
  topup_credits_balance: string;
  earned_commissions_balance: string;
  reserved_hold_balance: string;
  is_frozen: boolean;
  ledger_entries: {
    reference_no: string;
    bucket: string;
    entry_type: string;
    amount: string;
    gst_amount: string;
    tds_amount: string;
    source_type: string;
    source_id: string;
    notes: string;
  }[];
}

interface PlanItem {
  id: number;
  name: string;
  target_role: string;
  billing_period: string;
  price_inr: string;
  max_listings: number;
  max_projects: number;
  max_team_members: number;
  featured_slots: number;
}

interface EnquiryRule {
  id: number;
  property_category: string;
  fee_inr: string;
  paid_plan_discount_pct: string;
}

interface FinanceOverview {
  platform_revenue: {
    subscriptions_inr: string;
    enquiry_unlocks_inr: string;
    advertising_inr: string;
    platform_commissions_inr: string;
  };
  pass_through_liabilities: { agent_broker_payable_inr: string };
  queues: { pending_property_approvals: number; pending_ad_approvals: number };
}

interface BuilderProject {
  id: number;
  name: string;
  k_rera_project_id: string;
  locality_name: string;
  buildings: {
    id: number;
    name: string;
    floors: {
      id: number;
      floor_number: number;
      units: { id: number; unit_code: string; bhk_label: string; price_inr: string; status: string }[];
    }[];
  }[];
}

export default function DashboardPage() {
  const { user, loading, logout } = useAuth();
  const [tab, setTab] = useState<"overview" | "enquiries" | "wallet" | "listings" | "builder">("overview");
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [activeSub, setActiveSub] = useState<{ id: number; expires_at: string; plan: PlanItem } | null>(null);
  const [adminFinance, setAdminFinance] = useState<FinanceOverview | null>(null);
  const [adminQueue, setAdminQueue] = useState<PropertyItem[]>([]);
  const [myListings, setMyListings] = useState<PropertyItem[]>([]);
  const [enquiryRules, setEnquiryRules] = useState<EnquiryRule[]>([]);
  const [builderProjects, setBuilderProjects] = useState<BuilderProject[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [topupAmt, setTopupAmt] = useState("1000");
  const [queueFilter, setQueueFilter] = useState<"NEEDS_REVIEW" | "INFO_REQUIRED" | "PUBLISHED" | "REJECTED" | "ALL">("NEEDS_REVIEW");
  const [reviewingProp, setReviewingProp] = useState<PropertyItem | null>(null);

  const loadData = async () => {
    if (!user) return;
    apiFetch<WalletSummary>("/wallet/").then(setWallet).catch(() => { });
    apiFetch<{ results: EnquiryItem[] }>("/enquiries/").then((r) => setEnquiries(r.results || [])).catch(() => { });
    apiFetch<PlanItem[]>("/subscriptions/plans/").then(setPlans).catch(() => { });
    apiFetch<{ active_subscription: { id: number; expires_at: string; plan: PlanItem } | null }>("/subscriptions/current/")
      .then((r) => setActiveSub(r.active_subscription))
      .catch(() => setActiveSub(null));
    apiFetch<{ results: PropertyItem[] }>("/properties/?mine=true").then((r) => setMyListings(r.results || [])).catch(() => { });

    if (user.active_role === "ADMIN") {
      apiFetch<FinanceOverview>("/admin/finance-overview/").then(setAdminFinance).catch(() => { });
      apiFetch<{ results: PropertyItem[] }>("/properties/?admin_queue=true")
        .then((r) => setAdminQueue(r.results || []))
        .catch(() => { });
      apiFetch<EnquiryRule[]>("/admin/enquiry-rules/").then(setEnquiryRules).catch(() => { });
    }
    if (user.active_role === "BUILDER" || user.active_role === "ADMIN") {
      apiFetch<BuilderProject[]>("/builder/inventory/").then(setBuilderProjects).catch(() => { });
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.active_role]);

  const handleUnlockEnquiry = async (enquiryId: number) => {
    setToast(null);
    try {
      const res = await apiFetch<{ already_unlocked: boolean; fee_paid_inr: string }>(
        `/enquiries/${enquiryId}/unlock/`,
        { method: "POST" }
      );
      setToast(
        res.already_unlocked
          ? "Enquiry already unlocked for your account/organization."
          : `Enquiry unlocked! ₹${res.fee_paid_inr} deducted from your Wallet.`
      );
      loadData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Unlock failed.");
    }
  };

  const handleTopUp = async () => {
    setToast(null);
    try {
      await apiFetch("/wallet/topup/", {
        method: "POST",
        body: JSON.stringify({ amount: topupAmt, notes: "Dashboard Wallet Top-Up" }),
      });
      setToast(`Credited ₹${topupAmt} to your Top-Up Service Credits bucket.`);
      loadData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Top-up failed.");
    }
  };

  const handleAdminDecision = async (
    propId: number,
    decision: string,
    reason = "Approved by Admin",
    checklist: Record<string, boolean> = {}
  ) => {
    try {
      await apiFetch(`/admin/properties/${propId}/decision/`, {
        method: "POST",
        body: JSON.stringify({ decision, reason, checklist }),
      });
      setToast(`Property #${propId} updated to ${decision}.`);
      loadData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Decision failed.");
    }
  };

  const handleSubscribe = async (planId: number) => {
    try {
      const res = await apiFetch<{ proration_credit_applied_inr: string; net_charged_inr: string }>(
        "/subscriptions/subscribe/",
        { method: "POST", body: JSON.stringify({ plan_id: planId }) }
      );
      setToast(
        `Subscription activated! Proration credit: ₹${res.proration_credit_applied_inr}, Net charged: ₹${res.net_charged_inr}`
      );
      loadData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Subscription failed.");
    }
  };

  const handleMarkClosed = async (propId: number, targetStatus: "SOLD" | "RENTED") => {
    try {
      await apiFetch(`/properties/${propId}/mark-closed/`, {
        method: "POST",
        body: JSON.stringify({ status: targetStatus }),
      });
      setToast(`Property #${propId} marked as ${targetStatus} and removed from public search.`);
      loadData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to update listing status.");
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-[#475569]">Loading portal...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 max-w-md w-full text-center space-y-4">
          <h1 className="font-display text-xl font-bold">Sign in to access your Role Portal</h1>
          <Link href="/login" className="inline-block px-5 py-2.5 rounded-[10px] bg-[#0B5D47] text-white font-semibold text-sm">
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Dark Emerald Sidebar matching Figma Page 3 */}
      <aside className="w-64 bg-[#074434] text-white p-5 hidden md:flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div>
            <Link href="/" className="font-display font-bold text-lg flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#C88A24]" />
              KeraNivas Portal
            </Link>
            <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0B5D47] text-[11px] font-bold">
              {user.active_role} • v1 (5 ROLES)
            </span>
          </div>

          <nav className="space-y-1.5 text-sm">
            {[
              { id: "overview", label: "Overview" },
              {
                id: "enquiries",
                label:
                  user.active_role === "BUYER"
                    ? `Sent Enquiries (${enquiries.length})`
                    : user.active_role === "ADMIN"
                      ? `All Enquiries (${enquiries.length})`
                      : `Enquiry Inbox (${enquiries.length})`,
              },
              ...(user.active_role !== "BUYER" && user.active_role !== "ADMIN"
                ? [{ id: "wallet", label: "Wallet & Subscriptions" }]
                : []),
              ...(user.active_role !== "BUYER"
                ? [{ id: "listings", label: user.active_role === "ADMIN" ? "Approval Queue" : "My Listings" }]
                : []),
              ...(user.active_role === "BUILDER" || user.active_role === "ADMIN"
                ? [{ id: "builder", label: "Builder Unit Matrix" }]
                : []),
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`w-full text-left px-3.5 py-2.5 rounded-[10px] font-medium transition cursor-pointer ${tab === item.id ? "bg-[#0B5D47] text-white font-semibold" : "text-[#D1FAE5] hover:bg-[#0B5D47]/50"
                  }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-4 text-xs text-[#D1FAE5]">
          <div>Signed in as @{user.username}</div>
          <button onClick={logout} className="text-white underline cursor-pointer">
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-8 space-y-6 max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0F172A]">
              {user.first_name || user.username} — {user.active_role} Workspace
            </h1>
            {user.organization && (
              <p className="text-xs text-[#475569] mt-0.5">
                Organization: {user.organization.name} ({user.organization.k_rera_reg_no})
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link href="/" className="px-3 py-2 rounded-[10px] border border-[#E2E8F0] bg-white text-xs font-semibold">
              Public Site
            </Link>
          </div>
        </div>

        {toast && (
          <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#0B5D47] text-[#074434] text-sm font-medium">
            {toast}
          </div>
        )}

        {/* Wallet Quick Strip (Listers only — Buyers & Admin don't use a personal wallet) */}
        {user.active_role !== "BUYER" && user.active_role !== "ADMIN" && wallet && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#074434] text-white">
              <div className="text-xs text-[#D1FAE5]">Top-Up Service Credits (Enquiries / Ads / Subs)</div>
              <div className="font-display text-2xl font-bold mt-1">₹{wallet.topup_credits_balance}</div>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0]">
              <div className="text-xs text-[#475569]">Earned Commissions (Withdrawable)</div>
              <div className="font-display text-2xl font-bold text-[#0B5D47] mt-1">
                ₹{wallet.earned_commissions_balance}
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0]">
              <div className="text-xs text-[#475569]">Reserved / Blocked Holds</div>
              <div className="font-display text-2xl font-bold text-[#0F172A] mt-1">₹{wallet.reserved_hold_balance}</div>
            </div>
          </div>
        )}

        {/* ADMIN OVERVIEW & SEPARATED FINANCE */}
        {tab === "overview" && user.active_role === "ADMIN" && adminFinance && (
          <section className="space-y-4">
            <h2 className="font-display font-semibold text-lg">
              Platform Revenue (Separated from Agent Payables)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-xs text-[#475569]">Subscriptions</div>
                <div className="font-display text-xl font-bold mt-1">₹{adminFinance.platform_revenue.subscriptions_inr}</div>
              </div>
              <div className="p-4 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-xs text-[#475569]">Enquiry Unlocks (Wallet)</div>
                <div className="font-display text-xl font-bold text-[#0B5D47] mt-1">
                  ₹{adminFinance.platform_revenue.enquiry_unlocks_inr}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-xs text-[#475569]">Advertising</div>
                <div className="font-display text-xl font-bold mt-1">₹{adminFinance.platform_revenue.advertising_inr}</div>
              </div>
              <div className="p-4 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-xs text-[#B45309]">Agent Payable (Liability)</div>
                <div className="font-display text-xl font-bold text-[#B45309] mt-1">
                  ₹{adminFinance.pass_through_liabilities.agent_broker_payable_inr}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
              <h3 className="font-display font-semibold text-base">
                Admin Enquiry Unlock Pricing Rules (Pay-Per-Enquiry)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F1F5F9] text-xs text-[#475569]">
                    <tr>
                      <th className="p-2.5 rounded-l-lg">Category</th>
                      <th className="p-2.5">Base Unlock Fee</th>
                      <th className="p-2.5 rounded-r-lg">Paid Plan Discount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {enquiryRules.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2.5 font-medium">{r.property_category || "Default"}</td>
                        <td className="p-2.5 font-semibold text-[#0B5D47]">₹{r.fee_inr}</td>
                        <td className="p-2.5 text-[#475569]">{r.paid_plan_discount_pct}% off on Paid Plans</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* MASKED ENQUIRY INBOX + PAY-TO-UNLOCK VIA WALLET */}
        {(tab === "overview" || tab === "enquiries") && (
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-lg">
                  {user.active_role === "BUYER"
                    ? "My Sent Enquiries"
                    : "Enquiry Inbox — Masked Preview & Wallet Unlock"}
                </h2>
                <p className="text-xs text-[#475569]">
                  {user.active_role === "BUYER"
                    ? "Your phone & email stay masked until the verified lister unlocks your enquiry."
                    : "Click Unlock to deduct the Admin-set enquiry fee from your Wallet once and reveal buyer details."}
                </p>
              </div>
            </div>

            {enquiries.length === 0 ? (
              <p className="text-sm text-[#64748B]">No enquiries yet.</p>
            ) : (
              <div className="space-y-3">
                {enquiries.map((enq) => (
                  <div
                    key={enq.id}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${enq.is_unlocked
                      ? "bg-[#F8FAFC] border-[#E2E8F0]"
                      : "bg-[#FEF8EC] border-[#C88A24]"
                      }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-semibold text-sm text-[#0F172A]">
                          {enq.property_title} ({enq.district_name})
                        </span>
                        {enq.otp_verified && (
                          <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[11px] font-semibold">
                            OTP Verified ✓
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#0B5D47] flex items-center gap-2">
                        {enq.is_unlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-[#B45309]" />}
                        <span>
                          {enq.buyer_display_name} • {enq.buyer_display_phone} • {enq.buyer_display_email}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569]">
                        Budget: {formatINR(enq.budget_inr || "0")} — &ldquo;{enq.message}&rdquo;
                      </p>
                    </div>

                    {enq.is_unlocked ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-semibold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Unlocked Permanently
                      </span>
                    ) : (
                      <button
                        onClick={() => handleUnlockEnquiry(enq.id)}
                        className="px-4 py-2.5 rounded-[10px] bg-[#C88A24] hover:bg-[#B45309] text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Unlock Contact — ₹{enq.unlock_fee_inr}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ADMIN PROPERTY APPROVAL QUEUE OR MY LISTINGS */}
        {user.active_role !== "BUYER" &&
          (tab === "listings" || (tab === "overview" && user.active_role === "ADMIN")) && (() => {
            const isAdmin = user.active_role === "ADMIN";
            const counts = {
              NEEDS_REVIEW: adminQueue.filter((x) => ["PENDING_APPROVAL", "UNDER_REVIEW"].includes(x.status)).length,
              INFO_REQUIRED: adminQueue.filter((x) => x.status === "INFORMATION_REQUIRED").length,
              PUBLISHED: adminQueue.filter((x) => x.status === "PUBLISHED").length,
              REJECTED: adminQueue.filter((x) => ["REJECTED", "SUSPENDED"].includes(x.status)).length,
              ALL: adminQueue.length,
            };
            const visibleItems = isAdmin
              ? adminQueue.filter((x) => {
                if (queueFilter === "NEEDS_REVIEW") return ["PENDING_APPROVAL", "UNDER_REVIEW"].includes(x.status);
                if (queueFilter === "INFO_REQUIRED") return x.status === "INFORMATION_REQUIRED";
                if (queueFilter === "PUBLISHED") return x.status === "PUBLISHED";
                if (queueFilter === "REJECTED") return ["REJECTED", "SUSPENDED"].includes(x.status);
                return true;
              })
              : myListings;

            return (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display font-semibold text-lg">
                    {isAdmin ? "Mandatory Property Approval Queue" : "My Properties & Admin Verification Status"}
                  </h2>
                  {!isAdmin && (
                    <Link
                      href="/dashboard/listings/new"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B5D47] hover:bg-[#074434] text-white text-xs font-semibold"
                    >
                      + Post New Property
                    </Link>
                  )}
                  {isAdmin && (
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "NEEDS_REVIEW", label: `Needs Review (${counts.NEEDS_REVIEW})` },
                          { id: "INFO_REQUIRED", label: `Waiting on Lister (${counts.INFO_REQUIRED})` },
                          { id: "PUBLISHED", label: `Published (${counts.PUBLISHED})` },
                          { id: "REJECTED", label: `Rejected (${counts.REJECTED})` },
                          { id: "ALL", label: `All (${counts.ALL})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setQueueFilter(f.id)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${queueFilter === f.id
                            ? "bg-[#0B5D47] text-white"
                            : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]"
                            }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {visibleItems.length === 0 ? (
                  <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-[#64748B]">
                    {isAdmin
                      ? "No listings in this queue tab. Switch tabs above to view Waiting on Lister or Published listings."
                      : "You have no property listings yet."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleItems.map((p) => (
                      <div
                        key={p.id}
                        className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3.5">
                          {p.images && p.images[0] && (
                            <img
                              src={p.images[0].image_url}
                              alt={p.localized_contents?.[0]?.title || "Property"}
                              className="w-20 h-16 rounded-lg object-cover border border-[#E2E8F0] shrink-0 hidden sm:block"
                            />
                          )}
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={`/properties/${p.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="font-display font-semibold text-sm text-[#0F172A] hover:text-[#0B5D47] hover:underline inline-flex items-center gap-1"
                              >
                                {p.localized_contents?.[0]?.title || `Property #${p.id}`} — {formatINR(p.price_inr)}
                                <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" />
                              </a>
                              <StatusPill status={p.status} />
                            </div>
                            <div className="text-xs text-[#475569]">
                              {p.district_name} • {p.category} • Lister:{" "}
                              <strong>{p.organization_name || p.owner_name}</strong> •{" "}
                              {p.documents?.length || 0} Doc(s)
                            </div>
                            {p.admin_feedback && (
                              <div
                                className={`text-xs ${p.status === "PUBLISHED"
                                  ? "text-[#15803D]"
                                  : p.status === "INFORMATION_REQUIRED"
                                    ? "text-[#1D4ED8]"
                                    : "text-[#B91C1C]"
                                  }`}
                              >
                                {p.status === "PUBLISHED" ? "Verified: " : "Admin Note: "}
                                {p.admin_feedback}
                              </div>
                            )}
                          </div>
                        </div>

                        {isAdmin ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`/properties/${p.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#0B5D47]"
                            >
                              {p.status === "PUBLISHED" ? "View Live" : "Preview"}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              onClick={() => setReviewingProp(p)}
                              className="px-4 py-2 rounded-lg bg-[#0B5D47] hover:bg-[#074434] text-white text-xs font-semibold cursor-pointer"
                            >
                              Review &amp; Decide
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`/properties/${p.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#0B5D47]"
                            >
                              {p.status === "PUBLISHED" ? "View Live" : "Preview"}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            {!["SOLD", "RENTED", "ARCHIVED"].includes(p.status) && (
                              <Link
                                href={`/dashboard/listings/${p.id}/resubmit`}
                                className="px-3.5 py-2 rounded-lg bg-[#0B5D47] hover:bg-[#074434] text-white text-xs font-semibold text-center"
                              >
                                {["INFORMATION_REQUIRED", "REJECTED", "DRAFT"].includes(p.status)
                                  ? "Edit / Resubmit"
                                  : "Edit Listing"}
                              </Link>
                            )}
                            {p.status === "PUBLISHED" && (
                              <button
                                onClick={() => handleMarkClosed(p.id, p.transaction_type === "RENT" ? "RENTED" : "SOLD")}
                                className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#B91C1C] hover:text-[#B91C1C] text-xs font-semibold cursor-pointer"
                              >
                                {p.transaction_type === "RENT" ? "Mark Rented" : "Mark Sold"}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })()}

        {/* BUILDER UNIT INVENTORY */}
        {(tab === "builder" || (tab === "overview" && user.active_role === "BUILDER")) &&
          builderProjects.length > 0 && (
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <h2 className="font-display font-semibold text-lg">
                Builder Inventory: {builderProjects[0].name} ({builderProjects[0].k_rera_project_id})
              </h2>
              {builderProjects[0].buildings.map((b) => (
                <div key={b.id} className="space-y-3">
                  <div className="text-sm font-semibold text-[#0B5D47]">{b.name}</div>
                  {b.floors.map((fl) => (
                    <div key={fl.id} className="flex flex-wrap items-center gap-3">
                      <span className="w-20 text-xs font-semibold text-[#475569]">Floor {fl.floor_number}</span>
                      {fl.units.map((u) => (
                        <div
                          key={u.id}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs"
                        >
                          <strong>{u.unit_code}</strong> • {formatINR(u.price_inr)} •{" "}
                          <span className={u.status === "AVAILABLE" ? "text-[#15803D] font-semibold" : "text-[#B45309]"}>
                            {u.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </section>
          )}

        {/* WALLET TOP-UP, SUBSCRIPTIONS & DOUBLE-ENTRY LEDGER */}
        {tab === "wallet" && wallet && (
          <div className="space-y-6">
            {user.active_role !== "BUYER" && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <h2 className="font-display font-semibold text-lg flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#0B5D47]" /> Add Money to Wallet (Razorpay / Cashfree Flow)
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    value={topupAmt}
                    onChange={(e) => setTopupAmt(e.target.value)}
                    className="px-3.5 py-2 rounded-[10px] border border-[#E2E8F0] text-sm w-40"
                  />
                  <button
                    onClick={handleTopUp}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0B5D47] text-white text-sm font-semibold cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" /> Credit Wallet (Demo Top-Up)
                  </button>
                </div>
              </section>
            )}

            {user.active_role !== "BUYER" && plans.length > 0 && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-semibold text-lg flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#0B5D47]" /> {user.active_role} Subscription Plans (Prorated Upgrades via Wallet)
                  </h2>
                  {activeSub && (
                    <span className="px-3 py-1 rounded-full bg-[#ECFDF5] text-[#0B5D47] text-xs font-semibold">
                      Active: {activeSub.plan.name}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {plans.map((pl) => {
                    const isCurrent = activeSub?.plan.id === pl.id;
                    return (
                      <div
                        key={pl.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${isCurrent
                          ? "border-[#0B5D47] bg-[#ECFDF5]/60 ring-1 ring-[#0B5D47]"
                          : "border-[#E2E8F0] bg-[#F8FAFC]"
                          }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-[#0B5D47]">{pl.target_role} • {pl.billing_period}</div>
                          <div className="font-display font-semibold text-base mt-0.5">{pl.name}</div>
                          <div className="font-display text-xl font-bold mt-1">₹{pl.price_inr}</div>
                          <div className="text-xs text-[#475569] mt-1">
                            Up to {pl.max_listings} listings • {pl.featured_slots} featured slots
                          </div>
                        </div>
                        {isCurrent ? (
                          <span className="w-full text-center py-2 rounded-[10px] bg-[#DCFCE7] text-[#15803D] text-xs font-semibold">
                            Current Active Plan
                          </span>
                        ) : (
                          <button
                            onClick={() => handleSubscribe(pl.id)}
                            className="w-full py-2 rounded-[10px] bg-[#0B5D47] hover:bg-[#074434] text-white text-xs font-semibold cursor-pointer"
                          >
                            Activate / Upgrade via Wallet
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3">
              <h2 className="font-display font-semibold text-lg">Immutable Double-Entry Wallet Ledger</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F1F5F9] text-[#475569]">
                    <tr>
                      <th className="p-2.5">Ref</th>
                      <th className="p-2.5">Source</th>
                      <th className="p-2.5">Bucket</th>
                      <th className="p-2.5">Amount</th>
                      <th className="p-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {wallet.ledger_entries.map((entry) => (
                      <tr key={entry.reference_no}>
                        <td className="p-2.5 font-mono">{entry.reference_no}</td>
                        <td className="p-2.5">{entry.source_type} ({entry.source_id})</td>
                        <td className="p-2.5">{entry.bucket}</td>
                        <td className={`p-2.5 font-semibold ${entry.entry_type === "CREDIT" ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
                          {entry.entry_type === "CREDIT" ? "+" : "-"} ₹{entry.amount}
                        </td>
                        <td className="p-2.5 text-[#475569]">{entry.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
      {reviewingProp && (
        <AdminReviewModal
          property={reviewingProp}
          onClose={() => setReviewingProp(null)}
          onDecision={handleAdminDecision}
        />
      )}
    </div>
  );
}

