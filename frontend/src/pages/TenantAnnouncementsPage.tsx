import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface Announcement {
  id: number;
  title: string;
  content: string;
  type: string;
  priority: string;
  is_pinned: boolean;
  created_at: string | null;
}

interface Response {
  data: Announcement[];
}

function getAnnouncementTypeLabel(value: string): string {
  const labels: Record<string, string> = {
    info: "Informacija",
    warning: "Upozorenje",
    maintenance: "Odrzavanje",
    meeting: "Sastanak",
    financial: "Finansije",
  };

  return labels[value] ?? value;
}

function getAnnouncementPriorityLabel(value: string): string {
  const labels: Record<string, string> = {
    low: "Nisko",
    normal: "Normalno",
    high: "Visoko",
    urgent: "Hitno",
  };

  return labels[value] ?? value;
}

export function TenantAnnouncementsPage() {
  const query = useQuery({
    queryKey: ["tenant-announcements"],
    queryFn: () => apiGet<Response>("/tenant/announcements"),
  });

  return (
    <section className="space-y-3 rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-indigo-900">Oglasna tabla</h2>
      {query.isLoading ? <p className="text-indigo-700">Učitavanje...</p> : null}
      {query.isError ? <p className="text-red-600">Greška pri ucitavanju.</p> : null}
      {query.data?.data.map((item) => (
        <article key={item.id} className="space-y-1 rounded-lg border border-indigo-100 p-3">
          <p className="font-medium text-indigo-900">{item.is_pinned ? "[PIN] " : ""}{item.title}</p>
          <p className="text-sm text-indigo-700">{getAnnouncementTypeLabel(item.type)} | {getAnnouncementPriorityLabel(item.priority)}</p>
          <div className="text-sm text-indigo-800 whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: item.content }} />
        </article>
      ))}
    </section>
  );
}
