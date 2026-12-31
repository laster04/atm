/**
 * What search engines and link previews say about the public pages. The web
 * server writes these into each page (seo.mjs); the app itself never loads
 * them, so they live outside the locale files and add nothing to its size.
 *
 * Lead with what people search for: "ATM" alone finds cash machines. " | ATM"
 * is added to every title. Google shows about 60 characters of a title and
 * 160 of a description.
 */

import type { LocalizedPage } from './localized';

/** Public pages that are the same for everyone, by address. Those with an address per language are in localized.ts. */
export const PAGES = {
	'/leagues': 'leagues',
	'/seasons': 'seasons',
	'/teams': 'teams',
	'/players': 'players',
	'/games': 'games',
	'/stats': 'stats',
	'/tournaments': 'tournaments',
	'/about': 'about',
	'/updates': 'updates',
	'/updates/roadmap': 'roadmap',
	'/contact': 'contact',
	'/privacy': 'privacy',
	'/terms': 'terms',
	'/login': 'login',
	'/register': 'register',
} as const;

export type PageKey = (typeof PAGES)[keyof typeof PAGES] | LocalizedPage;

/** Pages with nothing to find on them: they get a title but stay out of the sitemap. */
export const UNLISTED_PAGES: readonly string[] = ['/login', '/register'];

interface Head { title: string; description: string }

export interface SeoTexts {
	pages: Record<PageKey, Head>;
	/** A help article; its description is the article's own summary. */
	docsTitle: string;
	league: Head & { seasons: string };
	season: Head & { playing: string };
	team: Head & { plays: string };
	series: Head & { editions: string };
	tournament: Head & { playing: string };
	/** `match` is "Raketáci – Vylítým 4:2 (20. 12. 2026)", with what is known of it. */
	game: Head;
}

export const SEO: Record<'cs' | 'en' | 'sk' | 'pl' | 'de', SeoTexts> = {
	cs: {
		pages: {
			home: {
				title: 'Správa ligy a turnajů online – rozpis, tabulka, statistiky',
				description: 'Veďte amatérskou ligu nebo turnaj na jednom místě: rozpis zápasů, živá tabulka, statistiky hráčů a přihlášky týmů. Fotbal, hokej, volejbal i basketbal.',
			},
			forLeagues: {
				title: 'Aplikace pro správu ligy – rozpis zápasů a tabulka online',
				description: 'Vygenerujte rozpis ligy nebo ho nahrajte z Excelu. Tabulka a statistiky hráčů se počítají samy. Pro hokej, florbal, fotbal, volejbal i basketbal.',
			},
			forTournaments: {
				title: 'Pořádání turnaje online – rozpis, skupiny a pavouk',
				description: 'Rozdělte týmy do skupin, vygenerujte rozpis turnaje a pavouka play-off. Výsledky živě v mobilu, přihlášky týmů online. Malý turnaj je zdarma.',
			},
			leagues: {
				title: 'Amatérské ligy – tabulky, výsledky a rozpisy',
				description: 'Amatérské ligy ve fotbale, hokeji, volejbalu a dalších sportech. Aktuální tabulky, výsledky, rozpisy zápasů a statistiky hráčů bez registrace.',
			},
			seasons: {
				title: 'Sezóny amatérských lig – tabulky a výsledky',
				description: 'Všechny sezóny amatérských lig na jednom místě: probíhající i odehrané, s tabulkou, rozpisem a výsledky každého kola.',
			},
			teams: {
				title: 'Amatérské týmy – soupisky, zápasy a výsledky',
				description: 'Najděte svůj tým: soupiska, program, výsledky a umístění v lize. Týmy z amatérských soutěží napříč sporty.',
			},
			players: {
				title: 'Hráči amatérských lig – góly, asistence a body',
				description: 'Statistiky hráčů amatérských lig: odehrané zápasy, góly, asistence a body napříč sezónami.',
			},
			games: {
				title: 'Zápasy amatérských lig – program a výsledky',
				description: 'Co se právě hraje, co je na programu a jak dopadlo minulé kolo. Program a výsledky zápasů amatérských lig.',
			},
			stats: {
				title: 'Kanadské bodování a střelci amatérských lig',
				description: 'Nejlepší střelci a kanadské bodování amatérských lig podle sportu a sezóny.',
			},
			tournaments: {
				title: 'Amatérské turnaje – skupiny, play-off a výsledky',
				description: 'Amatérské turnaje se skupinami, pavoukem play-off a průběžnými výsledky. Podívejte se, co se hraje a kam se můžete přihlásit.',
			},
			about: {
				title: 'O projektu – aplikace pro amatérské ligy a týmy',
				description: 'ATM je aplikace, ve které amatérská liga, její týmy a statistiky drží pohromadě. Rozpis, tabulka i statistiky hráčů se počítají samy.',
			},
			updates: {
				title: 'Co je nového v aplikaci pro správu ligy',
				description: 'Přehled vydaných novinek a oprav v ATM, aplikaci pro správu amatérských lig, týmů a turnajů.',
			},
			roadmap: {
				title: 'Co připravujeme pro ligy, týmy a turnaje',
				description: 'Na čem v ATM právě pracujeme a co zvažujeme pro správce lig, týmů a turnajů.',
			},
			contact: {
				title: 'Kontakt – dotazy, problémy a nápady',
				description: 'Napište nám dotaz, nahlaste problém nebo pošlete nápad. Odpovíme e-mailem.',
			},
			company: {
				title: 'Provozovatel ATM – kontaktní a firemní údaje',
				description: 'Kdo provozuje ATM: název firmy, sídlo, IČO a kontakt. Jak fungují platby, reklamace a odstoupení od smlouvy.',
			},
			privacy: {
				title: 'Ochrana osobních údajů',
				description: 'Jaké osobní údaje ATM zpracovává, proč, jak dlouho a jaká máte práva.',
			},
			terms: {
				title: 'Obchodní podmínky',
				description: 'Podmínky používání ATM, aplikace pro správu amatérských lig, týmů a turnajů.',
			},
			login: {
				title: 'Přihlášení',
				description: 'Přihlaste se do ATM a spravujte svou ligu, tým nebo turnaj.',
			},
			register: {
				title: 'Registrace – založte ligu nebo turnaj',
				description: 'Vytvořte si účet v ATM, založte ligu nebo turnaj, přidejte týmy a nechte si vygenerovat rozpis zápasů.',
			},
		},
		docsTitle: '{{title}} – nápověda',
		league: {
			title: '{{name}} – sezóny, tabulky a výsledky',
			description: '{{name}}: přehled sezón, tabulky, výsledky a rozpisy zápasů.',
			seasons: 'Sezóny: {{seasons}}.',
		},
		season: {
			title: '{{name}} – tabulka, výsledky a rozpis',
			description: '{{name}}: aktuální tabulka, výsledky a rozpis zápasů.',
			playing: 'Hrají: {{teams}}.',
		},
		team: {
			title: '{{name}} – soupiska, zápasy a výsledky',
			description: '{{name}}: soupiska, program zápasů, výsledky a statistiky hráčů.',
			plays: 'Hraje soutěž {{competition}}.',
		},
		series: {
			title: '{{name}} – ročníky a výsledky turnaje',
			description: '{{name}}: ročníky turnaje, rozpisy a výsledky.',
			editions: 'Ročníky: {{tournaments}}.',
		},
		tournament: {
			title: '{{name}} – rozpis, tabulky a výsledky turnaje',
			description: '{{name}}: rozpis zápasů, tabulky a výsledky turnaje.',
			playing: 'Hrají: {{teams}}.',
		},
		game: {
			title: '{{match}} – výsledek zápasu',
			description: '{{match}}, {{competition}}: výsledek, průběh zápasu, statistiky hráčů a vzájemné zápasy.',
		},
	},
	en: {
		pages: {
			home: {
				title: 'Run your league or tournament online – schedule, standings, stats',
				description: 'Run an amateur league or tournament in one place: game schedule, live standings, player statistics and team sign-up. Football, hockey, volleyball and basketball.',
			},
			forLeagues: {
				title: 'League management app – game schedule and standings online',
				description: 'Generate your league schedule or upload it from Excel. Standings and player statistics work themselves out. Hockey, floorball, football, volleyball, basketball.',
			},
			forTournaments: {
				title: 'Run a tournament online – schedule, groups and bracket',
				description: 'Split teams into groups, generate the tournament schedule and the playoff bracket. Live results on the phone, team sign-up online. Small tournaments are free.',
			},
			leagues: {
				title: 'Amateur leagues – standings, results and schedules',
				description: 'Amateur leagues in football, hockey, volleyball and more. Current standings, results, schedules and player statistics, no account needed.',
			},
			seasons: {
				title: 'Amateur league seasons – standings and results',
				description: 'Every amateur league season in one place, current and past, with standings, the schedule and the results of each round.',
			},
			teams: {
				title: 'Amateur teams – rosters, games and results',
				description: 'Find your team: roster, schedule, results and place in the league. Teams from amateur competitions across sports.',
			},
			players: {
				title: 'Amateur league players – goals, assists and points',
				description: 'Player statistics from amateur leagues: games played, goals, assists and points across seasons.',
			},
			games: {
				title: 'Amateur league games – fixtures and results',
				description: 'What is being played, what comes next and how the last round ended. Fixtures and results of amateur leagues.',
			},
			stats: {
				title: 'Top scorers and points leaders in amateur leagues',
				description: 'Top scorers and points leaders of amateur leagues, by sport and season.',
			},
			tournaments: {
				title: 'Amateur tournaments – groups, playoffs and results',
				description: 'Amateur tournaments with groups, a playoff bracket and live results. See what is being played and where your team can sign up.',
			},
			about: {
				title: 'About – an app for amateur leagues and teams',
				description: 'ATM keeps an amateur league, its teams and its numbers together. The schedule, standings and player statistics work themselves out.',
			},
			updates: {
				title: "What's new in the league management app",
				description: 'Released features and fixes in ATM, the app for running amateur leagues, teams and tournaments.',
			},
			roadmap: {
				title: 'Coming up for leagues, teams and tournaments',
				description: 'What we are working on in ATM and what we are considering for people who run leagues, teams and tournaments.',
			},
			contact: {
				title: 'Contact – questions, problems and ideas',
				description: 'Ask a question, report a problem or send us an idea. We answer by e-mail.',
			},
			company: {
				title: 'Company details and contact',
				description: 'Who runs ATM: company name, address, company ID and contact. How payments, complaints and withdrawal work.',
			},
			privacy: {
				title: 'Privacy policy',
				description: 'Which personal data ATM processes, why, for how long, and what your rights are.',
			},
			terms: {
				title: 'Terms of service',
				description: 'The terms of using ATM, the app for running amateur leagues, teams and tournaments.',
			},
			login: {
				title: 'Sign in',
				description: 'Sign in to ATM and manage your league, team or tournament.',
			},
			register: {
				title: 'Sign up – start a league or a tournament',
				description: 'Create an ATM account, start a league or a tournament, add teams and have the game schedule generated for you.',
			},
		},
		docsTitle: '{{title}} – help',
		league: {
			title: '{{name}} – seasons, standings and results',
			description: '{{name}}: seasons, standings, results and schedules.',
			seasons: 'Seasons: {{seasons}}.',
		},
		season: {
			title: '{{name}} – standings, results and schedule',
			description: '{{name}}: current standings, results and schedule.',
			playing: 'Teams: {{teams}}.',
		},
		team: {
			title: '{{name}} – roster, games and results',
			description: '{{name}}: roster, schedule, results and player statistics.',
			plays: 'Plays in {{competition}}.',
		},
		series: {
			title: '{{name}} – tournament editions and results',
			description: '{{name}}: tournament editions, schedules and results.',
			editions: 'Editions: {{tournaments}}.',
		},
		tournament: {
			title: '{{name}} – tournament schedule, tables and results',
			description: '{{name}}: tournament schedule, tables and results.',
			playing: 'Teams: {{teams}}.',
		},
		game: {
			title: '{{match}} – game result',
			description: '{{match}}, {{competition}}: result, how the game went, player statistics and previous meetings.',
		},
	},
	sk: {
		pages: {
			home: {
				title: 'Správa ligy a turnajov online – rozpis, tabuľka, štatistiky',
				description: 'Veďte amatérsku ligu alebo turnaj na jednom mieste: rozpis zápasov, živá tabuľka, štatistiky hráčov a prihlášky tímov. Futbal, hokej, volejbal aj basketbal.',
			},
			forLeagues: {
				title: 'Aplikácia na správu ligy – rozpis zápasov a tabuľka online',
				description: 'Vygenerujte rozpis ligy alebo ho nahrajte z Excelu. Tabuľka a štatistiky hráčov sa počítajú samy. Pre hokej, florbal, futbal, volejbal aj basketbal.',
			},
			forTournaments: {
				title: 'Organizácia turnaja online – rozpis, skupiny a pavúk',
				description: 'Rozdeľte tímy do skupín, vygenerujte rozpis turnaja a pavúka play-off. Výsledky naživo v mobile, prihlášky tímov online. Malý turnaj je zadarmo.',
			},
			leagues: {
				title: 'Amatérske ligy – tabuľky, výsledky a rozpisy',
				description: 'Amatérske ligy vo futbale, hokeji, volejbale a ďalších športoch. Aktuálne tabuľky, výsledky, rozpisy zápasov a štatistiky hráčov bez registrácie.',
			},
			seasons: {
				title: 'Sezóny amatérskych líg – tabuľky a výsledky',
				description: 'Všetky sezóny amatérskych líg na jednom mieste: prebiehajúce aj odohrané, s tabuľkou, rozpisom a výsledkami každého kola.',
			},
			teams: {
				title: 'Amatérske tímy – súpisky, zápasy a výsledky',
				description: 'Nájdite svoj tím: súpiska, program, výsledky a umiestnenie v lige. Tímy z amatérskych súťaží naprieč športmi.',
			},
			players: {
				title: 'Hráči amatérskych líg – góly, asistencie a body',
				description: 'Štatistiky hráčov amatérskych líg: odohrané zápasy, góly, asistencie a body naprieč sezónami.',
			},
			games: {
				title: 'Zápasy amatérskych líg – program a výsledky',
				description: 'Čo sa práve hrá, čo je na programe a ako dopadlo minulé kolo. Program a výsledky zápasov amatérskych líg.',
			},
			stats: {
				title: 'Kanadské bodovanie a strelci amatérskych líg',
				description: 'Najlepší strelci a kanadské bodovanie amatérskych líg podľa športu a sezóny.',
			},
			tournaments: {
				title: 'Amatérske turnaje – skupiny, play-off a výsledky',
				description: 'Amatérske turnaje so skupinami, pavúkom play-off a priebežnými výsledkami. Pozrite sa, čo sa hrá a kam sa môžete prihlásiť.',
			},
			about: {
				title: 'O projekte – aplikácia pre amatérske ligy a tímy',
				description: 'ATM je aplikácia, v ktorej amatérska liga, jej tímy a štatistiky držia pohromade. Rozpis, tabuľka aj štatistiky hráčov sa počítajú samy.',
			},
			updates: {
				title: 'Čo je nové v aplikácii na správu ligy',
				description: 'Prehľad vydaných noviniek a opráv v ATM, aplikácii na správu amatérskych líg, tímov a turnajov.',
			},
			roadmap: {
				title: 'Čo pripravujeme pre ligy, tímy a turnaje',
				description: 'Na čom v ATM práve pracujeme a čo zvažujeme pre správcov líg, tímov a turnajov.',
			},
			contact: {
				title: 'Kontakt – otázky, problémy a nápady',
				description: 'Napíšte nám otázku, nahláste problém alebo pošlite nápad. Odpovieme e-mailom.',
			},
			company: {
				title: 'Prevádzkovateľ ATM – kontaktné a firemné údaje',
				description: 'Kto prevádzkuje ATM: názov firmy, sídlo, IČO a kontakt. Ako fungujú platby, reklamácie a odstúpenie od zmluvy.',
			},
			privacy: {
				title: 'Ochrana osobných údajov',
				description: 'Aké osobné údaje ATM spracúva, prečo, ako dlho a aké máte práva.',
			},
			terms: {
				title: 'Obchodné podmienky',
				description: 'Podmienky používania ATM, aplikácie na správu amatérskych líg, tímov a turnajov.',
			},
			login: {
				title: 'Prihlásenie',
				description: 'Prihláste sa do ATM a spravujte svoju ligu, tím alebo turnaj.',
			},
			register: {
				title: 'Registrácia – založte ligu alebo turnaj',
				description: 'Vytvorte si účet v ATM, založte ligu alebo turnaj, pridajte tímy a nechajte si vygenerovať rozpis zápasov.',
			},
		},
		docsTitle: '{{title}} – pomocník',
		league: {
			title: '{{name}} – sezóny, tabuľky a výsledky',
			description: '{{name}}: prehľad sezón, tabuľky, výsledky a rozpisy zápasov.',
			seasons: 'Sezóny: {{seasons}}.',
		},
		season: {
			title: '{{name}} – tabuľka, výsledky a rozpis',
			description: '{{name}}: aktuálna tabuľka, výsledky a rozpis zápasov.',
			playing: 'Hrajú: {{teams}}.',
		},
		team: {
			title: '{{name}} – súpiska, zápasy a výsledky',
			description: '{{name}}: súpiska, program zápasov, výsledky a štatistiky hráčov.',
			plays: 'Hrá súťaž {{competition}}.',
		},
		series: {
			title: '{{name}} – ročníky a výsledky turnaja',
			description: '{{name}}: ročníky turnaja, rozpisy a výsledky.',
			editions: 'Ročníky: {{tournaments}}.',
		},
		tournament: {
			title: '{{name}} – rozpis, tabuľky a výsledky turnaja',
			description: '{{name}}: rozpis zápasov, tabuľky a výsledky turnaja.',
			playing: 'Hrajú: {{teams}}.',
		},
		game: {
			title: '{{match}} – výsledok zápasu',
			description: '{{match}}, {{competition}}: výsledok, priebeh zápasu, štatistiky hráčov a vzájomné zápasy.',
		},
	},
	pl: {
		pages: {
			home: {
				title: 'Zarządzanie ligą i turniejem online – terminarz, tabela, statystyki',
				description: 'Prowadź amatorską ligę lub turniej w jednym miejscu: terminarz meczów, tabela na żywo, statystyki zawodników i zgłoszenia drużyn. Piłka nożna, hokej, siatkówka i koszykówka.',
			},
			forLeagues: {
				title: 'Aplikacja do zarządzania ligą – terminarz i tabela online',
				description: 'Wygeneruj terminarz ligi lub wczytaj go z Excela. Tabela i statystyki zawodników liczą się same. Hokej, unihokej, piłka nożna, siatkówka i koszykówka.',
			},
			forTournaments: {
				title: 'Organizacja turnieju online – terminarz, grupy i drabinka',
				description: 'Podziel drużyny na grupy, wygeneruj terminarz turnieju i drabinkę play-off. Wyniki na żywo w telefonie, zgłoszenia online. Mały turniej jest bezpłatny.',
			},
			leagues: {
				title: 'Ligi amatorskie – tabele, wyniki i terminarze',
				description: 'Ligi amatorskie w piłce nożnej, hokeju, siatkówce i innych sportach. Aktualne tabele, wyniki, terminarze i statystyki zawodników bez rejestracji.',
			},
			seasons: {
				title: 'Sezony lig amatorskich – tabele i wyniki',
				description: 'Wszystkie sezony lig amatorskich w jednym miejscu: trwające i zakończone, z tabelą, terminarzem i wynikami każdej kolejki.',
			},
			teams: {
				title: 'Drużyny amatorskie – składy, mecze i wyniki',
				description: 'Znajdź swoją drużynę: skład, terminarz, wyniki i miejsce w lidze. Drużyny z rozgrywek amatorskich w różnych sportach.',
			},
			players: {
				title: 'Zawodnicy lig amatorskich – gole, asysty i punkty',
				description: 'Statystyki zawodników lig amatorskich: rozegrane mecze, gole, asysty i punkty w kolejnych sezonach.',
			},
			games: {
				title: 'Mecze lig amatorskich – terminarz i wyniki',
				description: 'Co się teraz gra, co jest w planie i jak skończyła się ostatnia kolejka. Terminarz i wyniki meczów lig amatorskich.',
			},
			stats: {
				title: 'Najlepsi strzelcy i punktacja lig amatorskich',
				description: 'Najlepsi strzelcy i klasyfikacja punktowa lig amatorskich według sportu i sezonu.',
			},
			tournaments: {
				title: 'Turnieje amatorskie – grupy, play-off i wyniki',
				description: 'Turnieje amatorskie z grupami, drabinką play-off i wynikami na bieżąco. Zobacz, co się gra i gdzie można się zgłosić.',
			},
			about: {
				title: 'O projekcie – aplikacja dla lig i drużyn amatorskich',
				description: 'ATM to aplikacja, w której amatorska liga, jej drużyny i statystyki są w jednym miejscu. Terminarz, tabela i statystyki liczą się same.',
			},
			updates: {
				title: 'Nowości w aplikacji do zarządzania ligą',
				description: 'Wydane nowości i poprawki w ATM, aplikacji do zarządzania amatorskimi ligami, drużynami i turniejami.',
			},
			roadmap: {
				title: 'Co przygotowujemy dla lig, drużyn i turniejów',
				description: 'Nad czym pracujemy w ATM i co rozważamy dla osób prowadzących ligi, drużyny i turnieje.',
			},
			contact: {
				title: 'Kontakt – pytania, problemy i pomysły',
				description: 'Zadaj pytanie, zgłoś problem lub wyślij pomysł. Odpowiemy e-mailem.',
			},
			company: {
				title: 'Dane firmy i kontakt',
				description: 'Kto prowadzi ATM: nazwa firmy, siedziba, numer IČO i kontakt. Jak działają płatności, reklamacje i odstąpienie od umowy.',
			},
			privacy: {
				title: 'Ochrona danych osobowych',
				description: 'Jakie dane osobowe przetwarza ATM, dlaczego, jak długo i jakie masz prawa.',
			},
			terms: {
				title: 'Regulamin',
				description: 'Warunki korzystania z ATM, aplikacji do zarządzania amatorskimi ligami, drużynami i turniejami.',
			},
			login: {
				title: 'Logowanie',
				description: 'Zaloguj się do ATM i zarządzaj swoją ligą, drużyną lub turniejem.',
			},
			register: {
				title: 'Rejestracja – załóż ligę lub turniej',
				description: 'Załóż konto w ATM, utwórz ligę lub turniej, dodaj drużyny i wygeneruj terminarz meczów.',
			},
		},
		docsTitle: '{{title}} – pomoc',
		league: {
			title: '{{name}} – sezony, tabele i wyniki',
			description: '{{name}}: sezony, tabele, wyniki i terminarze meczów.',
			seasons: 'Sezony: {{seasons}}.',
		},
		season: {
			title: '{{name}} – tabela, wyniki i terminarz',
			description: '{{name}}: aktualna tabela, wyniki i terminarz meczów.',
			playing: 'Grają: {{teams}}.',
		},
		team: {
			title: '{{name}} – skład, mecze i wyniki',
			description: '{{name}}: skład, terminarz meczów, wyniki i statystyki zawodników.',
			plays: 'Rozgrywki: {{competition}}.',
		},
		series: {
			title: '{{name}} – edycje i wyniki turnieju',
			description: '{{name}}: edycje turnieju, terminarze i wyniki.',
			editions: 'Edycje: {{tournaments}}.',
		},
		tournament: {
			title: '{{name}} – terminarz, tabele i wyniki turnieju',
			description: '{{name}}: terminarz meczów, tabele i wyniki turnieju.',
			playing: 'Grają: {{teams}}.',
		},
		game: {
			title: '{{match}} – wynik meczu',
			description: '{{match}}, {{competition}}: wynik, przebieg meczu, statystyki zawodników i wcześniejsze spotkania.',
		},
	},
	de: {
		pages: {
			home: {
				title: 'Liga und Turnier online verwalten – Spielplan, Tabelle, Statistik',
				description: 'Verwalte deine Amateurliga oder dein Turnier an einem Ort: Spielplan, Live-Tabelle, Spielerstatistiken und Teamanmeldung. Fußball, Eishockey, Volleyball und Basketball.',
			},
			forLeagues: {
				title: 'Liga verwalten – App für Spielplan und Tabelle online',
				description: 'Erstelle den Spielplan deiner Liga oder lade ihn aus Excel hoch. Tabelle und Statistiken berechnen sich selbst. Für Eishockey, Floorball, Fußball und mehr.',
			},
			forTournaments: {
				title: 'Turnier organisieren – Spielplan, Gruppen und Turnierbaum',
				description: 'Teil die Teams in Gruppen auf und erstelle Spielplan und Play-off-Baum. Live-Ergebnisse am Handy, Teamanmeldung online. Kleine Turniere sind kostenlos.',
			},
			leagues: {
				title: 'Amateurligen – Tabellen, Ergebnisse und Spielpläne',
				description: 'Amateurligen in Fußball, Eishockey, Volleyball und weiteren Sportarten. Aktuelle Tabellen, Ergebnisse, Spielpläne und Spielerstatistiken ohne Anmeldung.',
			},
			seasons: {
				title: 'Saisons der Amateurligen – Tabellen und Ergebnisse',
				description: 'Alle Saisons der Amateurligen an einem Ort: laufende und beendete, mit Tabelle, Spielplan und den Ergebnissen jeder Runde.',
			},
			teams: {
				title: 'Amateurteams – Kader, Spiele und Ergebnisse',
				description: 'Finde dein Team: Kader, Spielplan, Ergebnisse und Platz in der Liga. Teams aus Amateurwettbewerben in vielen Sportarten.',
			},
			players: {
				title: 'Spieler der Amateurligen – Tore, Assists und Punkte',
				description: 'Spielerstatistiken der Amateurligen: absolvierte Spiele, Tore, Assists und Punkte über alle Saisons.',
			},
			games: {
				title: 'Spiele der Amateurligen – Spielplan und Ergebnisse',
				description: 'Was gerade läuft, was als Nächstes kommt und wie die letzte Runde ausging. Spielplan und Ergebnisse der Amateurligen.',
			},
			stats: {
				title: 'Torschützen und Scorerliste der Amateurligen',
				description: 'Die besten Torschützen und Scorer der Amateurligen nach Sportart und Saison.',
			},
			tournaments: {
				title: 'Amateurturniere – Gruppen, Play-offs und Ergebnisse',
				description: 'Amateurturniere mit Gruppen, Play-off-Baum und laufenden Ergebnissen. Sieh nach, was gespielt wird und wo sich dein Team anmelden kann.',
			},
			about: {
				title: 'Über das Projekt – die App für Amateurligen und Teams',
				description: 'ATM hält eine Amateurliga, ihre Teams und ihre Zahlen zusammen. Spielplan, Tabelle und Spielerstatistiken berechnen sich von selbst.',
			},
			updates: {
				title: 'Neu in der App für die Ligaverwaltung',
				description: 'Veröffentlichte Neuerungen und Korrekturen in ATM, der App für Amateurligen, Teams und Turniere.',
			},
			roadmap: {
				title: 'Was wir für Ligen, Teams und Turniere vorbereiten',
				description: 'Woran wir in ATM gerade arbeiten und was wir für die Organisation von Ligen, Teams und Turnieren überlegen.',
			},
			contact: {
				title: 'Kontakt – Fragen, Probleme und Ideen',
				description: 'Stell uns eine Frage, melde ein Problem oder schick uns eine Idee. Wir antworten per E-Mail.',
			},
			company: {
				title: 'Impressum – Angaben zum Betreiber und Kontakt',
				description: 'Wer ATM betreibt: Firma, Anschrift, Registereintrag und Kontakt. So funktionieren Zahlungen, Reklamationen und Widerruf.',
			},
			privacy: {
				title: 'Datenschutzerklärung',
				description: 'Welche personenbezogenen Daten ATM verarbeitet, warum, wie lange und welche Rechte Sie haben.',
			},
			terms: {
				title: 'Nutzungsbedingungen',
				description: 'Die Bedingungen für die Nutzung von ATM, der App für Amateurligen, Teams und Turniere.',
			},
			login: {
				title: 'Einloggen',
				description: 'Logge dich bei ATM ein und verwalte deine Liga, dein Team oder dein Turnier.',
			},
			register: {
				title: 'Registrieren – Liga oder Turnier anlegen',
				description: 'Erstelle ein ATM-Konto, lege eine Liga oder ein Turnier an, füge Teams hinzu und lass den Spielplan erstellen.',
			},
		},
		docsTitle: '{{title}} – Hilfe',
		league: {
			title: '{{name}} – Saisons, Tabellen und Ergebnisse',
			description: '{{name}}: Saisons, Tabellen, Ergebnisse und Spielpläne.',
			seasons: 'Saisons: {{seasons}}.',
		},
		season: {
			title: '{{name}} – Tabelle, Ergebnisse und Spielplan',
			description: '{{name}}: aktuelle Tabelle, Ergebnisse und Spielplan.',
			playing: 'Es spielen: {{teams}}.',
		},
		team: {
			title: '{{name}} – Kader, Spiele und Ergebnisse',
			description: '{{name}}: Kader, Spielplan, Ergebnisse und Spielerstatistiken.',
			plays: 'Wettbewerb: {{competition}}.',
		},
		series: {
			title: '{{name}} – Turnierausgaben und Ergebnisse',
			description: '{{name}}: Turnierausgaben, Spielpläne und Ergebnisse.',
			editions: 'Ausgaben: {{tournaments}}.',
		},
		tournament: {
			title: '{{name}} – Turnier: Spielplan, Tabellen und Ergebnisse',
			description: '{{name}}: Spielplan, Tabellen und Ergebnisse des Turniers.',
			playing: 'Es spielen: {{teams}}.',
		},
		game: {
			title: '{{match}} – Spielergebnis',
			description: '{{match}}, {{competition}}: Ergebnis, Spielverlauf, Spielerstatistiken und frühere Begegnungen.',
		},
	},
};
