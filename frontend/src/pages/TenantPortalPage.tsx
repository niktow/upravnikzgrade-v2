interface TenantPortalPageProps {
  title: string;
  description: string;
}

export function TenantPortalPage({ title, description }: TenantPortalPageProps) {
  return (
    <section className="space-y-2 rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-indigo-900">{title}</h2>
      <p className="text-indigo-700">{description}</p>
    </section>
  );
}
