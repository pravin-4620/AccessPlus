import { useEffect, useRef, useState } from "react";
import { Accessibility, Check, X } from "lucide-react";
import { Action } from "./Controls";
const settings = {
  large: "Larger text",
  contrast: "High contrast",
  still: "Reduce motion",
};
const key = "accessplus-display";
type Setting = keyof typeof settings;
const keys = Object.keys(settings) as Setting[];
function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "{}");
    return keys.filter((k) => stored?.[k] === true);
  } catch {
    return [];
  }
}
export function Preferences() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, update] = useState(readSettings);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    for (const k of keys)
      document.documentElement.classList.toggle(k, active.includes(k));
  }, [active]);
  function setActive(active: Setting[]) {
    update(active);
    try {
      localStorage.setItem(
        key,
        JSON.stringify(Object.fromEntries(active.map((k) => [k, true]))),
      );
    } catch {
      setTemporary(true);
    }
  }
  return (
    <>
      <Action
        className="preferences"
        aria-haspopup="dialog"
        aria-label="Accessibility settings"
        onClick={() => dialog.current?.showModal()}
      >
        <Accessibility />
        <span>Accessibility</span>
      </Action>
      <dialog ref={dialog} aria-labelledby="settings-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="settings-title">Accessibility</h2>
          <Action
            aria-label="Close settings"
            className="icon"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Action>
        </div>
        <p>
          {temporary
            ? "Preferences apply to this session only."
            : "Display preferences are saved on this device."}
        </p>
        {keys.map((k) => (
          <label className="setting" key={k}>
            {settings[k]}
            <input
              type="checkbox"
              checked={active.includes(k)}
              onChange={(e) =>
                setActive(
                  e.target.checked
                    ? [...active, k]
                    : active.filter((v) => v !== k),
                )
              }
            />
          </label>
        ))}
        <div className="flex items-center justify-between gap-2 flex-wrap mt-6">
          <Action onClick={() => setActive([])}>Reset</Action>
          <Action className="primary" onClick={() => dialog.current?.close()}>
            Done <Check />
          </Action>
        </div>
      </dialog>
    </>
  );
}
