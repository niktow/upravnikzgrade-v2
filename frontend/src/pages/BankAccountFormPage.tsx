import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface BankAccountOptionsResponse {
  data: {
    communities: OptionItem[];
  };
}

interface BankAccountPayload {
  housing_community_id: string;
  bank_name: string;
  account_number: string;
  currency: "RSD" | "EUR" | "USD";
  opening_balance: string;
  current_balance: string;
}

interface BankAccountResponse {
  data: {
    id: number;
    housing_community_id: number;
    bank_name: string;
    account_number: string;
    currency: "RSD" | "EUR" | "USD";
    opening_balance: number;
    current_balance: number;
  };
}

const defaultForm: BankAccountPayload = {
  housing_community_id: "",
  bank_name: "",
  account_number: "",
  currency: "RSD",
  opening_balance: "0",
  current_balance: "0",
};

interface BankAccountFormPageProps {
  mode: "create" | "edit";
}

export function BankAccountFormPage({ mode }: BankAccountFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<BankAccountPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["bank-account-options"],
    queryFn: () => apiGet<BankAccountOptionsResponse>("/admin/bank-accounts/options"),
  });

  const editQuery = useQuery({
    queryKey: ["bank-account", id],
    queryFn: () => apiGet<BankAccountResponse>(`/admin/bank-accounts/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        bank_name: data.bank_name,
        account_number: data.account_number,
        currency: data.currency,
        opening_balance: String(data.opening_balance),
        current_balance: String(data.current_balance),
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: BankAccountPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        opening_balance: Number(payload.opening_balance),
        current_balance: Number(payload.current_balance),
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/bank-accounts/${id}`, normalized);
      }

      return apiPost("/admin/bank-accounts", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["bank-accounts"] });
      navigate("/admin/bankovni-racuni", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof BankAccountPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi bankovni racun" : "Izmena bankovnog racuna"}</h2>
        <Link to="/admin/bankovni-racuni" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Stambena zajednica *</span>
          <select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Naziv banke *</span><input value={form.bank_name} onChange={handleChange("bank_name")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Broj racuna *</span><input value={form.account_number} onChange={handleChange("account_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Valuta *</span>
          <select value={form.currency} onChange={handleChange("currency")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="RSD">RSD</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Pocetno stanje *</span><input type="number" step="0.01" value={form.opening_balance} onChange={handleChange("opening_balance")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Trenutno stanje *</span><input type="number" step="0.01" value={form.current_balance} onChange={handleChange("current_balance")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
