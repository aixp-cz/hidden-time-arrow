# Světlo, které prozradí čas

Výpočetní experiment o tom, co lze poznat z jediného binárního senzoru. Skrytý chodec má přednost jednoho směru, pozorovatel však vidí pouze světlo a tmu. Jak dlouhé okno potřebuje, aby se jeho pravděpodobnosti lišily od záznamu přehrávaného pozpátku?

## Navigace

- [Výklad / Článek](docs/index.html)
- [Interaktivní laboratoř](docs/labs.html)

## Otevření exponátu

Otevřete [interaktivní laboratoř](docs/labs.html) přímo v prohlížeči. Používá klasické skripty a nepotřebuje internet, instalaci ani sestavení. Odkazy na odborné zdroje samozřejmě vedou ven.

Volitelný lokální server, spuštěný z kořene tohoto adresáře:

~~~sh
node scripts/serve.mjs 42765
~~~

Poté otevřete http://127.0.0.1:42765. Server obsluhuje jen adresář docs a naslouchá pouze na loopbacku. Port lze změnit prvním argumentem.

Animace je jeden náhodný záznam. Graf, tabulka a ideální úspěšnost rozpoznávání se počítají z pravděpodobností modelu, nikoli z této krátké animace.

## Reprodukce výpočtů

Pro skripty použijte Node.js 22 nebo novější. Projekt nemá externí závislosti; npm install není potřeba. Příkazy spouštějte z kořene projektu.

~~~sh
npm test
npm run validate
npm run enumerate
npm run memory
npm run geometry
node scripts/ui-smoke.mjs
node scripts/sensor.mjs
node scripts/certify.mjs
node scripts/calibrate.mjs
node scripts/power.mjs
node scripts/model-knowledge.mjs
node scripts/audit-reversal.mjs
node scripts/audit-power.mjs
~~~

- validate porovnává numerické jádro s nezávislým sčítáním skrytých cest a kontroluje symetrie, šum a informační meze.
- enumerate vytváří základní profily a malý průzkum náhrdelníků.
- memory porovnává počátek asymetrie s přesnými celočíselnými pravděpodobnostmi a zkoumá nataženou rodinu vzorů.
- geometry prohledává velká uspořádání pomocí přesných četností prostorových slov. Tento výpočet je výrazně levnější než úplné vyčíslení časových bloků; má odlišný rozsah ověření.
- ui-smoke používá malou náhradu DOM. Ověřuje výpočty a reakce ovládacích prvků, ne vykreslení skutečným prohlížečem.

Pro regeneraci prohlížečové kopie jádra po změně lab/core.mjs:

~~~sh
npm run build:browser
~~~

## Co číst

- [REPORT.md](REPORT.md): výsledek autonomní hodiny, zvolené směry a omezení.
- [JOURNAL.md](JOURNAL.md): průběžná rozhodnutí, hypotézy a změny směru.
- [docs/MATHEMATICS.md](docs/MATHEMATICS.md): předpoklady, odvození a přesné významy veličin.
- [docs/SENSOR_MEMORY.md](docs/SENSOR_MEMORY.md): filtr s pamětí nad vratným zdrojem a úplná klasifikace 256 pravidel.
- [docs/REVERSAL.md](docs/REVERSAL.md): přesný certifikátor pomocí vážených automatů.
- [docs/FINITE_DATA.md](docs/FINITE_DATA.md) a [docs/POWER.md](docs/POWER.md): empirické odhady, korelace a přibližné množství potřebných dat.
- [docs/MODEL_KNOWLEDGE.md](docs/MODEL_KNOWLEDGE.md): rozdíl mezi rozpoznáním směru a odhadem parametrů známého modelu.
- [results/](results/): strojově čitelné výsledky provedených experimentů.

Základní model má p=0,65, q=0,25, setrvání 0,10 a uniformní počáteční rozdělení. D_L porovnává pravděpodobnosti slov délky L s jejich obrácením. Používáme přirozené logaritmy, tedy naty. L symbolů obsahuje L−1 přechodů; normalizovanou hodnotu uvádíme jen pro L>1. Nulová pozorovaná asymetrie sama o sobě nedokazuje rovnováhu skrytého mechanismu. Bez určení fyzikální realizace nejde o měření tepla.

Východiska: [Roldán a Parrondo (2012)](https://arxiv.org/abs/1201.5613) a [Arola-Fernández a Lacasa (2023)](https://arxiv.org/abs/2303.11868). Netvrdíme, že samotný princip rozpoznávání nevratnosti z časových řad je nový.

Otisky výsledné podoby zdrojů, dokumentace a dat jsou v [MANIFEST.json](MANIFEST.json). Manifest nezahrnuje soukromé vstupní soubory ani sám sebe.
