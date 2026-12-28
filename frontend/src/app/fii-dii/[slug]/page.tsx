import { DynamicModuleView } from "@/components/modules/DynamicModuleView";
import { FiiDiiCapitalMarketView } from "@/components/modules/FiiDiiCapitalMarketView";
import { FiiDerivativeStatsView } from "@/components/modules/FiiDerivativeStatsView";
import { ParticipantWiseOiView } from "@/components/modules/ParticipantWiseOiView";
import { FiiLongShortRatioView } from "@/components/modules/FiiLongShortRatioView";

export function generateStaticParams() {
  return [
    { slug: "capital-market" },
    { slug: "derivative-stats" },
    { slug: "participant-wise-oi" },
    { slug: "long-short-ratio" },
  ];
}

export default async function FiiDiiSubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug === "capital-market") return <FiiDiiCapitalMarketView />;
  if (slug === "derivative-stats") return <FiiDerivativeStatsView />;
  if (slug === "participant-wise-oi") return <ParticipantWiseOiView />;
  if (slug === "long-short-ratio") return <FiiLongShortRatioView />;
  return <DynamicModuleView slug={`fii-dii/${slug}`} />;
}

