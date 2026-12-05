import type { ClassProduct } from "./classProduct";
import type { SchoolClass } from "./classes";

type OfferRoute = "direct" | "briefing" | null | undefined;

/** A single-course offer inherits its route from the course design when one is saved. */
export function classRecruitmentOfferRoute(
  offer: { class_ids?: string[]; route_override?: OfferRoute },
  classes: Pick<SchoolClass, "id" | "product_id">[],
  products: Pick<{ id: string; design: ClassProduct }, "id" | "design">[],
  fallback: "direct" | "briefing",
): "direct" | "briefing" {
  const offerClassIds = offer.class_ids ?? [];
  const linkedClasses = classes.filter(item => offerClassIds.includes(item.id));
  const productIds = new Set(linkedClasses.flatMap(item => item.product_id ? [item.product_id] : []));
  const belongsToOneProduct = linkedClasses.length === offerClassIds.length && productIds.size === 1;
  if (belongsToOneProduct) {
    const product = products.find(item => item.id === [...productIds][0]);
    const route = product?.design.applicationRoute;
    if (route) return route === "briefing_then_apply" ? "briefing" : "direct";
  }
  return offer.route_override ?? fallback;
}
