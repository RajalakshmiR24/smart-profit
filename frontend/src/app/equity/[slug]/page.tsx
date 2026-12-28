import { DynamicModuleView } from "@/components/modules/DynamicModuleView";
import { EquityPreOpenView } from "@/components/modules/EquityPreOpenView";
import { EquityOpenHighLowView } from "@/components/modules/EquityOpenHighLowView";
import { IndexContributionView } from "@/components/modules/IndexContributionView";
import { SectorStatsView } from "@/components/modules/SectorStatsView";
import { SectorHeatmapView } from "@/components/modules/SectorHeatmapView";
import { EquityReturnsView } from "@/components/modules/EquityReturnsView";
import { DeliveryDataView } from "@/components/modules/DeliveryDataView";
import { AnnouncementView } from "@/components/modules/AnnouncementView";

export function generateStaticParams() {
  return [
    { slug: "pre-open-market" },
    { slug: "open-high-low" },
    { slug: "index-contribution" },
    { slug: "sector-stats" },
    { slug: "sector-heatmap" },
    { slug: "equity-returns" },
    { slug: "delivery-data" },
    { slug: "announcement" },
  ];
}

export default async function EquitySubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug === "pre-open-market") return <EquityPreOpenView />;
  if (slug === "open-high-low") return <EquityOpenHighLowView />;
  if (slug === "index-contribution") return <IndexContributionView />;
  if (slug === "sector-stats") return <SectorStatsView />;
  if (slug === "sector-heatmap") return <SectorHeatmapView />;
  if (slug === "equity-returns") return <EquityReturnsView />;
  if (slug === "delivery-data") return <DeliveryDataView />;
  if (slug === "announcement") return <AnnouncementView />;
  return <DynamicModuleView slug={`equity/${slug}`} />;
}

