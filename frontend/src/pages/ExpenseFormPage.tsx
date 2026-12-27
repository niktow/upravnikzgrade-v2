import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name?: string;
  title?: string;
  identifier?: string;
}

interface ExpenseOptionsResponse {
  data: {
    communities: OptionItem[];
    categories: OptionItem[];
    contracts: OptionItem[];
    units: OptionItem[];
  };
}

interface ExpensePayload {
  housing_community_id: string;
  expense_category_id: string;
  contract_id: string;
  unit_id: string;
  type: "one_time" | "recurring";
  status: "pending" | "approved" | "paid" | "cancelled";
  amount: string;
  incurred_on: string;
  due_date: string;
  description: string;
}

interface ExpenseResponse {
  data: {
    id: number;
    housing_community_id: number;
    expense_category_id: number;
    contract_id: number | null;
    unit_id: number | null;
    type: ExpensePayload["type"];
    status: ExpensePayload["status"];
    amount: number;
    incurred_on: string | null;
    due_date: string | null;
    description: string | null;
  };
}

interface ExpenseMutationResponse {
  message: string;
  data: {
    id: number;
  };
}

const defaultForm: ExpensePayload = {
  housing_community_id: "",
  expense_category_id: "",
  contract_id: "",
  unit_id: "",
  type: "one_time",
  status: "pending",
  amount: "",
  incurred_on: "",
  due_date: "",
  description: "",
};

interface ExpenseFormPageProps {
  mode: "create" | "edit";
}

export function ExpenseFormPage({ mode }: ExpenseFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ExpensePayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["expense-options"],
    queryFn: () => apiGet<ExpenseOptionsResponse>("/admin/expenses/options"),
  });

  const editQuery = useQuery({
    queryKey: ["expense", id],
    queryFn: () => apiGet<ExpenseResponse>(`/admin/expenses/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        expense_category_id: String(data.expense_category_id),
        contract_id: data.contract_id ? String(data.contract_id) : "",
        unit_id: data.unit_id ? String(data.unit_id) : "",
        type: data.type,
        status: data.status,
        amount: String(data.amount ?? ""),
        incurred_on: data.incurred_on ?? "",
        due_date: data.due_date ?? "",
        description: data.description ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: ExpensePayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        expense_category_id: Number(payload.expense_category_id),
        contract_id: payload.contract_id ? Number(payload.contract_id) : null,
        unit_id: payload.unit_id ? Number(payload.unit_id) : null,
        amount: Number(payload.amount),
      };

      if (mode === "edit" && id) {
        return apiPut<ExpenseMutationResponse>(`/admin/expenses/${id}`, normalized);
      }

      return apiPost<ExpenseMutationResponse>("/admin/expenses", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["expenses"] });
      navigate("/admin/troskovi", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof ExpensePayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi trosak" : "Izmena troska"}</h2>
        <Link to="/admin/troskovi" className="text-sm font-medium text-slate-700 hover:underline">
          Nazad na listu
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Stambena zajednica *</span>
          <select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.communities.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Kategorija *</span>
          <select value={form.expense_category_id} onChange={handleChange("expense_category_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.categories.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Ugovor</span>
          <select value={form.contract_id} onChange={handleChange("contract_id")} className="w-full rounded-md border border-slate-300 px-3 py-2">
            <option value="">Bez ugovora</option>
            {options.contracts.map((item) => (
              <option key={item.id} value={item.id}>{item.title}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Jedinica</span>
          <select value={form.unit_id} onChange={handleChange("unit_id")} className="w-full rounded-md border border-slate-300 px-3 py-2">
            <option value="">Bez jedinice</option>
            {options.units.map((item) => (
              <option key={item.id} value={item.id}>{item.identifier}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Tip *</span>
          <select value={form.type} onChange={handleChange("type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="one_time">Jednokratni</option>
            <option value="recurring">Redovni</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Status *</span>
          <select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="pending">Na cekanju</option>
            <option value="approved">Odobren</option>
            <option value="paid">Placen</option>
            <option value="cancelled">Otkazan</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Iznos *</span>
          <input value={form.amount} onChange={handleChange("amount")} type="number" min="0" step="0.01" className="w-full rounded-md border border-slate-300 px-3 py-2" required />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Datum nastanka</span>
          <input value={form.incurred_on} onChange={handleChange("incurred_on")} type="date" className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Rok placanja</span>
          <input value={form.due_date} onChange={handleChange("due_date")} type="date" className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Opis</span>
          <textarea value={form.description} onChange={handleChange("description")} rows={4} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {mutation.isPending ? "Cuvanje..." : "Sacuvaj"}
          </button>
        </div>
      </form>
    </section>
  );
}
