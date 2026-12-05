import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import PortfolioView from "../components/PortfolioView";
import { SkeletonList } from "../components/ui/Skeleton";

// Student: turn the public portfolio on/off, set a headline, share the link.
export default function Portfolio() {
  const [state, setState] = useState({ loading: true });
  const [headline, setHeadline] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get("/portfolio/me").then(({ data }) => {
      if (!alive) return;
      setState({ loading: false, ...data });
      setHeadline(data.settings.headline || "");
    });
    return () => {
      alive = false;
    };
  }, []);

  const save = async (patch) => {
    setBusy(true);
    const previous = state.settings;
    // optimistic toggle; undone if the save fails
    if (typeof patch.enabled === "boolean") setState((s) => ({ ...s, settings: { ...s.settings, enabled: patch.enabled } }));
    try {
      const { data } = await api.put("/portfolio/me", patch);
      setState((s) => ({ ...s, settings: data.settings, portfolio: { ...s.portfolio, headline: data.settings.headline } }));
      toast.success(patch.enabled === true ? "Your portfolio is public" : patch.enabled === false ? "Your portfolio is private" : "Saved");
    } catch (err) {
      setState((s) => ({ ...s, settings: previous }));
      toast.error(err?.response?.data?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) return <SkeletonList rows={4} />;
  const link = state.settings.slug ? `${window.location.origin}/p/${state.settings.slug}` : "";

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Account"
        title="Portfolio"
        description="A shareable page of your events, awards, certificates and volunteering — handy for internship and placement applications. Your email and phone are never shown."
      />
      <Panel eyebrow="Sharing" title={state.settings.enabled ? "Public" : "Private"}>
        <div className="space-y-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={state.settings.enabled} onChange={(e) => !busy && save({ enabled: e.target.checked })} />
            Make my portfolio public
          </label>
          {state.settings.enabled && link && (
            <div className="flex flex-wrap items-center gap-2">
              <code className="input flex-1 truncate font-mono text-[13px]">{link}</code>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"))}
              >
                <ClipboardDocumentIcon className="h-4 w-4" aria-hidden="true" /> Copy
              </button>
              <a href={link} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                Open
              </a>
            </div>
          )}
          <div>
            <label htmlFor="pf-headline" className="field-label">
              Headline <span className="normal-case text-faint">(optional)</span>
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              <input
                id="pf-headline"
                value={headline}
                maxLength={140}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Full-stack developer · hackathon regular"
                className="input flex-1"
              />
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || headline === state.settings.headline} onClick={() => save({ headline })}>
                Save
              </button>
            </div>
          </div>
        </div>
      </Panel>
      <div>
        <p className="eyebrow mb-3">Preview</p>
        <div className="card p-5 sm:p-8">
          <PortfolioView p={{ ...state.portfolio, headline }} />
        </div>
      </div>
    </div>
  );
}
