import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface ContractOptionsResponse {
  data: {
    communities: OptionItem[];
    vendors: OptionItem[];
  };
}

interface ContractPayload {
  housing_community_id: string;
  vendor_id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  amount: string;
  payment_interval: string;
  status: "draft" | "active" | "expired" | "cancelled";
}

interface ContractResponse {
  data: {
    id: number;
    housing_community_id: number;
    vendor_id: number;
    title: string;
    description: string | null;
    start_date: string | null;
    end_date: string | null;
    amount: number | null;
    payment_interval: string | null;
    status: ContractPayload["status"];
  };
}

const defaultForm: ContractPayload = {
  housing_community_id: "",
  vendor_id: "",
  title: "",
  description: "",
  start_date: "",
  end_date: "",
  amount: "",
  payment_interval: "",
  status: "draft",
};

interface ContractFormPageProps {
  mode: "create" | "edit";
}

export function ContractFormPage({ mode }: ContractFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ContractPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["contract-options"],
    queryFn: () => apiGet<ContractOptionsResponse>("/admin/contracts/options"),
  });

  const editQuery = useQuery({
    queryKey: ["contract", id],
    queryFn: () => apiGet<ContractResponse>(`/admin/contracts/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        housing_community_id: String(data.housing_community_id),
        vendor_id: String(data.vendor_id),
        title: data.title ?? "",
        description: data.description ?? "",
        start_date: data.start_date ?? "",
        end_date: data.end_date ?? "",
        amount: data.amount !== null ? String(data.amount) : "",
        payment_interval: data.payment_interval ?? "",
        status: data.status,
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: ContractPayload) => {
      const normalized = {
        ...payload,
        housing_community_id: Number(payload.housing_community_id),
        vendor_id: Number(payload.vendor_id),
        amount: payload.amount !== "" ? Number(payload.amount) : null,
        payment_interval: payload.payment_interval || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/contracts/${id}`, normalized);
      }

      return apiPost("/admin/contracts", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contracts"] });
      navigate("/admin/ugovori", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof ContractPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi ugovor" : "Izmena ugovora"}</h2>
        <Link to="/admin/ugovori" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Stambena zajednica *</span>
          <select value={form.housing_community_id} onChange={handleChange("housing_community_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Dobavljac *</span>
          <select value={form.vendor_id} onChange={handleChange("vendor_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="">Izaberi...</option>
            {options.vendors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Naziv ugovora *</span>
          <input value={form.title} onChange={handleChange("title")} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Opis</span>
          <textarea value={form.description} onChange={handleChange("description")} rows={3} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum pocetka</span><input type="date" value={form.start_date} onChange={handleChange("start_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum zavrsetka</span><input type="date" value={form.end_date} onChange={handleChange("end_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Iznos</span><input type="number" min="0" step="0.01" value={form.amount} onChange={handleChange("amount")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Interval placanja</span>
          <select value={form.payment_interval} onChange={handleChange("payment_interval")} className="w-full rounded-md border border-slate-300 px-3 py-2">
            <option value="">Bez intervala</option>
            <option value="monthly">Mesecno</option>
            <option value="quarterly">Kvartalno</option>
            <option value="yearly">Godisnje</option>
            <option value="one_time">Jednokratno</option>
          </select>
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Status *</span>
          <select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="draft">U pripremi</option>
            <option value="active">Aktivan</option>
            <option value="expired">Istekao</option>
            <option value="cancelled">Otkazan</option>
          </select>
        </label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
