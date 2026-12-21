import type { ApplicationInterview, CandidateApplicationSummary, EmployerApplicationCandidate, EmployerApplicationDetail, EmployerApplicationListItem, CvRecord } from "@sip/shared-types";
import type { ApplicationWithCandidateRelations, ApplicationWithEmployerRelations, CompanyApplicationRow } from "./applications.repository";
import { toJobPostDto } from "../job-posts/job-post.mapper";
import { matchBand } from "../application-automation/application-automation.policy";

function toCvRecord(cv: any): CvRecord {
  return {
    id: cv.id,
    candidateId: cv.candidateId,
    fileUrl: cv.fileUrl,
    fileName: cv.fileName,
    isDefault: cv.isDefault,
    uploadedAt: cv.uploadedAt.toISOString(),
  };
}

export function toCandidateApplicationSummary(app: ApplicationWithCandidateRelations): CandidateApplicationSummary {
  return {
    id: app.id,
    jobPostId: app.jobPostId,
    candidateId: app.candidateId,
    cvId: app.cvId,
    status: app.status,
    coverLetter: app.coverLetter,
    invitationId: app.invitationId,
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
    jobPost: toJobPostDto(app.jobPost as any),
    cv: toCvRecord(app.cv),
  };
}

/** Liệt kê từng trường: thêm trường vào select không tự lộ ra API. */
export function toEmployerApplicationCandidate(candidate: ApplicationWithEmployerRelations["candidate"]): EmployerApplicationCandidate {
  return {
    id: candidate.id,
    fullName: candidate.fullName,
    headline: candidate.headline,
    bio: candidate.bio,
    phone: candidate.phone,
    avatarUrl: candidate.avatarUrl,
    city: candidate.city ? { id: candidate.city.id, name: candidate.city.name } : null,
    user: { id: candidate.user.id, email: candidate.user.email },
    educations: candidate.educations.map((e) => ({
      id: e.id,
      universityName: e.university?.name ?? null,
      majorName: e.major?.name ?? null,
      degree: e.degree,
      startYear: e.startYear,
      endYear: e.endYear,
      isCurrent: e.isCurrent,
    })),
    skills: candidate.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, yearsOfExperience: s.yearsOfExperience })),
    workExperiences: candidate.workExperiences.map((w) => ({
      id: w.id,
      company: w.company,
      position: w.position,
      startDate: w.startDate?.toISOString() ?? null,
      endDate: w.endDate?.toISOString() ?? null,
      isCurrent: w.isCurrent,
    })),
    projects: candidate.projects.map((p) => ({ id: p.id, name: p.name })),
    certificates: candidate.certificates.map((c) => ({ id: c.id, name: c.name, issuer: c.issuer })),
    awards: candidate.awards.map((a) => ({ id: a.id, name: a.name })),
  };
}

export function toEmployerApplicationDetail(app: ApplicationWithEmployerRelations): EmployerApplicationDetail {
  return {
    id: app.id,
    jobPostId: app.jobPostId,
    candidateId: app.candidateId,
    cvId: app.cvId,
    status: app.status,
    coverLetter: app.coverLetter,
    employerNotes: app.employerNotes,
    rating: app.rating,
    invitationId: app.invitationId,
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
    jobPost: toJobPostDto(app.jobPost as any),
    cv: toCvRecord(app.cv),
    invitation: app.invitation ? { id: app.invitation.id, source: app.invitation.source } : null,
    candidate: toEmployerApplicationCandidate(app.candidate),
  };
}

/** Cột `nextInterview*` của dòng thành lịch; thiếu id hoặc giờ thì không có lịch. */
function toNextInterview(row: CompanyApplicationRow): ApplicationInterview | null {
  if (!row.nextInterviewId || !row.nextInterviewAt || !row.nextInterviewMode || !row.nextInterviewCreatedById || !row.nextInterviewCreatedAt) {
    return null;
  }
  return {
    id: row.nextInterviewId,
    scheduledAt: row.nextInterviewAt.toISOString(),
    durationMinutes: row.nextInterviewDurationMinutes ?? 45,
    mode: row.nextInterviewMode,
    location: row.nextInterviewLocation,
    note: row.nextInterviewNote,
    status: "SCHEDULED",
    cancelReason: null,
    createdById: row.nextInterviewCreatedById,
    createdAt: row.nextInterviewCreatedAt.toISOString(),
  };
}

export function toEmployerApplicationListItem(row: CompanyApplicationRow): EmployerApplicationListItem {
  return {
    applicationId: row.applicationId,
    status: row.status,
    appliedAt: row.appliedAt.toISOString(),
    candidate: {
      id: row.candidateId,
      fullName: row.candidateName,
      avatarUrl: row.candidateAvatarUrl,
      universityName: row.universityName,
    },
    jobPost: { id: row.jobPostId, title: row.jobPostTitle, status: row.jobPostStatus },
    awaitingSchedule: row.awaitingSchedule,
    invitation: row.invitationId && row.invitationSource ? { id: row.invitationId, source: row.invitationSource } : null,
    nextInterviewAt: row.nextInterviewAt?.toISOString() ?? null,
    nextInterview: toNextInterview(row),
    lastInterviewAt: row.lastInterviewAt?.toISOString() ?? null,
    skillMatch: {
      requiredMatched: row.requiredMatched,
      requiredTotal: row.requiredTotal,
      optionalMatched: row.optionalMatched,
      optionalTotal: row.optionalTotal,
    },
    matchScore: row.matchScore,
    matchBand: matchBand(row.matchScore, row.matchThreshold, row.rejectSuggestBelowScore),
    changedBySystem: row.changedBySystem,
    needsResult: row.needsResult,
  };
}
