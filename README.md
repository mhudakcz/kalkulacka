# Kalkulačka

Osobní kalkulačka pro iPhone a převod CZK, EUR a USD. Kurzy bere z veřejného kurzovního lístku Air Bank, aby částka zhruba seděla s platbou kartou z korunového účtu. Není to aplikace banky.

Kalkulačka funguje offline. Převodník si pamatuje poslední úspěšně načtený lístek. Když nic uloženého není, ukáže záložní kurz z 26. 11. 2026 a napíše, že není aktuální.

## Spuštění

```bash
npm install
npm test
npm run build
npm start
```

Aplikace poslouchá na [http://127.0.0.1:47231](http://127.0.0.1:47231). Port změníš proměnnou `PORT`.

Vývoj s obnovováním stránky: `npm run dev` (stejný port, bez service workeru).

## iPhone

Safari umí aplikaci přidat na plochu jen z HTTPS.

1. Otevři adresu v Safari (ne v Chrome).
2. Sdílet → Přidat na plochu.
3. Otevři ikonu Kalkulačka. Lišta Safari zmizí.

Po prvním online otevření kalkulačka zůstane i bez sítě. Kurzy se obnoví, až bude telefon znovu online.

## Kurzy

Prohlížeč na `https://www.airbank.cz/graphql` nesáhne, protože CORS povoluje jen origin banky. Server aplikace ten požadavek udělá sám a vystaví ho na `/api/rates`.

- Běžná karta: pole `sell` (deviza prodej, na webu „Prodáváme“). `Kč = částka × sell / množství`.
- Zahraniční karta: pole `discountedBuy`. To je částka po měsíčním vrácení rozdílu, ne blokace při platbě.
- EUR a USD mají `quantity` 1 a `isCreditCard` true.
- Převod EUR ↔ USD jde přes korunu stejným kurzem a je jen orientační.
- Datum `lastRevisionDate` je už v čase Evropy/Prahy. Lístek vychází v 10:00 a 15:00. O víkendu a ve svátek zůstává poslední.
- Úspěšný lístek se ukládá do `data/rates-cache.json` a v telefonu do localStorage. Další požadavek do 15 minut znovu nevolá banku. Tlačítko Obnovit cache obejde.

## GitHub Pages

Cílová adresa je https://mhudakcz.github.io/kalkulacka/ . Vite má `base: '/kalkulacka/'`, stejně tak `start_url`, `scope` a ikony v manifestu. Service worker se registruje na `/kalkulacka/sw.js`.

Po nahrání tohoto zdroje na větev `main` v https://github.com/mhudakcz/kalkulacka :

1. V repozitáři otevři Settings → Pages.
2. Build and deployment → Source nastav na **GitHub Actions** (ne Deploy from a branch).
3. Workflow `.github/workflows/rates.yml` se spustí při pushi na `main`. Stejný workflow jde spustit ručně (Actions → Kurzy a Pages → Run workflow).
4. Až běh skončí zeleně, stránka je na https://mhudakcz.github.io/kalkulacka/ .

Workflow zavolá veřejné Air Bank GraphQL bez API klíče a bez `datetime` (aktuální lístek) a uloží ho jako `/kalkulacka/api/rates.json` a `/kalkulacka/api/rates`. Plán je 10:10 a 15:10 pražského času v zimním i letním čase, plus každý push. Když stažení selže, workflow nesahá na starý soubor a aplikace nechá poslední uložený lístek s datem revize a časem stažení. Záložní kurz je označený jako neaktuální. Service worker soubor s kurzy neukládá do cache.

## Hosting

Stačí Node.js 22 a HTTPS.

```bash
npm ci
npm run build
npm start
```

Příklad s Caddy:

```
kalkulacka.example.com {
  reverse_proxy 127.0.0.1:47231
}
```

Service worker, manifest a ikony jsou součástí `dist/` po `npm run build`.
