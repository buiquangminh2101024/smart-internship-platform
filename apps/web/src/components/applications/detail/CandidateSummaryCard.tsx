import Link from "next/link";
import type { ReactNode } from "react";
import type { CvRecord, EmployerApplicationCandidate } from "@sip/shared-types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";

const SKILLS_VISIBLE = 12;

function Row({ icon, label, children }: { icon: string; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="flex w-28 shrink-0 items-center gap-1.5 self-start text-[13px] text-text-muted sm:w-32">
        <Icon name={icon} size={14} />
        {label}
      </dt>
      <dd className="min-w-0 text-text-strong [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function yearRange(start: number | null, end: number | null, current: boolean): string | null {
  if (current) return start ? `${start} – nay` : "Đang học";
  if (start && end) return `${start} – ${end}`;
  return end ? String(end) : start ? String(start) : null;
}

/**
 * Thẻ "Ứng viên" (employer-application-pages 6.2): liên hệ, học vấn gần nhất, kỹ năng, kinh
 * nghiệm. Mục trống thì không có dòng. Có số điện thoại vì ứng viên đã nộp hồ sơ cho công ty (Q4).
 */
export function CandidateSummaryCard({ candidate }: { candidate: EmployerApplicationCandidate }) {
  const education = candidate.educations[0];
  const educationText = education
    ? [education.universityName, education.majorName, yearRange(education.startYear, education.endYear, education.isCurrent)]
        .filter(Boolean)
        .join(" · ")
    : "";
  const work = candidate.workExperiences;
  const skills = candidate.skills.slice(0, SKILLS_VISIBLE);
  const moreSkills = candidate.skills.length - skills.length;
  const extras = [
    candidate.projects.length > 0 ? `${candidate.projects.length} dự án` : null,
    candidate.certificates.length > 0 ? `${candidate.certificates.length} chứng chỉ` : null,
    candidate.awards.length > 0 ? `${candidate.awards.length} giải thưởng` : null,
  ].filter(Boolean);

  return (
    <Card as="section" padding="sm" aria-labelledby="candidate-summary-title" className="flex flex-col gap-4 sm:p-6">
      <div className="flex flex-col gap-0.5">
        <h2 id="candidate-summary-title" className="text-base font-bold text-text-strong">
          Ứng viên
        </h2>
        {candidate.headline ? <p className="text-text-muted">{candidate.headline}</p> : null}
      </div>

      <dl className="flex flex-col gap-2.5">
        <Row icon="mail" label="Email">
          <a href={`mailto:${candidate.user.email}`} className="font-medium text-brand-700 hover:underline">
            {candidate.user.email}
          </a>
        </Row>
        {candidate.phone ? (
          <Row icon="phone" label="Số điện thoại">
            <a href={`tel:${candidate.phone}`} className="font-num font-medium text-brand-700 tabular-nums hover:underline">
              {candidate.phone}
            </a>
          </Row>
        ) : null}
        {candidate.city ? (
          <Row icon="map-pin" label="Thành phố">
            {candidate.city.name}
          </Row>
        ) : null}
        {educationText ? (
          <Row icon="graduation-cap" label="Học vấn">
            {educationText}
          </Row>
        ) : null}
        {work.length > 0 ? (
          <Row icon="briefcase" label="Kinh nghiệm">
            {work[0]!.position} · {work[0]!.company}
            {work.length > 1 ? <span className="text-text-muted"> và {work.length - 1} nơi khác</span> : null}
          </Row>
        ) : null}
        {extras.length > 0 ? (
          <Row icon="folder-kanban" label="Khác">
            {extras.join(" · ")}
          </Row>
        ) : null}
      </dl>

      {skills.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-text-muted">Kỹ năng</h3>
          <ul className="flex flex-wrap gap-1.5">
            {skills.map((skill) => (
              <li
                key={skill.skillId}
                className="rounded-full border border-border-subtle bg-surface-page px-2.5 py-0.5 text-[13px] text-text-strong"
              >
                {skill.name}
              </li>
            ))}
            {moreSkills > 0 ? <li className="px-1 py-0.5 text-[13px] text-text-muted">+{moreSkills}</li> : null}
          </ul>
        </div>
      ) : null}

      <Link
        href={`/employer/candidates/${candidate.id}`}
        className="w-fit font-semibold text-brand-700 hover:underline"
      >
        Xem hồ sơ đầy đủ →
      </Link>
    </Card>
  );
}

/** Thẻ "Thư xin việc và CV". */
export function CoverLetterCard({ coverLetter, cv }: { coverLetter: string | null; cv: CvRecord }) {
  return (
    <Card as="section" padding="sm" aria-labelledby="cover-letter-title" className="flex flex-col gap-3 sm:p-6">
      <h2 id="cover-letter-title" className="text-base font-bold text-text-strong">
        Thư xin việc và CV
      </h2>
      {coverLetter?.trim() ? (
        <Card tone="sunken" padding="sm" className="whitespace-pre-wrap shadow-none">
          {coverLetter}
        </Card>
      ) : (
        <p className="text-text-muted">Ứng viên không gửi thư xin việc.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle px-3 py-2.5">
        <span className="flex min-w-0 items-center gap-2 font-medium text-text-strong">
          <Icon name="file-text" size={18} className="shrink-0 text-text-muted" />
          <span className="break-all">{cv.fileName}</span>
        </span>
        <Button as="a" href={cv.fileUrl} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm" icon="external-link">
          <span>
            Mở CV<span className="sr-only"> (mở trong thẻ mới)</span>
          </span>
        </Button>
      </div>
    </Card>
  );
}
