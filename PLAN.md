# Světlo, které prozradí čas — plán a kritéria

Vlastní zadání v rámci autonomní hodiny: zkonstruovat minimální demonstraci skryté časové nevratnosti a podrobit ji nezávislé kontrole. Používám zásady skillů brainstorming, writing-plans, hard-task-metacognition a verification-before-completion; uživatel výslovně svěřil volbu směru agentovi a zakázal upřesňovací otázky.

- [x] Jádro: přesné vyčíslení konečných bloků dopředným algoritmem v plovoucí čárce, deterministický vzorkovač. Výstup výsledků JSON.
- [x] Kontrola: nezávislá enumerace skrytých cest, analytické krátké bloky, symetrie, meze KL divergence a normalizace.
- [x] Průzkum: binární náhrdelníky; nejmenší délka neslučitelná se zrcadlením až na rotaci; vztah geometrické chirality a pozorovatelné šipky času.
- [x] Exponát: lokální webová laboratoř bez závislostí, přístupná klávesnicí, přesné oddělení parametrů modelu a dat ze simulace. Spustitelná bez instalace.
- [x] Adversariální kontrola: co se pokazí při konečném vzorku a co znamená nulový výsledek.
- [x] Dokumentace: matematické předpoklady, reprodukce, deník a závěrečný REPORT.md v češtině. Ověřit soubory i prohlížeč, nic nepublikovat.

Model: šestičlenný kruh, uniformní stacionární rozdělení, přechody p=0.65 vpřed, q=0.25 vzad, s=0.10 setrvání. Výchozí štítky 001011. Nezávislé převrácení pozorovaného bitu s pravděpodobností epsilon. D_L = součet P(w) ln[P(w)/P(reverse(w))], přirozené logaritmy. L symbolů odpovídá L-1 přechodům; normalizovanou hodnotu uvádět jen pro L>1. Úplně pozorovaný proces má KL na krok (p-q)ln(p/q). Bez další fyzikální specifikace nejde o měření tepla.

Soubory: lab/core.mjs; scripts/enumerate.mjs; tests/core.test.mjs; scripts/validate.mjs; results/*.json; docs/index.html; docs/app.js; docs/style.css; docs/MATHEMATICS.md; JOURNAL.md; REPORT.md. Nevytvářet commit, nevstupovat do jiných projektů.

Rozšíření podle výsledků: přesná klasifikace paměťových filtrů; obecný certifikátor všech délek; analytický rozptyl a odhad velikosti vzorku; modelově podmíněná identifikace biasu. Samostatné audity certifikátoru a rozptylu dokončeny. Skutečný browser nebyl dostupný; provedena pouze náhrada DOM a HTTP kontroly.

Závěrečný běh: 29/29 případů prošlo přes Node test API v čerstvém kernelu; podrobnosti a rozdíl oproti nedostupnému CLI jsou v REPORT.md a results/test-suite.json.
