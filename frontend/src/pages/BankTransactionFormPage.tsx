import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface BankTransactionOptionsResponse {
  data: {
    bank_accounts: OptionItem[];
    owners: OptionItem[];
    units: OptionItem[];
    expenses: OptionItem[];
  };
}

interface BankTransactionPayload {
  bank_account_id: string;
  owner_id: string;
  unit_id: string;
  expense_id: string;
  direction: "credit" | "debit";
  amount: string;
  transaction_date: string;
  value_date: string;
  reference_number: string;
  purpose_code: string;
  counterparty_name: string;
  status: "recorded" | "reconciled" | "pending";
}

interface BankTransactionResponse {
  data: {
    id: number;
    bank_account_id: number;
    owner_id: number | null;
    unit_id: number | null;
    expense_id: number | null;
    direction: "credit" | "debit";
    amount: number;
    transaction_date: string | null;
    value_date: string | null;
    reference_number: string | null;
    purpose_code: string | null;
    counterparty_name: string | null;
    status: "recorded" | "reconciled" | "pending";
  };
}

const defaultForm: BankTransactionPayload = {
  bank_account_id: "",
  owner_id: "",
  unit_id: "",
  expense_id: "",
  direction: "credit",
  amount: "0",
  transaction_date: "",
  value_date: "",
  reference_number: "",
  purpose_code: "",
  counterparty_name: "",
  status: "recorded",
};

interface BankTransactionFormPageProps {
  mode: "create" | "edit";
}

export function BankTransactionFormPage({ mode }: BankTransactionFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<BankTransactionPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["bank-transaction-options"],
    queryFn: () => apiGet<BankTransactionOptionsResponse>("/admin/bank-transactions/options"),
  });

  const editQuery = useQuery({
    queryKey: ["bank-transaction", id],
    queryFn: () => apiGet<BankTransactionResponse>(`/admin/bank-transactions/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        bank_account_id: String(data.bank_account_id),
        owner_id: data.owner_id ? String(data.owner_id) : "",
        unit_id: data.unit_id ? String(data.unit_id) : "",
        expense_id: data.expense_id ? String(data.expense_id) : "",
        direction: data.direction,
        amount: String(data.amount),
        transaction_date: data.transaction_date ?? "",
        value_date: data.value_date ?? "",
        reference_number: data.reference_number ?? "",
        purpose_code: data.purpose_code ?? "",
        counterparty_name: data.counterparty_name ?? "",
        status: data.status,
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: BankTransactionPayload) => {
      const normalized = {
        ...payload,
        bank_account_id: Number(payload.bank_account_id),
        owner_id: payload.owner_id ? Number(payload.owner_id) : null,
        unit_id: payload.unit_id ? Number(payload.unit_id) : null,
        expense_id: payload.expense_id ? Number(payload.expense_id) : null,
        amount: Number(payload.amount),
        value_date: payload.value_date || null,
        reference_number: payload.reference_number || null,
        purpose_code: payload.purpose_code || null,
        counterparty_name: payload.counterparty_name || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/bank-transactions/${id}`, normalized);
      }

      return apiPost("/admin/bank-transactions", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate("/admin/transakcije", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof BankTransactionPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Nova transakcija" : "Izmena transakcije"}</h2>
        <Link to="/admin/transakcije" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Bankovni racun *</span>
          <select value={form.bank_account_id} onChange={handleChange("bank_account_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.bank_accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Smer *</span>
          <select value={form.direction} onChange={handleChange("direction")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="credit">Uplata</option>
            <option value="debit">Isplata</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Iznos *</span><input type="number" min="0" step="0.01" value={form.amount} onChange={handleChange("amount")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum transakcije *</span><input type="date" value={form.transaction_date} onChange={handleChange("transaction_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum valute</span><input type="date" value={form.value_date} onChange={handleChange("value_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Status *</span>
          <select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="recorded">Evidentirano</option>
            <option value="reconciled">Uskladjeno</option>
            <option value="pending">Na cekanju</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Broj reference</span><input value={form.reference_number} onChange={handleChange("reference_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Sifra namene</span><input value={form.purpose_code} onChange={handleChange("purpose_code")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Druga strana</span><input value={form.counterparty_name} onChange={handleChange("counterparty_name")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Vlasnik</span><select value={form.owner_id} onChange={handleChange("owner_id")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez vlasnika</option>{options.owners.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Jedinica</span><select value={form.unit_id} onChange={handleChange("unit_id")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez jedinice</option>{options.units.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Povezani trosak</span><select value={form.expense_id} onChange={handleChange("expense_id")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez troska</option>{options.expenses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
