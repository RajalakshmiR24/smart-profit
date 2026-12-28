import { DynamicModuleView } from "@/components/modules/DynamicModuleView";
import { CalendarSpreadView } from "@/components/modules/CalendarSpreadView";
import { MultiLegPriceView } from "@/components/modules/MultiLegPriceView";

export function generateStaticParams() {
  return [
    { slug: "calendar-spread" },
    { slug: "multi-leg-price" },
  ];
}

export default async function StrategiesSubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug === "calendar-spread") return <CalendarSpreadView />;
  if (slug === "multi-leg-price") return <MultiLegPriceView />;
  return <DynamicModuleView slug={`strategies/${slug}`} />;
}

