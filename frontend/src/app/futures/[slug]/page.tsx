import { DynamicModuleView } from "@/components/modules/DynamicModuleView";

export function generateStaticParams() {
  return [];
}

export default async function FuturesSubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DynamicModuleView slug={`futures/${slug}`} />;
}

