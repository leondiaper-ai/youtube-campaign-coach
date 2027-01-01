import type { ReactNode } from 'react';

export const metadata = { title: 'Privacy and terms', description: 'What this site keeps, why, and the rules for using it.' };

/* Plain words, and every line true of the code. If you change what's saved, for how long, or who sees it, change this too. */
const link = 'underline underline-offset-4 font-bold';
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className={link} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section className="py-7 border-t border-black/15"><h2 className="bigtype m-0 text-[clamp(1.8rem,7vw,2.6rem)] leading-none">{title}</h2><div className="mt-3 grid gap-3 text-[17px] leading-[1.5] text-[#3d3933]">{children}</div></section>;
}

export default function PrivacyPage() {
  return <main className="min-h-screen bg-paper text-ink">
    <div className="px-5 sm:px-10 pt-14 pb-10 text-[#f6efe0]" style={{ background: 'radial-gradient(120% 90% at 100% 0%, #1f5c49, #111 65%)' }}>
      <h1 className="bigtype m-0 max-w-[720px] mx-auto text-[clamp(3rem,13vw,5.5rem)] leading-[.9]">Privacy and terms</h1>
      <p className="mt-5 mb-0 max-w-[720px] mx-auto text-[18px] font-medium">We look at public YouTube figures and the campaign plans teams type in. We don’t sell anything, show ads or follow you around.</p>
    </div>
    <article className="max-w-[720px] mx-auto px-5 sm:px-10 pt-8 pb-16 [&>section:first-child]:border-t-0">
      <Part title="Who runs it">
        <p className="m-0">Leon Diaper makes and runs this site for the music teams and artists he works with. YouTube and Google don’t run it or endorse it. For any question, or to have something removed, ask Leon or whoever sent you your link.</p>
      </Part>
      <Part title="What we get from YouTube">
        <p className="m-0">This site uses YouTube API Services. We read what anyone can see: channel names and pictures, subscriber and view totals, video titles, thumbnails, dates and view counts, and some public comments. We never ask you to connect a YouTube account, and we can’t see a private one.</p>
        <p className="m-0">We use it to show how a channel is doing and suggest what to do next. We save daily totals so we can show what’s changed over time.</p>
        <p className="m-0">Google’s own rules cover what YouTube holds about you: <Out href="https://policies.google.com/privacy">Google’s Privacy Policy</Out>.</p>
      </Part>
      <Part title="What you give us">
        <p className="m-0">Campaign dates, plans, notes and any links you add. We keep them until someone deletes them or asks us to. The main team can see all of them. A label sees its own.</p>
        <p className="m-0">If you ask a question, it goes to Claude, an AI made by Anthropic, along with the figures and plans on that page. It travels through Vercel, who host this site. We keep the answer for six hours so the same question doesn’t cost twice. Don’t type anything personal in there.</p>
        <p className="m-0">AI gets things wrong. Check its advice before you act on it.</p>
      </Part>
      <Part title="Cookies and your browser">
        <p className="m-0">We only use cookies to keep you signed in, or to remember that you opened a territory’s or YouTube’s page. A label login lasts eight hours. The others last up to three months, and the one that lets the site’s owner change the password lasts just over a year.</p>
        <p className="m-0">Some pages also keep a draft plan or a setting in your own browser. Clearing your browser removes it.</p>
      </Part>
      <Part title="What we count">
        <p className="m-0">We count how many times each part of the site is opened in a day, and keep those counts for about 13 months. For a label’s workspace, that’s how often that workspace was opened. We don’t record who opened it. To tell one person opening it three times from three people, we add a scrambled code made from your internet address and browser to a counter. The counter can say how many codes went in, but nobody can read them back out, and it goes after 90 days.</p>
        <p className="m-0">We also count how long pages take to show, and which kind of page breaks when something goes wrong. Never what was on it.</p>
        <p className="m-0">To stop people guessing passwords, flooding the AI or upsetting the counts, we briefly keep a scrambled version of your internet address, for an hour at most.</p>
      </Part>
      <Part title="Who else is involved">
        <p className="m-0">Vercel hosts the site and Upstash stores what’s saved. Anthropic answers questions. Some pictures, videos and figures load from YouTube or Chartmetric. Vercel and YouTube can see your internet address when your browser loads something from them, as with any website, and YouTube may set its own cookies if you play a video.</p>
      </Part>
      <Part title="Using the site">
        <p className="m-0">By using it, you agree to <Out href="https://www.youtube.com/t/terms">YouTube’s Terms of Service</Out>.</p>
        <p className="m-0">Keep passwords and private links to the people they were meant for. Unreleased plans are private, so please don’t pass them on.</p>
        <p className="m-0">Figures can be late, rounded or missing, and advice is only advice. The site comes as it is, and what you decide to do with it is up to you. Artists’ names, pictures and videos belong to their owners.</p>
      </Part>
      <Part title="Your rights">
        <p className="m-0">You can ask what we hold about you, and ask us to correct or delete it. In the UK you can also complain to the <Out href="https://ico.org.uk/make-a-complaint/">Information Commissioner’s Office</Out>.</p>
        <p className="m-0 text-[15px]">Last updated 1 January 2027.</p>
      </Part>
    </article>
  </main>;
}
