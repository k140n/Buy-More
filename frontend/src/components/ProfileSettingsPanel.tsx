"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2, CheckCircle2, ExternalLink, KeyRound, Save, ShieldCheck, UserCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Lang } from "@/lib/i18n";

export function ProfileSettingsPanel() {
  const { user, refreshMe } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLang, setPreferredLang] = useState<Lang>("en");
  const [kReraAgentNo, setKReraAgentNo] = useState("");

  // Organization / Builder Profile fields
  const [orgName, setOrgName] = useState("");
  const [orgRera, setOrgRera] = useState("");
  const [orgGstin, setOrgGstin] = useState("");
  const [orgTagline, setOrgTagline] = useState("");
  const [orgBio, setOrgBio] = useState("");
  const [orgEstablished, setOrgEstablished] = useState("");
  const [orgCompleted, setOrgCompleted] = useState("0");
  const [orgOngoing, setOrgOngoing] = useState("0");
  const [orgSqftDelivered, setOrgSqftDelivered] = useState("");
  const [orgCertifications, setOrgCertifications] = useState("");
  const [orgDistricts, setOrgDistricts] = useState("");
  const [orgAddress, setOrgAddress] = useState("");
  const [orgPhone, setOrgPhone] = useState("");
  const [orgEmail, setOrgEmail] = useState("");
  const [orgWebsite, setOrgWebsite] = useState("");
  const [orgLogo, setOrgLogo] = useState("");
  const [orgBanner, setOrgBanner] = useState("");

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.first_name || "");
    setLastName(user.last_name || "");
    setEmail(user.email || "");
    setPhone(user.phone || "");
    setPreferredLang(user.preferred_language || "en");
    setKReraAgentNo(user.k_rera_agent_no || "");

    const org = user.organization;
    setOrgName(org?.name || "");
    setOrgRera(org?.k_rera_reg_no || "");
    setOrgGstin(org?.gstin || "");
    setOrgTagline(org?.tagline || "");
    setOrgBio(org?.bio || "");
    setOrgEstablished(org?.established_year ? String(org.established_year) : "");
    setOrgCompleted(org?.completed_projects_count != null ? String(org.completed_projects_count) : "0");
    setOrgOngoing(org?.ongoing_projects_count != null ? String(org.ongoing_projects_count) : "0");
    setOrgSqftDelivered(org?.total_sqft_delivered || "");
    setOrgCertifications((org?.certifications || []).join(", "));
    setOrgDistricts((org?.operating_districts || []).join(", "));
    setOrgAddress(org?.office_address || "");
    setOrgPhone(org?.public_phone || "");
    setOrgEmail(org?.public_email || "");
    setOrgWebsite(org?.website_url || "");
    setOrgLogo(org?.logo_url || "");
    setOrgBanner(org?.banner_url || "");
  }, [user]);

  if (!user) return null;

  const isOrgRole = user.active_role === "AGENT_BROKER" || user.active_role === "BUILDER";
  const canEditOrg = isOrgRole && !user.is_subordinate_agent;
  const initials = `${(firstName || user.username)[0] || "U"}${(lastName || "")[0] || ""}`.toUpperCase();

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileErr(null);

    try {
      const payload: Record<string, unknown> = {
        first_name: firstName,
        last_name: lastName,
        email,
        phone,
        preferred_language: preferredLang,
      };
      if (user?.active_role === "AGENT_BROKER") {
        payload.k_rera_agent_no = kReraAgentNo;
      }
      if (canEditOrg) {
        payload.organization = {
          name: orgName,
          k_rera_reg_no: orgRera,
          gstin: orgGstin,
          tagline: orgTagline,
          bio: orgBio,
          established_year: orgEstablished ? Number(orgEstablished) : null,
          completed_projects_count: orgCompleted ? Number(orgCompleted) : 0,
          ongoing_projects_count: orgOngoing ? Number(orgOngoing) : 0,
          total_sqft_delivered: orgSqftDelivered,
          certifications: orgCertifications
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          operating_districts: orgDistricts
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          office_address: orgAddress,
          public_phone: orgPhone,
          public_email: orgEmail,
          website_url: orgWebsite,
          logo_url: orgLogo,
          banner_url: orgBanner,
        };
      }
      await apiFetch("/auth/me/", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await refreshMe();
      setProfileMsg("Profile details updated successfully.");
    } catch (err) {
      setProfileErr((err as Error).message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);

    if (newPassword.length < 6) {
      setPwErr("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr("New password and confirmation do not match.");
      return;
    }

    setSavingPw(true);
    try {
      await apiFetch("/auth/change-password/", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg("Password updated successfully.");
    } catch (err) {
      setPwErr((err as Error).message);
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Account Summary Header */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0B5D47] text-white font-display font-bold text-xl flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#0F172A]">
              {[firstName, lastName].filter(Boolean).join(" ") || user.username}
            </h2>
            <p className="text-xs text-[#64748B]">
              @{user.username} • Role: <strong className="text-[#0F172A]">{user.active_role}</strong>
              {user.is_subordinate_agent ? " (Subordinate Agent)" : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${
              user.is_kyc_verified ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#FEF3C7] text-[#B45309]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {user.is_kyc_verified ? "KYC Verified" : "KYC Pending"}
          </span>
          {user.organization && (
            <>
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${
                  user.organization.is_verified ? "bg-[#ECFDF5] text-[#0B5D47]" : "bg-[#F1F5F9] text-[#475569]"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                {user.organization.is_verified ? "Verified Organization" : "Org Unverified"}
              </span>
              <Link
                href={`/builders/${user.organization.id}`}
                target="_blank"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#0B5D47]/30 bg-white text-xs font-semibold text-[#0B5D47] hover:bg-[#ECFDF5]"
              >
                View Public Storefront
                <ExternalLink className="w-3 h-3" />
              </Link>
            </>
          )}
        </div>
      </section>

      {/* Personal & Organization Form */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
          <h3 className="font-display font-semibold text-base flex items-center gap-2 text-[#0F172A]">
            <UserCircle2 className="w-4 h-4 text-[#0B5D47]" />
            Personal Details
          </h3>

          {profileMsg && (
            <div className="p-3 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {profileMsg}
            </div>
          )}
          {profileErr && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold">{profileErr}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">First Name</label>
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">Last Name</label>
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98470 00000"
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">Preferred Language</label>
              <select
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value as Lang)}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm bg-white"
              >
                <option value="en">English</option>
                <option value="ml">മലയാളം (Malayalam)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>
            {user.active_role === "AGENT_BROKER" && (
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">K-RERA Agent Reg. No.</label>
                <input
                  value={kReraAgentNo}
                  onChange={(e) => setKReraAgentNo(e.target.value)}
                  placeholder="K-RERA/AG/..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
            )}
          </div>
        </section>

        {isOrgRole && (
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base flex items-center gap-2 text-[#0F172A]">
                <Building2 className="w-4 h-4 text-[#0B5D47]" />
                {user.active_role === "BUILDER"
                  ? "Builder / Developer Public Profile"
                  : "Brokerage / Agency Public Profile"}
              </h3>
              {!canEditOrg && (
                <span className="text-[11px] font-semibold text-[#64748B]">Managed by primary account</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Organization Name</label>
                <input
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  disabled={!canEditOrg}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Org K-RERA Reg. No.</label>
                <input
                  value={orgRera}
                  onChange={(e) => setOrgRera(e.target.value)}
                  disabled={!canEditOrg}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">GSTIN</label>
                <input
                  value={orgGstin}
                  onChange={(e) => setOrgGstin(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="32AAAAA0000A1Z5"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#475569] mb-1">Tagline</label>
                <input
                  value={orgTagline}
                  onChange={(e) => setOrgTagline(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="e.g. Crafting Waterfront Sky Villas & Sustainable Urban Homes Across Kerala"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#475569] mb-1">About / Company Bio</label>
                <textarea
                  rows={3}
                  value={orgBio}
                  onChange={(e) => setOrgBio(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="Share your company story, construction quality, and track record across Kerala..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Established Year</label>
                <input
                  type="number"
                  value={orgEstablished}
                  onChange={(e) => setOrgEstablished(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="e.g. 2004"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Completed Projects</label>
                <input
                  type="number"
                  value={orgCompleted}
                  onChange={(e) => setOrgCompleted(e.target.value)}
                  disabled={!canEditOrg}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Ongoing Projects</label>
                <input
                  type="number"
                  value={orgOngoing}
                  onChange={(e) => setOrgOngoing(e.target.value)}
                  disabled={!canEditOrg}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Total Area Delivered</label>
                <input
                  value={orgSqftDelivered}
                  onChange={(e) => setOrgSqftDelivered(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="e.g. 2.4M sq.ft"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Certifications / Memberships (comma-separated)
                </label>
                <input
                  value={orgCertifications}
                  onChange={(e) => setOrgCertifications(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="e.g. CREDAI Kerala Member, IGBC Green Certified"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Operating Districts (comma-separated)
                </label>
                <input
                  value={orgDistricts}
                  onChange={(e) => setOrgDistricts(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="e.g. Ernakulam, Thiruvananthapuram, Kozhikode"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#475569] mb-1">Headquarters / Office Address</label>
                <input
                  value={orgAddress}
                  onChange={(e) => setOrgAddress(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="e.g. Marine Drive Tower, Shanmugham Road, Kochi - 682031"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Public Sales Phone</label>
                <input
                  value={orgPhone}
                  onChange={(e) => setOrgPhone(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="+91 484 235 0042"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Public Sales Email</label>
                <input
                  type="email"
                  value={orgEmail}
                  onChange={(e) => setOrgEmail(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="projects@skylinekochi.in"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Website URL</label>
                <input
                  value={orgWebsite}
                  onChange={(e) => setOrgWebsite(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Cover Banner URL</label>
                <input
                  value={orgBanner}
                  onChange={(e) => setOrgBanner(e.target.value)}
                  disabled={!canEditOrg}
                  placeholder="/images/properties/skyline-project.jpg"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
            </div>
          </section>
        )}

        <div>
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B5D47] hover:bg-[#074434] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {savingProfile ? "Saving Profile..." : "Save Profile Changes"}
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <h3 className="font-display font-semibold text-base flex items-center gap-2 text-[#0F172A]">
          <KeyRound className="w-4 h-4 text-[#0B5D47]" />
          Security &amp; Password
        </h3>

        {pwMsg && (
          <div className="p-3 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {pwMsg}
          </div>
        )}
        {pwErr && (
          <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold">{pwErr}</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">Confirm New Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPw}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#0F172A] cursor-pointer disabled:opacity-60"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {savingPw ? "Updating..." : "Update Password"}
        </button>
      </form>
    </div>
  );
}
