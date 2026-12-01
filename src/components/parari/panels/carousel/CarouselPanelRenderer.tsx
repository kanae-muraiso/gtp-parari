"use client";

import type { ReactNode } from "react";
import type { PanelRendererProps } from "../panelDefinitionTypes";
import type { CarouselPanelData } from "./carouselTypes";

export function CarouselPanelRenderer({
  data,
  renderNestedPanelViewer,
}: PanelRendererProps<CarouselPanelData>) {
  return <CarouselDisplay cards={data.cards} renderCard={card=>renderNestedPanelViewer
    ? renderNestedPanelViewer(card.bodySsot)
    : <div className="whitespace-pre-wrap text-sm leading-7 text-neutral-700">{card.bodySsot}</div>} />;
}

// 2026-12-01 JST — shared carousel layout; public cards contain only display blocks.
export function CarouselDisplay<T extends { id: string }>({cards, renderCard}: {
  cards: T[];
  renderCard: (card: T) => ReactNode;
}) {
  if (cards.length === 0) {
    return null;
  }

  return (
    <div className="w-full overflow-hidden">
      <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
        {cards.map((card) => (
          <article
            key={card.id}
            className="w-[82vw] max-w-[320px] shrink-0 snap-start overflow-hidden rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm md:w-[320px]"
          >
            {renderCard(card)}
          </article>
        ))}
      </div>
    </div>
  );
}
