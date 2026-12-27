import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface VendorInvoiceOptionsResponse {
  data: {
    vendors: OptionItem[];
    communities: OptionItem[];
    expenses: OptionItem[];
  };
}

interface VendorInvoicePayload {
  vendor_id: string;
  housing_community_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  amount: string;
  description: string;
  status: "pending" | "approved" | "paid" | "cancelled";
  paid_date: string;
  expense_id: string;
  notes: string;
}

interface VendorInvoiceResponse {
  data: {
    id: number;
    vendor_id: number;
    housing_community_id: number;
    invoice_number: string;
    invoice_date: string | null;
    due_date: string | null;
    amount: number;
    description: string | null;
    status: VendorInvoicePayload["status"];
    paid_date: string | null;
    expense_id: number | null;
    notes: string | null;
  };
}

const defaultForm: VendorInvoicePayload = {
  vendor_id: "",
  housing_community_id: "",
  invoice_number: "",
  invoice_date: "",
  due_date: "",
  amount: "0",
  description: "",
  status: "pending",
  paid_date: "",
  expense_id: "",
  notes: "",
};

interface VendorInvoiceFormPageProps {
  mode: "create" | "edit";
}

export function VendorInvoiceFormPage({ mode }: VendorInvoiceFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<VendorInvoicePayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["vendor-invoice-options"],
    queryFn: () => apiGet<VendorInvoiceOptionsResponse>("/admin/vendor-invoices/options"),
  });

  const editQuery = useQuery({
    queryKey: ["vendor-invoice", id],
    queryFn: () => apiGet<VendorInvoiceResponse>(`/admin/vendor-invoices/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        vendor_id: String(data.vendor_id),
        housing_community_id: String(data.housing_community_id),
        invoice_number: data.invoice_number,
        invoice_date: data.invoice_date ?? "",
        due_date: data.due_date ?? "",
        amount: String(data.amount),
        description: data.description ?? "",
        status: data.status,
        paid_date: data.paid_date ?? "",
        expense_id: data.expense_id ? String(data.expense_id) : "",
        notes: data.notes ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: VendorInvoicePayload) => {
      const normalized = {
        ...payload,
        vendor_id: Number(payload.vendor_id),
        housing_community_id: Number(payload.housing_community_id),
        amount: Number(payload.amount),
        due_date: payload.due_date || null,
        description: payload.description || null,
        paid_date: payload.paid_date || null,
        expense_id: payload.expense_id ? Number(payload.expense_id) : null,
        notes: payload.notes || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/vendor-invoices/${id}`, normalized);
      }

      return apiPost("/admin/vendor-invoices", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["vendor-invoices"] });
      navigate("/admin/pristigli-racuni", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof VendorInvoicePayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi pristigli racun" : "Izmena pristiglog racuna"}</h2>
        <Link to="/admin/pristigli-racuni" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Dobavljac *</span>
          <select value={form.vendor_id} onChange={handleChange("vendor_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.vendors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Stambena zajednica *</span>
          <select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Broj racuna *</span><input value={form.invoice_number} onChange={handleChange("invoice_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Iznos *</span><input type="number" min="0" step="0.01" value={form.amount} onChange={handleChange("amount")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum racuna *</span><input type="date" value={form.invoice_date} onChange={handleChange("invoice_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Rok placanja</span><input type="date" value={form.due_date} onChange={handleChange("due_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Status *</span><select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="pending">Na cekanju</option><option value="approved">Odobren</option><option value="paid">Placen</option><option value="cancelled">Otkazan</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum placanja</span><input type="date" value={form.paid_date} onChange={handleChange("paid_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Povezani trosak</span><select value={form.expense_id} onChange={handleChange("expense_id")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez troska</option>{options.expenses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Opis</span><input value={form.description} onChange={handleChange("description")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Napomene</span><textarea value={form.notes} onChange={handleChange("notes")} rows={3} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
