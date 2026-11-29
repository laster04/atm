# Google Ads: second campaign (leagues + tournaments, CZ + SK)

Prepared 2026-11-25 for the user to enter in Google Ads. Replaces the tournament-only display campaign from 2026-10-28 (canvas board 21, note cap21).

Decisions (user, 2026-11-25): audience leagues **and** tournaments; Czech + Slovak; Search + Display; league ads never mention price. Claims follow `docs/REGISTRATION_FLOW_REVIEW.md` › *Claims to avoid*: no "only", no time-saving promise, no free league season. The only price claim is the published free tournament plan (≤ 6 teams), and only in tournament search ads — never in display, where assets mix freely and could pair it with a league text.

All texts are checked against Google's limits (headline 30, description 90, path 15, sitelink 25/35, callout 25 characters).

## Structure and budget (suggestion)

| Campaign | Network | Location / language | Ad groups | Daily budget |
|---|---|---|---|---|
| ATM Search CZ | Search only (no partners, no Display expansion) | Czechia / Czech | Ligy, Turnaje | 80 Kč |
| ATM Search SK | Search only | Slovakia / Slovak | Ligy, Turnaje | 1,50 € |
| ATM Display CZ+SK | Display (responsive display ads) | CZ + SK / Czech, Slovak | one asset group per language | 50 Kč |

Bidding: **Maximize clicks** with a max CPC cap (~15 Kč / 0,60 €) until the sign-up conversion exists (see below), then switch Search to *Maximize conversions*. Location option: *Presence: people in or regularly in* the country. Schedule: all days; organisers plan in the evening, so check the hour report after two weeks. Pause the old 2026-10-28 display campaign when the new display one starts, so the two don't compete.

## Before launch: conversion tracking

Still missing (memory, PR #60): a sign-up conversion. Without it Google can only optimise for clicks. Create a conversion action *Registrace* (category Sign-up, count One) in Google Ads and send me its label (`AW-18542927824/XXXXXXXX`) — I add the `gtag('event','conversion', …)` call after a successful registration (e-mail and Google sign-up). Consent Mode basic is already in place, so it only fires after "Přijmout".

## ATM Search CZ

### Ad group: Ligy

**Final URL:** `https://atm-online.cz/?utm_source=google&utm_medium=cpc&utm_campaign=search-cs&utm_content=league`  
**Display path:** atm-online.cz/liga/rozpis

**Keywords** (each as phrase `"…"` and exact `[…]`):

`rozpis zápasů`, `rozpis zápasů ligy`, `generátor rozpisu zápasů`, `rozpis ligy online`, `tabulka ligy online`, `aplikace pro ligu`, `správa ligy`, `amatérská liga výsledky`, `hokejová liga rozpis`, `florbalová liga rozpis`, `volejbal rozpis zápasů`, `zápis o utkání online`, `statistiky hráčů liga`

**Responsive search ad — headlines** (pin nothing; Google needs the mix):

| # | Headline | Chars |
|---|---|---|
| 1 | Rozpis ligy za minutu | 21 |
| 2 | Tabulka se počítá sama | 22 |
| 3 | Výsledky ligy online | 20 |
| 4 | Import rozpisu z Excelu | 23 |
| 5 | Zápis o utkání v mobilu | 23 |
| 6 | Statistiky hráčů automaticky | 28 |
| 7 | Widget na web klubu | 19 |
| 8 | Volejbal podle pravidel ČVS | 27 |
| 9 | Hokej, florbal, fotbal | 22 |
| 10 | Přihlášky týmů online | 21 |
| 11 | Play-off v sezóně | 17 |
| 12 | Stránka každého zápasu | 22 |
| 13 | ATM – liga online | 17 |
| 14 | Výsledek potvrdí oba týmy | 25 |
| 15 | Veřejné stránky bez reklam | 26 |

**Descriptions:**

| # | Description | Chars |
|---|---|---|
| 1 | Založte sezónu, přidejte týmy a vygenerujte rozpis. Tabulka a statistiky se počítají samy. | 90 |
| 2 | Rozpis nahrajete z Excelu nebo CSV, i export ČVS. Výsledky zadá zapisovatel bez účtu. | 85 |
| 3 | Fanoušci vidí tabulku, rozpis a výsledky bez registrace. Tabulku vložíte i na web klubu. | 88 |
| 4 | Góly, asistence, trestné minuty i sety. Pro hokej, florbal, fotbal, volejbal a další. | 85 |

### Ad group: Turnaje

**Final URL:** `https://atm-online.cz/?utm_source=google&utm_medium=cpc&utm_campaign=search-cs&utm_content=tournament`  
**Display path:** atm-online.cz/turnaj/pavouk

**Keywords** (each as phrase `"…"` and exact `[…]`):

`turnajový pavouk`, `pavouk turnaje online`, `aplikace na turnaj`, `rozpis turnaje`, `turnaj skupiny a play off`, `generátor turnaje`, `program turnaje`, `turnaj výsledky online`, `přihláška na turnaj`, `pořádání turnaje`

**Responsive search ad — headlines** (pin nothing; Google needs the mix):

| # | Headline | Chars |
|---|---|---|
| 1 | Turnaj online za pár minut | 26 |
| 2 | Skupiny i pavouk play-off | 25 |
| 3 | Turnaj do 6 týmů zdarma | 23 |
| 4 | Výsledky živě na webu | 21 |
| 5 | Přihlášky týmů online | 21 |
| 6 | Zapisovatel na každém hřišti | 28 |
| 7 | Pavouk se plní sám | 18 |
| 8 | Plakát s QR kódem | 17 |
| 9 | ATM – turnaje online | 20 |
| 10 | Rozpis turnaje automaticky | 26 |
| 11 | Tabulky skupin živě | 19 |
| 12 | Stránka každého zápasu | 22 |
| 13 | Logo sponzorů na stránce | 24 |
| 14 | Turnaj na web klubu | 19 |
| 15 | Florbal, fotbal, hokej | 22 |

**Descriptions:**

| # | Description | Chars |
|---|---|---|
| 1 | Skupiny, rozpis a pavouk play-off na jednom místě. Výsledky vidí všichni živě v mobilu. | 87 |
| 2 | Turnaj do 6 týmů je zdarma. Větší turnaje a sponzoři za jednorázový poplatek. | 77 |
| 3 | Přihlášky týmů s uzávěrkou a čekací listinou. Sdílejte odkaz nebo plakát s QR kódem. | 84 |
| 4 | Zapisovatel na každém hřišti zadává skóre z mobilu bez účtu. Tabulky se přepočítají hned. | 89 |

### Campaign assets

**Sitelinks:**

| Text | Line 1 | Line 2 | URL |
|---|---|---|---|
| Turnaje | Skupiny, pavouk a výsledky | Přihlášky do turnaje online | `https://atm-online.cz/tournaments?utm_source=google&utm_medium=cpc&utm_campaign=search-cs&utm_content=sitelink` |
| Sezóny a ligy | Tabulky, rozpisy a výsledky | Od okresu po hobby ligu | `https://atm-online.cz/seasons?utm_source=google&utm_medium=cpc&utm_campaign=search-cs&utm_content=sitelink` |
| Ceník | Turnaj do 6 týmů zdarma | Ceny turnajů s DPH | `https://atm-online.cz/?utm_source=google&utm_medium=cpc&utm_campaign=search-cs&utm_content=sitelink#cenik` |
| Jak začít | Návod pro pořadatele | Sezóna za pár minut | `https://atm-online.cz/docs/rychly-start?utm_source=google&utm_medium=cpc&utm_campaign=search-cs&utm_content=sitelink` |

**Callouts:** Výsledky živě v mobilu · Bez reklam na stránkách · Česká aplikace · Zapisovatel bez účtu · Widget na web klubu · Česky i slovensky

**Negative keywords** (campaign level, broad): `fifa`, `esport`, `e-sport`, `sázky`, `sázení`, `tipy`, `tipsport`, `fortuna`, `chance`, `live stream`, `přenos`, `nhl`, `extraliga`, `premier league`, `champions league`, `šachy`, `pdf`, `šablona excel`, `zdarma ke stažení`, `hra`

## ATM Search SK

### Ad group: Ligy

**Final URL:** `https://atm-online.cz/?lang=sk&utm_source=google&utm_medium=cpc&utm_campaign=search-sk&utm_content=league`  
**Display path:** atm-online.cz/liga/rozpis

**Keywords** (each as phrase `"…"` and exact `[…]`):

`rozpis zápasov`, `rozpis zápasov ligy`, `generátor rozpisu zápasov`, `tabuľka ligy online`, `aplikácia pre ligu`, `správa ligy`, `amatérska liga výsledky`, `hokejová liga rozpis`, `florbalová liga rozpis`, `volejbal rozpis zápasov`, `zápis o stretnutí online`, `štatistiky hráčov liga`

**Responsive search ad — headlines** (pin nothing; Google needs the mix):

| # | Headline | Chars |
|---|---|---|
| 1 | Rozpis ligy za minútu | 21 |
| 2 | Tabuľka sa počíta sama | 22 |
| 3 | Výsledky ligy online | 20 |
| 4 | Import rozpisu z Excelu | 23 |
| 5 | Zápis o stretnutí v mobile | 26 |
| 6 | Štatistiky hráčov automaticky | 29 |
| 7 | Widget na web klubu | 19 |
| 8 | Hokej, florbal, futbal | 22 |
| 9 | Prihlášky tímov online | 22 |
| 10 | Play-off v sezóne | 17 |
| 11 | Stránka každého zápasu | 22 |
| 12 | ATM – liga online | 17 |
| 13 | Výsledok potvrdia oba tímy | 26 |
| 14 | Aplikácia po slovensky | 22 |
| 15 | Volejbal so setmi | 17 |

**Descriptions:**

| # | Description | Chars |
|---|---|---|
| 1 | Založte sezónu, pridajte tímy a vygenerujte rozpis. Tabuľka a štatistiky sa počítajú samy. | 90 |
| 2 | Rozpis nahráte z Excelu alebo CSV. Výsledky zadá zapisovateľ aj bez účtu. | 73 |
| 3 | Fanúšikovia vidia tabuľku, rozpis a výsledky bez registrácie. Tabuľku vložíte aj na web. | 88 |
| 4 | Góly, asistencie, trestné minúty aj sety. Pre hokej, florbal, futbal, volejbal a ďalšie. | 88 |

### Ad group: Turnaje

**Final URL:** `https://atm-online.cz/?lang=sk&utm_source=google&utm_medium=cpc&utm_campaign=search-sk&utm_content=tournament`  
**Display path:** atm-online.cz/turnaj/pavuk

**Keywords** (each as phrase `"…"` and exact `[…]`):

`turnajový pavúk`, `pavúk turnaja online`, `aplikácia na turnaj`, `rozpis turnaja`, `turnaj skupiny a play off`, `generátor turnaja`, `program turnaja`, `turnaj výsledky online`, `prihláška na turnaj`, `organizovanie turnaja`

**Responsive search ad — headlines** (pin nothing; Google needs the mix):

| # | Headline | Chars |
|---|---|---|
| 1 | Turnaj online za pár minút | 26 |
| 2 | Skupiny aj pavúk play-off | 25 |
| 3 | Turnaj do 6 tímov zadarmo | 25 |
| 4 | Výsledky naživo na webe | 23 |
| 5 | Prihlášky tímov online | 22 |
| 6 | Zapisovateľ na každom ihrisku | 29 |
| 7 | Pavúk sa plní sám | 17 |
| 8 | Plagát s QR kódom | 17 |
| 9 | ATM – turnaje online | 20 |
| 10 | Rozpis turnaja automaticky | 26 |
| 11 | Tabuľky skupín naživo | 21 |
| 12 | Stránka každého zápasu | 22 |
| 13 | Logá sponzorov na stránke | 25 |
| 14 | Turnaj na web klubu | 19 |
| 15 | Aplikácia po slovensky | 22 |

**Descriptions:**

| # | Description | Chars |
|---|---|---|
| 1 | Skupiny, rozpis a pavúk play-off na jednom mieste. Výsledky vidia všetci naživo v mobile. | 89 |
| 2 | Turnaj do 6 tímov je zadarmo. Väčšie turnaje a sponzori za jednorazový poplatok. | 80 |
| 3 | Prihlášky tímov s uzávierkou a čakacou listinou. Zdieľajte odkaz alebo plagát s QR kódom. | 89 |
| 4 | Zapisovateľ na každom ihrisku zadáva skóre z mobilu bez účtu. Tabuľky sa prepočítajú hneď. | 90 |

### Campaign assets

**Sitelinks:**

| Text | Line 1 | Line 2 | URL |
|---|---|---|---|
| Turnaje | Skupiny, pavúk a výsledky | Prihlášky na turnaj online | `https://atm-online.cz/tournaments?lang=sk&utm_source=google&utm_medium=cpc&utm_campaign=search-sk&utm_content=sitelink` |
| Sezóny a ligy | Tabuľky, rozpisy, výsledky | Od okresu po hobby ligu | `https://atm-online.cz/seasons?lang=sk&utm_source=google&utm_medium=cpc&utm_campaign=search-sk&utm_content=sitelink` |
| Cenník | Turnaj do 6 tímov zadarmo | Ceny turnajov s DPH | `https://atm-online.cz/?lang=sk&utm_source=google&utm_medium=cpc&utm_campaign=search-sk&utm_content=sitelink#cenik` |

**Callouts:** Výsledky naživo v mobile · Bez reklám na stránkach · Celé po slovensky · Zapisovateľ bez účtu · Widget na web klubu

**Negative keywords** (campaign level, broad): `fifa`, `esport`, `e-sport`, `stávky`, `tipovanie`, `tipy`, `niké`, `nike`, `fortuna`, `tipos`, `live stream`, `prenos`, `nhl`, `extraliga`, `premier league`, `champions league`, `šach`, `pdf`, `šablóna excel`, `zadarmo na stiahnutie`, `hra`

## ATM Display CZ+SK

Images: reuse the 1.91:1 and square creatives from the first campaign (canvas boards 18–21; boards were later removed from canvas.json, the exported images are with the user). Add one league image: a screenshot of a public season table (e.g. AHS or the volleyball season) on the navy background. Logo: gold mark from `frontend/public/icon.png`. Business name: **ATM online**.

### Czech asset group

**Final URL:** `https://atm-online.cz/?utm_source=google&utm_medium=cpc&utm_campaign=display&utm_content=responsive`  
**CTA:** Zaregistrovat se

| Type | Text | Chars |
|---|---|---|
| Headline | Rozpis a tabulka bez práce | 26 |
| Headline | Liga i turnaj online | 20 |
| Headline | Výsledky živě v mobilu | 22 |
| Headline | Pavouk se plní sám | 18 |
| Headline | Tabulku vložíte na web | 22 |
| Long headline | Rozpis, výsledky, tabulka i pavouk play-off pro vaši ligu nebo turnaj na jednom místě. | 86 |
| Description | Založte sezónu nebo turnaj, přidejte týmy a rozpis vznikne sám. | 63 |
| Description | Tabulka a statistiky hráčů se počítají z výsledků, které zadáte u zápasu. | 73 |
| Description | Fanoušci vidí výsledky bez registrace. Tabulku vložíte i na web klubu. | 70 |
| Description | Přihlášky týmů online s uzávěrkou a čekací listinou. | 52 |
| Description | Hokej, florbal, fotbal, volejbal, házená a další sporty. | 56 |

### Slovak asset group

**Final URL:** `https://atm-online.cz/?lang=sk&utm_source=google&utm_medium=cpc&utm_campaign=display&utm_content=responsive`  
**CTA:** Zaregistrovať sa

| Type | Text | Chars |
|---|---|---|
| Headline | Rozpis a tabuľka bez práce | 26 |
| Headline | Liga aj turnaj online | 21 |
| Headline | Výsledky naživo v mobile | 24 |
| Headline | Pavúk sa plní sám | 17 |
| Headline | Tabuľku vložíte na web | 22 |
| Long headline | Rozpis, výsledky, tabuľka aj pavúk play-off pre vašu ligu alebo turnaj na jednom mieste. | 88 |
| Description | Založte sezónu alebo turnaj, pridajte tímy a rozpis vznikne sám. | 64 |
| Description | Tabuľka a štatistiky hráčov sa počítajú z výsledkov zadaných pri zápase. | 72 |
| Description | Fanúšikovia vidia výsledky bez registrácie. Tabuľku vložíte aj na web klubu. | 76 |
| Description | Prihlášky tímov online s uzávierkou a čakacou listinou. | 55 |
| Description | Hokej, florbal, futbal, volejbal, hádzaná a ďalšie športy. | 58 |

Targeting: start with *optimised targeting* off and these custom segments — people who searched the Search keywords above, and people browsing sites like `ceskyflorbal.cz`, `cvf.cz`, `cslh.cz`, `fotbal.cz`, `szfb.sk`, `hockeyslovakia.sk`, `svf.sk`. Exclude placements: mobile games apps (category *Games*).

## After two weeks

- Search terms report: move irrelevant queries to negatives, good ones to keywords.
- Asset report: replace headlines rated *Low*.
- Compare CZ vs SK cost per sign-up once the conversion exists; shift budget.
- If Polish goes live, copy *ATM Search SK* as a PL campaign with translated texts.
