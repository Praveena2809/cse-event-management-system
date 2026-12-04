import { useEffect, useMemo, useState } from "react";
import { Bar, Doughnut } from "react-chartjs-2";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
} from "chart.js";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Panel from "../components/ui/Panel";
import { Skeleton } from "../components/ui/Skeleton";
import useChartTheme, { baseChartOptions } from "../hooks/useChartTheme";

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function HodAnalytics() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const t = useChartTheme();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/events/public");
        setEvents(data.events || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const sessions = useMemo(() => events.flatMap((e) => e.subevents || []), [events]);
  const now = new Date();
  const upcoming = sessions.filter((s) => new Date(s.startAt) > now).length;
  const workshops = sessions.filter((s) => s.type === "workshop").length;
  const competitive = sessions.filter((s) => s.type === "competitive").length;
  const capacity = sessions.reduce((n, s) => n + (Number(s.maxParticipants) || 0), 0);

  const perEvent = useMemo(() => {
    const top = events.slice(0, 10);
    return {
      data: {
        labels: top.map((e) => (e.name.length > 16 ? `${e.name.slice(0, 15)}…` : e.name)),
        datasets: [{ label: "Sessions", data: top.map((e) => (e.subevents || []).length), backgroundColor: t.accent, borderWidth: 0, barPercentage: 0.6 }],
      },
      options: { ...baseChartOptions(t), plugins: { ...baseChartOptions(t).plugins, legend: { display: false } } },
    };
  }, [events, t]);

  const byMonth = useMemo(() => {
    const year = now.getFullYear();
    const counts = Array(12).fill(0);
    sessions.forEach((s) => {
      const d = new Date(s.startAt);
      if (d.getFullYear() === year) counts[d.getMonth()]++;
    });
    return {
      data: {
        labels: MONTHS,
        datasets: [{ label: `Sessions in ${year}`, data: counts, backgroundColor: t.fg, borderWidth: 0, barPercentage: 0.55 }],
      },
      options: { ...baseChartOptions(t), plugins: { ...baseChartOptions(t).plugins, legend: { display: false } } },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, t]);

  const typeSplit = useMemo(
    () => ({
      data: {
        labels: ["Workshop", "Competitive"],
        datasets: [{ data: [workshops, competitive], backgroundColor: [t.accent, t.fg], borderColor: t.surface, borderWidth: 3 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: { ...baseChartOptions(t).plugins, legend: { ...baseChartOptions(t).plugins.legend, position: "bottom" } },
      },
    }),
    [workshops, competitive, t]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        index="04"
        eyebrow="Insights"
        title="Analytics"
        description="Department activity across approved events and their sessions."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Approved events" value={events.length} loading={loading} />
        <Stat label="Sessions" value={sessions.length} loading={loading} />
        <Stat label="Upcoming" value={upcoming} tone="accent" loading={loading} />
        <Stat label="Total seats" value={capacity} note="capacity" loading={loading} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Sessions per event">
          <div className="h-[300px]">{loading ? <Skeleton className="h-full w-full" /> : <Bar data={perEvent.data} options={perEvent.options} aria-label="Sessions per event" role="img" />}</div>
        </Panel>
        <Panel title="Session types">
          <div className="h-[300px]">
            {loading ? <Skeleton className="h-full w-full" /> : <Doughnut data={typeSplit.data} options={typeSplit.options} aria-label="Session type split" role="img" />}
          </div>
        </Panel>
      </div>

      <Panel title={`Sessions by month · ${now.getFullYear()}`}>
        <div className="h-[260px]">{loading ? <Skeleton className="h-full w-full" /> : <Bar data={byMonth.data} options={byMonth.options} aria-label="Sessions by month" role="img" />}</div>
      </Panel>
    </div>
  );
}
