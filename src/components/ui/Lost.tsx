'use client';

/** When there's nothing to show. It never links to the main site: labels, artists and YouTube can land here too. */
export default function Lost({ title, line, label, onClick }: { title: string; line: string; label: string; onClick?: () => void }) {
  return <main className="min-h-screen grid place-content-center justify-items-start gap-4 px-6 bg-[#111] text-[#f6efe0]">
    <h1 className="bigtype m-0 text-[clamp(3rem,12vw,6rem)] leading-[.9] max-w-[11ch]">{title}</h1>
    <p className="m-0 text-[17px] font-medium max-w-[40ch] text-[#d6cfc0]">{line}</p>
    <button type="button" className="mt-3 min-h-[48px] px-6 rounded-full bg-[#f6efe0] text-[#111] text-[16px] font-bold" onClick={onClick ?? (() => window.history.back())}>{label}</button>
  </main>;
}
