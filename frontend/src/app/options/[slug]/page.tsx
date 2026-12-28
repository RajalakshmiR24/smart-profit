import { DynamicModuleView } from "@/components/modules/DynamicModuleView";

export function generateStaticParams() {
  return [];
}

export default async function OptionsSubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DynamicModuleView slug={`options/${slug}`} />;
}

