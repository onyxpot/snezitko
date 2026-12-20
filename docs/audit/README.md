# Sněžítko · technické audity

Nezávislé připomínky k [původnímu mainu](https://github.com/karelsvoboda91/snezitko/tree/main). Doporučení v těchto zprávách vyjadřují stanovisko zpracovatele auditu. Případná vyjádření autora mají vlastní oddíl s odkazem na původní zdroj.

| Datum | Kontrolovaná verze | Zpráva |
| --- | --- | --- |
| 20. 12. 2026 | [`2d11a05`](https://github.com/karelsvoboda91/snezitko/commit/2d11a058e148731b0b6782f45767be277f9fe2ef) | [První audit ovládání, dostupnosti dat a odolnosti při výpadku](2026-12-20-2d11a05.md) |

## Jak číst priority a důkazy

- **P1** znamená ztrátu hlavní funkce bez snadné obnovy. **P2** označuje omezení konkrétního scénáře, výraznou režii nebo problém s přístupností. **P3** označuje menší dopad nebo usnadnění údržby.
- U ověřeného chování rozlišujeme kontrolu zdrojů, dat, automatizovaný test v prohlížeči a ruční zkoušku. U simulované chyby platí výsledek pro popsané podmínky. Četnost výskytu v provozu z něj nevyplývá.
- Hypotézy čekají na měření. Návrhy vylepšení popisují možný přínos. Priorita u obou skupin udává pořadí ověření.

## Jak přidat další revizi

1. Ověřit adresy forku a původního projektu a zjistit SHA obou větví `main`. Pro kontrolu zdrojů použít přesný commit původního projektu. Před testem nasazené stránky ověřit, že odpovídá téže verzi.
2. Na větvi `codex/audit-autora` přidat do `docs/audit/` zprávu `RRRR-MM-DD-krátkéSHA.md` a odkaz do tabulky. Při dalším kole téhož dne na stejné verzi připojit pořadové číslo. Starší zprávy zachovat.
3. Převzít stabilní identifikátory nálezů a uvést, co přetrvává, co se změnilo a co se znovu netestovalo. Opravu označit za ověřenou až po zopakování původního scénáře. U nových nálezů přidat prioritu, dopad, odkaz na řádky konkrétní verze, podmínky, postup reprodukce, výsledek, návrh a kritérium úspěchu.
4. Výsledky oddělit od hypotéz, návrhů a převzatých auditů. U převzatých tvrzení uvést autora, datum, zdroj a stav nezávislého ověření.
5. Zkontrolovat změny vůči předchozí revizi. Commitovat jen dokumentaci v `docs/audit/` a odesílat ji výhradně do `onyxpot/snezitko` na `codex/audit-autora`. Ověřit shodu lokálního a vzdáleného SHA. Publikovaná aplikace má samostatný zdroj `main /`.
