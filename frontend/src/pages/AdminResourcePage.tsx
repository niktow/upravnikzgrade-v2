import { useParams } from "react-router-dom";

type AdminPageMode = "list" | "create" | "edit" | "custom";

interface AdminResourcePageProps {
  title: string;
  mode: AdminPageMode;
  description?: string;
}

const modeLabel: Record<AdminPageMode, string> = {
  list: "Pregled",
  create: "Kreiranje",
  edit: "Izmena",
  custom: "Alat",
};

export function AdminResourcePage({ title, mode, description }: AdminResourcePageProps) {
  const { id } = useParams();

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-600">
          {modeLabel[mode]} ekran je prebacen u React i spreman za dalje vezivanje logike.
        </p>
      </div>

      {description ? (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{description}</p>
      ) : null}

      {mode === "edit" ? (
        <p className="text-sm text-slate-600">
          Trenutni zapis: <span className="font-medium text-slate-900">{id ?? "-"}</span>
        </p>
      ) : null}
    </section>
  );
}
