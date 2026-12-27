import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name?: string;
  title?: string;
}

interface InspectionOptionsResponse {
  data: {
    communities: OptionItem[];
    documents: OptionItem[];
  };
}

interface InspectionPayload {
  housing_community_id: string;
  inspection_type: "fire_safety" | "electrical" | "gas" | "elevator" | "lightning" | "chimney" | "building" | "health" | "other";
  conducted_by: string;
  scheduled_at: string;
  conducted_at: string;
  status: "scheduled" | "completed" | "passed" | "failed" | "cancelled";
  document_id: string;
  findings: string;
}

interface InspectionResponse {
  data: {
    id: number;
    housing_community_id: number;
    inspection_type: InspectionPayload["inspection_type"];
    conducted_by: string;
    scheduled_at: string | null;
    conducted_at: string | null;
    status: InspectionPayload["status"];
    document_id: number | null;
    findings: string | null;
  };
}

const defaultForm: InspectionPayload = {
  housing_community_id: "",
  inspection_type: "fire_safety",
  conducted_by: "",
  scheduled_at: "",
  conducted_at: "",
  status: "scheduled",
  document_id: "",
  findings: "",
};

interface InspectionFormPageProps {
  mode: "create" | "edit";
}

export function InspectionFormPage({ mode }: InspectionFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<InspectionPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["inspection-options"],
    queryFn: () => apiGet<InspectionOptionsResponse>("/admin/inspections/options"),
  });

  const editQuery = useQuery({
    queryKey: ["inspection", id],
    queryFn: () => apiGet<InspectionResponse>(`/admin/inspections/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        inspection_type: data.inspection_type,
        conducted_by: data.conducted_by,
        scheduled_at: data.scheduled_at ?? "",
        conducted_at: data.conducted_at ?? "",
        status: data.status,
        document_id: data.document_id ? String(data.document_id) : "",
        findings: data.findings ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: InspectionPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        scheduled_at: payload.scheduled_at || null,
        conducted_at: payload.conducted_at || null,
        document_id: payload.document_id ? Number(payload.document_id) : null,
        findings: payload.findings || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/inspections/${id}`, normalized);
      }

      return apiPost("/admin/inspections", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["inspections"] });
      navigate("/admin/inspekcije", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof InspectionPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    mutation.mutate(form);
  };

  if (optionsQuery.isLoading || (mode === "edit" && editQuery.isLoading)) {
    return <p className="text-sm text-slate-500">Učitavanje podataka...</p>;
  }

  if (optionsQuery.isError || (mode === "edit" && editQuery.isError)) {
    return <p className="text-sm text-red-600">Greška pri ucitavanju podataka za formu.</p>;
  }

  const options = optionsQuery.data?.data;
  if (!options) {
    return <p className="text-sm text-red-600">Nedostaju opcije za formu.</p>;
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Nova inspekcija" : "Izmena inspekcije"}</h2>
        <Link to="/admin/inspekcije" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Stambena zajednica *</span><select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="">Izaberi...</option>{options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Tip inspekcije *</span><select value={form.inspection_type} onChange={handleChange("inspection_type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="fire_safety">Pozarna zastita</option><option value="electrical">Elektro</option><option value="gas">Gas</option><option value="elevator">Lift</option><option value="lightning">Gromobran</option><option value="chimney">Dimnjak</option><option value="building">Gradjevinska</option><option value="health">Sanitarna</option><option value="other">Ostalo</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Izvrsilac *</span><input value={form.conducted_by} onChange={handleChange("conducted_by")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Zakazano za</span><input type="date" value={form.scheduled_at} onChange={handleChange("scheduled_at")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Izvrseno dana</span><input type="date" value={form.conducted_at} onChange={handleChange("conducted_at")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Status *</span><select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="scheduled">Zakazano</option><option value="completed">Zavrseno</option><option value="passed">Polozeno</option><option value="failed">Palo</option><option value="cancelled">Otkazano</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Povezan dokument</span><select value={form.document_id} onChange={handleChange("document_id")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez dokumenta</option>{options.documents.map((item) => <option key={item.id} value={item.id}>{item.title ?? `Dokument #${item.id}`}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Nalazi / Napomene</span><textarea value={form.findings} onChange={handleChange("findings")} rows={4} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
