import type { Mentor } from "./shared";
import mentors from "../server/canon.json";
export function Portrait({ m }: { m: Mentor }) {
  if (m.slug === "john-d-rockefeller")
    return (
      <span
        aria-hidden
        className="portrait"
        style={{
          backgroundImage: "url(/rockefeller.webp)",
          backgroundSize: "cover",
        }}
      />
    );
  const i = mentors.findIndex((x) => x.slug === m.slug);
  return (
    <span
      aria-hidden
      className="portrait"
      style={{
        backgroundImage:
          "url(/" + (i < 20 ? "portraits" : "founders") + ".webp)",
        backgroundSize: i < 20 ? "500% 400%" : "300% 100%",
        backgroundPosition:
          i < 20
            ? (i % 5) * 25 + "% " + (Math.floor(i / 5) * 100) / 3 + "%"
            : (i - 20) * 50 + "% 0",
      }}
    />
  );
}
