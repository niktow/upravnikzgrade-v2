import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPost, apiPut } from "../lib/api";

interface OwnerPayload {
  full_name: string;
  email: string;
  phone: string;
  address: string;
  national_id: string;
  date_of_birth: string;
  notes: string;
}

interface OwnerResponse {
  data: OwnerPayload & {
    id: number;
  };
}

interface OwnerMutationResponse {
  message: string;
  data: {
    id: number;
  };
}

const defaultForm: OwnerPayload = {
  full_name: "",
  email: "",
  phone: "",
  address: "",
  national_id: "",
  date_of_birth: "",
  notes: "",
};

interface OwnerFormPageProps {
  mode: "create" | "edit";
}

export function OwnerFormPage({ mode }: OwnerFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<OwnerPayload>(defaultForm);
  const [error, setError] = useState<string | null>(null);

  const editQuery = useQuery({
    queryKey: ["owner", id],
    queryFn: () => apiGet<OwnerResponse>(`/admin/owners/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        full_name: data.full_name ?? "",
        email: data.email ?? "",
        phone: data.phone ?? "",
        address: data.address ?? "",
        national_id: data.national_id ?? "",
        date_of_birth: data.date_of_birth ?? "",
        notes: data.notes ?? "",
      });
    }
  }, [editQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: OwnerPayload) => {
      if (mode === "edit" && id) {
        return apiPut<OwnerMutationResponse>(`/admin/owners/${id}`, payload);
      }

      return apiPost<OwnerMutationResponse>("/admin/owners", payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["owners"] });
      navigate("/admin/vlasnici", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof OwnerPayload) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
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
    return <p className="text-sm text-red-600">Greška pri ucitavanju zapisa.</p>;
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi vlasnik" : "Izmena vlasnika"}</h2>
        <Link to="/admin/vlasnici" className="text-sm font-medium text-slate-700 hover:underline">
          Nazad na listu
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Ime i prezime / Naziv *</span>
          <input value={form.full_name} onChange={handleChange("full_name")} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Email</span>
          <input type="email" value={form.email} onChange={handleChange("email")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Telefon</span>
          <input value={form.phone} onChange={handleChange("phone")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Adresa</span>
          <input value={form.address} onChange={handleChange("address")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>JMBG/PIB</span>
          <input value={form.national_id} onChange={handleChange("national_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span>Datum rodjenja</span>
          <input type="date" value={form.date_of_birth} onChange={handleChange("date_of_birth")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Napomene</span>
          <textarea value={form.notes} onChange={handleChange("notes")} className="w-full rounded-md border border-slate-300 px-3 py-2" rows={4} />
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
