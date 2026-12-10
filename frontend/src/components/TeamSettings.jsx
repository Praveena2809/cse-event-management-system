// Team competition settings for a session: one leader registers the whole team.
export default function TeamSettings({ value, onChange, idPrefix }) {
  const team = value || { enabled: false, minSize: 2, maxSize: 4 };
  const set = (patch) => onChange({ ...team, ...patch });
  return (
    <div className="border border-line p-3 md:col-span-2">
      <label className="flex items-center gap-2 text-sm text-fg">
        <input type="checkbox" checked={!!team.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        Team event <span className="text-muted">— one leader registers the whole team and pays one entry fee</span>
      </label>
      {team.enabled && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-sm">
          <div>
            <label htmlFor={`${idPrefix}-min`} className="field-label">
              Min members
            </label>
            <input
              id={`${idPrefix}-min`}
              type="number"
              min={1}
              max={20}
              value={team.minSize}
              onChange={(e) => set({ minSize: Number(e.target.value) })}
              className="input mt-1 w-full"
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-max`} className="field-label">
              Max members
            </label>
            <input
              id={`${idPrefix}-max`}
              type="number"
              min={2}
              max={20}
              value={team.maxSize}
              onChange={(e) => set({ maxSize: Number(e.target.value) })}
              className="input mt-1 w-full"
            />
          </div>
          <p className="col-span-2 text-xs text-muted">Capacity counts people, not teams. Guest links are switched off for team events.</p>
        </div>
      )}
    </div>
  );
}
