import { useMediaQuery } from "./useMediaQuery";
import DesktopConsole from "./DesktopConsole";
import PhoneConsole from "./PhoneConsole";
import SummaryProvider from "./SummaryProvider";

// One console, two layouts: the phone layout below 768 px, the computer layout above.
// The badge counts are polled here, once, so they show on every screen of both layouts.
export default function Console() {
  const phone = useMediaQuery("(max-width: 767px)");
  return <SummaryProvider>{phone ? <PhoneConsole /> : <DesktopConsole />}</SummaryProvider>;
}
