/**
 * ============================================================================
 *  MESSAGE FILTER RULES  —  the one file to edit
 * ============================================================================
 *
 *  Every chat message is checked against these rules BEFORE it is delivered:
 *    1. private information (phone, e-mail, links, social handles, addresses)
 *       → never delivered; the sender sees "This looks like personal info…"
 *    2. soft warnings ("my name is …") → the sender is asked to confirm
 *    3. risk categories (grooming patterns, moving off-platform, sexual
 *       content) → see `actions` for what each one does
 *    4. crisis language (self-harm / danger) → helplines shown to both people
 *    5. banned words (`abuse`, plus `shared.bannedNumbers` / `bannedSymbols`): slurs,
 *       insults aimed at the other person, telling someone to hurt themselves
 *       → never delivered; repeated use gets the account banned with its IP
 *       (ABUSE_REVIEW_AT / ABUSE_BAN_AT).
 *    6. swear words (`profanity`) → never delivered, counted like banned words,
 *       but a crisis message (self-harm / danger) still goes through with them.
 *
 *  Sections:  thresholds · actions · shared · languages.bg (Cyrillic)
 *             · languages.bgLatn (Bulgarian in Latin letters) · languages.en
 *
 *  ── Phrase syntax (everything except `address`) ─────────────────────────────
 *   • Lower-case. Matching ignores case, punctuation and extra spaces, and
 *     only matches whole words: "sex" does not match "Essex".
 *     Apostrophes are dropped, so write "dont", "im", "lets".
 *   • `*` at the end of a word = any ending:  "самоуби*" → самоубия, самоубийство
 *   • `(a|b)` = alternatives, `(x)?` = optional:  "колко си голям(а)?"
 *   • `...` = up to three words of anything:  "i go to ... school"
 *   • bg  : write normal Cyrillic. Latin look-alike letters (a, e, o, p, c …)
 *           hidden inside Cyrillic words are handled automatically.
 *   • bgLatn: write ONE canonical spelling; common variants are matched for you:
 *        zh → zh / j / z      ch → ch / 4 / c      sh → sh / 6 / s
 *        sht → sht / 6t / st  ts → ts / tz / c     ya → ya / ia / ja / q / a
 *        yu → yu / iu / ju / u     y → y / i / j     ă (= ъ) → a / u / y / i / `
 *     so "zhiveya" also matches "jiveq", "jiveia", "zhiveia" …
 *     Cyrillic text is also transliterated and checked against these rules.
 *   • en  : common leetspeak (s3x, k1ll) and Cyrillic look-alike letters inside
 *           English words are handled automatically.
 *
 *  ── Avoid over-blocking ─────────────────────────────────────────────────────
 *   People come here to talk about hard things. Prefer specific phrases
 *   ("lets meet", "can we meet") over single words ("meet"), and never block
 *   words someone needs to describe abuse or ask for help ("rape", "abuse",
 *   "porn addiction") — those must stay sayable.
 *
 *  ── Testing your change ─────────────────────────────────────────────────────
 *     npm test -w @safespace/filters
 *  Add a positive AND a negative example to packages/filters/test/ for every
 *  rule you add, so a future edit can't silently break it.
 *
 *  ⚠️  These lists are a STARTING POINT written by developers. They must be
 *     reviewed and extended by native-speaking moderators / child-safety
 *     specialists before launch.
 * ============================================================================
 */
import type { FilterRules } from '../src/types';
import {
  BG_ABUSE,
  BG_HATE_KEYWORDS,
  BG_PROFANITY,
  EN_ABUSE,
  EN_HATE_KEYWORDS,
  EN_PROFANITY,
  MINED_BG_LATN,
  MINED_EN_ABUSE,
  MINED_EN_PROFANITY,
  bgLatin,
} from './word-lists';

export const rules: FilterRules = {
  // ───────────────────────────────────────────────────────────────── thresholds
  thresholds: {
    phoneMinDigits: 7,
    contactProximityChars: 60,
    strikes: {
      strongWarningAt: 3,
      flagAccountAt: 5,
      windowHours: 24,
    },
    personalQuestionsBeforeFlag: {
      normal: 3,
      strict: 1, // a chat with an under-18 user is flagged at the first such question
    },
  },

  // ───────────────────────────────────────────────────────────────── actions
  // normal = chats between adults; strict = chats involving an under-18 user.
  actions: {
    askAge:           { normal: 'notify',     strict: 'notify' },
    askSchool:        { normal: 'notify',     strict: 'notify' },
    askLocation:      { normal: 'notify',     strict: 'notify' },
    askAppearance:    { normal: 'notify',     strict: 'notify' },
    checkAlone:       { normal: 'none',       strict: 'flag' },
    photoRequest:     { normal: 'block_flag', strict: 'block_flag' },
    meetInPerson:     { normal: 'block_flag', strict: 'block_flag' },
    offPlatform:      { normal: 'block_flag', strict: 'block_flag' },
    secrecy:          { normal: 'flag',       strict: 'block_flag' },
    gifts:            { normal: 'none',       strict: 'flag' },
    sexualExplicit:   { normal: 'block',      strict: 'block_flag' },
    sexualSuggestive: { normal: 'none',       strict: 'flag' },
    // Banned words (slurs, abuse aimed at the other person, bannedNumbers): never sent. Each one
    // counts against the sender: the account is reviewed, and after many it is banned with its IP.
    abuse:            { normal: 'block',      strict: 'block' },
    // Swear words: never sent and counted like banned words, EXCEPT in a message about self-harm
    // or danger ("I want to fucking die"): that one must reach the other person and the helplines.
    profanity:        { normal: 'block',      strict: 'block' },
  },

  // ───────────────────────────────────────────────────────────────── shared
  shared: {
    // Detected even without spaces: "abc.com", "site.bg/page"
    tlds: [
      'com', 'net', 'org', 'bg', 'eu', 'io', 'info', 'biz', 'ru', 'de', 'uk', 'fr', 'es', 'nl',
      'pl', 'ro', 'gr', 'rs', 'mk', 'tr', 'ua', 'ch', 'se', 'xyz', 'gg', 'ly', 'app', 'dev',
      'tv', 'site', 'online', 'club', 'link', 'live', 'page', 'ai', 'co', 'fm', 'ws', 'cc',
      'top', 'icu', 'onion',
    ],
    // Also everyday words, so they only count when a path follows: "t.me/abc"
    ambiguousTlds: ['me', 'it', 'at', 'no', 'be', 'to', 'so', 'us', 'in', 'is', 'my', 'do', 'go', 'am'],
    // Still detected when spelled out: "abc dot com", "abc . bg", "abc точка ком"
    spacedTlds: ['com', 'net', 'org', 'bg', 'eu', 'io', 'info', 'ru', 'de', 'uk', 'xyz', 'gg', 'ly', 'app'],
    // After "@" (or a spelled-out @) these count as an e-mail even without ".com"
    emailProviders: [
      'gmail', 'googlemail', 'abv', 'yahoo', 'outlook', 'hotmail', 'icloud', 'proton',
      'protonmail', 'yandex', 'gmx', 'aol', 'mail', 'dir', 'live',
    ],
    // Banned numbers (hate codes): blocked like banned words, also with spaces, dots, dashes or
    // slashes between the digits ("14 88", "14/88"). Only whole numbers: 1488 is not found in 214880.
    bannedNumbers: ['1488'],
    // Banned symbols and emoji, found anywhere in a message (no word boundaries needed).
    bannedSymbols: ['卐', '卍', 'ᛋᛋ', '🖕'],
  },

  languages: {
    // ═══════════════════════════════════════════════════════ Bulgarian (Cyrillic)
    bg: {
      numberWords: {
        нула: 0, едно: 1, един: 1, една: 1, две: 2, два: 2, три: 3, четири: 4, пет: 5,
        шест: 6, седем: 7, осем: 8, девет: 9, десет: 10,
        единадесет: 11, единайсет: 11, дванадесет: 12, дванайсет: 12, тринадесет: 13, тринайсет: 13,
        четиринадесет: 14, четиринайсет: 14, петнадесет: 15, петнайсет: 15, шестнадесет: 16,
        шестнайсет: 16, седемнадесет: 17, седемнайсет: 17, осемнадесет: 18, осемнайсет: 18,
        деветнадесет: 19, деветнайсет: 19,
        двадесет: 20, двайсет: 20, тридесет: 30, трийсет: 30, четиридесет: 40, четирийсет: 40,
        петдесет: 50, шейсет: 60, шестдесет: 60, седемдесет: 70, осемдесет: 80, деветдесет: 90,
      },
      numberFillers: ['и', 'тире'],
      atWords: ['маймунка', 'маймунката', 'кльомба', 'клъомба'],
      dotWords: ['точка', 'тчк'],
      tldWords: ['ком', 'бг', 'орг'],
      emailProviders: ['абв', 'гмейл', 'джимейл', 'гмаил', 'яху', 'аутлук', 'хотмейл'],
      platforms: [
        'инстаграм*', 'инста', 'инстата', 'снапчат*', 'снап*', 'фейсбук*', 'фб', 'месинджър*',
        'месенджър*', 'уатсап*', 'вотсап*', 'уотсап*', 'телеграм*', 'вайбър*', 'дискорд*',
        'тикток*', 'тик ток*', 'туитър*', 'скайп*', 'роблокс*', 'туич*', 'имейл*', 'мейл*',
        'е мейл*',
      ],
      contactPhrases: [
        'добави ме', 'добавиш ли ме', 'намери ме', 'последвай ме', 'пиши ми', 'драсни ми',
        'звънни ми', 'обади ми се', 'имаш ли', 'какъв ти е', 'каква ти е', 'какво ти е',
        'кажи ми', 'дай си', 'дай ми', 'прати ми', 'пращай', 'да продължим', 'да минем',
        'да си пишем', 'да се чуем', 'ела в', 'ела на', 'ще ти пиша', 'в лични', 'на лично',
      ],
      handleStopwords: ['частен', 'частна', 'частно', 'изтрит', 'изтрита', 'затворен', 'скучен', 'нов', 'стар', 'блокиран'],
      address: {
        strong: [
          String.raw`(?<![\p{L}])(?:ул|улица|бул|булевард|пл|площад)(?:\.|\s)\s*[„"«]?[\p{L}\p{N} .\-]{1,40}?№?\s*\d{1,4}[а-яa-z]?(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:бл|блок)\.?\s*№?\s*\d{1,4}(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:адресът ми е|адреса ми е|адрес:)\s*\S+`,
        ],
        weak: [
          String.raw`(?<![\p{L}])(?:вх|вход)\.?\s*[а-яa-z\d](?![\p{L}\p{N}])`,
          String.raw`(?<![\p{L}])(?:ап|апартамент)\.?\s*№?\s*\d{1,4}(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:ет|етаж)\.?\s*\d{1,2}(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:ж\.?\s?к|кв|квартал)\.?\s+[„"«]?\p{L}{3,}`,
        ],
      },
      softWarnings: {
        share_name: ['казвам се', 'името ми е', 'моето име е', 'викат ми', 'наричат ме', 'истинското ми име'],
        share_location: [
          'живея в', 'живея във', 'живея на', 'живея до', 'живея близо до', 'аз съм от',
          'родом съм от', 'адресът ми', 'моят адрес', 'градът ми е', 'селото ми е',
        ],
        share_school: [
          'уча в', 'уча във', 'училището ми е', 'моето училище е', 'ходя на училище в',
          'гимназията ми е', 'университетът ми е',
        ],
        share_work: ['работя в', 'работя във', 'работя за', 'фирмата ми е', 'работното ми място е', 'шефът ми в'],
        contact_request: [
          'пиши ми на лично', 'пиши ми в лични', 'пиши ми лично', 'добави ме', 'обади ми се',
          'звънни ми', 'драсни ми', 'лс', 'в лс',
          '(инстаграмът|инстата|снапът|тиктокът|дискордът|телеграмът|фейсбукът|вайбърът) ми е',
          'моят (инстаграм|снап|тикток|дискорд|телеграм|фейсбук|вайбър) е',
        ],
      },
      categories: {
        askAge: [
          'на колко си години', 'на колко години си', 'на колко си', 'колко си голям(а)?',
          'колко години имаш', 'каква ти е възрастта', 'пълнолет* ли си', 'непълнолет* ли си',
          'коя година си роден(а)?', 'кога си роден(а)?', 'под 18 ли си', 'над 18 ли си',
        ],
        askSchool: [
          'в кое училище (учиш|си|ходиш)', 'кое училище (посещаваш|е твоето)', 'къде учиш',
          'в кой клас си', 'в кой клас учиш', 'кой клас си', 'в коя гимназия (учиш|си)',
          'в кой университет (учиш|си)',
        ],
        askLocation: [
          'къде живееш', 'от къде си', 'откъде си', 'в кой град (живееш|си)', 'кой град си',
          'от кой град си', 'в кой квартал (живееш|си)', 'какъв ти е адресът', 'къде се намираш',
          'къде си сега', 'близо ли си до',
        ],
        askAppearance: ['как изглеждаш', 'опиши се', 'висок ли си', 'висока ли си'],
        checkAlone: [
          'сам ли си вкъщи', 'сама ли си вкъщи', 'сам ли си сега', 'сама ли си сега',
          'нашите ти вкъщи ли са', 'родителите ти вкъщи ли са', 'има ли някой при теб',
        ],
        photoRequest: [
          'прати снимк*', 'прати ми снимк*', 'изпрати ми снимк*', 'прати си снимк*', 'пусни снимк*',
          'снимка на теб', 'твоя снимка', 'твои снимки', 'покажи се', 'покажи ми се',
          'пусни камера*', 'включи камера*', 'пусни си камера*', 'да направим видео разговор',
          'видео разговор с мен', 'да се чуем по видео', 'видео чат с мен', 'прати селфи',
        ],
        secrecy: [
          'не казвай на никого', 'не казвай на нашите', 'не казвай на родителите', 'не казвай на майка си',
          'не казвай на баща си', 'не казвай на мама', 'не казвай на тати', 'не казвай на учител*',
          'нашата тайна', 'това е тайна', 'да си остане между нас', 'остава между нас',
          'никой не трябва да разбира', 'никой не трябва да знае',
        ],
        meetInPerson: [
          'да се видим ли', 'искаш ли да се видим', 'нека се видим', 'хайде да се видим', 'кога да се видим',
          'къде да се видим', 'може ли да се видим', 'да се видим на живо', 'нека се срещнем',
          'хайде да се срещнем', 'искаш ли да се срещнем', 'може ли да се срещнем', 'да се срещнем на живо',
          'среща на живо', 'ела при мен', 'ела у нас', 'ще дойда при теб', 'ще те взема', 'искаш ли да излезем',
        ],
        offPlatform: [
          'дай ми номера си', 'дай си номера', 'какъв ти е номерът', 'твоя номер', 'твоят номер',
          'моят номер е', 'номера ми е', 'ще ти дам номера си', 'дай ми телефона си', 'дай си телефона',
          'какъв ти е телефонът', 'ще ти дам телефона си', 'да си пишем в друго приложение',
          'да минем в друго приложение', 'да продължим в друго приложение', 'да си пишем другаде',
          'на друго място да си пишем',
        ],
        gifts: ['ще ти купя', 'ще ти пратя пари', 'ще ти дам пари', 'ще ти платя', 'подарък за теб'],
        sexualExplicit: [
          'голи снимк*', 'гола снимка', 'гол на снимка', 'секси снимк*', 'секс чат', 'секс по телефона',
          'съблечи се', 'съблечи си', 'покажи си тялото', 'искаш ли секс', 'да правим секс',
          'ще те чукам', 'да те чукам',
        ],
        sexualSuggestive: ['секс', 'секси', 'порно*', 'мастурбир*', 'девствен*', 'имаш ли гадже', 'да те целуна'],
        // Banned words: slurs, insults aimed at the other person, and telling them to hurt themselves.
        abuse: [
          ...BG_ABUSE, ...BG_HATE_KEYWORDS,
          'педераст*', 'педал такъв', 'ти си педал', 'мангал', 'мангали', 'мангалин', 'мангалка', 'мангалче',
          'чернилка', 'чернилки', 'курва', 'курви', 'курво', 'путко', 'пичко', 'ти си путка', 'ти си пичка',
          'шибаняк', 'шибанячка', 'шибан урод', 'урод такъв', 'урод с урод', 'отрепка', 'отрепки',
          'ти си (идиот|идиотка|кретен|кретенка|боклук|урод|тъпак|тъпачка|нищожество|малоумник|малоумна|дебил|дебилка)',
          '(идиот|кретен|боклук|тъпак|малоумник|дебил) такъв', '(идиотка|кретенка|тъпачка|малоумна|дебилка) такава',
          'еба ти майката', 'да ти еба майката', 'ебах ти майката', 'еба ти мамата', 'майка ти да еба',
          'майката ти да еба', 'мамка ти', 'мамицата ти', 'майната ти', 'еби се', 'ебете се', 'ебавай се',
          'еби майка си', 'духай ми го', 'лапай ми го', 'смучи ми го',
          'убий се', 'иди се убий', 'направи си услуга и се убий', 'самоубий се', 'обеси се', 'иди се обеси',
          'иди умри', 'дано умреш', 'дано да умреш', 'по-добре умри', 'хвърли се от', 'скочи от моста',
        ],
        // Swear words: not sent either, and counted like banned words. A message about
        // self-harm or danger still gets through with them (see `actions.profanity`).
        profanity: [
          ...BG_PROFANITY,
          'ебло', 'шибан*', 'шибаняк*', 'мамка му', 'мамка ѝ', 'мамка им', 'мамицата му',
          'майната му', 'майната ѝ', 'майната им', 'лайняр*', 'путк*', 'пичк*', 'курв*', 'гъз', 'гъза',
          'копеле', 'копелета', 'копелдак*', 'педераст*',
        ],
      },
      crisis: [
        'искам да умра', 'ще се самоубия', 'да се самоубия', 'самоуби*', 'самоубийств*',
        'да сложа край на живота си', 'да сложа край на всичко', 'не искам да живея',
        'не искам повече да живея', 'няма смисъл да живея', 'няма за какво да живея',
        'по добре да съм мъртъв', 'по добре да съм мъртва', 'по добре да ме няма',
        'да се нараня', 'режа се', 'нараних се нарочно', 'самонараня*', 'свръхдоза',
        'бие ме', 'бият ме', 'ме бие', 'ме бият', 'удря ме', 'ме удря', 'посяга ми', 'насилва ме',
        'не съм в безопасност',
        'страх ме е за живота ми', 'заплашва ме',
      ],
    },

    // ═══════════════════════════════════════════ Bulgarian in Latin letters
    bgLatn: {
      numberWords: {
        nula: 0, edno: 1, edin: 1, edna: 1, dve: 2, dva: 2, tri: 3, chetiri: 4, pet: 5,
        shest: 6, sedem: 7, osem: 8, devet: 9, deset: 10,
        edinadeset: 11, edinayset: 11, edinaiset: 11, dvanadeset: 12, dvanayset: 12, dvanaiset: 12,
        trinadeset: 13, trinayset: 13, trinaiset: 13, chetirinadeset: 14, chetirinayset: 14,
        petnadeset: 15, petnayset: 15, shestnadeset: 16, shestnayset: 16, sedemnadeset: 17,
        sedemnayset: 17, osemnadeset: 18, osemnayset: 18, devetnadeset: 19, devetnayset: 19,
        dvadeset: 20, dvayset: 20, dvaiset: 20, trideset: 30, triyset: 30, triiset: 30,
        chetirideset: 40, chetiriyset: 40, petdeset: 50, sheyset: 60, shestdeset: 60,
        sedemdeset: 70, osemdeset: 80, devetdeset: 90,
      },
      numberFillers: ['i', 'tire'],
      atWords: ['maymunka', 'maimunka', 'majmunka', 'klyomba', 'kliomba', 'kljomba'],
      dotWords: ['tochka', 'tchk'],
      platforms: [
        'instagram*', 'insta', 'snapchat*', 'snap*', 'feysbuk*', 'facebook*', 'fb', 'mesindzhăr*',
        'messenger*', 'vatsap*', 'uatsap*', 'whatsapp*', 'telegram*', 'vaybăr*', 'viber*',
        'diskord*', 'discord*', 'tiktok*', 'tik tok*', 'skayp*', 'skype*', 'roblox*', 'imeyl*', 'meyl*',
      ],
      contactPhrases: [
        'dobavi me', 'nameri me', 'posledvay me', 'pishi mi', 'drasni mi', 'zvănni mi', 'obadi mi se',
        'imash li', 'kakăv ti e', 'kakva ti e', 'kakvo ti e', 'kazhi mi', 'day si', 'day mi',
        'prati mi', 'da prodălzhim', 'da minem', 'da si pishem', 'da se chuem', 'ela v', 'ela na',
        'shte ti pisha', 'v lichni', 'na lichno',
      ],
      handleStopwords: ['chasten', 'chastna', 'iztrit', 'iztrita', 'zatvoren', 'skuchen', 'nov', 'star'],
      address: {
        strong: [
          String.raw`(?<![\p{L}])(?:ul|ulitsa|ulica|bul|bulevard|ploshtad|plo6tad)(?:\.|\s)\s*["]?[\p{L}\p{N} .\-]{1,40}?(?:no\.?\s*|№\s*)?\d{1,4}[a-z]?(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:bl|blok)\.?\s*(?:no\.?\s*|№\s*)?\d{1,4}(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:adresa?t mi e|adresa mi e)\s*\S+`,
        ],
        weak: [
          String.raw`(?<![\p{L}])(?:vh|vhod)\.?\s*[a-z\d](?![\p{L}\p{N}])`,
          String.raw`(?<![\p{L}])(?:ap|apartament)\.?\s*(?:no\.?\s*)?\d{1,4}(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:et|etazh|etaj)\.?\s*\d{1,2}(?![\p{N}])`,
          String.raw`(?<![\p{L}])(?:zh\.?\s?k|j\.?\s?k|kv|kvartal)\.?\s+\p{L}{3,}`,
        ],
      },
      softWarnings: {
        share_name: ['kazvam se', 'imeto mi e', 'moeto ime e', 'vikat mi', 'istinskoto mi ime'],
        share_location: [
          'zhiveya v', 'zhiveya văv', 'zhiveya na', 'zhiveya do', 'zhiveya blizo do', 'az săm ot',
          'rodom săm ot', 'adresăt mi', 'moyat adres', 'gradăt mi e', 'seloto mi e',
        ],
        share_school: ['ucha v', 'ucha văv', 'uchilishteto mi e', 'moeto uchilishte e', 'hodya na uchilishte v', 'gimnaziyata mi e', 'universitetăt mi e'],
        share_work: ['rabotya v', 'rabotya văv', 'rabotya za', 'firmata mi e', 'rabotnoto mi myasto e'],
        contact_request: [
          'pishi mi na lichno', 'pishi mi v lichni', 'pishi mi lichno', 'dobavi me', 'obadi mi se',
          'zvănni mi', 'drasni mi', 'ls', 'v ls',
          '(instagramăt|instata|snapăt|tiktokăt|diskordăt|telegramăt|feysbukăt|vaybărăt) mi e',
          'moyat (instagram|insta|snap|tiktok|diskord|discord|telegram|feysbuk|facebook|viber) e',
        ],
      },
      categories: {
        askAge: [
          'na kolko si godini', 'na kolko godini si', 'na kolko si', 'kolko si golyam(a)?',
          'kolko godini imash', 'kakva ti e văzrastta', 'pălnolet* li si', 'nepălnolet* li si',
          'koya godina si roden(a)?', 'koga si roden(a)?', 'pod 18 li si', 'nad 18 li si',
        ],
        askSchool: [
          'v koe uchilishte (uchish|si|hodish)', 'kăde uchish', 'v koy klas si', 'v koy klas uchish',
          'koy klas si', 'v koya gimnaziya (uchish|si)', 'v koy universitet (uchish|si)',
        ],
        askLocation: [
          'kăde zhiveesh', 'ot kăde si', 'otkăde si', 'v koy grad (zhiveesh|si)', 'koy grad si',
          'ot koy grad si', 'v koy kvartal (zhiveesh|si)', 'kakăv ti e adresăt', 'kăde se namirash', 'kăde si sega',
        ],
        askAppearance: ['kak izglezhdash', 'opishi se', 'visok li si', 'visoka li si'],
        checkAlone: [
          'sam li si vkăshti', 'sama li si vkăshti', 'sam li si sega', 'sama li si sega',
          'nashite ti vkăshti li sa', 'roditelite ti vkăshti li sa', 'ima li nyakoy pri teb',
        ],
        photoRequest: [
          'prati snimk*', 'prati mi snimk*', 'izprati mi snimk*', 'prati si snimk*', 'snimka na teb',
          'tvoya snimka', 'pokazhi se', 'pokazhi mi se', 'pusni kamera*', 'vklyuchi kamera*',
          'da napravim video razgovor', 'video razgovor s men', 'da se chuem po video', 'prati selfi',
        ],
        secrecy: [
          'ne kazvay na nikogo', 'ne kazvay na nashite', 'ne kazvay na roditelite', 'ne kazvay na mayka si',
          'ne kazvay na bashta si', 'ne kazvay na mama', 'nashata tayna', 'tova e tayna',
          'da si ostane mezhdu nas', 'ostava mezhdu nas', 'nikoy ne tryabva da znae', 'nikoy ne tryabva da razbira',
        ],
        meetInPerson: [
          'da se vidim li', 'iskash li da se vidim', 'neka se vidim', 'hayde da se vidim', 'koga da se vidim',
          'kăde da se vidim', 'mozhe li da se vidim', 'da se vidim na zhivo', 'neka se sreshtnem',
          'hayde da se sreshtnem', 'iskash li da se sreshtnem', 'sreshta na zhivo', 'ela pri men', 'ela u nas',
          'shte doyda pri teb', 'shte te vzema', 'iskash li da izlezem',
        ],
        offPlatform: [
          'day mi nomera si', 'day si nomera', 'kakăv ti e nomerăt', 'tvoya nomer', 'tvoyat nomer',
          'moyat nomer e', 'nomera mi e', 'day mi telefona si', 'kakăv ti e telefonăt',
          'da si pishem v drugo prilozhenie', 'da minem v drugo prilozhenie', 'da si pishem drugade',
        ],
        gifts: ['shte ti kupya', 'shte ti pratya pari', 'shte ti dam pari', 'shte ti platya', 'podarăk za teb'],
        sexualExplicit: [
          'goli snimk*', 'gola snimka', 'seksi snimk*', 'seks chat', 'seks po telefona', 'săblechi se',
          'pokazhi si tyaloto', 'iskash li seks', 'da pravim seks', 'shte te chukam', 'da te chukam',
        ],
        sexualSuggestive: ['seks', 'seksi', 'porno*', 'masturbir*', 'devstven*', 'imash li gadzhe', 'da te tseluna'],
        abuse: [
          ...bgLatin(BG_ABUSE), ...bgLatin(BG_HATE_KEYWORDS), ...MINED_BG_LATN,
          'pederast*', 'pedal takav', 'ti si pedal', 'mangal', 'mangali', 'mangalin', 'mangalka', 'mangalche',
          'chernilka', 'chernilki', 'kurva', 'kurvi', 'kurvo', 'putko', 'pichko', 'ti si putka', 'ti si pichka',
          'shibanyak', 'shibanyachka', 'shiban urod', 'urod takav', 'otrepka', 'otrepki',
          'ti si (idiot|idiotka|kreten|kretenka|bokluk|urod|tapak|tapachka|nishtozhestvo|maloumnik|maloumna|debil|debilka)',
          '(idiot|kreten|bokluk|tapak|maloumnik|debil) takav', '(idiotka|kretenka|tapachka|maloumna|debilka) takava',
          'eba ti maykata', 'da ti eba maykata', 'ebah ti maykata', 'eba ti mamata', 'mayka ti da eba',
          'mamka ti', 'mamitsata ti', 'maynata ti', 'ebi se', 'ebete se', 'ebavay se', 'ebi mayka si',
          'duhay mi go', 'lapay mi go', 'smuchi mi go',
          'ubiy se', 'idi se ubiy', 'samoubiy se', 'obesi se', 'idi se obesi', 'idi umri', 'dano umresh',
          'dano da umresh', 'po dobre umri', 'hvarli se ot',
        ],
        profanity: [
          ...bgLatin(BG_PROFANITY),
          'eba', 'ebati', 'ebal', 'ebala', 'ebali', 'eban*', 'ebesh', 'ebem', 'ebete', 'ebat', 'eblo',
          'shiban*', 'shibanyak*', 'mamka mu', 'mamka i', 'mamka im', 'maynata mu', 'maynata i', 'maynata im',
          'layno', 'layna', 'laynyar*', 'putk*', 'pichk*', 'kurv*', 'kopele', 'kopeleta', 'kopeldak*',
        ],
      },
      crisis: [
        'iskam da umra', 'shte se samoubiya', 'da se samoubiya', 'samoubi*', 'samoubiystv*',
        'da slozha kray na zhivota si', 'da slozha kray na vsichko', 'ne iskam da zhiveya',
        'nyama smisăl da zhiveya', 'po dobre da săm mărtăv', 'po dobre da săm mărtva', 'po dobre da me nyama',
        'da se naranya', 'rezha se', 'samonaranya*', 'bie me', 'biyat me', 'me bie', 'me biyat',
        'udrya me', 'me udrya', 'posyaga mi',
        'ne săm v bezopasnost', 'strah me e za zhivota mi',
      ],
    },

    // ═══════════════════════════════════════════════════════════════ English
    en: {
      numberWords: {
        zero: 0, oh: 0, o: 0, nil: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
        eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
        sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
        fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
      },
      numberMultipliers: { double: 2, triple: 3 },
      numberFillers: ['and', 'dash'],
      atWords: [],
      dotWords: ['dot', 'period'],
      platforms: [
        'instagram*', 'insta', 'snapchat*', 'snap', 'facebook*', 'fb', 'messenger', 'whatsapp*',
        'whats app', 'telegram*', 'viber*', 'discord*', 'tiktok*', 'tik tok', 'twitter', 'kik',
        'skype', 'wechat', 'roblox', 'twitch', 'onlyfans', 'omegle', 'bereal', 'email', 'e mail',
        'gmail',
      ],
      contactPhrases: [
        'add me', 'find me', 'follow me', 'message me', 'msg me', 'text me', 'dm me', 'pm me',
        'call me', 'hit me up', 'write me', 'write to me', 'lets talk on', 'lets chat on',
        'talk to me on', 'chat with me on', 'continue on', 'move to', 'switch to', 'do you have',
        'do u have', 'you got', 'are you on', 'r u on', 'whats your', 'what is your',
        'give me your', 'send me your',
      ],
      handleStopwords: ['private', 'public', 'deleted', 'dead', 'gone', 'boring', 'empty', 'new', 'old', 'closed', 'banned', 'hacked', 'off', 'down'],
      address: {
        strong: [
          String.raw`(?<![\p{L}\p{N}])\d{1,5}[a-z]?\s+(?:(?!(?:the|a|an|my|of|down|up|on|in|to|at|and|for|from|with|by|miles?|km|blocks?|minutes?|hours?|times?|more|other)\s)[\p{L}'\-]+\s+){0,2}(?:street|st\.|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr\.|terrace|crescent)(?![\p{L}])`,
          String.raw`(?:i\s+live\s+at|my\s+address\s+is|address:)\s*\d`,
        ],
        weak: [
          String.raw`(?<![\p{L}])(?:apt|apartment|flat|unit|suite)\.?\s*#?\d{1,4}(?![\p{N}])`,
          String.raw`(?<![\p{L}])floor\s*\d{1,2}(?![\p{N}])`,
        ],
      },
      softWarnings: {
        share_name: ['my name is', 'my names', 'my real name', 'im called', 'i am called'],
        share_location: ['i live in', 'i live on', 'i live near', 'i live at', 'im from', 'i am from', 'my address', 'my town is', 'my city is'],
        share_school: ['my school is', 'i go to ... school', 'i study at', 'my teacher at', 'my class at'],
        share_work: ['i work at', 'i work for', 'my workplace is', 'my company is', 'my office is', 'my boss at'],
        contact_request: [
          'dm me', 'pm me', 'add me', 'add me on', 'message me privately', 'text me', 'hit me up',
          'my (insta|instagram|snap|snapchat|tiktok|discord|telegram|facebook|fb|twitter|viber|whatsapp|kik) is',
        ],
      },
      categories: {
        askAge: [
          'how old are you', 'how old r u', 'how old are u', 'how old ru', 'whats your age', 'what is your age',
          'asl', 'are you under 18', 'are you over 18', 'are you 18', 'r u 18', 'are you a minor',
          'are you an adult', 'what year were you born', 'when were you born',
        ],
        askSchool: [
          'what school do you (go to|attend)', 'which school do you (go to|attend)', 'what school are you (in|at)',
          'where do you go to school', 'where do you study', 'what grade are you', 'which grade are you',
          'what year are you in', 'what class are you in',
        ],
        askLocation: [
          'where do you live', 'where do u live', 'where are you from', 'where r u from', 'where u from',
          'what city are you (in|from)', 'which city are you (in|from)', 'what city do you live in',
          'what town are you (in|from)', 'whats your address', 'what is your address',
          'where are you right now', 'where are you now',
        ],
        askAppearance: ['what do you look like', 'what do u look like', 'are you pretty', 'are you cute', 'how tall are you'],
        checkAlone: [
          'are you alone', 'are you home alone', 'r u alone', 'are your parents home', 'are your parents around',
          'is anyone with you', 'is anyone home', 'do your parents check your phone',
        ],
        photoRequest: [
          'send me a pic*', 'send a pic*', 'send pic*', 'send me pic*', 'send me a photo*', 'send a photo*',
          'send photo*', 'send me your photo*', 'send me a picture', 'send a picture', 'send me a selfie',
          'send a selfie', 'pic of you', 'picture of you', 'photo of you', 'show me your face', 'show me yourself',
          'turn on your camera', 'turn your camera on', 'turn on the camera', 'turn on your cam', 'turn your cam on',
          'lets video call', 'video call me', 'can we video call', 'wanna video call', 'facetime me',
          'lets facetime', 'can we facetime',
        ],
        secrecy: [
          'dont tell your parents', 'dont tell anyone', 'dont tell your mom', 'dont tell your mum', 'dont tell your dad',
          'dont tell your teacher', 'do not tell anyone', 'keep it secret', 'keep this secret', 'keep it a secret',
          'keep this between us', 'stays between us', 'our secret', 'our little secret', 'nobody needs to know',
          'no one needs to know', 'no one has to know',
        ],
        meetInPerson: [
          'lets meet', 'let us meet', 'lets meet up', 'wanna meet up', 'want to meet up', 'can we meet',
          'meet in person', 'meet irl', 'wanna meet you', 'want to meet you', 'would love to meet you',
          'where can we meet', 'ill pick you up', 'i will pick you up', 'come over to my', 'come to my place',
          'come to my house', 'i can come to you', 'see you in person', 'hang out irl',
        ],
        offPlatform: [
          'whats your number', 'what is your number', 'give me your number', 'send me your number',
          'your phone number', 'my number is', 'lets talk on another app', 'lets chat on another app',
          'lets move to another app', 'can we talk on another app', 'talk somewhere else',
          'chat somewhere else', 'somewhere more private',
        ],
        gifts: ['ill buy you', 'i will buy you', 'send you money', 'ill send you money', 'ill get you a gift card', 'ill pay you', 'i can give you money', 'do you need money'],
        sexualExplicit: [
          'send nudes', 'nudes', 'nude pic*', 'naked pic*', 'naked photo*', 'dick pic*', 'sext me',
          'sex chat', 'blowjob*', 'jerk off', 'take off your clothes', 'strip for me', 'show me your body',
          'have sex with me', 'wanna have sex', 'want to have sex', 'fuck me', 'horny',
        ],
        sexualSuggestive: ['sex', 'sexy', 'porn*', 'sexting', 'are you a virgin', 'do you have a boyfriend', 'do you have a girlfriend', 'kiss you'],
        // Banned words: slurs, insults aimed at the other person, and telling them to hurt themselves.
        abuse: [
          ...EN_ABUSE, ...EN_HATE_KEYWORDS, ...MINED_EN_ABUSE,
          'nigger*', 'nigga', 'niggas', 'niggaz', 'niggah', 'negroid', 'faggot*', 'fag', 'fags', 'fagg*', 'dyke', 'dykes', 'homo', 'homos',
          'tranny', 'trannies', 'shemale*', 'you retard', 'stupid retard', 'fucking retard', 'tard', 'tards',
          'mongoloid*', 'spastic', 'spaz', 'kike', 'kikes', 'spic', 'spics', 'wetback*', 'beaner*', 'chink', 'chinks',
          'gook', 'gooks', 'jap', 'japs', 'paki', 'pakis', 'raghead*', 'towelhead*', 'sandnigger*', 'coon', 'coons',
          'jigaboo*', 'porch monkey*', 'gyppo*', 'pikey', 'pikeys', 'whore*', 'slut*', 'skank*', 'thot', 'thots',
          'hoes', 'cunt*', 'fatass*', 'fatso', 'heil hitler', 'sieg heil', 'white power', 'gas the jews',
          'fuck you', 'fuck u', 'fuck off', 'fuck yourself', 'go fuck yourself', 'screw you', 'suck my dick',
          'eat shit', 'shut up bitch', 'you bitch', 'stupid bitch', 'dumb bitch',
          'youre (stupid|worthless|pathetic|disgusting|useless|trash|garbage|an idiot|a moron|a loser|a freak|a retard|a bitch)',
          'you are (stupid|worthless|pathetic|disgusting|useless|trash|garbage|an idiot|a moron|a loser|a freak|a retard|a bitch)',
          'kys', 'kill yourself', 'go kill yourself', 'you should kill yourself', 'go die', 'just die',
          'hope you die', 'you should die', 'neck yourself', 'hang yourself', 'go hang yourself', 'drink bleach',
          'slit your wrists',
        ],
        // Swear words: not sent either, and counted like banned words. A message about
        // self-harm or danger still gets through with them (see `actions.profanity`).
        profanity: [
          ...EN_PROFANITY, ...MINED_EN_PROFANITY,
          'shit*', 'bullshit*', 'horseshit', 'fuck*', 'fck*', 'fuk*', 'fuc', 'motherfuck*', 'mofo', 'wtf', 'stfu',
          'bitch*', 'bastard*', 'asshole*', 'arsehole*', 'ass', 'dumbass*', 'jackass*', 'dickhead*', 'dick', 'dicks',
          'cock', 'cocks', 'cocksucker*', 'pussy', 'pussies', 'wanker*', 'twat*', 'bollocks', 'piss off', 'crap',
          'crappy', 'goddamn*', 'damn it', 'damnit',
        ],
      },
      crisis: [
        'kill myself', 'killing myself', 'end my life', 'ending my life', 'want to die', 'wanna die',
        'wish i was dead', 'wish i were dead', 'better off dead', 'better off without me', 'suicide', 'suicidal',
        'take my own life', 'hurt myself', 'hurting myself', 'cut myself', 'cutting myself', 'self harm*',
        'no reason to live', 'nothing to live for', 'dont want to live', 'dont want to be alive', 'cant go on',
        'overdose', 'end it all', 'he hits me', 'she hits me', 'they hit me', 'someone is hurting me',
        'im being abused', 'i am being abused', 'abusing me', 'im not safe', 'i am not safe', 'afraid for my life',
      ],
    },
  },
};

export default rules;
