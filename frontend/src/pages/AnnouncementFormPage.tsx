import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface AnnouncementOptionsResponse {
  data: {
    communities: OptionItem[];
  };
}

interface AnnouncementPayload {
  housing_community_id: string;
  title: string;
  content: string;
  type: "info" | "warning" | "maintenance" | "meeting" | "financial";
  priority: "low" | "normal" | "high" | "urgent";
  is_pinned: "1" | "0";
  is_active: "1" | "0";
}

interface AnnouncementResponse {
  data: {
    id: number;
    housing_community_id: number;
    title: string;
    content: string;
    type: AnnouncementPayload["type"];
    priority: AnnouncementPayload["priority"];
    is_pinned: boolean;
    is_active: boolean;
  };
}

const defaultForm: AnnouncementPayload = {
  housing_community_id: "",
  title: "",
  content: "",
  type: "info",
  priority: "normal",
  is_pinned: "0",
  is_active: "1",
};

interface AnnouncementFormPageProps {
  mode: "create" | "edit";
}

export function AnnouncementFormPage({ mode }: AnnouncementFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AnnouncementPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["announcement-options"],
    queryFn: () => apiGet<AnnouncementOptionsResponse>("/admin/announcements/options"),
  });

  const editQuery = useQuery({
    queryKey: ["announcement", id],
    queryFn: () => apiGet<AnnouncementResponse>(`/admin/announcements/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        title: data.title,
        content: data.content,
        type: data.type,
        priority: data.priority,
        is_pinned: data.is_pinned ? "1" : "0",
        is_active: data.is_active ? "1" : "0",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: AnnouncementPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        is_pinned: payload.is_pinned === "1",
        is_active: payload.is_active === "1",
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/announcements/${id}`, normalized);
      }

      return apiPost("/admin/announcements", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["announcements"] });
      navigate("/admin/oglasi", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof AnnouncementPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi oglas" : "Izmena oglasa"}</h2>
        <Link to="/admin/oglasi" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Stambena zajednica *</span>
          <select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Naslov *</span><input value={form.title} onChange={handleChange("title")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Sadrzaj *</span><textarea value={form.content} onChange={handleChange("content")} rows={8} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Tip *</span><select value={form.type} onChange={handleChange("type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="info">Informacija</option><option value="warning">Upozorenje</option><option value="maintenance">Odrzavanje</option><option value="meeting">Sastanak</option><option value="financial">Finansije</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Prioritet *</span><select value={form.priority} onChange={handleChange("priority")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="low">Nizak</option><option value="normal">Normalan</option><option value="high">Visok</option><option value="urgent">Hitan</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Zakaci na vrh</span><select value={form.is_pinned} onChange={handleChange("is_pinned")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="0">Ne</option><option value="1">Da</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Aktivan</span><select value={form.is_active} onChange={handleChange("is_active")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="1">Da</option><option value="0">Ne</option></select></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
