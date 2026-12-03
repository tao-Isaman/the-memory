// Soft white halo behind น้องปู so the mascot stands out from busy festive
// backgrounds (น้องหลิว's idea, 2026-12-03). Place as the first child of a
// `relative` mascot box; siblings after it need `relative` to sit on top.
export default function GiftGlow() {
  return <div aria-hidden="true" className="pointer-events-none absolute -inset-[24%] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.95),rgba(255,255,255,0.7)_60%,rgba(255,255,255,0))] blur-md" />;
}
