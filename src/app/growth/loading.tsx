/** Shown straight away while the figures load, in the shape of the page that's coming. */
export default function Loading() {
  return <main className="min-h-screen bg-paper px-5 pt-28 sm:px-10" aria-busy="true">
    <p role="status" className="bigtype m-0 text-[clamp(3rem,12vw,6rem)] leading-[.9]">Getting the numbers…</p>
    <div className="mt-10 grid gap-3 animate-pulse" aria-hidden>{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="h-16 rounded-[18px] bg-black/[.06]" />)}</div>
  </main>;
}
