import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name?: string;
  title?: string;
}

interface AssemblyMeetingOptionsResponse {
  data: {
    communities: OptionItem[];
    documents: OptionItem[];
  };
}

interface AssemblyMeetingPayload {
  housing_community_id: string;
  scheduled_for: string;
  location: string;
  agenda: string;
  status: "scheduled" | "in_progress" | "completed" | "cancelled" | "postponed";
  called_by: string;
  document_id: string;
}

interface AssemblyMeetingResponse {
  data: {
    id: number;
    housing_community_id: number;
    scheduled_for: string | null;
    location: string | null;
    agenda: string | null;
    status: AssemblyMeetingPayload["status"];
    called_by: string | null;
    document_id: number | null;
  };
}

const defaultForm: AssemblyMeetingPayload = {
  housing_community_id: "",
  scheduled_for: "",
  location: "",
  agenda: "",
  status: "scheduled",
  called_by: "",
  document_id: "",
};

interface AssemblyMeetingFormPageProps {
  mode: "create" | "edit";
}

function toDateTimeLocal(value: string | null): string {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - offset * 60000);
  return localDate.toISOString().slice(0, 16);
}

export function AssemblyMeetingFormPage({ mode }: AssemblyMeetingFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AssemblyMeetingPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["assembly-meeting-options"],
    queryFn: () => apiGet<AssemblyMeetingOptionsResponse>("/admin/assembly-meetings/options"),
  });

  const editQuery = useQuery({
    queryKey: ["assembly-meeting", id],
    queryFn: () => apiGet<AssemblyMeetingResponse>(`/admin/assembly-meetings/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        scheduled_for: toDateTimeLocal(data.scheduled_for),
        location: data.location ?? "",
        agenda: data.agenda ?? "",
        status: data.status,
        called_by: data.called_by ?? "",
        document_id: data.document_id ? String(data.document_id) : "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: AssemblyMeetingPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        location: payload.location || null,
        agenda: payload.agenda || null,
        called_by: payload.called_by || null,
        document_id: payload.document_id ? Number(payload.document_id) : null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/assembly-meetings/${id}`, normalized);
      }

      return apiPost("/admin/assembly-meetings", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["assembly-meetings"] });
      navigate("/admin/skupstine", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof AssemblyMeetingPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Nova skupstina" : "Izmena skupstine"}</h2>
        <Link to="/admin/skupstine" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Stambena zajednica *</span><select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="">Izaberi...</option>{options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Zakazano za *</span><input type="datetime-local" value={form.scheduled_for} onChange={handleChange("scheduled_for")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Status *</span><select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="scheduled">Zakazana</option><option value="in_progress">U toku</option><option value="completed">Odrzana</option><option value="cancelled">Otkazana</option><option value="postponed">Odlozena</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Mesto odrzavanja</span><input value={form.location} onChange={handleChange("location")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Sazvao</span><input value={form.called_by} onChange={handleChange("called_by")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Zapisnik</span><select value={form.document_id} onChange={handleChange("document_id")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez zapisnika</option>{options.documents.map((item) => <option key={item.id} value={item.id}>{item.title ?? `Dokument #${item.id}`}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Dnevni red</span><textarea value={form.agenda} onChange={handleChange("agenda")} rows={6} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
