// Chạy: node --import tsx --test tests/unit/applications/employer-application-detail-mapper.test.ts (từ apps/server)
// Q1 (docs/05-frontend/phases/employer-application-pages/PLAN.md): chi tiết hồ sơ trả cho nhà
// tuyển dụng không được có trường tài khoản của ứng viên (passwordHash, googleId...).
import { test } from "node:test";
import assert from "node:assert/strict";
import { toEmployerApplicationCandidate } from "../../../src/modules/applications/application.mapper";
import {
  EMPLOYER_CANDIDATE_SELECT,
  type ApplicationWithEmployerRelations,
} from "../../../src/modules/applications/applications.repository";

type Candidate = ApplicationWithEmployerRelations["candidate"];

/** Bản ghi như Prisma trả khi còn dùng `include` (có thêm trường tài khoản và cài đặt). */
function leakyCandidate(): Candidate {
  return {
    id: "cand-1",
    userId: "user-1",
    fullName: "Nguyễn Văn A",
    headline: "Sinh viên năm 4",
    bio: null,
    phone: "0901234567",
    avatarUrl: null,
    jobAlertEnabled: true,
    matchRescoreRequestedAt: null,
    city: { id: "city-1", name: "Hà Nội", zipcode: "100000" },
    user: {
      id: "user-1",
      email: "a@example.com",
      passwordHash: "$2b$10$secret",
      googleId: "google-1",
      sessionsRevokedAt: new Date("2026-01-01T00:00:00Z"),
      role: "CANDIDATE",
    },
    educations: [
      {
        id: "edu-1",
        degree: "Cử nhân",
        startYear: 2022,
        endYear: 2026,
        isCurrent: true,
        university: { name: "Đại học A" },
        major: null,
      },
    ],
    skills: [{ skillId: "sk-1", yearsOfExperience: 1.5, skill: { name: "SQL" } }],
    workExperiences: [
      {
        id: "we-1",
        company: "Công ty B",
        position: "Thực tập sinh",
        startDate: new Date("2025-06-01T00:00:00Z"),
        endDate: null,
        isCurrent: true,
      },
    ],
    projects: [{ id: "pr-1", name: "Dự án C" }],
    certificates: [{ id: "ce-1", name: "IELTS", issuer: null }],
    awards: [],
  } as unknown as Candidate;
}

test("select của ứng viên chỉ lấy id và email của tài khoản", () => {
  assert.deepEqual(EMPLOYER_CANDIDATE_SELECT.user, { select: { id: true, email: true } });
});

test("mapper bỏ trường tài khoản và cài đặt, giữ email và số điện thoại", () => {
  const dto = toEmployerApplicationCandidate(leakyCandidate());
  const json = JSON.stringify(dto);
  for (const field of ["passwordHash", "googleId", "sessionsRevokedAt", "role", "userId", "jobAlertEnabled", "matchRescoreRequestedAt", "zipcode"]) {
    assert.ok(!json.includes(field), `không được có ${field}`);
  }
  assert.deepEqual(dto.user, { id: "user-1", email: "a@example.com" });
  assert.equal(dto.phone, "0901234567");
  assert.deepEqual(dto.city, { id: "city-1", name: "Hà Nội" });
});

test("mapper làm phẳng học vấn, kỹ năng và đổi ngày sang ISO", () => {
  const dto = toEmployerApplicationCandidate(leakyCandidate());
  assert.deepEqual(dto.educations, [
    { id: "edu-1", universityName: "Đại học A", majorName: null, degree: "Cử nhân", startYear: 2022, endYear: 2026, isCurrent: true },
  ]);
  assert.deepEqual(dto.skills, [{ skillId: "sk-1", name: "SQL", yearsOfExperience: 1.5 }]);
  assert.equal(dto.workExperiences[0]?.startDate, "2025-06-01T00:00:00.000Z");
  assert.equal(dto.workExperiences[0]?.endDate, null);
  assert.deepEqual(dto.certificates, [{ id: "ce-1", name: "IELTS", issuer: null }]);
});
