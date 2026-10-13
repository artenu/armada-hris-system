"use client";
import type { Capabilities } from "../lib/api/hcga.ts";
import RecruitmentModule from "../features/recruitment/RecruitmentModule";
import HcgaCommandCenterModule from "../features/hcga/HcgaCommandCenterModule";
import HandoverNoteModule from "../features/hcga/HandoverNoteModule";
import EmployeeInventoryModule from "../features/inventory/EmployeeInventoryModule";
import TrainingModule from "../features/training/TrainingModule";
import TravelModule from "../features/travel/TravelModule";
import KpiModule from "../features/kpi/KpiModule";
import AssessmentModule from "../features/assessment/AssessmentModule";
import OrgAssessmentModule from "../features/assessment/OrgAssessmentModule";
import FleetModule from "../features/fleet/FleetModule";
import OfficeVehicleModule from "../features/office-vehicle/OfficeVehicleModule";
import { useEffect, useState } from "react";
import { fleet } from "../features/fleet/api/fleet.ts";
import type { Phase2Screen } from "./navigation/phase2Screens.ts";
import { adminPortalActive, type PortalMode } from "./navigation/portalMode.ts";

export { phase2Screens, type Phase2Screen } from "./navigation/phase2Screens.ts";

export function Phase2Workspace({ screen, caps, portal = "admin" }: { screen: Phase2Screen; caps: Capabilities; portal?: PortalMode }) {
  // Same prop derivation as the legacy page: director views are read-only and
  // HCGA administers; the employee portal views are the self-service variants.
  const admin = caps.hcga && !caps.director;
  // Modules reachable from both portals follow V17's `!isEmployeePortal` (LegacyHome.tsx:6555-6571).
  const adminPortal = adminPortalActive(portal, caps);
  const portalAdmin = admin && adminPortal;
  const portalDirector = caps.director && adminPortal;
  if (screen === "recruitment") return <RecruitmentModule admin={admin} director={caps.director} />;
  if (screen === "hcga") return <HcgaCommandCenterModule admin={admin} director={caps.director} />;
  if (screen === "handover") return <HandoverNoteModule />;
  if (screen === "inventory") return <EmployeeInventoryModule />;
  if (screen === "inventoryAdmin") return <EmployeeInventoryModule admin />;
  if (screen === "training") return <TrainingModule admin={portalAdmin} director={portalDirector} />;
  if (screen === "trainingSelf") return <TrainingModule admin={false} />;
  if (screen === "kpi") return <KpiModule admin={admin} director={caps.director} />;
  if (screen === "kpiSelf") return <KpiModule />;
  if (screen === "assessment") return <AssessmentModule admin={admin} director={caps.director} />;
  if (screen === "assessmentSelf") return <AssessmentModule />;
  if (screen === "orgAssessment") return <OrgAssessmentModule admin={admin} director={caps.director} />;
  if (screen === "orgAssessmentSelf") return <OrgAssessmentModule />;
  if (screen === "fleet") return <FleetScreen caps={caps} canManageAccess={caps.hcga && adminPortal} />;
  if (screen === "officeVehicle") return <OfficeVehicleModule admin={portalAdmin} director={portalDirector} />;
  return <TravelModule admin={portalAdmin} director={portalDirector} />;
}

// Legacy page passed the HCGA employee directory for the access-grant picker;
// the standalone shell loads the fleet-scoped employee options from Node.
function FleetScreen({ caps, canManageAccess }: { caps: Capabilities; canManageAccess: boolean }) {
  const [employees, setEmployees] = useState<Array<{ id: string; full_name: string; employee_no: string; position: string }>>([]);
  useEffect(() => {
    if (!canManageAccess) return;
    let active = true;
    fleet.employeeOptions().then(({ data }) => { if (active && Array.isArray(data)) setEmployees(data.map((row: { id: string; full_name: string; employee_no: string; position: string | null }) => ({ ...row, position: row.position ?? "" }))); });
    return () => { active = false; };
  }, [canManageAccess]);
  return <FleetModule readOnly={caps.director} canManageAccess={canManageAccess} employeeDirectory={employees} />;
}
