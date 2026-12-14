export function createOpaqueGuard(findRanges) {
  let cached = null;
  const ranges = source => {
    if (cached?.source !== source) cached = { source, spans: findRanges(source) };
    return cached.spans;
  };
  return {
    ranges,
    clear() { cached = null; },
    prepare(before, after, localSplice) {
      const previous = ranges(before);
      let spans;
      if (localSplice) {
        const { from, to, insert } = localSplice;
        const delta = insert.length - (to - from);
        // The visual validator proved the splice cannot change adjacent blocks.
        // Carry exact offsets forward, but don't trust a splice touching a span.
        spans = [];
        for (const range of previous) {
          if (range.to <= from) spans.push(range);
          else if (range.from >= to) spans.push({ from: range.from + delta, to: range.to + delta });
          else return null;
        }
      } else {
        spans = findRanges(after);
        if (spans.length !== previous.length || previous.some(({ from, to }, index) =>
          before.slice(from, to) !== after.slice(spans[index].from, spans[index].to))) return null;
      }
      // Failed host adoption must not replace the live exact-source witness.
      return () => { cached = { source: after, spans }; };
    },
  };
}
