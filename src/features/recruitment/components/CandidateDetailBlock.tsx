// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { CandidateRow, DepartmentOption, EmployeeOption } from "../types";
import { useState } from "react";
import { activeEntry, LEVEL_LABEL, STATUS_LABEL } from "../utils";
import { BiodataPanel } from "./BiodataPanel";
import { ChecklistPanel } from "./ChecklistPanel";
import { TestModulePanel } from "./TestModulePanel";
import { ScoringPanel } from "./ScoringPanel";
import { InterviewSchedulePanel } from "./InterviewSchedulePanel";
import { LettersAndHirePanel } from "./LettersAndHirePanel";

// ================================================================
// Blok Detail Kandidat: Biodata (FR.HCGA.01.02) / Checklist (FR.HCGA.01.04) /
// Penilaian Interview (FR.HCGA.01.03) + Surat (FR.HCGA.01.05/01.06) + Rekrut jadi Karyawan
// ================================================================
export function CandidateDetailBlock({
  candidate, readOnly, departments, employeeOptions, onMessage, onChanged, onOpenStatusEditor, onOpenEdit, onDelete,
}: {
  candidate: CandidateRow; readOnly: boolean; departments: DepartmentOption[]; employeeOptions: EmployeeOption[];
  onMessage: (m: string) => void; onChanged: () => void;
  onOpenStatusEditor: (row: CandidateRow, status: string, isUpdate?: boolean) => void;
  onOpenEdit: (row: CandidateRow) => void; onDelete: (id: string) => void;
}) {
  const [detailTab, setDetailTab] = useState<"biodata" | "checklist" | "test" | "schedule" | "scoring">("biodata");
  const active = activeEntry(candidate.history);
  // V17.15: Penilaian Interview HARUS tetap terkunci sampai status kandidat
  // pernah diupdate ke "Wawancara" (atau tahap setelahnya) -- supaya alur
  // penilaian interview tidak tumpang tindih dengan tahap screening/test
  // yang belum sampai wawancara. Dicek dari SELURUH riwayat status (bukan
  // hanya status aktif saat ini), supaya tetap terbuka walau kandidat
  // kemudian dipindah ke status lain (mis. "Gagal" setelah sempat wawancara).
  const reachedInterviewStage = candidate.history.some((h) => ["wawancara", "penawaran", "onboarding", "diterima"].includes(h.status));
  // V17.17: Modul Test mengikuti pola kunci yang sama persis -- terkunci
  // sampai status kandidat pernah diupdate ke "Test" (atau tahap setelahnya).
  const reachedTestStage = candidate.history.some((h) => ["test", "wawancara", "penawaran", "onboarding", "diterima"].includes(h.status));

  return (
    <div className="recruit-detail-block" id="recruit-detail-block">
      <div className="recruit-detail-head">
        <div>
          <b>Detail Kandidat — {candidate.candidate_name}</b>
          <small>{LEVEL_LABEL[candidate.position_level]} · {candidate.requisition_title || candidate.department_name || "-"} · Tahap: {STATUS_LABEL[active.status]}</small>
        </div>
        {!readOnly && (
          <div className="employee-row-actions">
            <button className="table-edit" onClick={() => onOpenStatusEditor(candidate, active.status, true)}>Ubah Status / Update Progres</button>
            <button className="table-edit" onClick={() => onOpenEdit(candidate)}>Edit</button>
            <button className="reject-button" onClick={() => onDelete(candidate.id)}>Hapus</button>
          </div>
        )}
      </div>
      <div className="recruit-detail-subtabs">
        <button className={detailTab === "biodata" ? "active" : ""} onClick={() => setDetailTab("biodata")}>Biodata Kandidat</button>
        <button className={detailTab === "checklist" ? "active" : ""} onClick={() => setDetailTab("checklist")}>Checklist Dokumen ({candidate.checklist.filter((c) => c.status === "lengkap").length}/{candidate.checklist.length})</button>
        <button
          className={detailTab === "test" ? "active" : ""}
          disabled={!reachedTestStage}
          title={!reachedTestStage ? 'Terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi "Test"' : undefined}
          onClick={() => reachedTestStage && setDetailTab("test")}
        >
          {!reachedTestStage ? "🔒 " : ""}Modul Test <span className="recruit-hcga-only-tag">HCGA</span>
        </button>
        <button
          className={detailTab === "schedule" ? "active" : ""}
          disabled={!reachedTestStage}
          title={!reachedTestStage ? 'Terkunci sampai status kandidat mencapai "Test"' : undefined}
          onClick={() => reachedTestStage && setDetailTab("schedule")}
        >Jadwal Test / Wawancara <span className="recruit-hcga-only-tag">HCGA</span></button>
        <button
          className={detailTab === "scoring" ? "active" : ""}
          disabled={!reachedInterviewStage}
          title={!reachedInterviewStage ? 'Terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi "Wawancara"' : undefined}
          onClick={() => reachedInterviewStage && setDetailTab("scoring")}
        >
          {!reachedInterviewStage ? "🔒 " : ""}Penilaian Interview <span className="recruit-hcga-only-tag">HCGA</span>
        </button>
      </div>
      {detailTab === "biodata" && <BiodataPanel candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />}
      {detailTab === "checklist" && <ChecklistPanel candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />}
      {detailTab === "test" && (reachedTestStage
        ? <TestModulePanel candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />
        : <div className="recruit-locked-banner">🔒 Modul Test terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi &quot;Test&quot;, supaya alur tidak tumpang tindih dengan tahap sebelumnya.</div>
      )}
      {detailTab === "schedule" && (reachedTestStage
        ? <InterviewSchedulePanel key={candidate.id} candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />
        : <div className="recruit-locked-banner">Jadwal tersedia setelah kandidat mencapai tahap Test.</div>
      )}
      {detailTab === "scoring" && (reachedInterviewStage
        ? <ScoringPanel key={candidate.id} candidate={candidate} readOnly={readOnly} employeeOptions={employeeOptions} onMessage={onMessage} onChanged={onChanged} />
        : <div className="recruit-locked-banner">🔒 Penilaian Interview terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi &quot;Wawancara&quot;, supaya alur tidak tumpang tindih dengan tahap sebelumnya.</div>
      )}

      <div className="recruit-detail-panel">
        <LettersAndHirePanel candidate={candidate} readOnly={readOnly} departments={departments} employeeOptions={employeeOptions} onMessage={onMessage} onChanged={onChanged} />
      </div>
    </div>
  );
}
