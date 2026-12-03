// Soft white halo behind น้องปู so the mascot stands out from busy festive
// backgrounds (น้องหลิว's idea, 2026-12-03). Place as the first child of a
// `relative` mascot box; siblings after it need `relative` to sit on top.
export default function GiftGlow() {
  return <div aria-hidden="true" className="pointer-events-none absolute inset-[4%] rounded-full bg-white/80 blur-2xl" />;
}
