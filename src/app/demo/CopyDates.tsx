'use client';

import { useState } from 'react';

export default function CopyDates({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };
  return (
    <div className="rounded-[14px] border border-[#DEDAD0] bg-white">
      <pre className="m-0 whitespace-pre-wrap px-3.5 py-2.5 font-sans text-[13px] leading-[1.55] text-[#15151A]">{text}</pre>
      <div className="flex items-center justify-between gap-3 border-t border-[#EEEAE0] px-3.5 py-2">
        <span className="text-[12px] text-[#6B6A72]">The Vaccines · real release schedule</span>
        <button type="button" onClick={copy}
          className="rounded-[10px] bg-[#15151A] px-3.5 py-1.5 text-[13px] font-bold text-white hover:bg-[#2C25FF]">
          {copied ? '✓ Copied' : 'Copy dates'}
        </button>
      </div>
    </div>
  );
}
