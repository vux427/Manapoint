/** Relative demo clocks stay useful over time. Plain CardState[] also works. */
export function materializeFixture(cards, now = Date.now()) {
  const at = (minutes) => new Date(now + minutes * 60_000).toISOString();
  return cards.map((card) => ({
    ...card,
    windows: card.windows.map(({ resetInMinutes, runOutInMinutes, ...w }) => {
      if (Number.isFinite(resetInMinutes)) w.resetsAt = at(resetInMinutes);
      if (Number.isFinite(runOutInMinutes)) w.runsOutAt = at(runOutInMinutes);
      return w;
    }),
  }));
}
