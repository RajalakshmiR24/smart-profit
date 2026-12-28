import { DynamicModuleView } from "@/components/modules/DynamicModuleView";

export function generateStaticParams() {
  return [];
}

export default async function AdvanceChartSubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DynamicModuleView slug={`advance-chart/${slug}`} />;
}

