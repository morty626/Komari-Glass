import type { PingTask } from "./types";

const carriers = [
  { key: "telecom", label: "电信", color: "#fb7185", aliases: ["电信", "telecom", "ctcc"] },
  { key: "mobile", label: "移动", color: "#34d399", aliases: ["移动", "mobile", "cmcc"] },
  { key: "unicom", label: "联通", color: "#60a5fa", aliases: ["联通", "unicom", "cucc"] },
] as const;

type Carrier = (typeof carriers)[number]["key"];
export type PingTaskSelection = Record<Carrier | `${Carrier}V6`, string>;

function addressFamily(name: string) {
  return name.normalize("NFKC").match(/(?:ip\s*)?v([46])(?![0-9])/i)?.[1];
}

function matchesCarrier(name: string, aliases: readonly string[]) {
  const normalized = name.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, "");
  return aliases.some((alias) => normalized.includes(alias));
}

export function selectCarrierTasks(tasks: PingTask[], selection: PingTaskSelection) {
  const manual = Object.values(selection).some(Boolean);
  const hasTaggedCarriers = tasks.some((task) => addressFamily(task.name) &&
    carriers.some(({ aliases }) => matchesCarrier(task.name, aliases)));
  const used = new Set<number>();
  const rows: { task: PingTask; label: string; color: string }[] = [];
  const add = (task: PingTask, carrier: (typeof carriers)[number], family?: string) => {
    used.add(task.id);
    rows.push({ task, label: family ? `${carrier.label} IPv${family}` : carrier.label, color: carrier.color });
  };

  for (const carrier of carriers) {
    if (manual) {
      for (const family of ["4", "6"]) {
        const name = family === "4" ? selection[carrier.key] : selection[`${carrier.key}V6`];
        if (!name) continue;
        const task = tasks.find((candidate) => candidate.name.trim() === name && !used.has(candidate.id));
        if (task) add(task, carrier, addressFamily(task.name) ?? family);
      }
      continue;
    }
    const matches = tasks.filter((task) => !used.has(task.id) && matchesCarrier(task.name, carrier.aliases));
    const tagged = matches.filter((task) => addressFamily(task.name));
    if (tagged.length) {
      for (const family of ["4", "6"]) {
        const task = tagged.find((candidate) => addressFamily(candidate.name) === family);
        if (task) add(task, carrier, family);
      }
    } else if (matches.length) {
      add(matches[0], carrier);
    }
  }

  // Keep upstream's positional fallback only for legacy, unversioned tasks.
  if (!manual && !hasTaggedCarriers) {
    for (const carrier of carriers) {
      if (rows.some((row) => row.label === carrier.label)) continue;
      const task = tasks.find((candidate) => !used.has(candidate.id) && !addressFamily(candidate.name));
      if (task) add(task, carrier);
    }
    rows.sort((a, b) => carriers.findIndex((c) => c.label === a.label) -
      carriers.findIndex((c) => c.label === b.label));
  }
  return rows;
}
