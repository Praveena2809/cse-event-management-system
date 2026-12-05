// import { useEffect, useState } from "react";
// import axios from "axios";

// export default function Leaderboard() {
//   const [leaders, setLeaders] =
//     useState([]);

//   useEffect(() => {
//     fetchLeaderboard();
//   }, []);

//   const fetchLeaderboard =
//     async () => {
//       try {
//         const { data } =
//           await axios.get(
//             "http://localhost:8000/api/leaderboard"
//           );

//         setLeaders(data);
//       } catch (error) {
//         console.error(error);
//       }
//     };

//   const topThree =
//     leaders.slice(0, 3);

//   const remaining =
//     leaders.slice(3);

//   return (
//     <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 text-fg p-8">

//       <h1 className="text-5xl text-center mb-2">
//         🏆 Leaderboard
//       </h1>

//       <p className="text-center text-muted mb-10">
//         Top Active Participants
//       </p>

//       {/* Top 3 */}
//       <div className="grid md:grid-cols-3 gap-6 mb-12">

//         {topThree.map(
//           (
//             student,
//             index
//           ) => (
//             <div
//               key={student._id}
//               className="bg-surface-2 rounded-3xl shadow-xl p-6 text-center hover:scale-105 transition"
//             >

//               <div className="text-6xl mb-4">
//                 {index === 0
//                   ? "🥇"
//                   : index === 1
//                   ? "🥈"
//                   : "🥉"}
//               </div>

//               <h2 className="text-2xl">
//                 {student.name}
//               </h2>

//               <p className="text-muted">
//                 {student.email}
//               </p>

//               <div className="mt-5 text-3xl font-bold text-warn">
//                 {student.points}
//               </div>

//               <p className="text-muted">
//                 points
//               </p>
//             </div>
//           )
//         )}
//       </div>

//       {/* Remaining leaderboard */}
//       <div className="bg-surface rounded-3xl shadow-xl overflow-hidden">

//         <div className="p-5 text-2xl font-bold border-b border-line">
//           Rankings
//         </div>

//         <table className="w-full">

//           <thead className="bg-surface-2">
//             <tr>
//               <th className="p-4 text-left">
//                 Rank
//               </th>

//               <th className="p-4 text-left">
//                 Name
//               </th>

//               <th className="p-4 text-left">
//                 Points
//               </th>
//             </tr>
//           </thead>

//           <tbody>
//             {remaining.map(
//               (
//                 student,
//                 index
//               ) => (
//                 <tr
//                   key={student._id}
//                   className="border-b border-line hover:bg-surface-2 transition"
//                 >
//                   <td className="p-4 font-bold">
//                     #{index + 4}
//                   </td>

//                   <td className="p-4">
//                     {student.name}
//                   </td>

//                   <td className="p-4 text-warn font-bold">
//                     {student.points}
//                   </td>
//                 </tr>
//               )
//             )}
//           </tbody>

//         </table>
//       </div>
//     </div>
//   );
// }
import { useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import EmptyState from "../components/ui/EmptyState";
import Reveal from "../components/ui/Reveal";
import { SkeletonList } from "../components/ui/Skeleton";

const PODIUM = [
  { place: 2, height: "md:mt-10", label: "02" },
  { place: 1, height: "", label: "01" },
  { place: 3, height: "md:mt-16", label: "03" },
];

export default function Leaderboard() {
  const [leaders, setLeaders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/leaderboard/participants");
        setLeaders(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const topThree = leaders.slice(0, 3);
  const remaining = useMemo(
    () =>
      leaders
        .map((s, i) => ({ ...s, rank: i + 1 }))
        .slice(3)
        .filter((s) => !q || s.name?.toLowerCase().includes(q.toLowerCase())),
    [leaders, q]
  );
  const maxPoints = Math.max(1, ...leaders.map((l) => Number(l.points) || 0));

  return (
    <div className="space-y-12">
      <PageHeader
        index="//"
        eyebrow="Top active participants"
        title="Leaderboard"
        description="Points are earned by registering, attending sessions and winning competitions."
      />

      {loading ? (
        <SkeletonList rows={3} />
      ) : leaders.length === 0 ? (
        <EmptyState title="No rankings yet" description="Rankings appear once participants start attending events." />
      ) : (
        <>
          <div className="grid items-start gap-4 md:grid-cols-3">
            {PODIUM.map(({ place, height, label }, i) => {
              const s = topThree[place - 1];
              if (!s) return <div key={place} className="hidden md:block" />;
              const first = place === 1;
              return (
                <Reveal key={s._id} delay={i * 100} className={`${height} ${first ? "order-first md:order-none" : ""}`}>
                  <div className={`card frame-corners relative overflow-hidden p-7 text-center ${first ? "border-accent" : ""}`} style={first ? { "--frame-color": "var(--accent)" } : undefined}>
                    {first && <div className="hatch pointer-events-none absolute inset-0 opacity-60" />}
                    <p className={`relative font-pixel text-6xl leading-none ${first ? "text-accent-text" : "text-faint"}`}>{label}</p>
                    <p className="relative mt-6 truncate font-pixel text-xl tracking-[0.08em] text-fg">{s.name}</p>
                    <p className="relative meta mt-1 truncate">{s.email}</p>
                    <p className="relative mt-6 font-pixel text-4xl tabular-nums text-fg">{s.points}</p>
                    <p className="relative eyebrow mt-1">points</p>
                  </div>
                </Reveal>
              );
            })}
          </div>

          {leaders.length > 3 && (
            <section className="card">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <h2 className="font-pixel text-[17px] tracking-[0.1em]">Rankings</h2>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search name…"
                  aria-label="Search rankings"
                  className="input input-sm w-56"
                />
              </header>
              <div className="overflow-x-auto">
                <table className="table-x">
                  <thead>
                    <tr>
                      <th className="w-20">Rank</th>
                      <th>Name</th>
                      <th className="w-1/3">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {remaining.map((s) => (
                      <tr key={s._id}>
                        <td className="font-mono text-fg-2">#{String(s.rank).padStart(2, "0")}</td>
                        <td className="font-medium text-fg">{s.name}</td>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="w-12 font-mono text-accent-text">{s.points}</span>
                            <div className="h-1.5 flex-1 bg-surface-3">
                              <div className="h-full bg-accent" style={{ width: `${((Number(s.points) || 0) / maxPoints) * 100}%` }} />
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
