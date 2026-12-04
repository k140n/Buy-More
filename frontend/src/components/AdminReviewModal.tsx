"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, FileText, X } from "lucide-react";
import { PropertyItem } from "@/app/page";
import { formatINR } from "@/lib/i18n";

export function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PUBLISHED: "bg-[#DCFCE7] text-[#15803D]",
    APPROVED: "bg-[#DCFCE7] text-[#15803D]",
    PENDING_APPROVAL: "bg-[#FEF3C7] text-[#B45309]",
    UNDER_REVIEW: "bg-[#FEF3C7] text-[#B45309]",
    INFORMATION_REQUIRED: "bg-[#DBEAFE] text-[#1D4ED8]",
    REJECTED: "bg-[#FEE2E2] text-[#B91C1C]",
    SUSPENDED: "bg-[#FEE2E2] text-[#B91C1C]",
    DRAFT: "bg-[#F1F5F9] text-[#475569]",
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${styles[status] || "bg-[#F1F5F9] text-[#475569]"}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

interface Props {
  property: PropertyItem;
  onClose: () => void;
  onDecision: (propId: number, decision: string, reason: string, checklist: Record<string, boolean>) => Promise<void>;
}

export function AdminReviewModal({ property, onClose, onDecision }: Props) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    ownership: Boolean(property.ownership_declared),
    k_rera: Boolean(property.k_rera_number),
    location_price: true,
    no_duplicate: true,
  });

  const submit = async (decision: string) => {
    setBusy(true);
    try {
      const finalReason =
        reason.trim() ||
        (decision === "PUBLISHED"
          ? "All verification checks passed"
          : decision === "INFORMATION_REQUIRED"
          ? "Please upload updated ownership / K-RERA documents"
          : "Listing did not meet verification requirements");
      await onDecision(property.id, decision, finalReason, checklist);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <StatusPill status={property.status} />
              <span className="text-xs text-[#64748B]">Property #{property.id}</span>
              <a
                href={`/properties/${property.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D47] hover:underline"
              >
                {property.status === "PUBLISHED" ? "View Live Page" : "Preview Page"}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <h3 className="font-display font-bold text-lg text-[#0F172A] mt-1">
              {property.localized_contents?.[0]?.title || `Property #${property.id}`}
            </h3>
            <p className="text-xs text-[#475569]">
              {formatINR(property.price_inr)} • {property.district_name} • {property.category} • Lister:{" "}
              <strong>{property.organization_name || property.owner_name}</strong>
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F1F5F9] cursor-pointer">
            <X className="w-5 h-5 text-[#475569]" />
          </button>
        </div>

        {/* Verification Checklist */}
        <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
          <div className="text-xs font-bold text-[#0F172A]">Admin Verification Checklist</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              { key: "ownership", label: "Ownership / Authorization Declared" },
              { key: "k_rera", label: `K-RERA Info (${property.k_rera_number || "Not provided"})` },
              { key: "location_price", label: "Location & Pricing Accurate" },
              { key: "no_duplicate", label: "Duplicate Listing Check Passed" },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2 text-[#334155]">
                <input
                  type="checkbox"
                  checked={checklist[item.key]}
                  onChange={(e) => setChecklist({ ...checklist, [item.key]: e.target.checked })}
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>

        {/* Uploaded Documents */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#0F172A]">
            Submitted Documents ({property.documents?.length || 0})
          </div>
          {property.documents && property.documents.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {property.documents.map((doc) => (
                <a
                  key={doc.id}
                  href={doc.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#ECFDF5] text-[#0B5D47] text-xs font-semibold hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" />
                  View {doc.doc_type}
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#64748B]">No documents uploaded yet.</p>
          )}
        </div>

        {/* Review History */}
        {property.approval_history && property.approval_history.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F172A]">Review History</div>
            <div className="max-h-28 overflow-y-auto space-y-1 text-xs text-[#475569] bg-[#F8FAFC] p-3 rounded-xl border border-[#E2E8F0]">
              {property.approval_history.map((h) => (
                <div key={h.id}>
                  • <strong>{h.to_status}</strong> ({h.reviewed_by_name}): {h.reason || "Updated"}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reason / Note */}
        <div>
          <label className="block text-xs font-bold text-[#0F172A] mb-1">Admin Review Note / Reason</label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain approval, missing documents, or rejection reason..."
            className="w-full px-3 py-2 rounded-[10px] border border-[#E2E8F0] text-sm"
          />
        </div>

        {/* Contextual Actions */}
        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
          {property.status !== "PUBLISHED" && (
            <button
              disabled={busy}
              onClick={() => submit("PUBLISHED")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#0B5D47] hover:bg-[#074434] text-white text-xs font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Approve & Publish
            </button>
          )}
          {property.status !== "INFORMATION_REQUIRED" && (
            <button
              disabled={busy}
              onClick={() => submit("INFORMATION_REQUIRED")}
              className="px-4 py-2 rounded-[10px] border border-[#C88A24] bg-[#FEF8EC] text-[#B45309] text-xs font-semibold cursor-pointer"
            >
              Request More Info
            </button>
          )}
          {property.status === "PUBLISHED" ? (
            <button
              disabled={busy}
              onClick={() => submit("SUSPENDED")}
              className="px-4 py-2 rounded-[10px] bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
            >
              Suspend Listing
            </button>
          ) : (
            property.status !== "REJECTED" && (
              <button
                disabled={busy}
                onClick={() => submit("REJECTED")}
                className="px-4 py-2 rounded-[10px] bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
              >
                Reject
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

