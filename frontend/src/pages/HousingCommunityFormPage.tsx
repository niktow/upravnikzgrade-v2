import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface HousingCommunityPayload {
  name: string;
  address_line: string;
  city: string;
  postal_code: string;
  registry_number: string;
  tax_id: string;
  bank_account_number: string;
  contact_email: string;
  contact_phone: string;
  manager_name: string;
  manager_phone: string;
  manager_email: string;
  proposals: string[];
  established_at: string;
  status: "active" | "draft" | "suspended";
}

interface HousingCommunityResponse {
  data: HousingCommunityPayload & {
    id: number;
  };
}

interface HousingCommunityMutationResponse {
  message: string;
  data: {
    id: number;
  };
}

const defaultForm: HousingCommunityPayload = {
  name: "",
  address_line: "",
  city: "",
  postal_code: "",
  registry_number: "",
  tax_id: "",
  bank_account_number: "",
  contact_email: "",
  contact_phone: "",
  manager_name: "",
  manager_phone: "",
  manager_email: "",
  proposals: [],
  established_at: "",
  status: "active",
};

interface HousingCommunityFormPageProps {
  mode: "create" | "edit";
}

export function HousingCommunityFormPage({ mode }: HousingCommunityFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<HousingCommunityPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const editQuery = useQuery({
    queryKey: ["housing-community", id],
    queryFn: () => apiGet<HousingCommunityResponse>(`/admin/housing-communities/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        name: data.name ?? "",
        address_line: data.address_line ?? "",
        city: data.city ?? "",
        postal_code: data.postal_code ?? "",
        registry_number: data.registry_number ?? "",
        tax_id: data.tax_id ?? "",
        bank_account_number: data.bank_account_number ?? "",
        contact_email: data.contact_email ?? "",
        contact_phone: data.contact_phone ?? "",
        manager_name: data.manager_name ?? "",
        manager_phone: data.manager_phone ?? "",
        manager_email: data.manager_email ?? "",
        proposals: data.proposals ?? [],
        established_at: data.established_at ?? "",
        status: data.status ?? "active",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: HousingCommunityPayload) => {
      if (mode === "edit" && id) {
        return apiPut<HousingCommunityMutationResponse>(`/admin/housing-communities/${id}`, payload);
      }

      return apiPost<HousingCommunityMutationResponse>("/admin/housing-communities", payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["housing-communities"] });
      navigate("/admin/stambene-zajednice", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof HousingCommunityPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const updateProposal = (index: number, title: string) => {
    setForm((current) => ({
      ...current,
      proposals: current.proposals.map((proposal, proposalIndex) => proposalIndex === index ? title : proposal),
    }));
  };

  const moveProposal = (index: number, direction: -1 | 1) => {
    setForm((current) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= current.proposals.length) {
        return current;
      }

      const proposals = [...current.proposals];
      [proposals[index], proposals[targetIndex]] = [proposals[targetIndex], proposals[index]];
      return { ...current, proposals };
    });
  };

  const removeProposal = (index: number) => {
    setForm((current) => ({
      ...current,
      proposals: current.proposals.filter((_, proposalIndex) => proposalIndex !== index),
    }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    mutation.mutate({
      ...form,
      proposals: form.proposals.map((proposal) => proposal.trim()).filter(Boolean),
    });
  };

  if (mode === "edit" && editQuery.isLoading) {
    return <p className="text-sm text-slate-500">Učitavanje podataka...</p>;
  }

  if (mode === "edit" && editQuery.isError) {
    return <p className="text-sm text-red-600">Greška pri ucitavanju zapisa.</p>;
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-slate-900">
          {mode === "create" ? "Nova stambena zajednica" : "Izmena stambene zajednice"}
        </h2>
        <Link to="/admin/stambene-zajednice" className="text-sm font-medium text-slate-700 hover:underline">
          Nazad na listu
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Naziv *</span>
          <input value={form.name} onChange={handleChange("name")} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Grad *</span>
          <input value={form.city} onChange={handleChange("city")} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Adresa *</span>
          <input value={form.address_line} onChange={handleChange("address_line")} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Postanski broj</span>
          <input value={form.postal_code} onChange={handleChange("postal_code")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Broj registra</span>
          <input value={form.registry_number} onChange={handleChange("registry_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>PIB</span>
          <input value={form.tax_id} onChange={handleChange("tax_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Tekuci racun</span>
          <input value={form.bank_account_number} onChange={handleChange("bank_account_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Email</span>
          <input type="email" value={form.contact_email} onChange={handleChange("contact_email")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Telefon</span>
          <input value={form.contact_phone} onChange={handleChange("contact_phone")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <div className="space-y-3 rounded-lg border border-slate-200 p-4 md:col-span-2">
          <h3 className="font-medium text-slate-900">Podaci o upravniku</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm text-slate-700">
              <span>Ime i prezime</span>
              <input value={form.manager_name} onChange={handleChange("manager_name")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
            </label>
            <label className="space-y-1 text-sm text-slate-700">
              <span>Telefon upravnika</span>
              <input value={form.manager_phone} onChange={handleChange("manager_phone")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
            </label>
            <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
              <span>Email upravnika</span>
              <input type="email" value={form.manager_email} onChange={handleChange("manager_email")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
            </label>
          </div>
        </div>
        <div className="space-y-3 rounded-lg border border-slate-200 p-4 md:col-span-2">
          <div>
            <h3 className="font-medium text-slate-900">Predlozi za realizaciju</h3>
            <p className="text-sm text-slate-500">Sačuvani predlozi se ne prikazuju na upitniku; stanari unose svoje predloge.</p>
          </div>
          {form.proposals.length === 0 ? <p className="text-sm text-slate-500">Još nema sačuvanih predloga.</p> : null}
          <ol className="space-y-2">
            {form.proposals.map((proposal, index) => (
              <li key={index} className="flex items-center gap-2">
                <span className="w-6 text-sm text-slate-500">{index + 1}.</span>
                <input
                  aria-label={`Predlog ${index + 1}`}
                  value={proposal}
                  onChange={(event) => updateProposal(index, event.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
                  maxLength={255}
                />
                <button type="button" onClick={() => moveProposal(index, -1)} disabled={index === 0} aria-label="Pomeri predlog nagore" className="rounded border border-slate-300 px-2 py-1 text-sm disabled:opacity-40">↑</button>
                <button type="button" onClick={() => moveProposal(index, 1)} disabled={index === form.proposals.length - 1} aria-label="Pomeri predlog nadole" className="rounded border border-slate-300 px-2 py-1 text-sm disabled:opacity-40">↓</button>
                <button type="button" onClick={() => removeProposal(index)} aria-label="Ukloni predlog" className="rounded border border-red-200 px-2 py-1 text-sm text-red-700">Ukloni</button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => setForm((current) => ({ ...current, proposals: [...current.proposals, ""] }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Dodaj predlog
          </button>
        </div>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Datum osnivanja</span>
          <input type="date" value={form.established_at} onChange={handleChange("established_at")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Status *</span>
          <select value={form.status} onChange={handleChange("status")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
            <option value="active">Aktivna</option>
            <option value="draft">U formiranju</option>
            <option value="suspended">Suspendovana</option>
          </select>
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
