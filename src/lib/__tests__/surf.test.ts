import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { archetype, WISHES, isWish, buildSurf, chooseChannel, commentScore, formatOf, isLive, isPast, isTap, mixComments, parseArtistName, type Found, parseChannelInput, parseIsoDuration, pickComments, songName, weeklyPattern, type SurfChannel, type SurfVideo } from '../surf';

const NOW = Date.parse('2026-12-24T09:00:00Z');
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const vid = (id: string, over: Partial<SurfVideo> = {}): SurfVideo => ({
  id, title: id, song: id, at: daysAgo(10), views: 1000, likes: 50, comments: 5, dur: 200, kind: 'video', embed: true, hasLinks: true, ...over,
});
const channel: SurfChannel = {
  id: 'UC' + 'x'.repeat(22), name: 'Test Band', handle: '@testband', avatar: '', since: daysAgo(3000), subs: 1000,
  views: 100_000, uploads: 40, hasTrailer: false, hasAbout: true, hasBanner: true, playlists: 4,
};

test('reads handles, names and links', () => {
  assert.deepEqual(parseChannelInput('@testband'), { handle: 'testband' });
  assert.deepEqual(parseChannelInput(' Test Band '), { handle: 'TestBand' });
  assert.deepEqual(parseChannelInput('https://www.youtube.com/@testband/videos?x=1'), { handle: 'testband' });
  assert.deepEqual(parseChannelInput('https://youtube.com/channel/' + channel.id), { id: channel.id });
  assert.equal(parseChannelInput(''), null);
  assert.equal(parseChannelInput('<script>'), null);
});

test('reads plain names as names, and leaves @s and links alone', () => {
  assert.equal(parseArtistName('  the   vaccines '), 'the vaccines');
  assert.equal(parseArtistName('AC/DC'), 'AC/DC');
  for (const no of ['@thevaccinesuk', 'https://youtube.com/@x', channel.id, '', '!!!', '<b>x']) assert.equal(parseArtistName(no), null, no);
});

test('goes straight to a clear match, and asks when it is not sure', () => {
  const ch = (id: string, name: string, subs: number, over: Partial<Found> = {}): Found => ({ id, name, handle: '@' + id, subs, uploads: 10, music: true, ...over });
  assert.equal(chooseChannel('vaccines', [ch('a', 'The Vaccines', 141_000), ch('b', 'Vaccines', 900, { music: false })]).go?.id, 'a');
  assert.equal(chooseChannel('sigur ros', [ch('a', 'Sigur Rós', 900_000)]).go?.id, 'a');
  assert.equal(chooseChannel('thevaccinesuk', [ch('thevaccinesuk', 'The Vaccines', 141_000)]).go?.id, 'thevaccinesuk');
  assert.equal(chooseChannel('the vaccines', [ch('a', 'The Vaccines', 141_000), ch('v', 'TheVaccinesVEVO', 88_400)]).go?.id, 'a');
  assert.equal(chooseChannel('florence and the machine', [ch('a', 'Florence + The Machine', 3e6)]).go?.id, 'a');
  assert.equal(chooseChannel('florence and the machine', [ch('a', 'florencemachine', 3e6, { aka: 'Florence + the Machine' }), ch('t', 'Florence + The Machine - Topic', 2e6)]).go?.id, 'a');
  const two = chooseChannel('Bush', [ch('a', 'Bush', 500_000), ch('b', 'BUSH', 300_000), ch('c', 'Kate Bush', 900_000), ch('d', 'Something Else', 5e6)]);
  assert.equal(two.go, null);
  assert.deepEqual(two.maybe.map(m => m.id), ['a', 'b', 'c']);
  assert.equal(chooseChannel('nobody at all', [ch('d', 'Something Else', 5e6)]).maybe.length, 0);
  assert.equal(chooseChannel('raye', [ch('x', 'Raye', 40, { music: false })]).go, null);
  // A stranger with the right name and two subscribers is not the artist.
  assert.equal(chooseChannel('k trap', [ch('x', 'K TRAP OFFICIAL', 2)]).go, null);
  assert.equal(chooseChannel('k trap', [ch('x', 'K TRAP OFFICIAL', 2), ch('real', 'K-Trap', 250_000)]).go?.id, 'real');
  assert.deepEqual(chooseChannel('k trap', [ch('x', 'K TRAP OFFICIAL', 2), ch('y', 'K-Trap TV', 90_000)]).maybe.map(m => m.id), ['y']);
  assert.equal(chooseChannel('new band', [ch('n', 'New Band', 300, { aka: 'New Band' })]).go?.id, 'n');
  // A slip of the finger is asked about, never assumed.
  const slip = chooseChannel('man / women / chainsaw', [ch('m', 'Man Woman Chainsaw', 4000), ch('d', 'Chainsaw Man Fans', 90_000)]);
  assert.deepEqual([slip.go, slip.guess, slip.maybe.map(m => m.id)], [null, true, ['m']]);
  assert.deepEqual(chooseChannel('artic monkeys', [ch('a', 'Official Arctic Monkeys', 5e6), ch('x', 'Artic Monkeys', 12)]).maybe.map(m => m.id), ['a']);
  assert.equal(chooseChannel('raidohead', [ch('a', 'Radiohead', 3e6)]).guess, true);
  assert.equal(chooseChannel('muse', [ch('a', 'Mude', 3e6)]).maybe.length, 0);
  assert.equal(chooseChannel('the cure', [ch('a', 'The Cute', 3e6)]).maybe.length, 0);
  assert.equal(chooseChannel('bush', [ch('a', 'Bush', 500_000), ch('b', 'BUSH', 300_000)]).guess, undefined);
});

test('finds the song inside a video title', () => {
  assert.equal(songName('Test Band - Big Song (Official Video)', 'Test Band'), 'Big Song');
  assert.equal(songName('Big Song [Lyric Video]', 'Test Band'), 'Big Song');
  assert.equal(songName('Paramore: Decode [OFFICIAL VIDEO]', 'Paramore'), 'Decode');
  assert.equal(songName('Chapter One: The Start', 'Test Band'), 'Chapter One: The Start');
  assert.equal(songName('Aphex Twin - #19 (Official Audio)', 'Aphex Twin'), '#19');
  assert.equal(songName('Test Band - Big Song #shorts #newmusic', 'Test Band'), 'Big Song');
  assert.equal(songName('Test Band - Big Song (feat. Someone)', 'TestBandVEVO'), 'Big Song (feat. Someone)');
  assert.equal(songName('Arctic Monkeys - R U Mine? (Official Video)', 'Official Arctic Monkeys'), 'R U Mine?');
  assert.equal(songName('Test Band - Big Song (Good Remix - Extended Mix)', 'Test Band'), 'Big Song (Good Remix)');
  assert.equal(songName('\u200b#bigsong #testband', 'Test Band'), 'bigsong testband');
  assert.equal(songName("[CHOREOGRAPHY] BTS (방탄소년단) 'Butter' Special Performance Video", 'BTS'), 'Butter');
  assert.equal(songName("BTS (방탄소년단) 'Savage Love' (Laxed – Siren Beat) [BTS Remix]", 'BTS'), 'Savage Love');
  assert.equal(songName("RM's NORMAL LOG", 'BTS'), "RM's NORMAL LOG");
  assert.equal(songName("Let's just have fun, it's Friday", 'BTS'), "Let's just have fun, it's Friday");
  assert.equal(songName("Test Band - Rockin' (Live at 'The Venue')", 'Test Band'), "Rockin' (Live at 'The Venue')");
  assert.equal(songName('Test Band - "Big Song" (Official Video)', 'Test Band'), 'Big Song');
  assert.equal(songName('Join my #BigChallenge and share #shorts #testband', 'Test Band'), 'Join my BigChallenge and share');
  assert.equal(songName('【公式和訳MV】Nirvana「Smells Like Teen Spirit」(Official Music Video)', 'Nirvana'), 'Smells Like Teen Spirit');
  assert.equal(songName('Studio diary', 'Test Band'), 'Studio diary');
});

test('the request line only takes wishes from the list, and the site offers exactly those', () => {
  assert.equal(isWish('live'), true);
  for (const bad of ['', 'LIVE', '__proto__', '<b>', null, 3]) assert.equal(isWish(bad), false);
  const code = fs.readFileSync('channel-surf/surf.js', 'utf8');
  const lists = (name: string) => (code.match(new RegExp(`const ${name} = d\\.channel\\.past \\? \\[([\\s\\S]*?)\\n    \\] : \\[([\\s\\S]*?)\\n    \\];`)) ?? []).slice(1)
    .map(block => Array.from(block.matchAll(/^      \['(\w+)'/gm), m => m[1]));
  // One list for artists still going, one for those who have stopped. Both save under the same keys.
  assert.deepEqual(lists('WISHES'), [[...WISHES], [...WISHES]]);
  const ideas = lists('ideas');
  assert.equal(ideas.length, 2);
  // The ones built from what an artist's fans like most sit in a block of their own.
  const loved = Array.from((code.match(/const more = \{([\s\S]*?)const best =/)?.[1] ?? '').matchAll(/\['([a-z]+)', ['`]/g), m => m[1]);
  assert.ok(loved.length > 15);
  for (const key of ideas[0].concat(ideas[1], loved)) assert.equal(isTap('idea', key), true, key);
});

test('an artist’s own version only offers votes the counter takes', () => {
  const skins = fs.readdirSync('channel-surf').filter(f => fs.existsSync(`channel-surf/${f}/skin.js`));
  assert.ok(skins.includes('kettama'));
  for (const skin of skins) {
    const code = fs.readFileSync(`channel-surf/${skin}/skin.js`, 'utf8');
    const wishes = Array.from((code.match(/\n    wishes: \{([\s\S]*?)\n    \},/)?.[1] ?? '').matchAll(/(\w+): \['/g), m => m[1]);
    const ideas = Array.from((code.match(/\n    ideas: S => \[([\s\S]*?)\n    \],/)?.[1] ?? '').matchAll(/\['([a-z]+)', '/g), m => m[1]);
    assert.ok(wishes.length && ideas.length > 5, skin);
    for (const key of wishes) assert.equal(isWish(key), true, `${skin}: ${key}`);
    for (const key of ideas) assert.equal(isTap('idea', key), true, `${skin}: ${key}`);
    // Not official until somebody's team says so: it says what it is, and stays out of search.
    const page = fs.readFileSync(`channel-surf/${skin}/index.html`, 'utf8');
    if (/a concept/.test(page)) assert.match(page, /noindex/);
  }
});

test('only banks taps from the known lists', () => {
  assert.equal(isTap('wish', 'live'), true);
  assert.equal(isTap('idea', 'demo'), true);
  assert.equal(isTap('go', 'subscribe'), true);
  for (const [ask, pick] of [['idea', 'tour'], ['nope', 'live'], ['__proto__', 'live'], ['constructor', 'name'], ['format', '<b>'], [null, 'live']]) assert.equal(isTap(ask, pick), false);
});

test('reads durations', () => {
  assert.equal(parseIsoDuration('PT3M20S'), 200);
  assert.equal(parseIsoDuration('P1DT1H'), 90_000);
  assert.equal(parseIsoDuration(undefined), 0);
});

test('keeps unkind, sad and spammy comments off the page', () => {
  for (const bad of ['this song is honestly garbage lol', 'played this at my dad’s funeral 😭', 'check out my channel for more lol', 'too short']) {
    assert.equal(commentScore(bad, 9000), -1, bad);
  }
  const picked = pickComments([
    { text: 'my neighbours also love this song, whether they like it or not 😂', likes: 400, videoId: 'a', byOwner: false },
    { text: 'my neighbours also love this song, whether they like it or not 😂', likes: 10, videoId: 'a', byOwner: false },
    { text: 'my dog loves this one, thank you all for listening haha', likes: 900, videoId: 'a', byOwner: true },
  ], new Map([['a', 'Big Song']]));
  assert.equal(picked.length, 1);
  assert.equal(picked[0].song, 'Big Song');
});

test('the same video never has two comments in a row if it can be helped', () => {
  const mix = (s: string) => mixComments(s.split('').map(videoId => ({ videoId }))).map(c => c.videoId).join('');
  for (const s of ['aaabbcd', 'aaabbb', 'abbbcc', 'aabbccdd', 'aaabb']) { const m = mix(s); assert.equal(m.length, s.length); assert.ok(!/(.)\1/.test(m), `${s} → ${m}`); }
  assert.equal(mix('aaaa'), 'aaaa');
  assert.equal(mix(''), '');
});

test('grief stays off the page', () => {
  for (const bad of ['my boyfriend dedicated this song to me, continue to rest in peace 😭', 'We lost a big star today, sing with the angels up there 😭', 'fly high legend, we love you lol'])
    assert.equal(commentScore(bad, 9000), -1, bad);
  for (const good of ['They both sound like angels to me 😭', 'My neighbours called the police for playing this too loud. They were both arrested'])
    assert.ok(commentScore(good, 9000) >= 1.5, good);
});

test('never jokes about a body, or what an artist went through', () => {
  for (const bad of ['Love how her hair looks heavier than her lol', 'someone give her a sandwich, she is so skinny lol', 'I love her but she lost so much weight 😭', 'haha his teeth though', 'She should have gone to rehab lol',
    'Frank at 19. Back to black at 23. Imagine what she would’ve done by 37...']) assert.equal(commentScore(bad, 9000), -1, bad);
  for (const good of ['No one will ever replace her, her voice is beautiful', 'that hairstyle is so iconic to me lol', 'this riff is so heavy my neighbours moved out 😂', 'gives me the chills right to my bones, love it',
    'I am addicted to this song, send help lol']) assert.ok(commentScore(good, 9000) >= 1.5, good);
});

test('puts uploads in the right week', () => {
  const w = weeklyPattern([vid('a', { at: daysAgo(1) }), vid('b', { at: daysAgo(8), kind: 'short' }), vid('c', { at: daysAgo(500) })], NOW);
  assert.equal(w.video[15], 1);
  assert.equal(w.short[14], 1);
  assert.equal(w.video.reduce((a, b) => a + b, 0), 1);
});

test('builds a full result, and never claims a share above 100%', () => {
  const recent = [vid('new', { at: daysAgo(2), views: 900 }), vid('s', { kind: 'short', views: 5000, at: daysAgo(20) })];
  const popular = [vid('big', { views: 60_000, at: daysAgo(3000) }), vid('mid', { views: 9000 }), vid('mid2', { views: 8000 })];
  const r = buildSurf(channel, recent, popular, [], NOW);
  assert.equal(r.hits[0].id, 'big');
  assert.equal(r.share, 0.6);
  assert.equal(r.quiet, 2);
  assert.equal(new Set(r.trophies.map(t => t.video.id)).size, r.trophies.length);
  assert.equal(r.stickers.find(s => s.key === 'trailer')?.got, false);
  assert.equal(buildSurf({ ...channel, views: 10 }, recent, popular, [], NOW).share, null);
});

test('names a format only when the title does', () => {
  const f = (title: string, over: Partial<SurfVideo> = {}) => formatOf(vid('x', { title, ...over }));
  assert.equal(f('Test Band - Big Song (Official Video)'), 'omv');
  assert.equal(f('Test Band - Live Forever (Official Video)', { kind: 'live' }), 'omv');
  assert.equal(f('Test Band - Big Song (Live on KEXP)', { kind: 'live' }), 'live');
  assert.equal(f('Test Band - Big Song (Official Lyric Video)'), 'lyric');
  assert.equal(f('Test Band - Big Song (Visualiser)', { dur: 40 }), 'visualiser');
  assert.equal(f('Test Band - Big Song'), null);
  assert.equal(f('Big Song live', { kind: 'short' }), null);
});

test('knows a gig from a song with live in its name', () => {
  for (const t of ['The Strokes - You Only Live Once (Official HD Video)', 'Oasis - Live Forever (Official HD Remastered Video)', 'Live and Let Die', 'Live In The Moment', 'Taylor Swift - Long Live',
    'ZAYN, Taylor Swift - I Don’t Wanna Live Forever (Fifty Shades Darker)', 'Where Do You Live', 'The Strokes - I\'ll Try Anything Once ("You Only Live Once" demo) (Heart In a Cage B-side)', 'Big Song (Live Forever Demo)', 'Live Your Life (Official Audio)']) {
    assert.equal(isLive(t), false, t);
    assert.notEqual(formatOf(vid('x', { title: t })), 'live', t);
  }
  assert.equal(formatOf(vid('x', { title: 'The Strokes - You Only Live Once (Official HD Video)' }), 'The Strokes'), 'omv');
  assert.equal(formatOf(vid('x', { title: 'E3 - 5guys talking about things they know nothing about', kind: 'live', dur: 1500 })), null);
  for (const t of ['The Strokes - Lonely in the Future (Live from SNL)', 'BUSH - Landslide (Rooftop Live)', 'IDLES live at Le Bataclan in Paris, Dec 2018 (Full Concert)', 'Dua Lipa - Live From Mexico', 'Big Song live',
    'Fred again.. - Rooftop Live (Arun’s Roof, London)', "K-Trap - Countdown To 'When The Dust Settles' EP - LIVE", 'Big Song live in London', 'Nearly Daffodils live on @kexp', 'Gorillaz - Clint Eastwood (Live BRITs Performance)', 'Florence + The Machine - Sympathy Magic (Everybody Scream Tour Live)', 'Oasis - Live Forever (Live at Knebworth)', 'Little Simz - Flowers (Official Live Video)'])
    assert.equal(isLive(t), true, t);
});

test('sorts what BTS really post, without mistaking their name for behind the scenes', () => {
  const f = (title: string) => formatOf(vid('x', { title }), 'BTS');
  assert.equal(f('3 DAYS IN LA l V’s VLOG'), 'vlog');
  assert.equal(f("BTS WORLD TOUR ‘ARIRANG’ IN BUSAN Sketch"), 'bts');
  assert.equal(f("BTS (방탄소년단) 'SWIM' Stage CAM @ iHeartRadio Music Festival 2026"), 'live');
  assert.equal(f("[CHOREOGRAPHY] BTS (방탄소년단) 'Butter' Special Performance Video"), 'dance');
  assert.equal(f("BTS (방탄소년단) ‘Merry Go Round’ Official MV"), 'omv');
  assert.equal(f("BTS WORLD TOUR 'ARIRANG' LIVE VIEWING FROM JAKARTA - Teaser"), null);
  assert.equal(f('BTS in Toronto EP. 2'), null);
  assert.equal(formatOf(vid('x', { title: 'Test Band - Making the album (BTS)' }), 'Test Band'), 'bts');
});

test('knows who has stopped, and who came back', () => {
  assert.equal(isPast({ died: [], ended: [1994], started: [1987] }, 2026), true);
  assert.equal(isPast({ died: [2011], ended: [], started: [2002] }, 2026), true);
  assert.equal(isPast({ died: [], ended: [2009], started: [1991, 2024] }, 2026), false);
  assert.equal(isPast({ died: [], ended: [], started: [2010] }, 2026), false);
  assert.equal(buildSurf({ ...channel, past: true }, [], [vid('a'), vid('b'), vid('c')], [], NOW).type.name, 'a legend');
});

test('gives every channel a title that is true of it', () => {
  const none = () => Array(16).fill(0), every = () => Array(16).fill(1);
  const d = (over: object = {}, ages = [1, 2, 5, 6, 7], ch: object = {}) => ({
    channel: { id: 'UCx', subs: 2_000_000, past: false, ...ch }, hits: ages.map((y, i) => vid('h' + i, { at: new Date(NOW - y * 366 * 86_400_000).toISOString(), views: 1000 - i * 200 })),
    share: .1, quiet: 40, weeks: { video: none(), short: none(), live: none() }, shorts: { top: [] }, at: new Date(NOW).toISOString(), ...over,
  });
  const on = { quiet: 3, weeks: { video: every(), short: none(), live: none() } }, old = [17, 17, 16, 15, 15];
  const name = (...a: Parameters<typeof d>) => archetype(d(...a)).name;
  assert.equal(name(on), 'major aura');
  assert.equal(name({ quiet: 118 }), 'gen zzz');
  assert.equal(name({ quiet: 500 }), 'left us on read');
  assert.match(name({}, old), /^(unc|boomer) approved$/);
  assert.equal(name(on, old), 'unc with aura');
  assert.match(name({}, [12, 12, 12, 11, 9]), /millennial/);
  assert.equal(name({ share: .5 }), 'a walking earworm');
  assert.equal(name({ shorts: { top: [vid('s', { views: 9000 })] } }), 'doomscroll royalty');
  assert.equal(name({ quiet: 1, weeks: { video: every(), short: every(), live: every() } }), 'chronically online');
  assert.equal(name({}, [1, 5, 6, 7, 8], { subs: 20_000 }), 'before it was cool');
  assert.equal(name(), 'main character');
  // No jokes about someone who has died, however quiet the channel is.
  assert.equal(name({ quiet: 900 }, old, { past: true }), 'a legend');
});

test('goes back to the oldest video, but only when it is a trip', () => {
  const back = (oldest: SurfVideo | null) => buildSurf(channel, [vid('new')], [], [], NOW, oldest).first?.id ?? null;
  assert.equal(back(vid('old', { at: daysAgo(4000) })), 'old');
  assert.equal(back(vid('recent', { at: daysAgo(100) })), null);
  assert.equal(back(null), null);
});

test('one other type of video goes up against the music videos, never alone', () => {
  const set = (tag: string, likes: number) => [1, 2, 3].map(i => vid(`${tag}${i}`, { title: `Test Band - Song ${i} (${tag})`, likes }));
  const love = (...vs: SurfVideo[][]) => buildSurf(channel, [], vs.flat(), [], NOW).love.rows.map(r => r.key);
  assert.deepEqual(love(set('Visualiser', 74), set('Official Video', 69)), ['visualiser', 'omv']);
  assert.deepEqual(love(set('Visualiser', 74), set('Official Video', 90), set('Official Lyric Video', 60)), ['visualiser', 'lyric']);
  assert.deepEqual(love(set('Official Video', 69)), []);
});

test('names a regular series the way the artist does', () => {
  const set = (tag: string, likes: number) => [1, 2, 3].map(i => vid(`${tag}${i}`, { title: `[${tag}] Day ${i}`, likes }));
  const r = buildSurf(channel, [], [...set('BANGTAN BOMB', 60), ...set('Live at Home', 20), ...set('PREVIEW', 90)], [], NOW);
  assert.deepEqual(r.love.rows.map(x => [x.key, x.label, x.per1000]), [['series', 'bangtan bomb', 60], ['live', undefined, 20]]);
});

test('ranks formats by likes per view, without music videos, Shorts or one-hit formats', () => {
  const set = (name: string, tag: string, likes: number[], over: Partial<SurfVideo> = {}) =>
    likes.map((n, i) => vid(`${name}${i}`, { title: `Test Band - Song ${i} (${tag})`, likes: n, ...over }));
  const r = buildSurf(channel, [], [
    ...set('omv', 'Official Video', [90, 90, 90]),
    ...set('live', 'Live at Home', [40, 50, 60], { kind: 'live' }),
    ...set('lyric', 'Lyric Video', [10, 20, 400]),
    ...set('bts', 'Behind The Scenes', [500, 500]),
    ...set('s', 'Live at Home', [300, 300, 300], { kind: 'short' }),
  ], [], NOW);
  assert.deepEqual(r.love.rows.map(x => [x.key, x.per1000]), [['live', 50], ['lyric', 20]]);
  assert.equal(r.love.video, 90);
  assert.equal(r.shorts.top.length, 3);
});

test('copes with a channel that has been away for years', () => {
  const r = buildSurf(channel, [vid('old', { at: daysAgo(900) })], [], [], NOW);
  assert.equal(r.quiet, 900);
  assert.equal(r.type.name, 'left us on read');
});

test('a link to one artist previews as that artist, and anything odd falls back safely', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { slim } = require('../../../channel-surf/api/_artist.js'), { dress } = require('../../../channel-surf/api/page.js');
  const html = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'channel-surf/index.html'), 'utf8');
  const channel = { id: 'UC1', name: 'A$AP "Q" <b>', handle: '@a&b', avatar: '' };
  const out: string = dress(html, slim({ channel, first: { at: '2011-04-12T00:00:00Z' } }), 'channel-surf.vercel.app');
  assert.ok(out.includes('<meta property="og:title" content="A$AP &quot;Q&quot; &lt;b&gt; on channel surf">'));
  assert.ok(out.includes('<meta property="og:image" content="https://channel-surf.vercel.app/api/card?c=%40a%26b">'));
  assert.ok(out.includes('all the way back to 2011'));
  assert.ok(!out.includes('share.jpg'));
  // Lettering we do not have uses the @, and with neither there is no card.
  assert.equal(slim({ channel: { ...channel, name: '방탄소년단' }, first: null }).show, '@a&b');
  assert.equal(slim({ channel: { ...channel, name: '방탄소년단', handle: '' }, first: null }), null);
});
