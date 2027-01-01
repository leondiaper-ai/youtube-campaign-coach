/**
 * Where "never played here" looks. One line a place: name | latitude,longitude | o if tours tend to skip it (our pick) |
 * flag code | other ways fans write it, as they'd appear in a comment | words to search for as well as the name (each costs 1 unit an artist).
 *
 * The places every tour already goes (US, Canada, UK, Ireland, western Europe, Scandinavia, Australia, Japan) are left out on purpose.
 */
const LINES = `
Uzbekistan|41.3,69.2|o|UZ|o.?zbekiston,узбекистан\\p{L}*|Узбекистан
Kazakhstan|48,67|o|KZ|қазақстан\\p{L}*,казахстан\\p{L}*|Казахстан;Қазақстан
Kyrgyzstan|42.9,74.6|o|KG|кыргызстан\\p{L}*|
Tajikistan|38.5,68.8|o|TJ||
Turkmenistan|38,58.4|o|TM||
Mongolia|47.9,106.9|o|MN|монгол\\p{L}*|
Nepal|27.7,85.3|o|NP|नेपाल|
Bhutan|27.5,89.6|o|BT||
Bangladesh|23.8,90.4|o|BD|বাংলাদেশ|
Sri Lanka|7,80|o|LK||
Maldives|4.2,73.5|o|MV||
Myanmar|19.7,96.1|o|MM|burma|
Laos|18,102.6|o|LA||
Cambodia|11.6,104.9|o|KH||
Brunei|4.9,114.9|o|BN||
Papua New Guinea|-6,145|o|PG|papua|
Fiji|-18,178|o|FJ||
Samoa|-13.8,-172|o|WS||
Guam|13.4,144.8|o|GU||
Tasmania|-42,147|o|||
Greenland|64.2,-51.7|o|GL||
Iceland|64.1,-21.9|o|IS||
Siberia|56,93|o||сибир[ьи]|
Georgia|41.7,44.8|o|GE|tbilisi,batumi,საქართველო\\p{L}*,грузи[яию]|Tbilisi;საქართველო
Armenia|40.2,44.5|o|AM|հայաստան\\p{L}*,армени[яию],yerevan|
Azerbaijan|40.4,49.9|o|AZ|az[əe]rbaycan\\p{L}*,baku|
Iraq|33.3,44.4|o|IQ|العراق|العراق
Kurdistan|36.2,44|o||kurdish|
Jordan|31.9,35.9|o|JO|amman|Jordan Amman
Lebanon|33.9,35.5|o|LB|لبنان,beirut|
Syria|33.5,36.3|o|SY|سوريا|
Palestine|31.9,35.2|o|PS|فلسطين|
Iran|35.7,51.4|o|IR|ایران,tehran|ایران
Kuwait|29.4,48|o|KW||
Oman|23.6,58.4|o|OM||
Yemen|15.3,44.2|o|YE||
Afghanistan|34.5,69.2|o|AF||
Pakistan|24.9,67|o|PK||
Egypt|30,31.2|o|EG|مصر,cairo,egipto|مصر
Libya|32.9,13.2|o|LY|ليبيا|
Tunisia|36.8,10.2|o|TN|تونس,tunisie|
Algeria|36.7,3.1|o|DZ|الجزائر,alg[ée]rie|
Morocco|33.6,-7.6|o|MA|المغرب,maroc,marruecos|المغرب
Mauritania|18.1,-16|o|MR||
Sudan|15.6,32.5|o|SD|السودان|
Senegal|14.7,-17.4|o|SN||
Ivory Coast|5.3,-4|o|CI|c[ôo]te d.ivoire|
Ghana|5.6,-0.2|o|GH||
Nigeria|6.5,3.4|o|NG||
Cameroon|4,9.7|o|CM||
Ethiopia|9,38.7|o|ET||
Kenya|-1.3,36.8|o|KE|nairobi|
Uganda|0.3,32.6|o|UG||
Rwanda|-1.9,30.1|o|RW||
Tanzania|-6.2,35.7|o|TZ||
Angola|-8.8,13.2|o|AO||
Mozambique|-25.9,32.6|o|MZ|mo[çz]ambique|
Zambia|-15.4,28.3|o|ZM||
Zimbabwe|-17.8,31|o|ZW||
Botswana|-24.6,25.9|o|BW||
Namibia|-22.6,17.1|o|NA||
Madagascar|-18.9,47.5|o|MG||
Mauritius|-20.2,57.5|o|MU||
Albania|41.3,19.8|o|AL|shqip[ëe]ri\\p{L}*|
Kosovo|42.7,21.2|o|XK||
North Macedonia|42,21.4|o|MK|macedonia,македони\\p{L}+|Macedonia
Montenegro|42.4,19.3|o|ME||
Bosnia|43.9,18.4|o|BA|sarajevo|
Moldova|47,28.9|o|MD||
Belarus|53.9,27.6|o|BY|беларус[ьи]|Беларусь
Ukraine|50.4,30.5|o|UA|укра[їи]н[аиіеуы],kyiv,kiev|Україна
Malta|35.9,14.5|o|MT||
Cyprus|35.2,33.4|o|CY||
Bolivia|-16.5,-68.2|o|BO||
Paraguay|-25.3,-57.6|o|PY||
Ecuador|-2.2,-79.9|o|EC|guayaquil|
Venezuela|10.5,-66.9|o|VE|caracas|
Honduras|14.1,-87.2|o|HN||
Nicaragua|12.1,-86.3|o|NI||
El Salvador|13.7,-89.2|o|SV||
Guatemala|14.6,-90.5|o|GT||
Belize|17.3,-88.8|o|BZ||
Cuba|23.1,-82.4|o|CU||
Haiti|18.5,-72.3|o|HT||
Jamaica|18,-76.8|o|JM||
Trinidad and Tobago|10.7,-61.5|o|TT|trinidad|Trinidad
Barbados|13.2,-59.5|o|BB||
Suriname|5.8,-55.2|o|SR||
Guyana|6.8,-58.2|o|GY||
Patagonia|-41.1,-71.3|o|||
Alaska|61.2,-149.9|o|||
Hawaii|21.3,-157.9|o||hawai.i,hawaii|
Brazil|-15.8,-47.9||BR|brasil|Brasil
Mexico|19.4,-99.1||MX|m[ée]xico|
Argentina|-34.6,-58.4||AR|buenos aires|
Chile|-33.4,-70.7||CL||
Colombia|4.7,-74.1||CO|bogot[áa]|
Peru|-12,-77||PE|per[úu],lima peru|Perú
Uruguay|-34.9,-56.2||UY||
Costa Rica|9.9,-84.1||CR||
Panama|9,-79.5||PA|panam[áa]|
Dominican Republic|18.5,-69.9||DO|rep[úu]blica dominicana|
Puerto Rico|18.4,-66.1||PR||
Philippines|14.6,121||PH|pilipinas,manila|
Indonesia|-6.2,106.8||ID|jakarta|
Malaysia|3.1,101.7||MY|kuala lumpur|
Thailand|13.8,100.5||TH|ไทย|
Vietnam|21,105.8||VN|vi[ệe]t ?nam|
India|19.1,72.9||IN|mumbai,bharat|
Taiwan|25,121.5||TW|台灣,台湾,taipei|
South Korea|37.6,127||KR|korea,한국,내한|Korea;내한
Russia|55.8,37.6||RU|росси[яиюей]+,moscow,москв[аеуы]|Россия
Turkey|41,29||TR|t[üu]rkiye\\p{L}*,istanbul,turqu[ií]a|Türkiye
Israel|32.1,34.8||IL|ישראל|
Saudi Arabia|24.7,46.7||SA|السعودية|
South Africa|-26.2,28||ZA||
Poland|52.2,21||PL|polsk[aię]|Polska
Hungary|47.5,19||HU|budapest,magyarorsz\\p{L}+|
Romania|44.4,26.1||RO|rom[âa]nia,bucharest|
Bulgaria|42.7,23.3||BG|българия|
Serbia|44.8,20.5||RS|belgrade,srbij\\p{L}+,србиј\\p{L}+|
Croatia|45.8,16||HR|zagreb,hrvatsk\\p{L}+|
Greece|38,23.7||GR|ελλάδα,athens greece|Ελλάδα
Estonia|59.4,24.7||EE|tallinn|
Latvia|56.9,24.1||LV|riga latvia|
Lithuania|54.7,25.3||LT|lietuv\\p{L}+,vilnius|
`;

export type Place = { p: string; la: number; lo: number; off: boolean; flag: string; names: string[]; search: string[]; there: RegExp; emoji: string; local: RegExp | null };

const plain = new RegExp("^[\\p{Script=Latin}\\s.?'\\[\\]{}*+\\\\]+$", 'u');
/** A flag code as the two letters phones turn into a flag. */
const flagOf = (c: string) => String.fromCodePoint(...c.split('').map(x => 0x1F1A5 + x.charCodeAt(0)));
const BEFORE = "(?:from|to|in|visit|visiting|desde|de|a|al|en|em|para|pro|pra|no|do|come|here|for|of|all over|aus|dari|di|ke|из|в|с|от|від)";

export const PLACES: Place[] = LINES.trim().split('\n').map(line => {
  const [p, at, off, flag, alt, more] = line.split('|'), [la, lo] = at.split(',').map(Number);
  const names = [p === 'Georgia' || p === 'Jordan' ? '' : p.toLowerCase(), ...alt.split(',')].filter(Boolean);
  const latin = names.filter(n => plain.test(n.replace(/\\p\{L\}/g, ''))), other = names.filter(n => !latin.includes(n));
  const any = `(?:${latin.join('|')})`, F = '[\\u{1F1E6}-\\u{1F1FF}]{2}';
  return {
    p, la, lo, off: off === 'o', flag,
    names: [p, ...(p === 'Georgia' ? ['tbilisi'] : []), ...alt.split(',').filter(n => n && !/[\\[\]?*.]/.test(n))], search: [...(p === 'Georgia' || p === 'Jordan' || p === 'North Macedonia' || p === 'Trinidad and Tobago' ? [] : [p]), ...more.split(';').filter(Boolean)],
    // "from Nepal", "Nepal loves you", "Nepal 🇳🇵": a name on its own could be there for any reason.
    there: new RegExp(latin.length ? `(?<![\\p{L}])${BEFORE}\\s+(?:the\\s+|o\\s+)?${any}(?![\\p{L}])|(?<![\\p{L}])${any}\\W{0,4}(?:loves?|fans?|is waiting|waiting|here|needs|wants|te ama|ama)(?![\\p{L}])|(?<![\\p{L}])${any}[^\\p{L}\\p{N}]{0,6}${F}|^\\W*${any}\\W*$` : '(?!)', 'u'),
    emoji: flag ? flagOf(flag) : '',
    // In its own alphabet, or as people there spell it, the name is nearly always somebody from there.
    local: other.length ? new RegExp(other.join('|'), 'u') : null,
  };
});
export const PLACE = new Map(PLACES.map(p => [p.p, p] as const));
