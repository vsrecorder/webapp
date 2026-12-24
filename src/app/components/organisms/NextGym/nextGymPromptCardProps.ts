// 案A「次はどこで対戦する？」をどこに出しているか
export type NextGymPromptPlacement = "record" | "home";

// カードの枠。実体(NextGymPromptCard)と骨格(NextGymPromptCardSkeleton)でそろえる
export function nextGymPromptCardProps(placement: NextGymPromptPlacement) {
  return placement === "home"
    ? { className: "border-2 border-primary bg-primary/5" }
    : { className: "w-full border-2 border-primary/40", shadow: "sm" as const };
}
