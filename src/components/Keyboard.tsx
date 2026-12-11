"use client";
/**
 * On-screen Coptic keyboard (BRIEF.md 4.5): the 32 letters in alphabet order, jinkim, overline,
 * space and delete. Keys are built from code points, so nothing is typed from memory.
 * Same layout on phone and laptop; on laptop, physical Backspace and Space also work.
 */
import { ALPHABET, JINKIM, OVERLINE } from "@/lib/coptic";

export function insertAt(value: string, key: string): string {
  if (key === "delete") {
    // delete removes a trailing mark first, then the letter on the next press
    const chars = [...value];
    chars.pop();
    return chars.join("");
  }
  if (key === JINKIM || key === OVERLINE) {
    const last = [...value].pop();
    if (!last || last === " ") return value; // a mark needs a letter before it
  }
  return (value + key).normalize("NFC");
}

export function Keyboard({ onKey, capitals = false, label = "Coptic keyboard", names }: { onKey: (k: string) => void; capitals?: boolean; label?: string; names?: Map<string, string> }) {
  return (
    <div role="group" aria-label={label} className="kbd grid grid-cols-8 gap-1 select-none">
      {ALPHABET.map((l) => {
        const ch = capitals ? l.capital : l.small;
        return (
          <button key={l.small} type="button" className="kbd-key" onClick={() => onKey(ch)} aria-label={names?.get(l.small) ?? `U+${ch.codePointAt(0)!.toString(16).toUpperCase()}`}>
            <span lang="cop" aria-hidden="true">{ch}</span>
          </button>
        );
      })}
      <button type="button" className="kbd-key col-span-2" onClick={() => onKey(JINKIM)} aria-label="Jinkim mark on the last letter">
        <span className="label">jinkim</span>
      </button>
      <button type="button" className="kbd-key col-span-2" onClick={() => onKey(OVERLINE)} aria-label="Overline on the last letter">
        <span className="label">overline</span>
      </button>
      <button type="button" className="kbd-key col-span-2" onClick={() => onKey(" ")} aria-label="Space">
        <span className="label">space</span>
      </button>
      <button type="button" className="kbd-key col-span-2" onClick={() => onKey("delete")} aria-label="Delete">
        <span className="label">delete</span>
      </button>
    </div>
  );
}
