/** What a person sees of a new version of the app: one button when it is ready, and the rest in the settings. */
import { useSyncExternalStore } from "react";
import { useStudio } from "./context.tsx";
import type { Stand } from "./model/updater.ts";

export function useUpdate(): { now: Stand; install: () => void } {
  const { updater, ws, tell } = useStudio();
  const now = useSyncExternalStore(updater.subscribe, () => updater.view);
  const install = () => {
    if (ws.view.busy.size) return tell("The assistant still works. Update when it has finished");
    void updater.install(() => ws.flush()).then(() => {
      // The button goes away then, so somebody has to say why
      if (updater.view.s === "stuck") tell(`Version ${updater.view.to.version} could not be put in place. Your work is kept. The settings have a link to download it`);
    });
  };
  return { now, install };
}
/** Stands in the corner only while a new version waits. It never starts by itself, since a class may be watching. */
export function UpdateButton() {
  const { now, install } = useUpdate();
  if (now.s !== "ready" && now.s !== "installing") return null;
  return <button type="button" className="st-button st-update" disabled={now.s === "installing"} title={`Version ${now.to.version} is ready. Your work is kept, and the app opens again by itself`} onClick={install}>{now.s === "installing" ? "Updating" : "Restart to update"}</button>;
}
