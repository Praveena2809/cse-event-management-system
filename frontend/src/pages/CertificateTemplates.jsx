import { useEffect, useLayoutEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useParams } from "react-router-dom";
import { api, getErrorMessage } from "../services/api";
import { confirmDialog } from "../utils/confirm";

/*
 * Per-event certificate template editor (coordinators / faculty).
 * Text elements and the verification QR are positioned in % of the page and
 * can be dragged on the canvas. "Preview PDF" renders the real PDF on the
 * server without saving. Saving creates a new template version; certificates
 * already issued keep the version they were issued with.
 */

const PAGE_PT = { landscape: [841.89, 595.28], portrait: [595.28, 841.89] };
const FONTS = ["Helvetica", "Helvetica-Bold", "Times-Roman", "Times-Bold", "Courier"];
const CSS_FONT = {
  Helvetica: ["Helvetica, Arial, sans-serif", 400],
  "Helvetica-Bold": ["Helvetica, Arial, sans-serif", 700],
  "Times-Roman": ["'Times New Roman', Times, serif", 400],
  "Times-Bold": ["'Times New Roman', Times, serif", 700],
  Courier: ["'Courier New', Courier, monospace", 400],
};
const SAMPLE = {
  participantName: "Sample Participant",
  subeventName: "Sample Sub-event",
  certificateType: "Winner",
  position: "(1st place)",
  date: new Date().toLocaleDateString("en-IN"),
  certificateId: "SAMPLE-CERT-ID",
};

const inputClass = "input input-sm";
const btn = "btn btn-sm";

const assetUrl = (url) =>
  !url ? "" : url.startsWith("/uploads/") ? `${api.defaults.baseURL.replace(/\/api\/?$/, "")}${url}` : url;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const toDraft = (t) => ({
  orientation: t.orientation || "landscape",
  backgroundUrl: t.backgroundUrl || "",
  elements: (t.elements || []).map((e) => ({ ...e })),
  qr: { enabled: true, x: 85, y: 75, size: 12, ...(t.qr || {}) },
});

// Volunteers given the certificate task use their own routes, which check
// the task for each event.
const SOURCES = {
  coordinator: {
    events: () =>
      api.get("/events/me/list").then(({ data }) => (data.events || []).filter((e) => e.status !== "cancelled")),
    base: (id) => `/events/${id}/certificate-template`,
  },
  volunteer: {
    events: () =>
      api.get("/volunteers/tasks").then(({ data }) => (data.events || []).filter((e) => e.tasks?.includes("certificates"))),
    base: (id) => `/volunteers/tasks/events/${id}/certificate-template`,
  },
};

export default function CertificateTemplates({ mode = "coordinator" }) {
  const source = SOURCES[mode] || SOURCES.coordinator;
  const { eventId: routeEventId } = useParams();
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState("");
  const [meta, setMeta] = useState(null); // server state for the selected event
  const [draft, setDraft] = useState(null);
  const [selected, setSelected] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState("");
  const requestKey = `${eventId}:${refreshKey}`;
  const loading = !!eventId && loadedKey !== requestKey;
  const reload = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    source
      .events()
      .then((list) => {
        setEvents(list);
        const wanted = list.find((e) => e._id === routeEventId);
        if (list.length) setEventId((wanted || list[0])._id);
      })
      .catch(async (err) => toast.error(await getErrorMessage(err, "Could not load your events")));
  }, [source, routeEventId]);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    const key = `${eventId}:${refreshKey}`;
    api
      .get(source.base(eventId))
      .then(({ data }) => {
        if (!active) return;
        setMeta(data);
        setDraft(toDraft(data.template || data.defaults));
        setSelected(0);
        setDirty(false);
      })
      .catch(async (err) => {
        const message = await getErrorMessage(err, "Could not load the template");
        if (!active) return;
        toast.error(message);
        setMeta(null);
        setDraft(null);
      })
      .finally(() => active && setLoadedKey(key));
    return () => {
      active = false;
    };
  }, [eventId, refreshKey, source]);

  const change = (fn) => {
    setDraft((d) => fn(structuredClone(d)));
    setDirty(true);
  };
  const updateElement = (i, patch) =>
    change((d) => {
      d.elements[i] = { ...d.elements[i], ...patch };
      return d;
    });

  const selectEvent = async (id) => {
    if (dirty && !(await confirmDialog("Discard unsaved template changes?", { tone: "danger" }))) return;
    setEventId(id);
  };

  const uploadBackground = async (file) => {
    if (!file) return;
    if (!/\.(png|jpe?g)$/i.test(file.name)) return toast.error("Choose a PNG or JPG image");
    if (file.size > 5 * 1024 * 1024) return toast.error("Image must be under 5 MB");
    const fd = new FormData();
    fd.append("background", file);
    try {
      setBusy("upload");
      const { data } = await api.post(`${source.base(eventId)}/background`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      change((d) => ({ ...d, backgroundUrl: data.url }));
      toast.success("Background uploaded");
    } catch (err) {
      toast.error(await getErrorMessage(err, "Upload failed"));
    } finally {
      setBusy("");
    }
  };

  const validate = () => {
    if (!draft.elements.length) return "Add at least one text element";
    if (draft.elements.some((e) => !e.text.trim())) return "Text elements cannot be empty";
    if (!draft.elements.some((e) => e.text.includes("{participantName}")))
      return "Include the {participantName} placeholder";
    return "";
  };

  const preview = async () => {
    const problem = validate();
    if (problem) return toast.error(problem);
    const tab = window.open("", "_blank");
    try {
      setBusy("preview");
      const res = await api.post(`${source.base(eventId)}/preview`, draft, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (err) {
      tab?.close();
      toast.error(await getErrorMessage(err, "Preview failed"));
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    const problem = validate();
    if (problem) return toast.error(problem);
    if (
      !(await confirmDialog(
        `Save as version ${(meta?.versions || 0) + 1}?\n\nNew certificates for this event will use it. Certificates already issued keep their current design.`
      , { tone: "primary" }))
    )
      return;
    try {
      setBusy("save");
      await api.put(source.base(eventId), draft);
      toast.success("Certificate template saved");
      reload();
    } catch (err) {
      toast.error(await getErrorMessage(err, "Save failed"));
    } finally {
      setBusy("");
    }
  };

  const reset = async () => {
    if (
      !(await confirmDialog(
        "Use the default certificate for new certificates of this event?\n\nCertificates already issued are not changed."
      , { tone: "primary" }))
    )
      return;
    try {
      setBusy("reset");
      await api.delete(source.base(eventId));
      toast.success("Reverted to the default template");
      reload();
    } catch (err) {
      toast.error(await getErrorMessage(err, "Could not revert"));
    } finally {
      setBusy("");
    }
  };

  if (!events.length) {
    return (
      <div className="space-y-2">
        <h2 className="page-title">Certificate Templates</h2>
        <p className="text-sm text-muted">
          {mode === "volunteer"
            ? "You haven't been given the certificate task for any event."
            : "You have no events yet. Propose an event first."}
        </p>
      </div>
    );
  }

  const el = draft?.elements[selected];
  const eventName = events.find((e) => e._id === eventId)?.name || "";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl text-fg">Certificate Templates</h2>
          <p className="text-sm text-muted">
            Customise the certificate for each event. Drag text and the QR code on the canvas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={eventId} onChange={(e) => selectEvent(e.target.value)} className={inputClass}>
            {events.map((e) => (
              <option key={e._id} value={e._id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || !draft ? (
        <p className="p-8 text-center text-sm text-muted">Loading template...</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`badge ${
                meta?.usingDefault
                  ? ""
                  : "badge-success"
              }`}
            >
              {meta?.usingDefault ? "Using default certificate" : `Custom template · version ${meta?.template?.version}`}
            </span>
            {dirty && (
              <span className="badge badge-warn">
                Unsaved changes
              </span>
            )}
          </div>

          <div className="grid gap-5 2xl:grid-cols-[1fr_320px]">
            <div className="space-y-3">
              <Canvas
                draft={draft}
                values={{ ...SAMPLE, eventName }}
                selected={selected}
                onSelect={setSelected}
                onMove={(i, x, y) =>
                  i === "qr"
                    ? change((d) => ({ ...d, qr: { ...d.qr, x, y } }))
                    : updateElement(i, { x, y })
                }
              />
              <div className="flex flex-wrap gap-2">
                <button onClick={preview} disabled={!!busy} className={`${btn} btn-ghost`}>
                  {busy === "preview" ? "Rendering..." : "Preview PDF"}
                </button>
                <button onClick={save} disabled={!!busy || !dirty} className={`${btn} btn-primary`}>
                  {busy === "save" ? "Saving..." : "Save template"}
                </button>
                {dirty && (
                  <button onClick={reload} disabled={!!busy} className={`${btn} btn-ghost`}>
                    Discard changes
                  </button>
                )}
                {!meta?.usingDefault && (
                  <button onClick={reset} disabled={!!busy} className={`${btn} btn-danger`}>
                    Revert to default
                  </button>
                )}
              </div>
              <p className="text-xs text-muted">
                Placeholders: {(meta?.placeholders || []).map((p) => `{${p}}`).join(" ")}
              </p>
            </div>

            <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-1">
              <Panel title="Page">
                <label className="block text-xs text-muted">Orientation</label>
                <select
                  value={draft.orientation}
                  onChange={(e) => change((d) => ({ ...d, orientation: e.target.value }))}
                  className={inputClass}
                >
                  <option value="landscape">Landscape (A4)</option>
                  <option value="portrait">Portrait (A4)</option>
                </select>
                <label className="mt-3 block text-xs text-muted">Background image (PNG/JPG, max 5 MB)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  disabled={busy === "upload"}
                  onChange={(e) => {
                    uploadBackground(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  className="w-full text-sm"
                />
                {draft.backgroundUrl && (
                  <button
                    onClick={() => change((d) => ({ ...d, backgroundUrl: "" }))}
                    className="mt-2 text-xs font-medium text-danger hover:underline"
                  >
                    Remove background
                  </button>
                )}
              </Panel>

              <Panel title="Text elements">
                <div className="flex flex-wrap gap-1">
                  {draft.elements.map((e, i) => (
                    <button
                      key={i}
                      onClick={() => setSelected(i)}
                      className={`chip max-w-full truncate normal-case ${
                        i === selected ? "is-active" : ""
                      }`}
                    >
                      {i + 1}. {e.text.slice(0, 18) || "(empty)"}
                    </button>
                  ))}
                </div>
                <button
                  disabled={draft.elements.length >= 25}
                  onClick={() => {
                    change((d) => {
                      d.elements.push({ text: "New text", x: 30, y: 45, width: 40, fontSize: 16, font: "Helvetica", color: "#111827", align: "center" });
                      return d;
                    });
                    setSelected(draft.elements.length);
                  }}
                  className="link mt-2 text-xs disabled:opacity-50"
                >
                  + Add text
                </button>

                {el && (
                  <div className="mt-3 space-y-2 border-t border-line pt-3">
                    <textarea
                      rows={2}
                      value={el.text}
                      maxLength={500}
                      onChange={(e) => updateElement(selected, { text: e.target.value })}
                      className={inputClass}
                    />
                    <div className="flex flex-wrap gap-1">
                      {(meta?.placeholders || []).map((p) => (
                        <button
                          key={p}
                          onClick={() => updateElement(selected, { text: `${el.text}{${p}}` })}
                          className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-2 hover:bg-surface-3"
                        >
                          +{p}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Font">
                        <select value={el.font} onChange={(e) => updateElement(selected, { font: e.target.value })} className={inputClass}>
                          {FONTS.map((f) => (
                            <option key={f}>{f}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Size">
                        <input type="number" min={6} max={96} value={el.fontSize}
                          onChange={(e) => updateElement(selected, { fontSize: clamp(Number(e.target.value) || 6, 6, 96) })} className={inputClass} />
                      </Field>
                      <Field label="Colour">
                        <input type="color" value={el.color} onChange={(e) => updateElement(selected, { color: e.target.value })} className="h-9 w-full rounded" />
                      </Field>
                      <Field label="Align">
                        <select value={el.align} onChange={(e) => updateElement(selected, { align: e.target.value })} className={inputClass}>
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </Field>
                      <Field label="X %">
                        <input type="number" min={0} max={100} value={Math.round(el.x)}
                          onChange={(e) => updateElement(selected, { x: clamp(Number(e.target.value) || 0, 0, 100) })} className={inputClass} />
                      </Field>
                      <Field label="Y %">
                        <input type="number" min={0} max={100} value={Math.round(el.y)}
                          onChange={(e) => updateElement(selected, { y: clamp(Number(e.target.value) || 0, 0, 100) })} className={inputClass} />
                      </Field>
                      <Field label="Width %">
                        <input type="number" min={1} max={100} value={el.width}
                          onChange={(e) => updateElement(selected, { width: clamp(Number(e.target.value) || 1, 1, 100) })} className={inputClass} />
                      </Field>
                    </div>
                    <button
                      onClick={() => {
                        change((d) => {
                          d.elements.splice(selected, 1);
                          return d;
                        });
                        setSelected(0);
                      }}
                      className="text-xs font-medium text-danger hover:underline"
                    >
                      Remove this element
                    </button>
                  </div>
                )}
              </Panel>

              <Panel title="Verification QR code">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.qr.enabled}
                    onChange={(e) => change((d) => ({ ...d, qr: { ...d.qr, enabled: e.target.checked } }))}
                  />
                  Show QR code
                </label>
                {draft.qr.enabled && (
                  <Field label="Size (% of page width)">
                    <input type="number" min={5} max={40} value={draft.qr.size}
                      onChange={(e) => change((d) => ({ ...d, qr: { ...d.qr, size: clamp(Number(e.target.value) || 5, 5, 40) } }))} className={inputClass} />
                  </Field>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="mb-2 text-sm font-semibold text-fg">{title}</p>
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));

// WYSIWYG approximation of the PDF page; positions are % of the page.
function Canvas({ draft, values, selected, onSelect, onMove }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [widthPx, setWidthPx] = useState(800);
  const [pageW, pageH] = PAGE_PT[draft.orientation];
  const scale = widthPx / pageW;

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const ro = new ResizeObserver(([entry]) => setWidthPx(entry.contentRect.width));
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  const start = (key, e, x, y) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (key !== "qr") onSelect(key);
    const rect = ref.current.getBoundingClientRect();
    drag.current = { key, startX: e.clientX, startY: e.clientY, x, y, rect };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = ((e.clientX - d.startX) / d.rect.width) * 100;
    const dy = ((e.clientY - d.startY) / d.rect.height) * 100;
    onMove(d.key, clamp(Math.round((d.x + dx) * 10) / 10, 0, 100), clamp(Math.round((d.y + dy) * 10) / 10, 0, 100));
  };
  const end = () => {
    drag.current = null;
  };

  return (
    <div
      ref={ref}
      className="relative w-full select-none overflow-hidden rounded-lg border border-line-strong bg-white shadow-sm"
      style={{
        aspectRatio: `${pageW} / ${pageH}`,
        backgroundImage: draft.backgroundUrl ? `url("${assetUrl(draft.backgroundUrl)}")` : undefined,
        backgroundSize: "100% 100%",
      }}
    >
      {!draft.backgroundUrl && <div className="pointer-events-none absolute inset-[3%] border-2 border-line" />}

      {draft.elements.map((el, i) => {
        const [family, weight] = CSS_FONT[el.font] || CSS_FONT.Helvetica;
        return (
          <div
            key={i}
            onPointerDown={(e) => start(i, e, el.x, el.y)}
            onPointerMove={move}
            onPointerUp={end}
            className={`absolute cursor-move whitespace-pre-wrap break-words ${
              i === selected ? "outline outline-2 outline-indigo-500" : "hover:outline hover:outline-1 hover:outline-indigo-300"
            }`}
            style={{
              left: `${el.x}%`,
              top: `${el.y}%`,
              width: `${el.width}%`,
              fontSize: `${el.fontSize * scale}px`,
              lineHeight: 1.15,
              fontFamily: family,
              fontWeight: weight,
              color: el.color,
              textAlign: el.align,
              touchAction: "none",
            }}
          >
            {fill(el.text, values)}
          </div>
        );
      })}

      {draft.qr.enabled && (
        <div
          onPointerDown={(e) => start("qr", e, draft.qr.x, draft.qr.y)}
          onPointerMove={move}
          onPointerUp={end}
          title="Verification QR code"
          className="absolute flex cursor-move items-center justify-center border-2 border-dashed border-line-strong bg-white/70 text-[10px] font-semibold text-muted"
          style={{
            left: `${draft.qr.x}%`,
            top: `${draft.qr.y}%`,
            width: `${draft.qr.size}%`,
            aspectRatio: "1 / 1",
            touchAction: "none",
          }}
        >
          QR
        </div>
      )}
    </div>
  );
}
