"use client";

import { useEffect, useState } from "react";
import { Building2, Check, Layers, Pencil, Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIndianInput } from "@/lib/i18n";

export interface BuilderUnit {
  id: number;
  unit_code: string;
  bhk_label: string;
  area_sqft?: number;
  price_inr: string;
  status: string;
}

export interface BuilderFloor {
  id: number;
  floor_number: number;
  units: BuilderUnit[];
}

export interface BuilderBuilding {
  id: number;
  name: string;
  floors: BuilderFloor[];
}

export interface BuilderProject {
  id: number;
  name: string;
  k_rera_project_id: string;
  district?: number;
  district_name?: string;
  locality_name: string;
  possession_date?: string;
  is_approved?: boolean;
  summary?: Record<string, number>;
  buildings: BuilderBuilding[];
}

interface DistrictItem {
  id: number;
  name_en: string;
}

const STATUS_STYLES: Record<string, string> = {
  AVAILABLE: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  ON_HOLD: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  BOOKED: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
  SOLD: "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]",
};

export function BuilderInventoryPanel({
  projects,
  onRefresh,
}: {
  projects: BuilderProject[];
  onRefresh: () => Promise<void> | void;
}) {
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [showNewProject, setShowNewProject] = useState(false);

  // New Project form
  const [projName, setProjName] = useState("");
  const [projRera, setProjRera] = useState("");
  const [projDistrict, setProjDistrict] = useState("");
  const [projLocality, setProjLocality] = useState("");
  const [projPossession, setProjPossession] = useState("");
  const [projTower, setProjTower] = useState("Tower A");

  // Edit Project state
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);
  const [editProjName, setEditProjName] = useState("");
  const [editProjRera, setEditProjRera] = useState("");
  const [editProjDistrict, setEditProjDistrict] = useState("");
  const [editProjLocality, setEditProjLocality] = useState("");
  const [editProjPossession, setEditProjPossession] = useState("");

  // Edit Tower state
  const [editingBuildingId, setEditingBuildingId] = useState<number | null>(null);
  const [editBuildingName, setEditBuildingName] = useState("");

  // Inline Tower / Floor / Unit add inputs
  const [towerInputs, setTowerInputs] = useState<Record<number, string>>({});
  const [floorInputs, setFloorInputs] = useState<Record<number, string>>({});
  const [activeFloorForUnit, setActiveFloorForUnit] = useState<number | null>(null);
  const [unitCode, setUnitCode] = useState("");
  const [unitBhk, setUnitBhk] = useState("3 BHK");
  const [unitSqft, setUnitSqft] = useState("");
  const [unitPrice, setUnitPrice] = useState("");

  // Edit Unit state
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);
  const [editingUnitFloorId, setEditingUnitFloorId] = useState<number | null>(null);
  const [editUnitCode, setEditUnitCode] = useState("");
  const [editUnitBhk, setEditUnitBhk] = useState("");
  const [editUnitSqft, setEditUnitSqft] = useState("");
  const [editUnitPrice, setEditUnitPrice] = useState("");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<DistrictItem[]>("/locations/districts/")
      .then(setDistricts)
      .catch(() => {});
  }, []);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/builder/projects/", {
        method: "POST",
        body: JSON.stringify({
          name: projName,
          k_rera_project_id: projRera,
          district: Number(projDistrict),
          locality_name: projLocality,
          possession_date: projPossession,
          initial_building: projTower,
        }),
      });
      setProjName("");
      setProjRera("");
      setProjLocality("");
      setProjPossession("");
      setShowNewProject(false);
      setMsg("Builder project created.");
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function startEditProject(p: BuilderProject) {
    setEditingProjectId(p.id);
    setEditProjName(p.name);
    setEditProjRera(p.k_rera_project_id || "");
    setEditProjDistrict(p.district ? String(p.district) : "");
    setEditProjLocality(p.locality_name || "");
    setEditProjPossession(p.possession_date || "");
  }

  async function handleSaveProject(projectId: number) {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/builder/projects/${projectId}/`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editProjName,
          k_rera_project_id: editProjRera,
          district: editProjDistrict ? Number(editProjDistrict) : undefined,
          locality_name: editProjLocality,
          possession_date: editProjPossession,
        }),
      });
      setEditingProjectId(null);
      setMsg("Project details updated.");
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject(projectId: number, name: string) {
    if (!confirm(`Delete project "${name}" and all its towers, floors, and units?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/projects/${projectId}/`, { method: "DELETE" });
      setMsg(`Deleted project "${name}".`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTower(projectId: number) {
    const name = (towerInputs[projectId] || "").trim();
    if (!name) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/projects/${projectId}/buildings/`, {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setTowerInputs((p) => ({ ...p, [projectId]: "" }));
      setMsg(`Added ${name}.`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameTower(buildingId: number) {
    if (!editBuildingName.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/buildings/${buildingId}/`, {
        method: "PATCH",
        body: JSON.stringify({ name: editBuildingName.trim() }),
      });
      setEditingBuildingId(null);
      setMsg("Tower renamed.");
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTower(buildingId: number, name: string) {
    if (!confirm(`Delete "${name}" and all its floors/units?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/buildings/${buildingId}/`, { method: "DELETE" });
      setMsg(`Deleted ${name}.`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddFloor(buildingId: number) {
    const raw = (floorInputs[buildingId] || "").trim();
    if (!raw) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/buildings/${buildingId}/floors/`, {
        method: "POST",
        body: JSON.stringify({ floor_number: Number(raw) }),
      });
      setFloorInputs((p) => ({ ...p, [buildingId]: "" }));
      setMsg(`Added Floor ${raw}.`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteFloor(floorId: number, floorNumber: number) {
    if (!confirm(`Delete Floor ${floorNumber} and all units on it?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/floors/${floorId}/`, { method: "DELETE" });
      setMsg(`Deleted Floor ${floorNumber}.`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddUnit(floorId: number) {
    if (!unitCode.trim() || !unitSqft || !unitPrice) {
      setErr("Unit code, area (sq.ft), and price are required.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/floors/${floorId}/units/`, {
        method: "POST",
        body: JSON.stringify({
          unit_code: unitCode.trim(),
          bhk_label: unitBhk.trim() || "3 BHK",
          area_sqft: Number(unitSqft),
          price_inr: unitPrice,
          status: "AVAILABLE",
        }),
      });
      setUnitCode("");
      setUnitSqft("");
      setUnitPrice("");
      setActiveFloorForUnit(null);
      setMsg("Unit added to floor.");
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function startEditUnit(floorId: number, u: BuilderUnit) {
    setEditingUnitId(u.id);
    setEditingUnitFloorId(floorId);
    setEditUnitCode(u.unit_code);
    setEditUnitBhk(u.bhk_label);
    setEditUnitSqft(u.area_sqft ? String(u.area_sqft) : "");
    setEditUnitPrice(u.price_inr ? String(Math.trunc(Number(u.price_inr))) : "");
  }

  async function handleSaveUnit(unitId: number) {
    if (!editUnitCode.trim() || !editUnitSqft || !editUnitPrice) {
      setErr("Unit code, area (sq.ft), and price are required.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/units/${unitId}/`, {
        method: "PATCH",
        body: JSON.stringify({
          unit_code: editUnitCode.trim(),
          bhk_label: editUnitBhk.trim(),
          area_sqft: Number(editUnitSqft),
          price_inr: editUnitPrice,
        }),
      });
      setEditingUnitId(null);
      setEditingUnitFloorId(null);
      setMsg("Unit updated.");
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteUnit(unitId: number, code: string) {
    if (!confirm(`Delete unit "${code}"?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/builder/units/${unitId}/`, { method: "DELETE" });
      setMsg(`Deleted unit ${code}.`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUnitStatusChange(unitId: number, status: string) {
    setErr(null);
    try {
      await apiFetch(`/builder/units/${unitId}/`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMsg(`Updated unit status to ${status}.`);
      await onRefresh();
    } catch (error) {
      setErr((error as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold text-lg text-[#0F172A]">
            Builder Projects &amp; Unit Matrix ({projects.length})
          </h2>
          <p className="text-xs text-[#64748B]">
            Manage towers, floors, and real-time unit availability (Available, On Hold, Booked, Sold).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewProject((s) => !s)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B5D47] hover:bg-[#074434] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {showNewProject ? "Close" : "New Project"}
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold">{err}</div>}

      {showNewProject && (
        <form
          onSubmit={handleCreateProject}
          className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 shadow-xs"
        >
          <div className="text-sm font-bold text-[#0F172A]">Create Builder Project</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              placeholder="Project Name *"
              required
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
            />
            <input
              value={projRera}
              onChange={(e) => setProjRera(e.target.value)}
              placeholder="K-RERA Project ID (e.g. K-RERA/PRJ/...)"
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
            />
            <select
              value={projDistrict}
              onChange={(e) => setProjDistrict(e.target.value)}
              required
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs bg-white"
            >
              <option value="">Select District *</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name_en}
                </option>
              ))}
            </select>
            <input
              value={projLocality}
              onChange={(e) => setProjLocality(e.target.value)}
              placeholder="Locality / Area *"
              required
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
            />
            <input
              value={projPossession}
              onChange={(e) => setProjPossession(e.target.value)}
              placeholder="Possession (e.g. Dec 2027)"
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
            />
            <input
              value={projTower}
              onChange={(e) => setProjTower(e.target.value)}
              placeholder="Initial Tower (e.g. Tower A)"
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#0B5D47] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Creating..." : "Create Project"}
          </button>
        </form>
      )}

      {projects.length === 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-xs text-[#64748B]">
          No builder projects yet. Click <strong>+ New Project</strong> to add your first tower and unit matrix.
        </div>
      )}

      {projects.map((proj) => (
        <section key={proj.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
          {editingProjectId === proj.id ? (
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="text-xs font-bold text-[#0F172A]">Edit Project Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={editProjName}
                  onChange={(e) => setEditProjName(e.target.value)}
                  placeholder="Project Name"
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                />
                <input
                  value={editProjRera}
                  onChange={(e) => setEditProjRera(e.target.value)}
                  placeholder="K-RERA Project ID"
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                />
                <select
                  value={editProjDistrict}
                  onChange={(e) => setEditProjDistrict(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                >
                  <option value="">Select District</option>
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name_en}
                    </option>
                  ))}
                </select>
                <input
                  value={editProjLocality}
                  onChange={(e) => setEditProjLocality(e.target.value)}
                  placeholder="Locality"
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                />
                <input
                  value={editProjPossession}
                  onChange={(e) => setEditProjPossession(e.target.value)}
                  placeholder="Possession Date"
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveProject(proj.id)}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-[#0B5D47] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProjectId(null)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h3 className="font-display font-bold text-base text-[#0F172A] flex flex-wrap items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0B5D47]" />
                  {proj.name}
                  {proj.k_rera_project_id && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0B5D47] text-[11px] font-semibold">
                      {proj.k_rera_project_id}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => startEditProject(proj)}
                    title="Edit Project"
                    className="p-1 rounded-lg text-[#475569] hover:text-[#0B5D47] hover:bg-[#ECFDF5] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProject(proj.id, proj.name)}
                    title="Delete Project"
                    className="p-1 rounded-lg text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {proj.locality_name}
                  {proj.district_name ? `, ${proj.district_name}` : ""}
                  {proj.possession_date ? ` • Possession: ${proj.possession_date}` : ""}
                </p>
              </div>
              {proj.summary && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-full bg-[#F0FDF4] text-[#15803D]">
                    Available: {proj.summary.AVAILABLE ?? 0}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#FFFBEB] text-[#B45309]">
                    On Hold: {proj.summary.ON_HOLD ?? 0}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                    Booked: {proj.summary.BOOKED ?? 0}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569]">
                    Sold: {proj.summary.SOLD ?? 0}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Add Tower inline */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={towerInputs[proj.id] || ""}
              onChange={(e) => setTowerInputs((p) => ({ ...p, [proj.id]: e.target.value }))}
              placeholder="New tower name (e.g. Tower B)"
              className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs w-52"
            />
            <button
              type="button"
              onClick={() => handleAddTower(proj.id)}
              disabled={busy}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#0F172A] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Tower
            </button>
          </div>

          {/* Buildings -> Floors -> Units */}
          <div className="space-y-5">
            {proj.buildings.map((b) => (
              <div key={b.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {editingBuildingId === b.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={editBuildingName}
                        onChange={(e) => setEditBuildingName(e.target.value)}
                        className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameTower(b.id)}
                        className="p-1 rounded-lg bg-[#0B5D47] text-white cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBuildingId(null)}
                        className="p-1 rounded-lg border border-[#E2E8F0] bg-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="text-sm font-bold text-[#0B5D47] flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      {b.name}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBuildingId(b.id);
                          setEditBuildingName(b.name);
                        }}
                        title="Rename Tower"
                        className="p-1 rounded text-[#64748B] hover:text-[#0B5D47] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTower(b.id, b.name)}
                        title="Delete Tower"
                        className="p-1 rounded text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={floorInputs[b.id] || ""}
                      onChange={(e) => setFloorInputs((p) => ({ ...p, [b.id]: e.target.value }))}
                      placeholder="Floor #"
                      className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs w-24"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddFloor(b.id)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0B5D47] text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add Floor
                    </button>
                  </div>
                </div>

                {b.floors.length === 0 && (
                  <p className="text-xs text-[#64748B]">No floors added yet.</p>
                )}

                {b.floors.map((fl) => (
                  <div key={fl.id} className="space-y-2 pt-2 border-t border-[#E2E8F0]/70">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="w-24 text-xs font-semibold text-[#475569] shrink-0 flex items-center gap-1">
                        Floor {fl.floor_number}
                        <button
                          type="button"
                          onClick={() => handleDeleteFloor(fl.id, fl.floor_number)}
                          title={`Delete Floor ${fl.floor_number}`}
                          className="p-0.5 rounded text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>

                      {fl.units.map((u) => (
                        <div
                          key={u.id}
                          className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                            STATUS_STYLES[u.status] || "border-[#E2E8F0] bg-white"
                          }`}
                        >
                          <div>
                            <strong>{u.unit_code}</strong> • {u.bhk_label} • {formatINR(u.price_inr)}
                          </div>
                          <select
                            value={u.status}
                            onChange={(e) => handleUnitStatusChange(u.id, e.target.value)}
                            className="rounded-lg border border-black/10 bg-white/90 px-1.5 py-0.5 text-[11px] font-bold text-[#0F172A] cursor-pointer"
                          >
                            <option value="AVAILABLE">AVAILABLE</option>
                            <option value="ON_HOLD">ON_HOLD</option>
                            <option value="BOOKED">BOOKED</option>
                            <option value="SOLD">SOLD</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => startEditUnit(fl.id, u)}
                            title={`Edit ${u.unit_code}`}
                            className="p-1 rounded hover:bg-white/80 text-[#475569] hover:text-[#0B5D47] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUnit(u.id, u.unit_code)}
                            title={`Delete ${u.unit_code}`}
                            className="p-1 rounded hover:bg-white/80 text-[#475569] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => setActiveFloorForUnit(activeFloorForUnit === fl.id ? null : fl.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-[#0B5D47]/40 text-[11px] font-semibold text-[#0B5D47] hover:bg-[#ECFDF5] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add Unit
                      </button>
                    </div>

                    {/* Inline Edit Unit Form */}
                    {editingUnitId !== null && editingUnitFloorId === fl.id && (
                      <div className="ml-0 sm:ml-24 p-3 rounded-xl bg-[#ECFDF5]/60 border border-[#0B5D47]/30 grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                        <input
                          value={editUnitCode}
                          onChange={(e) => setEditUnitCode(e.target.value)}
                          placeholder="Unit Code"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                        />
                        <input
                          value={editUnitBhk}
                          onChange={(e) => setEditUnitBhk(e.target.value)}
                          placeholder="BHK Label"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                        />
                        <input
                          type="number"
                          value={editUnitSqft}
                          onChange={(e) => setEditUnitSqft(e.target.value)}
                          placeholder="Area sq.ft"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatIndianInput(editUnitPrice)}
                          onChange={(e) => setEditUnitPrice(e.target.value.replace(/[^0-9]/g, ""))}
                          placeholder="Price (INR)"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveUnit(editingUnitId)}
                          disabled={busy}
                          className="px-3 py-1.5 rounded-lg bg-[#0B5D47] text-white text-xs font-semibold cursor-pointer"
                        >
                          Save Unit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUnitId(null);
                            setEditingUnitFloorId(null);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Inline Add Unit Form */}
                    {activeFloorForUnit === fl.id && (
                      <div className="ml-0 sm:ml-24 p-3 rounded-xl bg-white border border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                        <input
                          value={unitCode}
                          onChange={(e) => setUnitCode(e.target.value)}
                          placeholder="Unit (e.g. 14C)"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          value={unitBhk}
                          onChange={(e) => setUnitBhk(e.target.value)}
                          placeholder="3 BHK"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="number"
                          value={unitSqft}
                          onChange={(e) => setUnitSqft(e.target.value)}
                          placeholder="Area sq.ft"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatIndianInput(unitPrice)}
                          onChange={(e) => setUnitPrice(e.target.value.replace(/[^0-9]/g, ""))}
                          placeholder="Price (INR)"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddUnit(fl.id)}
                          disabled={busy}
                          className="px-3 py-1.5 rounded-lg bg-[#0B5D47] text-white text-xs font-semibold cursor-pointer"
                        >
                          Save Unit
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
