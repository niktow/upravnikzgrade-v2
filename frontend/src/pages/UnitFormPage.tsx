import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface UnitOptionsResponse {
  data: {
    communities: OptionItem[];
  };
}

interface UnitPayload {
  housing_community_id: string;
  identifier: string;
  type: "stan" | "lokal" | "garaza" | "ostava";
  floor: string;
  area: string;
  occupant_count: string;
  is_active: "1" | "0";
  notes: string;
}

interface UnitResponse {
  data: {
    id: number;
    housing_community_id: number;
    identifier: string;
    type: UnitPayload["type"];
    floor: string | null;
    area: number | null;
    occupant_count: number | null;
    is_active: boolean;
    notes: string | null;
  };
}

const defaultForm: UnitPayload = {
  housing_community_id: "",
  identifier: "",
  type: "stan",
  floor: "",
  area: "",
  occupant_count: "0",
  is_active: "1",
  notes: "",
};

interface UnitFormPageProps {
  mode: "create" | "edit";
}

export function UnitFormPage({ mode }: UnitFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<UnitPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["unit-options"],
    queryFn: () => apiGet<UnitOptionsResponse>("/admin/units/options"),
  });

  const editQuery = useQuery({
    queryKey: ["unit", id],
    queryFn: () => apiGet<UnitResponse>(`/admin/units/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        identifier: data.identifier,
        type: data.type,
        floor: data.floor ?? "",
        area: data.area !== null ? String(data.area) : "",
        occupant_count: data.occupant_count !== null ? String(data.occupant_count) : "0",
        is_active: data.is_active ? "1" : "0",
        notes: data.notes ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: UnitPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        floor: payload.floor || null,
        area: payload.area !== "" ? Number(payload.area) : null,
        occupant_count: payload.occupant_count !== "" ? Number(payload.occupant_count) : 0,
        is_active: payload.is_active === "1",
        notes: payload.notes || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/units/${id}`, normalized);
      }

      return apiPost("/admin/units", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-units"] });
      navigate("/admin/jedinice", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof UnitPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Nova jedinica" : "Izmena jedinice"}</h2>
        <Link to="/admin/jedinice" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Stambena zajednica *</span><select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="">Izaberi...</option>{options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Oznaka *</span><input value={form.identifier} onChange={handleChange("identifier")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Tip *</span><select value={form.type} onChange={handleChange("type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="stan">Stan</option><option value="lokal">Lokal</option><option value="garaza">Garaza</option><option value="ostava">Ostava</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Sprat</span><input value={form.floor} onChange={handleChange("floor")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Povrsina (m2)</span><input type="number" min="0" step="0.01" value={form.area} onChange={handleChange("area")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Broj clanova</span><input type="number" min="0" step="1" value={form.occupant_count} onChange={handleChange("occupant_count")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Aktivna</span><select value={form.is_active} onChange={handleChange("is_active")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="1">Da</option><option value="0">Ne</option></select></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Napomene</span><textarea value={form.notes} onChange={handleChange("notes")} rows={3} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
