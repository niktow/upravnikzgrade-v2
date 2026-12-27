import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface VendorPayload {
  name: string;
  type: "company" | "individual";
  tax_number: string;
  registration_number: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  bank_account: string;
  bank_name: string;
  notes: string;
  status: "active" | "inactive";
}

interface VendorResponse {
  data: {
    id: number;
    name: string;
    type: VendorPayload["type"];
    tax_number: string | null;
    registration_number: string | null;
    contact_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    bank_account: string | null;
    bank_name: string | null;
    notes: string | null;
    status: VendorPayload["status"];
  };
}

const defaultForm: VendorPayload = {
  name: "",
  type: "company",
  tax_number: "",
  registration_number: "",
  contact_name: "",
  email: "",
  phone: "",
  address: "",
  bank_account: "",
  bank_name: "",
  notes: "",
  status: "active",
};

interface VendorFormPageProps {
  mode: "create" | "edit";
}

export function VendorFormPage({ mode }: VendorFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<VendorPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const editQuery = useQuery({
    queryKey: ["vendor", id],
    queryFn: () => apiGet<VendorResponse>(`/admin/vendors/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        name: data.name,
        type: data.type,
        tax_number: data.tax_number ?? "",
        registration_number: data.registration_number ?? "",
        contact_name: data.contact_name ?? "",
        email: data.email ?? "",
        phone: data.phone ?? "",
        address: data.address ?? "",
        bank_account: data.bank_account ?? "",
        bank_name: data.bank_name ?? "",
        notes: data.notes ?? "",
        status: data.status,
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: VendorPayload) => {
      const normalized = {
        ...payload,
        tax_number: payload.tax_number || null,
        registration_number: payload.registration_number || null,
        contact_name: payload.contact_name || null,
        email: payload.email || null,
        phone: payload.phone || null,
        address: payload.address || null,
        bank_account: payload.bank_account || null,
        bank_name: payload.bank_name || null,
        notes: payload.notes || null,
      };

      if (mode === "edit" && id) {
        return apiPut(`/admin/vendors/${id}`, normalized);
      }

      return apiPost("/admin/vendors", normalized);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["vendors"] });
      navigate("/admin/dobavljaci", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof VendorPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    mutation.mutate(form);
  };

  if (mode === "edit" && editQuery.isLoading) {
    return <p className="text-sm text-slate-500">Učitavanje podataka...</p>;
  }

  if (mode === "edit" && editQuery.isError) {
    return <p className="text-sm text-red-600">Greška pri ucitavanju podataka za formu.</p>;
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi dobavljac" : "Izmena dobavljaca"}</h2>
        <Link to="/admin/dobavljaci" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700"><span>Tip *</span><select value={form.type} onChange={handleChange("type")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="company">Pravno lice</option><option value="individual">Fizicko lice</option></select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Status *</span><select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required><option value="active">Aktivan</option><option value="inactive">Neaktivan</option></select></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>{form.type === "individual" ? "Ime i prezime" : "Naziv firme"} *</span><input value={form.name} onChange={handleChange("name")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>{form.type === "individual" ? "JMBG" : "PIB"}</span><input value={form.tax_number} onChange={handleChange("tax_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Maticni broj</span><input value={form.registration_number} onChange={handleChange("registration_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Kontakt osoba</span><input value={form.contact_name} onChange={handleChange("contact_name")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Email</span><input type="email" value={form.email} onChange={handleChange("email")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Telefon</span><input value={form.phone} onChange={handleChange("phone")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Adresa</span><input value={form.address} onChange={handleChange("address")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Broj tekuceg racuna</span><input value={form.bank_account} onChange={handleChange("bank_account")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Naziv banke</span><input value={form.bank_name} onChange={handleChange("bank_name")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Napomene</span><textarea value={form.notes} onChange={handleChange("notes")} rows={3} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
