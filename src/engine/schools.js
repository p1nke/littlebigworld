// What kind of school is this? The map often does not say, so this reads everything it does say: level, grades, ages and the name,
// in some forty languages. If nothing tells, the answer is 'unknown'. It never guesses a level.
//
// The word lists are patterns: ‹ and › stand for the start and end of a word. Accents and capitals do not matter.

const LETTERS = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', '’': "'", '‘': "'", '–': '-', '—': '-', '‑': '-' };
export const plain = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/[ßæœøłđðı’‘–—‑]/g, (c) => LETTERS[c]);
const words = (...lists) => new RegExp(lists.map(plain).join('|').replaceAll('‹', '(?<![\\p{L}\\p{N}])').replaceAll('›', '(?![\\p{L}\\p{N}])'), 'u');

// Closed, or for grown-ups, whatever else the name says ("Abendgymnasium", "szkoła podstawowa dla dorosłych").
const ADULT = words(
  '‹ehemalig|‹geschlossen›|‹former school|(school|closed)[ (]+closed',
  '‹abend|volkshochschul|‹vhs›|erwachsen|volksuniversit|volwassen|‹avondschool|aikuis|iltakoulu|iltalukio|vuxen|‹komvux›|folkhögskol|voksen|aftenskol|folkehø[gjy]s?skol|højskole',
  '‹adult|evening (school|class|college)|night school|further education|cours du soir|pour adultes|(para|personas) adult|educacion de adultos|d.adults|per adulti|degli adulti',
  'dla dorosłych|pro dospělé|pre dospelých|za odrasle|felnőtt|täiskasvanu|suaugusi|pieauguš|vakarskol|вечерн|вечірн|взрослых|дорослих|εσπεριν|halk eğitim|成人');

// The primary years, also when older years are in the same school.
const PRIMARY = words(
  'grundschul|volksschul|primarschul|primarstufe|elementarschul|‹grund- ?(,|und|u\\.|&|/)|waldorfschul',                                  // German
  'basisscho|basisonderwijs|lagere scho|jenaplanscho|daltonscho|montessorischoo|kindcentrum|‹(o|pc|k|rk|e)bs›|‹sbo›|‹ikc›',                 // Dutch
  'alakoulu|ala-?aste|peruskoulu|yhtenäiskoulu|steiner-?koulu|ala- ja ylä',                                                              // Finnish
  'lågstadi|mellanstadi|grundskol|skola[^0-9]*‹(f|[01]) ?- ?[3-9]›|‹f ?- ?[3-9]›',                                                         // Swedish
  'barneskol|barneskul|barne-? og ungdom|grunnskol|grunnskul|oppvekstsent|folkeskole|friskole|grundskole|grunnskóli',                    // Norwegian, Danish, Icelandic
  '‹primary›|‹elementary›|‹infants?›(?!.{0,3}jesus)|(?<!king,? )‹juniors?›(?!,? (high|middle|secondary|college))|‹first school›|grade school|all-through|‹(pre-?k|pk|tk|jk|k) ?- ?([4-9]|1[0-2])›|‹p ?- ?(6|9|10|12)›|‹ps\\.? ?#?[0-9]',   // English
  'gaelscoil|bunscoil|scoil n[aá]isi[uú]nta|gynradd|babanod|fabanod|bun-?sgoil',                                                          // Irish, Welsh, Scottish Gaelic
  '‹[eé]l[eé]mentaire|‹primaire|groupe scolaire|[eé]cole fondamentale|[eé]cole communale|grondschoul',                                     // French, Luxembourgish
  '‹primari[ao]|‹elementar[ei]›|comprensivo|circolo didattico|direzione didattica',                                                       // Italian, Spanish, Portuguese, Catalan
  '‹ceip(so)?›|‹cra›|‹cepr›|rural agrupado|(escuela|educaci[oó]n|ense[nñ]anza) b[aá]sica|institut escola|‹hlhi›|lehen hezkuntza',        // Spain, Latin America
  '‹eb ?\\.? ?1|‹ebi›|b[aá]sica integrada|‹1[ .ºª°o]*(ciclo|,.*ciclo|e .*ciclo)|ensino fundamental|‹emeief›|‹emef›',                     // Portuguese
  '(?<!ponad)podstawow|‹sp ?(nr)?\\.? ?[0-9]|szkolno-przedszkoln|z[aá]kladn[a-zíáé]+ (škol|a mate|a mater)|osnovn[a-z]+ (škol|šol)|područna škol|podružni[cč]',   // Polish, Czech, Slovak, Slovene, Croatian, Bosnian, Serbian
  'általános iskol|[sș]coal[aă] (primar|gimnazial|general)|algkool|põhikool|sākumskol|pamatskol|pradin[eė]|pagrindin|mokykla-darž|shkoll[aeë]+ fillore',         // Hungarian, Romanian, Baltic, Albanian
  '‹δημοτικ[οό]›(?! (νηπ|παιδ|βρεφ|ωδε))|ilkokul|ilkö[gğ]retim',                                                                        // Greek, Turkish
  'начальн[а-я]* ([а-я]+ )?школ|‹(сош|оош|нош|зош)›|(средн|основн)[а-я]* (общеобразовательн[а-я]* )?школ|початков[а-яії]* ([а-яії]+ )?школ|загальноосвітн|основна школа|‹ош›|(начално|основно|обединено) учили[щш]',   // Russian, Ukrainian, Serbian, Bulgarian, Macedonian
  '(?<!על[- ]?)יסודי|ابتدائي|(?<!پیش[ \u200c-]?)دبستان|(?<!उच्च )प्राथमिक|প্রাথমিক',                                                         // Hebrew, Arabic, Persian, Hindi, Bengali
  '小学|小學|国小|國小|國民小|義務教育学校|九年一贯|九年一貫|小中学校|小中一貫|초등|‹tiểu học›|sekolah (dasar|rendah|kebangsaan|jenis)|ibtidaiyah|laerskool|shule ya msingi');   // East Asia, Indonesia, Malaysia, Afrikaans, Swahili

const OLDER = words(
  'gymnas|gimnaz|gümnaasium|gimnàs|ginnasio|gymnázi|lyceum|lyc[eé]e|lyseo|‹lice[oui]|gimnazij|гимнази|гімназі|лице[йї]|ліце[йї]|high ?school|secondary|secundari|secondari|secondaire|colleges?›',
  'realschul|hauptschul|mittelschul|oberschul|gesamtschul|sekundarschul|stadtteilschul|regelschul|yläkoulu|yläaste|lukio|högstadi|ungdomsskol|videregående|efterskole|‹(mavo|havo|vwo|vmbo|vso)›|scholengemeenschap|atheneum|praktijkonderwijs|middenschool',
  'middle school|junior high|upper school|senior school|grammar school|sixth form|‹(ies|iis|itis)›|bachiller|scuola media|istituto (tecnico|superiore|professionale)|technikum|středn|stredn[aá]|srednj|középiskol|keskkool|vidusskol|γυμν[αά]σιο|λ[υύ]κειο',
  'ortaokul|‹lise|中学|中學|国中|國中|高校|高等学校|高中|初中|중학교|고등학교|trung học|sekolah menengah|ثانوي|تیכון|תיכון|دبیرستان|uwchradd|coláiste|hoërskool');

const KINDERGARTEN = words(
  'kindergar[td]|kindertages|‹kitas?›|kinderkrippe|‹krippe›|kinderhort|schulhort|‹hort (der|an|am|im)›|vorschule›|spielgruppe|peuter|kleuter|kinderdagverbl|‹kdv›|kinderopvang|voorschool|buitenschoolse opvang',
  'päiväko[td]i|esikoulu|esiopetus|lastentarha|leikkikoulu|förskol|daghem|‹dagis›|barnehage|børnehave|vuggestue|børnehus|leikskóli',
  'nursery|pre-?school|pre school|play ?(group|school)|day ?care|child ?care|cr[eè]che|toddler|early (years|childhood|learning)|naíonra|meithrin|feithrin',
  'maternelle|garderie|multi-accueil|jardin d.enfants|petite enfance|école enfantine|infanzia|scuola materna|asilo nido|‹nido›|spillschoul',
  'jard[ií]n (de infancia|infantil|de ni[nñ]os|de infantes)|guarder[ií]a|(escuela|escola|educaci[oó]n|educa[cç][aã]o|centro) infantil|preescolar|parvulari|escola bressol|llar d.infants|haurreskola|jardim.de.inf[aâ]ncia|infant[aá]rio|pr[eé]-escola|‹c?mei›|‹emei›',
  'przedszkol|żłob|mate[rř]sk[aáeé][a-z]* škol|‹školka|‹jesle›|vrtec|vrti[cć]|predškolsk|óvod|bölcsőd|gr[aă]dini[tț]|lasteaed|lastesõim|bērnudārz|pirmsskol|darželis|kopsht|νηπιαγωγ|παιδικ[οό]ς σταθμ|anaokul|‹kreş',
  'детск[а-я]* сад|детсад|‹[а-я]*доу›|ясли|дитяч[а-яії]* сад|дитсад|‹(днз|здо)›|детска градин|вртић|גן ילדים|رياض الأطفال|رياض أطفال|‹روضة أطفال|مهد ?کودک|幼[儿兒稚]|保育[园園所]|こども園|유치원|어린이집|mầm non|mẫu giáo|taman kanak|tadika');

// Not schools for children: universities, vocational training, and lessons in one skill.
const OUT = words(
  '‹universit(at|e|a|y|as|atea)›(?! (high|elementary|park|heights|middle))|‹universidad de|‹facultad›|‹faculdade›|‹universidade›|‹universiteit›|universitetet?›|yliopisto›|uniwersytet|univerzit|egyetem|ülikool|университет|університет|πανεπιστημ|hochschul|‹(htwk|htw|dhbw)›|hogeschool|högskola|høgskole|høyskole|ammattikorkea|facult|fakult|faculteit|факультет|akademie›|academie (voor|van)|accademia|академия|大学(?!.*[附中高])|대학(?!.*부[속설])|جامعة|دانشگاه',
  '‹berufs|berufliche[srn]? (schul|bild)|bildungsinstitut|technologiezentrum|weiterbildung|fachschul|fachober|heilpraktiker|‹(bbs|bsz|bbw|osz|mbo|hbo|roc|r\\.o\\.c|pabo|cvo)›|grafisch lyceum|haarstyl|kapper|ammatti|oppilaitos|opisto›|yrkes(skol|hög|inst)|fagskole|erhverv|teknisk skole',
  'vocational|technical (college|institute)|community college|training cent|centre de formation|formaci[oó]n profesional|‹(cifp|iut|ifsi)›|policealn|učilišt|učilišč|vyšší odborn|kutse(kool|hari)|profesion|колледж|коледж|техникум|технікум|専門学校|职业|職業|技校',
  '(fahr|tanz|ballett|musik|sprach|sprachen|kunst|segel|surf|tauch|schwimm|hunde|schauspiel|fußball|sport|computerspiel|meister|kampfsport|zirkus)-?( und |-, |- und )?(kunst)?schul|‹(ski|reit|flug|mal|film)schul|kunst-akademie|musikwerkstatt',
  '(muziek|dans|ballet|sport|talen|zeil|theater|kunst)school|‹(auto)?rijschool|(auto|liikenne|musiikki|tanssi|baletti|ratsastus|koira|hiihto|uima|kieli|taide|sirkus|teatteri|pyhä)koulu|konservatori|(musikk?|kultur|dans|danse|balett|trafikk?|språk|sprog|konst)skol|‹(kör|køre|kjøre|bil|rid|ride|sim)skol',
  '‹(driving|traffic|dance|dancing|ballet|music|language|riding|ski|surf|sailing|swim|swimming|flying|cooking|cookery|beauty|drama|theatre|theater|business|law|medical|nursing|sunday|bible|barber|art) (school|academy|college|centre|center)|(?<!high )‹school of (music|dance|dancing|ballet|drama|motoring|driving|languages?|english|business|law|medicine|nursing|economics|engineering|art|arts|design|yoga)›|martial arts|conservatoire|conservatory',
  "auto-? ?[eé]cole|[eé]cole (de |d.|des )(musique|danse|conduite|langue|commerce|cuisine|cirque|voile|ski|surf|natation|police|art|beaux|th[eé][aâ]tre|management|ing[eé]nieur|infirmi)|[eé]cole (sup[eé]rieure|nationale|h[oô]teli[eè]re)|haute [eé]cole",
  'auto-? ?(escuela|escola|scuola)|scuola (guida|sci)|(escuela|escola|scuola) (municipal |oficial )?(de |d.|di )(m[uú]sica|dan[zcsç]a|baile|ballo|idiom[ae]s|lingue|l[ií]nguas|artes?|teatro|cocina|cucina|conducir|condu[cç][aã]o|surf|vela|sci|esqu[ií]|adult)|escuela (t[eé]cnica )?superior|escola superior|‹eoi›|conservatori',
  'j[eę]zykow|muzyczn|szko[lł]a (tańca|rodzenia|baletowa)|nauk[ai] jazdy|‹osk›|wyższa|umeleck|umělecká|vysok[aá] škol|jazykov|hudebn|tane[cč]n|glasben|glazben|muzičk|avtošol|zeneiskol|művészeti|autósiskol|főiskol|nyelviskol|postliceal|sürücü|dershane',
  'автошкол|музыкальн|музичн|художествен|художн|искусств|мистецтв|спортивн|‹(дши|дмш|дхш|дюсш|сдюшор|пту)›|языков|воскресн|недільн|институт|інститут|驾校|培训|自動車学校|教習所|予備校|학원');

// Short forms that only mean this in some places, or only with their accents. [pattern, level, south, west, north, east]
const short = (w) => new RegExp(`(?<![\\p{L}\\p{N}])(${w})(?![\\p{L}\\p{N}])`, 'u');
const SHORT = [
  [short('zš|oš'), 'primary'], [short('mš'), 'kindergarten'],
  [short('cbs'), 'primary', 50.6, 2.5, 53.7, 7.3],                     // Christelijke basisschool; in Ireland it is something else
  [short('ns|national school'), 'primary', 51.3, -10.7, 55.5, -5.3],   // Ireland
  [short('gg?s'), 'primary', 47.2, 5.8, 55.1, 15.1],                   // Germany
  [short('vs'), 'primary', 46.3, 9.5, 49.1, 17.2],                     // Austria
  [short('public school'), 'primary', -37.6, 140.9, -28.1, 153.7],     // New South Wales
];

const span = (v) => { const n = (String(v).toLowerCase().replace(/pre-?k|kindergarten|[a-z]+/g, ' 0 ').match(/\d+/g) || []).map(Number); return n.length ? [Math.min(...n), Math.max(...n)] : null; };
const years = (v) => { const m = String(v ?? '').replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)\s*(mo|mon|mnd|kk)?/i); return m ? +m[1] / (m[2] ? 12 : 1) : null; };
const EXACT = { high: 'older', middle: 'older', intermediate: 'older', lower_secondary: 'older', upper_secondary: 'older', music: null, language: null, dance: null, driving: null, vocational: null, professional_education: null, post_secondary: null, junior: 'primary' };

// What the tags say about the level, without the name: 'kindergarten' | 'primary' | 'older' | null (not for children) | undefined (nothing)
function levelFromTags(t) {
  const isced = String(t['isced:level'] || '').match(/\d/g);
  if (isced) { const [a, b] = span(t['isced:level']); if (a <= 1 && b >= 1) return 'primary'; if (b === 0) return 'kindergarten'; return a >= 4 ? null : 'older'; }
  for (const key of ['school', 'school:type', 'school:de', 'school:FR', 'school_type', 'education']) {
    if (!t[key]) continue;
    if (t[key] in EXACT) return EXACT[t[key]];
    const l = levelFromWords(plain(t[key].replaceAll('_', ' '))); if (l !== undefined) return l;
  }
  const g = t.grades && span(t.grades); if (g) return g[0] <= 4 && g[1] >= 1 ? 'primary' : g[1] < 1 ? 'kindergarten' : 'older';
  const from = years(t.min_age), to = years(t.max_age);
  if (from !== null && from >= 10) return 'older';
  if (to !== null && to <= 6) return 'kindergarten';
  if (from !== null && to !== null) { if (from <= 8 && to >= 9 || from >= 4 && to === 7) return 'primary'; if (from >= 9) return 'older'; }
  return undefined;
}
function levelFromWords(text) {
  if (!text) return undefined;
  if (ADULT.test(text)) return null;
  if (PRIMARY.test(text)) return 'primary';
  if (OUT.test(text)) return null;
  if (OLDER.test(text)) return 'older';
  return KINDERGARTEN.test(text) ? 'kindergarten' : undefined;
}

// → 'kindergarten' | 'primary' | 'older' | 'unknown' | null (not for children). `where` is {lat, lon}, for short forms that differ by country.
export function schoolLevel(t, where = null) {
  if (t.amenity === 'kindergarten' || t.amenity === 'childcare') return 'kindergarten';
  const names = [t.name, t.official_name, t.alt_name, t.short_name, ...Object.keys(t).filter((k) => /^name:[a-z]{2}$/.test(k)).map((k) => t[k])].filter(Boolean);
  // "O.B.S. De Brug" → "OBS. De Brug"
  const raw = names.map((n) => n.normalize('NFC').toLowerCase().replace(/(?<![\p{L}\p{N}])(\p{L})\.\s?(?=\p{L}(?:[.\s]|$))/gu, '$1'));
  const said = levelFromTags(t), byName = raw.map((n) => levelFromWords(plain(n))), first = byName.find((l) => l !== undefined);
  if (said === 'primary') return 'primary';
  if (byName[0] === null) return null;
  if (byName.includes('primary')) return 'primary';
  for (const [re, level, s, w, n, e] of SHORT) if ((s === undefined || (where && where.lat > s && where.lat < n && where.lon > w && where.lon < e)) && raw.some((x) => re.test(x))) return level;
  if (said !== undefined) return said;
  if (first !== undefined) return first;
  const site = String(t.website || t['contact:website'] || t.url || '').replace(/^\w+:\/\//, '').split('/')[0];     // www.grundschule-ziegelhausen.de
  return /grundschul|volksschul|primarschul|basisschool|primary|elementary|alakoulu/.test(site) ? 'primary' : 'unknown';
}
