import { createElement as h, type ReactNode } from "react";

type Choice = { id: string; label: string; watch: ReactNode };

export function CaseButtons({ choices, active, name, choose, error }: {
  choices: Choice[];
  active?: string;
  name: string;
  choose: (id: string) => void;
  error?: string;
}) {
  return h("div", { "data-slot": "stem-cases", role: "group", "aria-label": name },
    ...choices.map(({ id, label }) => h("button", {
      key: id, type: "button", "aria-pressed": active === id, onClick: () => choose(id),
    }, label)),
    h("div", { role: "status", "aria-atomic": true }, error || choices.find((c) => c.id === active)?.watch),
  );
}
