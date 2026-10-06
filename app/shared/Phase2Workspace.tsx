"use client";
import type { Capabilities } from "../api/hcga.ts";
import RecruitmentModule from "../recruitment/RecruitmentModule";
import HcgaCommandCenterModule from "../hcga/HcgaCommandCenterModule";
import HandoverNoteModule from "../hcga/HandoverNoteModule";
import EmployeeInventoryModule from "../inventory/EmployeeInventoryModule";
import TrainingModule from "../training/TrainingModule";
import TravelModule from "../travel/TravelModule";
import type { Phase2Screen } from "./phase2Screens.ts";

export { phase2Screens, type Phase2Screen } from "./phase2Screens.ts";

export function Phase2Workspace({ screen, caps }: { screen: Phase2Screen; caps: Capabilities }) {
  // Same prop derivation as the legacy page: director views are read-only and
  // HCGA administers; the employee portal views are the self-service variants.
  const admin = caps.hcga && !caps.director;
  if (screen === "recruitment") return <RecruitmentModule admin={admin} director={caps.director} />;
  if (screen === "hcga") return <HcgaCommandCenterModule admin={admin} director={caps.director} />;
  if (screen === "handover") return <HandoverNoteModule />;
  if (screen === "inventory") return <EmployeeInventoryModule />;
  if (screen === "inventoryAdmin") return <EmployeeInventoryModule admin />;
  if (screen === "training") return <TrainingModule admin={admin} director={caps.director} />;
  if (screen === "trainingSelf") return <TrainingModule admin={false} />;
  return <TravelModule admin={admin} director={caps.director} />;
}
