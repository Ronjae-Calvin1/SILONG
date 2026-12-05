import { createContext, useContext } from "react";
import type { Facility } from "./api/types";

// Which facility statuses this Admin has not seen yet, for the whole console (FacilityUpdatesProvider).
export interface FacilityUpdatesValue {
  newCount: number; // facilities on the map whose latest status is new to this browser
  isNew: (f: Facility) => boolean;
  markSeen: (f: Facility) => void; // the Admin opened it
  refreshUpdates: () => void; // read the facilities again now, for example right after an action
}

export const FacilityUpdatesContext = createContext<FacilityUpdatesValue>({
  newCount: 0,
  isNew: () => false,
  markSeen: () => undefined,
  refreshUpdates: () => undefined,
});

export function useFacilityUpdates(): FacilityUpdatesValue {
  return useContext(FacilityUpdatesContext);
}
