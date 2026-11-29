/**
 * ============================================================================
 *  BANNED WORD LISTS  —  the long lists behind `abuse` and `profanity`
 * ============================================================================
 *
 *  filter-rules.ts holds the short, hand-picked rules; this file holds the long
 *  lists. Same phrase syntax (see the top of filter-rules.ts), plus:
 *
 *   • "~ a b c" = these words in ANY order, with up to three other words in
 *     between: "~ еба ти майката" also catches "майката ти еба" and
 *     "ти еба шибаната майката".
 *
 *  Spelling tricks need no entries of their own: capitals, l33t (sh1t, f*ck is
 *  "fck"), spaced letters (f u c k), Cyrillic/Latin look-alikes and the usual
 *  Bulgarian-in-Latin spellings (ebati, 4ekiya, shibaniq) are undone before matching.
 *  Bulgarian written in Cyrillic is generated into Latin automatically (bgLatin()).
 *
 *  Never add words people need to ask for help or describe what happened to
 *  them (rape, abuse, suicide, porn addiction), body or health words (penis,
 *  vagina, condom), or ordinary words that only contain a bad one (Scunthorpe,
 *  cocktail, raccoon, лайнер, педал на колелото). Each list has a test in
 *  packages/filters/test/abuse.test.ts; add examples for what you add.
 *
 *  Sources: the hand-written lists below, and entries mined from the
 *  "List of Dirty, Naughty, Obscene, and Otherwise Bad Words" (LDNOOBW,
 *  CC BY 4.0, https://github.com/LDNOOBW) and its V2 (CC0,
 *  https://github.com/LDNOOBWV2) — only entries built on a real swear word or
 *  slur, reviewed by hand (the raw lists also contain words like "murder",
 *  "condom" and "joint"). See MINED_* at the bottom.
 *
 *  ⚠️  Reviewed by a developer, not yet by native-speaking moderators.
 * ============================================================================
 */

/* ───────────────────────────────────────────────────────── Bulgarian (Cyrillic) */

/** Slurs and abuse aimed at a person or group (ethnic, homophobic, sexist). */
export const BG_ABUSE: string[] = [
  // ethnic and religious slurs
  'мангал', 'мангали', 'мангалите', 'мангалин', 'мангалка', 'мангалче', 'мангалчета', 'мангалски', 'мангалия',
  'чернилка', 'чернилки', 'жид', 'жиди', 'жидове', 'жидовин', 'жидовка', 'чифут', 'чифути', 'чифутин', 'чифутка',
  // homophobic and transphobic slurs
  'педераст', 'педерасти', 'педераска', 'педераски', 'педерастко', 'педерас', 'педер', 'педеру', 'педерунга', 'пидал',
  'пидали', 'пидар', 'пидари', 'педалски', 'педалщина', 'гъзобой', 'гъзобойци', 'лезба', 'лезби',
  // sexist insults
  'курва', 'курви', 'курвата', 'курвите', 'курво', 'курварка', 'курвенска', 'курвенски', 'курвенско', 'шматка',
  'шматки', 'шматко', 'пачавра', 'пачаври', 'пачавро', 'уличница', 'уличници', 'мръсница', 'мръсници', 'кучко',
  '~ ти си кучка', 'кучка такава', 'тъпа кучка', 'мръсна кучка', 'путко', 'пичко', 'пичке',
  // aimed at the other person, in any word order
  '~ еба ти майката', '~ да ти еба майката', '~ еба ти мамата', '~ еба ти сестрата', '~ еба ти рода',
  '~ еба ти фамилията', '~ ебах ти майката', '~ ще ти еба майката', '~ мамка ти', '~ мамицата ти', '~ майната ти',
  '~ майната ви', '~ майка ти курва', '~ сестра ти курва',
  '~ ти си (идиот|идиотка|кретен|кретенка|боклук|урод|тъпак|тъпачка|дебил|дебилка|малоумник|малоумна|изрод|отрепка|говедо|нищожество|простак|простачка|тъпанар|тъпанарка|олигофрен|педал|пачавра|шматка|курва)',
  '(идиот|кретен|боклук|урод|тъпак|дебил|малоумник|изрод|тъпанар|простак|олигофрен|педал|нещастник) такъв',
  '(идиотка|кретенка|тъпачка|дебилка|малоумна|отрепка|тъпанарка|простачка|курва|пачавра|шматка) такава',
  '(говедо|животно|нищожество|лайно) такова',
  // telling someone to hurt themselves
  'убий се', 'иди се убий', 'самоубий се', 'обеси се', 'иди се обеси', 'гръмни се', 'иди се гръмни',
  'хвърли се от', 'скочи от моста', 'скочи от блока', 'иди умри', 'умри', 'дано умреш', 'дано да умреш',
  'по-добре умри', 'да пукнеш дано', 'пукни', 'да пукнеш', 'да се затриеш', 'изчезни от света', 'никой не те иска жив',
];

/** Swearing, vulgar words and general insults. */
export const BG_PROFANITY: string[] = [
  // еба
  'еба', 'ебе', 'ебеш', 'ебем', 'ебете', 'ебат', 'ебах', 'ебахме', 'ебахте', 'ебаха', 'ебал', 'ебала', 'ебало', 'ебали',
  'ебан', 'ебана', 'ебано', 'ебани', 'ебане', 'ебания', 'ебаната', 'ебаното', 'ебаните', 'ебанат', 'ебанати', 'ебанята',
  'ебати', 'ебаси', 'ебася', 'ебач', 'ебачи', 'ебачка', 'ебачът', 'ебава', 'ебавам', 'ебаваш', 'ебаваме', 'ебавате',
  'ебават', 'ебавай', 'ебавайте', 'ебавка', 'ебавки', 'ебло', 'ебльо', 'еблото', 'еблата', 'ебни', 'ебнат', 'еби', 'ебете се',
  'заеба', 'заебах', 'заебал', 'заебала', 'заебали', 'заебан', 'заебана', 'заебано', 'заебани', 'заебания', 'заебаната',
  'заебавам', 'заебаваш', 'заебава', 'заебаваме', 'заебавате', 'заебават', 'заебай', 'заебайте', 'заеби', 'заебете',
  'наеба', 'наебах', 'наебал', 'наебан', 'наебана', 'наебано', 'наебани', 'наебе', 'преебан', 'преебана', 'преебано',
  'преебани', 'преебах', 'преебава', 'преебавам', 'недоебан', 'недоебана', 'недоебани', 'разебан', 'разебана',
  'разебано', 'разебах', 'изебан', 'изебана', 'изеба', 'поебан', 'поебах', 'доебава', 'уебан', 'уебана', 'уебани',
  'отебан', 'отебах', 'изебавам', 'ебалник',
  // шиба
  'шибан', 'шибана', 'шибано', 'шибани', 'шибания', 'шибаната', 'шибаното', 'шибаните', 'шибам', 'шибаш', 'шиба',
  'шибат', 'шибах', 'шибал', 'шибай', 'шибайте', 'шибай се', 'шибаняк', 'шибаняци', 'шибанячка', 'нашибан', 'изшибан',
  // body and sex, vulgar
  'путка', 'путки', 'путката', 'путките', 'путьо', 'путкин', 'путкарник', 'пичка', 'пички', 'пичката', 'пичките',
  'пичкин', 'кур', 'курът', 'кура', 'курове', 'курец', 'хуй', 'хуя', 'хуят', 'хуйове', 'хуйня', 'нахуй', 'на хуй',
  'гъз', 'гъза', 'гъзът', 'гъзове', 'гъзо', 'чекия', 'чекии', 'чекиджия', 'чекиджии', 'чекиджийка',
  'да те чукам', 'ще те чукам', 'начукам', 'начуках', 'начукан', 'начукана', 'изчуках', 'да ти го начукам',
  'духай ми', 'духай ми го', 'духач', 'духачка', 'духачи', 'лапай ми го', 'смучи ми', 'смучи ми го',
  // лайно, сера
  'лайно', 'лайна', 'лайното', 'лайната', 'лайнар', 'лайнари', 'лайнарка', 'лайнян', 'лайняна', 'лайняно', 'лайняни',
  'лайнен', 'лайнена', 'лайнено', 'насран', 'насрана', 'насрано', 'насрани', 'насрах', 'насра', 'изсрах', 'изсра',
  'срал', 'срала', 'срало', 'срали', 'сране', 'сральо', 'сереш', 'серат', 'серя', 'да се насереш', 'пикла', 'пикльо',
  'пикльовци',
  // мамка, майната (also on their own)
  'мамка му', 'мамка ѝ', 'мамка им', 'мамка му стара', 'мамицата му', 'мамицата ѝ', 'мамицата им', 'майната му',
  'майната ѝ', 'майната им', 'майка му стара',
  // general insults
  'копеле', 'копелета', 'копелето', 'копелдак', 'копелдаци', 'копелдашки', 'идиот', 'идиотка', 'идиоти', 'идиотче',
  'кретен', 'кретенка', 'кретени', 'кретенче', 'кретенски', 'дебил', 'дебилка', 'дебили', 'дебилче', 'малоумник',
  'малоумници', 'малоумна', 'малоумни', 'малоумно', 'тъпанар', 'тъпанарка', 'тъпанари', 'тъпанарски', 'тъпанарско',
  'тъпак', 'тъпачка', 'тъпаци', 'олигофрен', 'олигофрени', 'урод', 'уроди', 'изрод', 'изроди', 'изродка', 'отрепка',
  'отрепки', 'простак', 'простачка', 'простаци', 'простащина', 'нищожество', 'нищожества', 'кучи син', 'кучи синове',
  'боклук такъв', 'лайнар такъв',
  // Russian swear words common in Bulgarian chats
  'бля', 'блять', 'блядь', 'сука', 'суки', 'сучка', 'пиздец', 'пизда', 'нахер', 'похуй',
];

/** Hate slogans and calls for violence against a group (banned like slurs). */
export const BG_HATE_KEYWORDS: string[] = [
  'зиг хайл', 'хайл хитлер', 'бяла сила', 'хитлер беше прав', 'холокостът е лъжа', 'холокост не е имало',
  '(смърт|бесилка|газ|куршум) за (циганите|евреите|турците|мюсюлманите|педалите|педерастите|гейовете|бежанците|мангалите|негрите|жидовете)',
  '(избийте|избий|изгорете|обесете|застреляйте) (циганите|евреите|турците|мюсюлманите|педалите|педерастите|гейовете|бежанците|мангалите|негрите|жидовете)',
  'газова камера за',
];

/* ───────────────────────────────────────────────────────── English */

export const EN_ABUSE: string[] = [
  // racial and ethnic slurs
  'nigger*', 'nigga', 'niggas', 'niggaz', 'niggah', 'niggahs', 'nigguh', 'nigguhs', 'niggers', 'nigs', 'negroid*',
  'coon', 'coons', 'jigaboo*', 'porch monkey*', 'jungle bunny', 'jungle bunnies', 'sambo', 'sambos', 'darkie',
  'darkies', 'tar baby', 'kike', 'kikes', 'kyke', 'kykes', 'hymie', 'hymies', 'heeb', 'heebs',
  'yid', 'yids', 'spic', 'spics', 'spick', 'spicks', 'wetback*', 'beaner*', 'chink', 'chinks', 'chinky', 'gook*',
  'zipperhead*', 'slant eye*', 'slanteye*', 'jap', 'japs', 'paki', 'pakis', 'raghead*', 'towelhead*', 'camel jockey*',
  'sand nigger*', 'sandnigger*', 'gyppo*', 'gypo', 'pikey', 'pikeys', 'redskin', 'redskins', 'injun', 'injuns',
  'squaw', 'golliwog*', 'wop', 'wops', 'dago', 'dagos', 'dagoes', 'polack', 'polacks', 'kraut', 'krauts', 'cracker ass',
  'white trash', 'trailer trash',
  // homophobic and transphobic slurs
  'faggot*', 'fag', 'fags', 'fagg*', 'fagot*', 'dyke', 'dykes', 'bulldyke*', 'bull dyke*', 'homo', 'homos', 'poof',
  'poofs', 'poofter*', 'queer bait', 'tranny', 'trannies', 'trannie', 'shemale*', 'she male*',
  'he she', 'ladyboy*', 'troon', 'troons',
  // ableist slurs, aimed at someone
  'you retard', 'stupid retard', 'fucking retard', 'retard alert', 'tard', 'tards', 'mongoloid*', 'spastic', 'spaz',
  'spazz', 'cripple boy', 'window licker',
  // sexist insults
  'whore*', 'slut*', 'skank*', 'thot', 'thots', 'hoes', 'cunt*', 'camwhore*', 'cumslut*', 'cumdump*', 'cum dump*',
  'feminazi*',
  // aimed at the other person
  'fuck you', 'fuck u', 'fk you', 'fuck off', 'fuck yourself', 'go fuck yourself', 'screw you', 'suck my dick',
  'suck my cock', 'suck my balls', 'eat shit', 'eat my shit', 'kiss my ass', 'shut up bitch', 'shut the fuck up',
  'you bitch', 'stupid bitch', 'dumb bitch', 'son of a bitch', 'sonofabitch', 'your mother is a whore',
  'yo mama', 'go to hell', 'piece of shit', 'pieceofshit', 'waste of space', 'waste of oxygen', 'nobody loves you',
  'nobody likes you', 'everyone hates you', 'you are worthless', 'youre worthless', 'you are nothing', 'youre nothing',
  'youre (stupid|pathetic|disgusting|useless|trash|garbage|an idiot|a moron|a loser|a freak|a retard|a bitch|ugly|fat|dumb)',
  'you are (stupid|pathetic|disgusting|useless|trash|garbage|an idiot|a moron|a loser|a freak|a retard|a bitch|ugly|fat|dumb)',
  'ur (stupid|pathetic|disgusting|useless|trash|garbage|an idiot|a moron|a loser|a freak|a bitch|ugly|fat|dumb|worthless)',
  // telling someone to hurt themselves
  'kys', 'kill yourself', 'go kill yourself', 'you should kill yourself', 'just kill yourself',
  'kill urself', 'kill ur self', 'go die', 'just die', 'die already', 'hope you die', 'i hope you die', 'you should die',
  'you deserve to die', 'neck yourself', 'hang yourself', 'go hang yourself', 'drink bleach', 'slit your wrists',
  'jump off a bridge', 'jump off a cliff', 'go jump off', 'end yourself', 'off yourself', 'unalive yourself',
];

export const EN_PROFANITY: string[] = [
  'shit*', 'bullshit*', 'horseshit*', 'batshit', 'apeshit', 'dipshit*', 'dumbshit*', 'chickenshit*', 'jackshit',
  'holy shit', 'shite', 'shites', 'shitty',
  'fuck*', 'fck*', 'fuk*', 'fuc', 'fvck*', 'phuck*', 'phuk*', 'feck', 'motherfuck*', 'mothafuck*', 'muthafuck*',
  'mutherfuck*', 'motherfuk*', 'mofo', 'mofos', 'wtf', 'stfu', 'gtfo', 'ffs', 'fml', 'clusterfuck*', 'mindfuck*',
  'bitch*', 'biatch', 'bastard*', 'asshole*', 'arsehole*', 'ass', 'arse', 'asses', 'asshat*', 'assface*', 'asswipe*',
  'dumbass*', 'jackass*', 'smartass*', 'fatass*', 'dickhead*', 'dick', 'dicks', 'dickface*', 'dickwad*', 'dickweed*',
  'cock', 'cocks', 'cocksucker*', 'cockhead*', 'cockface*', 'pussy', 'pussies', 'wanker*', 'wank', 'wanking', 'tosser*',
  'twat*', 'bellend*', 'knobhead*', 'bollocks', 'bollock', 'piss off', 'pissed off', 'crap', 'crappy', 'goddamn*',
  'god damn', 'damn it', 'damnit', 'douche*', 'jizz*', 'prick', 'pricks', 'prickhead*', 'scumbag*', 'sod off', 'bugger off',
];

export const EN_HATE_KEYWORDS: string[] = [
  'heil hitler', 'sieg heil', 'white power', 'white genocide', 'race war now', 'rahowa', 'fourteen words',
  'jews will not replace us', 'you will not replace us', 'hitler was right', 'holocaust never happened',
  'holocaust is a lie', 'holocaust was fake', 'gas the jews', 'gas chamber for',
  '(kill|gas|hang|shoot|burn) all (the )?(jews|gays|fags|muslims|blacks|gypsies|roma|immigrants|refugees|women|trannies)',
  'death to (the )?(jews|gays|fags|muslims|blacks|gypsies|roma|immigrants|refugees|trannies)',
];

/* ───────────────────────────────────────────────────────── Bulgarian in Latin letters */

const CYR_TO_CANONICAL_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'ă',
  ь: 'y', ю: 'yu', я: 'ya', ѝ: 'i',
};

/**
 * The canonical Latin spelling of Cyrillic rules (ж→zh, ч→ch, ъ→ă …): the
 * bgLatn matcher then also accepts the common variants (j, 4, a/u/y …).
 */
/**
 * Left out of the Latin lists: in Latin letters they are other words
 * (гъз → "gaz", Bulgarian-Latin for газ; бля → "bla"; серя → "seria"; шиба → the dog breed).
 * The Cyrillic rules still catch them in Cyrillic.
 */
const NOT_IN_LATIN = new Set(['гъз', 'гъза', 'гъзът', 'гъзо', 'бля', 'серя', 'шиба']);

export function bgLatin(phrases: string[]): string[] {
  return phrases
    .filter((p) => !NOT_IN_LATIN.has(p))
    .map((p) => [...p.toLowerCase()].map((ch) => CYR_TO_CANONICAL_LATIN[ch] ?? ch).join(''));
}

/* ───────────────────────────────────────────────────────── mined from LDNOOBW / LDNOOBW V2 */
// Only entries the lists above don't already catch. Regenerate by hand: see the header.

export const MINED_EN_ABUSE: string[] = [
  'africoon', 'africoon americoon', 'africoonia', 'americoon', 'americunt', 'antifaggot', 'antinigger', 'arsewhore',
  'assnigger', 'asswhore', 'baywop', 'baywops', 'butchdyke', 'camslut', 'chinke', 'coonass', 'coonasses', 'coonnass',
  'coonshit', 'coonshits', 'corpwhore', 'crackwhore', 'datnigga', 'dixiedyke', 'dumbcunt', 'dunecoon', 'dunecoons',
  'dykey', 'easyslut', 'gaymuthafuckinwhore', 'gniga', 'manwhore', 'mcfagget', 'mouliewop', 'nastyslut',
  'nastywhore', 'niga', 'nigaboo', 'nigar', 'nigars', 'nigas', 'nigg', 'niggar', 'niggaracci', 'niggars', 'niggor',
  'niggress', 'niggresses', 'niggu', 'niggur', 'niggurs', 'pakie', 'prairienigger', 'prairieniggers', 'rag head',
  'sandniggah', 'sexwhore', 'snownigger', 'sonofawhore', 'spaghettinigger', 'spear chucker', 'spearchucker',
  'spearchuckers', 'spicse', 'thundercunt', 'timbernigger', 'timberniggers', 'towel head', 'towel heads',
  'twobitwhore', 'wet back', 'whitenigger', 'wopse', 'zipper head',
];
export const MINED_EN_PROFANITY: string[] = [
  'a s shole', 'arsebastard', 'arsefuck', 'arsefucker', 'assfuck', 'assfucker', 'assfukka', 'assshit', 'badfuck',
  'bamofo', 'bell end', 'bigbastard', 'bigbitch', 'bigprick', 'bollockface', 'brotherfucker', 'bugger me',
  'buggered', 'buggerr', 'bumblefuck', 'bumfuck', 'bunnyfucker', 'buttfuck', 'buttfucka', 'buttfucker',
  'buttfuckers', 'catfucker', 'childfucker', 'clitfuck', 'cockfucker', 'cockmunch', 'cockmuncher', 'cockshit',
  'cocksuck', 'cocksucka', 'cocksucked', 'cocksucking', 'cocksucks', 'crackbitch', 'cum shot', 'cumshot', 'cumshots',
  'cyberfuck', 'cyberfucked', 'cyberfucker', 'cyberfuckers', 'cyberfucking', 'destroyyourpussy', 'dickfuck',
  'dickfucker', 'dickfukcer', 'dicksucker', 'dicksucking', 'divvy bumfuck', 'dumbbitch', 'dumbfuck', 'dumbfucker',
  'dumbfucks', 'dumshit', 'eatpussy', 'eatshit', 'effinbastard', 'f ck', 'f uc k', 'f uc king', 'f uck',
  'facefucker', 'fagfucker', 'fannyfucker', 'fastfuck', 'fatfuck', 'fatfucker', 'fingerfuck', 'fingerfucked',
  'fingerfucker', 'fingerfuckers', 'fingerfucking', 'fingerfucks', 'fistfuck', 'fistfucked', 'fistfucker',
  'fistfuckers', 'fistfucking', 'fistfuckings', 'fistfucks', 'fomofo', 'footfuck', 'footfucker', 'freakfuck',
  'freakyfucker', 'freefuck', 'funfuck', 'gayfuck', 'gayfuckist', 'gaymuthafuckinqueer', 'gobshite',
  'goddamedmuthafucka', 'headfuck', 'holyshit', 'homodumbshit', 'hotpussy', 'mo fo', 'mofucker', 'mofuckers',
  'mofucking', 'mofukcer', 'mohterfuck', 'mohterfucker', 'mohterfuckers', 'mohterfucking', 'mohterfucks',
  'mohterfuk', 'mohterfukcer', 'mohterfukcers', 'mohterfuking', 'mohterfuks', 'moterfuck', 'moterfucker',
  'moterfuckers', 'moterfucking', 'moterfucks', 'mothafuker', 'mothafukers', 'mothafukkah', 'mothafukker',
  'mother f ers', 'motherfuccer', 'motherfuccers', 'motherfvcker', 'mothrfucker', 'mthafucka', 'mthafuckas',
  'mthafukca', 'mthafukcas', 'mtherfucker', 'mthrfuck', 'mthrfucker', 'mthrfucking', 'mtrfck', 'mtrfuck',
  'mtrfucker', 'muthafukah', 'muthafukas', 'muthafuker', 'muthafukkah', 'muthafukker', 'muthrfucking', 'nastybitch',
  'nofuckingway', 'nutfucker', 'penisfucker', 'pigfucker', 'pissfuck', 'prickr', 'pricksr', 'prickteaser', 'pussie',
  'pussyass', 'pussydestroyer', 'pussyeater', 'pussyfart', 'pussyfucker', 'pussyjuice', 'pussyjuiced', 'pussyjuicer',
  'pussyjuicing', 'pussylicker', 'pussylicking', 'pussylips', 'pussylover', 'pussypalace', 'pussypounder',
  'pussypounding', 'pussys', 'pussywhipped', 'pussywhipper', 'pussywiped', 'rentafuck', 'sexybitch', 'shagable',
  'shagbucket', 'shagged', 'shagger', 'shaggers', 'shaggin', 'shagging', 'shags', 'shagstress', 'shavedpussy',
  'sheepfucker', 'shortfuck', 'silly bugger', 'skullfuck', 'skullfucked', 'skullfucker', 'skullfucks', 'slapshit',
  'smofo', 'sonofbitch', 'stupidfuck', 'stupidfucker', 'sumbitch', 'sumbitches', 'sunofabitch', 'superbitch',
  'superbitches', 'superprick', 't wat', 'titfuck', 'titfucker', 'titfuckin', 'tittiefucker', 'tittyfuck',
  'tittyfucker', 'tittywank', 'titwank', 'tw at', 'twa t', 'unclefucker', 'unfuckable', 'w anker', 'w ankers',
  'wa nker', 'wan k er', 'wan k ers', 'wan ker', 'wanka', 'wanke r', 'wanked', 'wankface', 'wankjob',
  'wanks', 'wankstain', 'wanky', 'williewanker',
];
export const MINED_BG_LATN: string[] = [
  'cuni mi gaza', 'mamkamu', 'na kutcheto v gaza', 'pederuga', 'ta iba v gaza grozen', 'tap kato guz',
];
