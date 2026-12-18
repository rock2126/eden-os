// Share the tab artwork with the loading screen and the menu button.
export function EdenMark({ size }: { size: number }) {
  return <img src="/favicon.svg?v=leaf1" alt="" width={size} height={size} draggable={false}
    style={{ display: "block", flexShrink: 0, filter: "drop-shadow(0 2px 6px #337cff48)" }} />;
}
