// Small line icons for report cards and chips. Decorative only: the text beside each icon says the same.
export type MiniIconName = "help" | "hazard" | "clock" | "user" | "question" | "shield" | "check" | "x" | "alert";

export default function MiniIcon({ name }: { name: MiniIconName }) {
  return (
    <svg className="mini-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      {name === "help" && (
        <>
          <path d="M12 3.5 2.5 20h19L12 3.5Z" />
          <path d="M12 10v4M12 17h.01" />
        </>
      )}
      {name === "hazard" && (
        <>
          <path d="M4 10v4h3l7 4V6L7 10H4Z" />
          <path d="M17.5 9.5a4 4 0 0 1 0 5" />
        </>
      )}
      {name === "clock" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </>
      )}
      {name === "user" && (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </>
      )}
      {name === "question" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.3M12 16.8h.01" />
        </>
      )}
      {name === "shield" && <path d="M12 3 5 6v5.5c0 4.2 2.9 7.6 7 9.5 4.1-1.9 7-5.3 7-9.5V6l-7-3Z" />}
      {name === "check" && <path d="m5 12.5 4.5 4.5L19 7.5" />}
      {name === "x" && <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />}
      {name === "alert" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5v5.5M12 16.5h.01" />
        </>
      )}
    </svg>
  );
}
