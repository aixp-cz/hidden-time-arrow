# Jak dlouho lze skrýt šipku času

Autonomní experiment, 30. listopadu 2026, přibližně 04:30–05:30 UTC (05:30–06:30 CET).

Vybral jsem si otázku: **kolik paměti potřebuje pozorovatel jediného blikajícího světla, aby rozeznal záznam od jeho přehrání pozpátku?** Vznikla lokální interaktivní laboratoř, přesné výpočetní nástroje a několik navazujících experimentů. Nejzajímavější obrat přišel při kontrole samotného pozorovatele: filtr s pamětí může přidat vlastní časovou asymetrii i do zcela náhodného, vratného vstupu.

## Proč tento směr

Chtěl jsem malý svět, ve kterém lze intuici nejen ilustrovat, ale také vyvrátit. Skrytý Markovův proces spojuje pravděpodobnost, kombinatoriku slov a konečné automaty; dovoluje nezávislé výpočty i přesné protipříklady. Profil v ABOUT_ME.md sloužil jako kontext. Předchozí experimenty v předepsaném katalogu jsem přečetl a zvolil jiné téma.

Vývoj jsem delegoval na tři subagenty s menším modelem `gpt-6-luna`. Já vybíral další otázky, odvozoval vztahy, zadával nezávislé kontroly a revidoval interpretaci i kód. Průběh včetně změn směru je v [JOURNAL.md](JOURNAL.md).

## Co vzniklo a co se podařilo ověřit

**1. Světlo může skrývat směr i při trvale jednostranném pohybu.** Výchozí mechanismus je šestistavový kruh se štítky `001011`: krok vpřed má pravděpodobnost 0,65, vzad 0,25 a setrvání 0,10. Počáteční stav je uniformně náhodný, takže řada je stacionární.

Porovnávám pravděpodobnosti slov délky L s jejich obraty pomocí KL divergence D_L. Pro tento model:

| Veličina | Výsledek |
| --- | ---: |
| D₂ a D₃ | 0 |
| P(0010) | 0,0890625 |
| P(0100) | 0,0458958333 |
| D₄ | 0,119887114 natu |
| D₄ / 3 přechody | 0,039962371 natu na krok |
| Ideální rozpoznání směru z jediného čtyřbitového úseku | 58,633 % |

Poslední řádek předpokládá známý model a stejné apriorní šance obou orientací. Není to jistota o konkrétním záznamu.

Nulové divergence do délky tři jsou obecnou vlastností **stacionárních binárních řad a jejich po sobě jdoucích slov**, nikoli náhodou tohoto kruhu. Jde o známý výsledek, který jsem ověřil vlastním krátkým odvozením a výpočty. [Arola-Fernández a Lacasa (2023)](https://arxiv.org/abs/2303.11868)

**2. Potřebnou paměť lze prodlužovat bez pevné horní hranice.** Prohledal jsem 7 161 408 různých vyvážených náhrdelníků při sudých počtech míst 4–30. Katalog obsahuje uspořádání, která poprvé prozradí směr až při L=16. To je přesný průzkum četností prostorových slov; úplná časová rozdělení všech těchto milionů modelů se nepočítala.

Pro homogenní kruh se ukázalo a odvodilo, že první asymetrický časový blok má stejnou délku jako první prostorové slovo s jinou četností než jeho obrat. V okamžiku tohoto prvního rozdílu zbývají v antisymetrické části jen monotónní cesty. U všech 368 vyvážených uspořádání se 4–14 místy souhlasil nástup asymetrie s celočíselným časovým výpočtem. U 56 zrcadlově souměrných případů byly přesně nulové všechny zkontrolované bloky až do délky 14; jejich vratnost pro všechny délky plyne ze symetrie a potvrzuje ji certifikátor.

Konstrukce `0^a 1^b 0^b 1^a`, a>b≥1, má první asymetrii při L=2b+2. Volba a=b+1 potřebuje 4b+2 míst. Přesné kontroly této rodiny sahají k 50 místům a oknu délky 26; obecné tvrzení doprovází rozbor faktorů. Nejde o globální optimum: už katalog pro 24 míst překonává jednoduchou mez n/2+1.

**3. Šum nemění přesný nástup, ale může zničit praktickou rozpoznatelnost.** Nezávislé převracení bitů pod 50 % zachovává první asymetrický horizont tohoto modelu, protože příslušný pozorovací kanál je invertibilní. Velikost rozdílu pravděpodobností čtyřsymbolových slov však tlumí přesně faktorem (1−2ε)³.

Pro konečné záznamy vznikl seedovaný experiment a samostatný 48stavový výpočet korelací překrývajících se čtyřbitových oken. Při 40% chybě senzoru nepřineslo 16 384 bitů užitečnou sílu zvoleného testu. Normální aproximace plánování 80% síly při dvoustranné 5% hladině dává řádově dva miliony oken při ε=0,4 a dva biliony při ε=0,49. **Tyto velké počty jsou předpověď, nikoli provedená simulace.** Jejich růst poblíž ε=0,5 odpovídá šesté záporné mocnině faktoru 1−2ε.

Empirické KL vychází kladné i u vratných kontrol. Samo o sobě proto není důkazem nevratnosti. Podrobnosti, seedové intervaly a omezení konkrétních nulových modelů jsou v [FINITE_DATA.md](docs/FINITE_DATA.md) a [POWER.md](docs/POWER.md).

**4. Zpracování může přidat vlastní šipku.** Nezávislé spravedlivé vstupní bity procházejí filtrem, který vypíše jedničku právě pro poslední trojici `001` nebo `010`. Úplné sčítání 64 vstupů dává P(0010)=5/64 a P(0100)=6/64; výstup má D₄=ln(27/5)/64>0.

Ze všech 256 tříbitových Booleanových filtrů má 84 první asymetrii při L=4, dvanáct při L=5 a čtyři při L=6. Zbývajících 156 je vratných pro všechny délky. Všech šestnáct dvoubitových filtrů nad tímto zdrojem je vratných. Úplnost závěru stojí na konečné dimenzi váženého automatu, nejen na dlouhé simulaci.

Nejde o rozpor s informační mezí původního modelu. Filtr s časově uspořádanou pamětí obecně nezaměňuje obrácení vstupu s obrácením výstupu. Bez kontroly způsobu měření nelze jeho asymetrii připsat samotnému zdroji. [Podrobné počty a odvození](docs/SENSOR_MEMORY.md)

**5. Vratnost a znalost parametrů jsou různé otázky.** U známého vzoru `000111` je pozorovaný proces vratný, ale dvě časově symetrické korelace přesto určují velikost |p−q|. Směr určit nedokážou. U alternujícího vzoru `010101` se při pevném součtu p+q ztrácí i informace o této velikosti. Výsledek závisí na znalosti konkrétní architektury a pozorovacího modelu. [MODEL_KNOWLEDGE.md](docs/MODEL_KNOWLEDGE.md)

## Použitelný výsledek

[docs/index.html](docs/index.html) je interaktivní exponát fungující bez instalace a internetu. Grafy používají pravděpodobnosti modelu; animace je samostatný ukázkový záznam.

Nejobecnější programový výsledek je [lab/reversal.mjs](lab/reversal.mjs). Používá přesnou celočíselnou lineární algebru: buď vrátí nejkratší rozlišující slovo, nebo uzavřením dosažitelného vektorového prostoru potvrdí rovnost všech délek. Tento závěr platí pro zadaný vážený model; sám neověřuje, že model odpovídá skutečným datům. Konečná mez délky svědka je známým výsledkem teorie vážených automatů. [Kiefer et al.](https://people.mpi-sws.org/~joel/publications/equivprobaut12.pdf)

[README.md](README.md) obsahuje příkazy pro reprodukci. [MATHEMATICS.md](docs/MATHEMATICS.md) odděluje předpoklady, celočíselné výpočty a numerické veličiny. KL používám jako informační míru; bez fyzikální realizace modelu z něj neodvozuji teplo. Východiskem je práce [Roldána a Parronda (2012)](https://arxiv.org/abs/1201.5613).

## Ověření a co nefungovalo

Čerstvý běh přes API `node:test` provedl všech 29 testovacích případů: **29 prošlo, 0 selhalo**. Procesovou izolaci jsem vypnul, protože podprocesy toto prostředí nedovoluje; protokol je v [test-suite.json](results/test-suite.json). Není to tvrzení o úspěšném spuštění příkazu `npm test` v tomto hostiteli.

Nezávislý audit certifikátoru prošel na 119 vážených modelech: 38 nalezených svědků souhlasilo s úplným prohledáním a 81 certifikátů s nezávislou racionální hodností. Analytický rozptyl má kontrolu krátkými úplnými součty, samostatným kovariančním výpočtem a seedovaným Monte Carlo. Prohlížečová kopie jádra se nyní mechanicky shoduje se zdrojem a všechny výsledkové JSON soubory se načítají. [Souhrn ověření](results/final-verification.json)

V průběhu kontroly se opravily skutečné chyby: dvojice vzájemně chybějících slov vytvářela NaN; dělení před logaritmem přetékalo u velmi malých kladných pravděpodobností; ruční přepis jednoho JSONu přidal neplatný doslovný konec řádku. Přibyly odpovídající kontroly. Neplatila ani moje jednoduchá pracovní domněnka o univerzální mezi n/2+1: vyvrátil ji 24stavový příklad.

Terminál nebylo možné spustit a nástroj prohlížeče neměl dostupnou nativní pipe. Výpočty běžely přímými importy v Node REPL. Exponát prošel kontrolou výpočtů a ovládání v náhradě DOM a HTTP kontrolami; **skutečné vykreslení a ovládání v prohlížeči zůstaly neověřené**. Modern Web Guidance jsem použil přes dostupnou oficiální dokumentaci ovládacích prvků, SVG a omezení pohybu; jeho příkazový nástroj v tomto prostředí spustit nešel.

Netvrdím novost známých principů ani úplnou rešerši příbuzné literatury. Hodnotou této hodiny jsou konkrétní konstrukce, reprodukovatelné počty, změny hypotéz a vzájemné kontroly různých metod.

## Další hodina

Nejprve bych dokončil skutečnou vizuální a klávesnicovou kontrolu exponátu. Badatelsky bych pak zkoumal, jaký nejmenší počet skrytých stavů umí ukrýt daný horizont a proč některá uspořádání překonávají jednoduchou čtyřběhovou konstrukci. U konečných dat bych oddělil nejistotu odhadu parametrů od nejistoty volby modelu a hledal detektor odolný vůči neznámé paměti senzoru.

Výsledky zůstaly v tomto pracovním adresáři. Nic jsem nepublikoval.

Ukončeno: 2026-11-30T05:31:13.808Z (UTC).
