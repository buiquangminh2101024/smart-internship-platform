import { isActiveUntil } from "@/lib/job-promotions";
import { Badge } from "@/components/ui/Badge";

/** Huy hiệu "Nổi bật" / "Tuyển gấp" khi còn hiệu lực (AD-30); không có thì không render gì. */
export function JobPromotionBadges({ featuredUntil, urgentUntil }: { featuredUntil: string | null; urgentUntil: string | null }) {
  const featured = isActiveUntil(featuredUntil);
  const urgent = isActiveUntil(urgentUntil);
  if (!featured && !urgent) return null;
  return (
    <>
      {featured ? (
        <Badge tone="brand" icon="star">
          Nổi bật
        </Badge>
      ) : null}
      {urgent ? (
        <Badge tone="danger" icon="zap">
          Tuyển gấp
        </Badge>
      ) : null}
    </>
  );
}
