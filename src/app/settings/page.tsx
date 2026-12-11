"use client";
import { useSettings } from "@/lib/settings";

export default function SettingsPage() {
  const [s, save] = useSettings();
  return (
    <div className="page">
      <h1 className="text-3xl">Settings</h1>
      <fieldset className="mt-6 border-t border-rule pt-4">
        <legend className="label rubric">Pronunciation</legend>
        <label className="mt-2 flex items-center gap-3">
          <input type="radio" checked readOnly /> Greco-Bohairic (church pronunciation)
        </label>
        <p className="label mt-1">Old Bohairic will be offered later as a separate choice. The two are never mixed.</p>
      </fieldset>
      <fieldset className="mt-6 border-t border-rule pt-4">
        <legend className="label rubric">Daily goal</legend>
        <select className="mt-2 min-h-11 border border-ink bg-paper px-2" value={s.dailyGoal} onChange={(e) => save({ dailyGoal: Number(e.target.value) })} aria-label="Daily goal in points">
          {[10, 20, 30, 50].map((n) => (
            <option key={n} value={n}>
              {n} points a day
            </option>
          ))}
        </select>
      </fieldset>
      <fieldset className="mt-6 border-t border-rule pt-4">
        <legend className="label rubric">Reviewers</legend>
        <label className="mt-2 flex items-start gap-3">
          <input type="checkbox" className="mt-1.5" checked={s.preview} onChange={(e) => save({ preview: e.target.checked })} />
          <span>
            Reviewer preview
            <span className="label block">Shows content that no reviewer has approved yet, marked as such. Learners never see it.</span>
          </span>
        </label>
      </fieldset>
    </div>
  );
}
