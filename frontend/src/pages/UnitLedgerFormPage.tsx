import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface UnitLedgerOptionsResponse {
  data: {
    units: OptionItem[];
  };
}

interface UnitLedgerPayload {
  unit_id: string;
  date: string;
  type: "charge" | "payment";
  description: string;
  amount: string;
  period: string;
}

interface UnitLedgerResponse {
  data: {
    id: number;
    unit_id: number;
    date: string | null;
    type: "charge" | "payment";
    description: string;
    amount: number;
    period: string | null;
  };
}

const defaultForm: UnitLedgerPayload = {
  unit_id: "",
  date: "",
  type: "charge",
  description: "",
  amount: "0",
  period: "",
};

interface UnitLedgerFormPageProps {
  mode: "create" | "edit";
}

export function UnitLedgerFormPage({ mode }: UnitLedgerFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<UnitLedgerPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["unit-ledger-options"],
    queryFn: () => apiGet<UnitLedgerOptionsResponse>("/admin/unit-ledgers/options"),
  });

  const editQuery = useQuery({
    queryKey: ["unit-ledger", id],
    queryFn: () => apiGet<UnitLedgerResponse>(`/admin/unit-ledgers/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        unit_id: String(data.unit_id),
        date: data.date ?? "",
        type: data.type,
        description: data.description,
        amount: String(data.amount),
        period: data.period ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: UnitLedgerPayload) => {
      const normalized = {
        ...payload,
        unit_id: Number(payload.unit_id),
        amount: Number(payload.amount),
        period: payload.period || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/unit-ledgers/${id}`, normalized);
      }

      return apiPost("/admin/unit-ledgers", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate("/admin/kartice-stanova", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof UnitLedgerPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Nova stavka kartice" : "Izmena stavke kartice"}</h2>
        <Link to="/admin/kartice-stanova" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Stan *</span>
          <select value={form.unit_id} onChange={handleChange("unit_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.units.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum *</span><input type="date" value={form.date} onChange={handleChange("date")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Tip *</span><select value={form.type} onChange={handleChange("type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="charge">Zaduzenje</option><option value="payment">Uplata</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Iznos *</span><input type="number" min="0" step="0.01" value={form.amount} onChange={handleChange("amount")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Period (YYYY-MM)</span><input value={form.period} onChange={handleChange("period")} className="w-full rounded-md border border-slate-300 px-3 py-2" placeholder="2026-01" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Opis *</span><input value={form.description} onChange={handleChange("description")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
