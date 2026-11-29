import type { Facility } from "../types";

const OPEN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';

export function pinIconSvg(f: Facility): string {
  if (f.type === "hospital")
    return `${OPEN}<path d="M3 10.8L12 3.5l9 7.3V20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20z" stroke-width="2.2"/><path d="M12 10.6v7M8.7 14.1h6.6" stroke-width="3.4" stroke-linecap="square"/></svg>`;
  if (f.type === "clinic")
    return `${OPEN}<rect x="3.5" y="7.5" width="17" height="12.5" rx="2.5"/><path d="M9 7.5V5.5h6v2"/><path d="M12 10.5v6.5M8.75 13.75h6.5" stroke-width="2.8"/></svg>`;
  if (f.center_type === "temporary")
    return `${OPEN}<path d="M12 4L3.5 19h17L12 4z"/><path d="M9.8 19l2.2-4.5 2.2 4.5"/></svg>`;
  return `${OPEN}<path d="M3.5 11L12 4l8.5 7"/><path d="M6 10v10h12V10"/></svg>`;
}