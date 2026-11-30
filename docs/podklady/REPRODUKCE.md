# Reprodukce a archiv výpočtů

Tato složka je samostatný snímek podkladů k experimentu. Webová stránka a interaktivní laboratoř jsou dostupné o úroveň výše: [Výklad / Článek](../index.html) · [Laboratoř](../labs.html).

K výpočtům stačí Node.js 22 nebo novější; projekt nemá externí závislosti. Příkazy spouštějte z této složky:

    node scripts/validate.mjs
    node scripts/enumerate.mjs
    node scripts/memory.mjs
    node scripts/geometry-scan.mjs
    node scripts/sensor.mjs
    node scripts/certify.mjs
    node scripts/power.mjs
    node scripts/model-knowledge.mjs
    node scripts/audit-reversal.mjs

Složky lab/, scripts/ a tests/ obsahují kopii zdrojového kódu. Soubory výsledků jsou přiloženy zároveň jako ploché odkazy pro stránku i ve složce results/ pro příkazy, které je načítají.

[Zpráva](REPORT.md) a [deník](JOURNAL.md) popisují, jak výzkum probíhal. [Matematické odvození](MATHEMATICS.md), [senzor s pamětí](SENSOR_MEMORY.md), [přesný certifikátor](REVERSAL.md), [konečná data](FINITE_DATA.md), [variabilita a velikost vzorku](POWER.md) a [znalost modelu](MODEL_KNOWLEDGE.md) vysvětlují metody a meze.

[MANIFEST-snapshot-2026-11-30.json](MANIFEST-snapshot-2026-11-30.json) je historický snímek otisků souborů v původním pracovním adresáři ke konci experimentální hodiny. Cesty a kontrolní součty v něm nepopisují aktuální kopie zveřejněné v této složce.
