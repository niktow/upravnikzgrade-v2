import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/v1";

interface Community {
  id: number;
  name: string;
}

interface CommunitiesResponse {
  data: Community[];
}

function readCsrfToken(): string {
  const parts = document.cookie.split(";").map((c) => c.trim());
  const match = parts.find((c) => c.startsWith("XSRF-TOKEN="));
  return match ? decodeURIComponent(match.split("=")[1]) : "";
}

interface ToolbarButtonProps {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({ title, onClick, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => {
        e.preventDefault(); // prevent editor from losing focus
        onClick();
      }}
      className="flex h-7 min-w-[28px] items-center justify-center rounded border border-slate-300 bg-white px-2 text-sm text-slate-700 hover:bg-slate-100 active:bg-slate-200"
    >
      {children}
    </button>
  );
}

function ToolbarSeparator() {
  return <div className="mx-1 self-stretch w-px bg-slate-300" />;
}

export function LetterheadDocumentPage() {
  const editorRef = useRef<HTMLDivElement>(null);
  const [communityId, setCommunityId] = useState("");
  const [stampFile, setStampFile] = useState<File | null>(null);
  const [stampPreview, setStampPreview] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const communitiesQuery = useQuery({
    queryKey: ["letterhead-communities"],
    queryFn: () => apiGet<CommunitiesResponse>("/admin/housing-communities?per_page=100"),
  });

  const exec = (command: string, value?: string) => {
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  };

  const handleStampChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setStampFile(file);
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setStampPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setStampPreview(null);
    }
  };

  const handleDownload = async () => {
    const htmlContent = editorRef.current?.innerHTML ?? "";

    if (!communityId) {
      setError("Izaberite stambenu zajednicu.");
      return;
    }

    const plainText = editorRef.current?.innerText?.trim() ?? "";
    if (!plainText) {
      setError("Unesite sadržaj dokumenta.");
      return;
    }

    setIsDownloading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("housing_community_id", communityId);
      formData.append("html_content", htmlContent);
      if (stampFile) {
        formData.append("stamp_image", stampFile);
      }

      const xsrfToken = readCsrfToken();
      const headers: Record<string, string> = {};
      if (xsrfToken) {
        headers["X-XSRF-TOKEN"] = xsrfToken;
      }

      const response = await fetch(`${API_BASE_URL}/admin/letterhead-documents/generate`, {
        method: "POST",
        credentials: "include",
        headers,
        body: formData,
      });

      if (!response.ok) {
        const text = await response.text();
        let msg = `Greška: ${response.status}`;
        try {
          const parsed = JSON.parse(text) as { message?: string };
          msg = parsed.message ?? msg;
        } catch {
          msg = text || msg;
        }
        throw new Error(msg);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "memorandum.pdf";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška pri generisanju PDF-a.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Memorandum</h2>
        <p className="text-sm text-slate-500">
          Napišite dokument koji će biti generisan na memorandumu stambene zajednice.
        </p>
      </div>

      {/* Options row */}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700">
          <span className="font-medium">Stambena zajednica *</span>
          {communitiesQuery.isLoading ? (
            <p className="text-xs text-slate-400">Učitavanje...</p>
          ) : (
            <select
              value={communityId}
              onChange={(e) => setCommunityId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">— Izaberite zajednicu —</option>
              {communitiesQuery.data?.data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </label>

        <label className="space-y-1 text-sm text-slate-700">
          <span className="font-medium">Pečat (PNG/JPG, opciono)</span>
          <div className="flex items-center gap-3">
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif"
              onChange={handleStampChange}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-brand-500 file:px-3 file:py-1 file:text-xs file:text-white hover:file:bg-brand-700"
            />
            {stampPreview && (
              <img
                src={stampPreview}
                alt="Pečat"
                className="h-10 w-10 shrink-0 rounded border border-slate-200 object-contain opacity-60"
              />
            )}
          </div>
        </label>
      </div>

      {/* Editor */}
      <div className="space-y-0">
        <span className="mb-1 block text-sm font-medium text-slate-700">Sadržaj dokumenta *</span>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-1 rounded-t-md border border-b-0 border-slate-300 bg-slate-50 px-2 py-1.5">
          <ToolbarButton title="Podebljano (Ctrl+B)" onClick={() => exec("bold")}>
            <strong>B</strong>
          </ToolbarButton>
          <ToolbarButton title="Kurziv (Ctrl+I)" onClick={() => exec("italic")}>
            <em>I</em>
          </ToolbarButton>
          <ToolbarButton title="Podvučeno (Ctrl+U)" onClick={() => exec("underline")}>
            <u>U</u>
          </ToolbarButton>
          <ToolbarButton title="Precrtano" onClick={() => exec("strikeThrough")}>
            <s>S</s>
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton title="Naslov 1" onClick={() => exec("formatBlock", "H1")}>
            H1
          </ToolbarButton>
          <ToolbarButton title="Naslov 2" onClick={() => exec("formatBlock", "H2")}>
            H2
          </ToolbarButton>
          <ToolbarButton title="Naslov 3" onClick={() => exec("formatBlock", "H3")}>
            H3
          </ToolbarButton>
          <ToolbarButton title="Pasus" onClick={() => exec("formatBlock", "P")}>
            ¶
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton title="Lista" onClick={() => exec("insertUnorderedList")}>
            ≡•
          </ToolbarButton>
          <ToolbarButton title="Numerisana lista" onClick={() => exec("insertOrderedList")}>
            1.
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton title="Levo poravnanje" onClick={() => exec("justifyLeft")}>
            ⬅
          </ToolbarButton>
          <ToolbarButton title="Centralno poravnanje" onClick={() => exec("justifyCenter")}>
            ↔
          </ToolbarButton>
          <ToolbarButton title="Desno poravnanje" onClick={() => exec("justifyRight")}>
            ➡
          </ToolbarButton>
          <ToolbarButton title="Poravnanje sa obe strane" onClick={() => exec("justifyFull")}>
            ⟺
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton
            title="Ukloni formatiranje"
            onClick={() => {
              exec("removeFormat");
              exec("formatBlock", "P");
            }}
          >
            Tx
          </ToolbarButton>
        </div>

        {/* ContentEditable editor area */}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          spellCheck
          data-placeholder="Počnite da kucate ovde..."
          className="min-h-64 rounded-b-md border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 empty:before:pointer-events-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
          style={{ lineHeight: "1.7" }}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              // eslint-disable-next-line @typescript-eslint/no-deprecated
              document.execCommand("insertText", false, "\u00a0\u00a0\u00a0\u00a0");
            }
          }}
        />
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleDownload}
          disabled={isDownloading}
          className="rounded-md bg-brand-500 px-6 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {isDownloading ? "Generisanje…" : "Preuzmi PDF"}
        </button>
      </div>
    </section>
  );
}
