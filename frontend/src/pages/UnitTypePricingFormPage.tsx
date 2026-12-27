import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface PricingOptionsResponse {
  data: {
    communities: OptionItem[];
    unit_types: Record<string, string>;
  };
}

interface PricingPayload {
  housing_community_id: string;
  unit_type: "stan" | "lokal" | "garaza" | "ostava";
  monthly_fee: string;
  fee_per_sqm: string;
  description: string;
  is_active: "1" | "0";
  valid_from: string;
  valid_until: string;
}

interface PricingResponse {
  data: {
    id: number;
    housing_community_id: number | null;
    unit_type: PricingPayload["unit_type"];
    monthly_fee: number;
    fee_per_sqm: number | null;
    description: string | null;
    is_active: boolean;
    valid_from: string | null;
    valid_until: string | null;
  };
}

const defaultForm: PricingPayload = {
  housing_community_id: "",
  unit_type: "stan",
  monthly_fee: "0",
  fee_per_sqm: "",
  description: "",
  is_active: "1",
  valid_from: "",
  valid_until: "",
};

interface UnitTypePricingFormPageProps {
  mode: "create" | "edit";
}

export function UnitTypePricingFormPage({ mode }: UnitTypePricingFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PricingPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["unit-type-pricing-options"],
    queryFn: () => apiGet<PricingOptionsResponse>("/admin/unit-type-pricings/options"),
  });

  const editQuery = useQuery({
    queryKey: ["unit-type-pricing", id],
    queryFn: () => apiGet<PricingResponse>(`/admin/unit-type-pricings/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: data.housing_community_id ? String(data.housing_community_id) : "",
        unit_type: data.unit_type,
        monthly_fee: String(data.monthly_fee),
        fee_per_sqm: data.fee_per_sqm !== null ? String(data.fee_per_sqm) : "",
        description: data.description ?? "",
        is_active: data.is_active ? "1" : "0",
        valid_from: data.valid_from ?? "",
        valid_until: data.valid_until ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: PricingPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: payload.housing_community_id ? Number(payload.housing_community_id) : null,
        monthly_fee: Number(payload.monthly_fee),
        fee_per_sqm: payload.fee_per_sqm !== "" ? Number(payload.fee_per_sqm) : null,
        is_active: payload.is_active === "1",
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/unit-type-pricings/${id}`, normalized);
      }

      return apiPost("/admin/unit-type-pricings", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["unit-type-pricings"] });
      navigate("/admin/cenovnik", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof PricingPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Nova stavka cenovnika" : "Izmena stavke cenovnika"}</h2>
        <Link to="/admin/cenovnik" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Tip jedinice *</span>
          <select value={form.unit_type} onChange={handleChange("unit_type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            {Object.entries(options.unit_types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Stambena zajednica</span>
          <select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2">
            <option value="">Globalna cena</option>
            {options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Mesecna naknada *</span><input type="number" min="0" step="0.01" value={form.monthly_fee} onChange={handleChange("monthly_fee")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Cena po m2</span><input type="number" min="0" step="0.01" value={form.fee_per_sqm} onChange={handleChange("fee_per_sqm")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Vazi od</span><input type="date" value={form.valid_from} onChange={handleChange("valid_from")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Vazi do</span><input type="date" value={form.valid_until} onChange={handleChange("valid_until")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Aktivna</span>
          <select value={form.is_active} onChange={handleChange("is_active")} className="w-full rounded-md border border-slate-300 px-3 py-2">
            <option value="1">Da</option>
            <option value="0">Ne</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Opis</span><textarea value={form.description} onChange={handleChange("description")} rows={3} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
