import { requireAdmin } from "@/lib/auth";
import { notFound } from "next/navigation";
import { hotelModules } from "../../modules";

export function generateStaticParams() {
  return hotelModules.filter(({ slug }) => !["maintenance", "billing", "settings"].includes(slug)).map(({ slug }) => ({ module: slug }));
}

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  await requireAdmin();
  const { module } = await params;
  const section = hotelModules.find(({ slug }) => slug === module);

  if (!section) notFound();

  return (

    <section className="panel empty-state">
      <h2>Setup pending</h2>
      <p>{section.setup}</p>
    </section>
  );
}
