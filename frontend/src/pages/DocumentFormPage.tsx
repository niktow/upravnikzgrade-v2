import { type ChangeEvent, type FormEvent, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGet, apiPostForm, apiPutForm } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface OptionType {
  value: string;
  label: string;
}

interface DocumentOptionsResponse {
  data: {
    documentable_types: OptionType[];
    categories: string[];
    documentables: Record<string, OptionItem[]>;
  };
}

interface DocumentPayload {
  title: string;
  category: string;
  storage_path: string;
  issued_at: string;
  documentable_type: string;
  documentable_id: string;
  metadataJson: string;
}

interface DocumentResponse {
  data: {
    id: number;
    title: string;
    category: string | null;
    storage_path: string;
    issued_at: string | null;
    documentable_type: string | null;
    documentable_id: number | null;
    metadata: Record<string, unknown> | null;
  };
}

const defaultForm: DocumentPayload = {
  title: "",
  category: "",
  storage_path: "",
  issued_at: "",
  documentable_type: "",
  documentable_id: "",
  metadataJson: "",
};

interface DocumentFormPageProps {
  mode: "create" | "edit";
}

export function DocumentFormPage({ mode }: DocumentFormPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<DocumentPayload>(defaultForm);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["document-options"],
    queryFn: () => apiGet<DocumentOptionsResponse>("/admin/documents/options"),
  });

  const editQuery = useQuery({
    queryKey: ["document", id],
    queryFn: () => apiGet<DocumentResponse>(`/admin/documents/${id}`),
    enabled: mode === "edit" && !!id,
  });

  useEffect(() => {
    if (editQuery.data?.data) {
      const data = editQuery.data.data;
      setForm({
        title: data.title,
        category: data.category ?? "",
        storage_path: data.storage_path,
        issued_at: data.issued_at ?? "",
        documentable_type: data.documentable_type ?? "",
        documentable_id: data.documentable_id ? String(data.documentable_id) : "",
        metadataJson: data.metadata ? JSON.stringify(data.metadata, null, 2) : "",
      });
    }
  }, [editQuery.data]);

  const availableDocumentables = useMemo(() => {
    const all = optionsQuery.data?.data.documentables;
    if (!all || !form.documentable_type) {
      return [];
    }

    return all[form.documentable_type] ?? [];
  }, [optionsQuery.data, form.documentable_type]);

  const mutation = useMutation({
    mutationFn: async (payload: DocumentPayload) => {
      let metadata: Record<string, unknown> | null = null;
      if (payload.metadataJson.trim() !== "") {
        try {
          metadata = JSON.parse(payload.metadataJson) as Record<string, unknown>;
        } catch {
          throw new Error("Metadata JSON nije validan.");
        }
      }

      if (mode === "create" && !selectedFile) {
        throw new Error("Fajl dokumenta je obavezan.");
      }

      const formData = new FormData();
      formData.append("title", payload.title);
      if (payload.category) {
        formData.append("category", payload.category);
      }
      if (payload.issued_at) {
        formData.append("issued_at", payload.issued_at);
      }
      if (payload.documentable_type) {
        formData.append("documentable_type", payload.documentable_type);
      }
      if (payload.documentable_id) {
        formData.append("documentable_id", payload.documentable_id);
      }
      if (metadata) {
        formData.append("metadata", JSON.stringify(metadata));
      }
      if (selectedFile) {
        formData.append("file", selectedFile);
      } else if (payload.storage_path) {
        formData.append("storage_path", payload.storage_path);
      }

      if (mode === "edit" && id) {
        return apiPutForm(`/admin/documents/${id}`, formData);
      }

      return apiPostForm("/admin/documents", formData);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      navigate("/admin/dokumenti", { replace: true });
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error) {
        setError(mutationError.message);
      } else {
        setError("Greška pri cuvanju podataka.");
      }
    },
  });

  const handleChange = (field: keyof DocumentPayload) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((current) => {
      if (field === "documentable_type") {
        return { ...current, documentable_type: event.target.value, documentable_id: "" };
      }

      return { ...current, [field]: event.target.value };
    });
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
        <h2 className="text-2xl font-semibold text-slate-900">{mode === "create" ? "Novi dokument" : "Izmena dokumenta"}</h2>
        <Link to="/admin/dokumenti" className="text-sm font-medium text-slate-700 hover:underline">Nazad na listu</Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Naziv *</span><input value={form.title} onChange={handleChange("title")} className="w-full rounded-md border border-slate-300 px-3 py-2" required /></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Kategorija</span><select value={form.category} onChange={handleChange("category")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Bez kategorije</option>{options.categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Datum izdavanja</span><input type="date" value={form.issued_at} onChange={handleChange("issued_at")} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span>Dokument {mode === "create" ? "*" : "(opciono)"}</span>
          <input
            type="file"
            onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
            required={mode === "create"}
          />
          {mode === "edit" && form.storage_path ? <p className="text-xs text-slate-500">Postojeci fajl: {form.storage_path}</p> : null}
        </label>

        <label className="space-y-1 text-sm text-slate-700"><span>Tip entiteta</span><select value={form.documentable_type} onChange={handleChange("documentable_type")} className="w-full rounded-md border border-slate-300 px-3 py-2"><option value="">Nije povezano</option>{options.documentable_types.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-700"><span>Povezi sa</span><select value={form.documentable_id} onChange={handleChange("documentable_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" disabled={!form.documentable_type}><option value="">Bez veze</option>{availableDocumentables.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>

        <label className="space-y-1 text-sm text-slate-700 md:col-span-2"><span>Metadata (JSON)</span><textarea value={form.metadataJson} onChange={handleChange("metadataJson")} rows={6} className="w-full rounded-md border border-slate-300 px-3 py-2" placeholder='{"version":"1.0"}' /></label>

        {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
        <div className="md:col-span-2"><button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">{mutation.isPending ? "Cuvanje..." : "Sacuvaj"}</button></div>
      </form>
    </section>
  );
}
