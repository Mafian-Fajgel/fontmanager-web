# FontManager — webová verzia

Statická webová stránka s katalógom **2 203 fontov** z Fontsource a Fontshare.
Náhľad zobrazuje vzorový text **aj celú abecedu** a hrúbku písma sa dá prepínať
globálne alebo v detaile fontu.

## Spustenie lokálne

Kvôli načítaniu fontov z CDN je najlepšie stránku spustiť cez malý HTTP server:

```powershell
cd "C:\Users\Doma\Documents\fontmanager\0.12"
python -m http.server 8765
```

Potom otvorte <http://localhost:8765>.

`index.html` sa dá otvoriť aj dvojklikom, ale časť prehliadačov pri `file://`
blokuje webfonty. Preto je server bezpečnejšia voľba.

## Štruktúra

```
0.12/
  index.html            stránka
  assets/styles.css     vzhľad (tmavý aj svetlý režim)
  assets/app.js         vyhľadávanie, filtre, náhľady, detail fontu
  data/fonts.js         katalóg (2 203 fontov + CSS pre Fontshare)
  build_data.py         obnoví data/fonts.js z verejných API
  dist/                 čistá verzia pripravená na nasadenie
  FontManager-web.zip   ZIP na nahratie na hosting
```

## Čo stránka vie

- vyhľadávanie podľa názvu, zdroja a kategórie (bez ohľadu na diakritiku),
- filtre: zdroj, kategória, jazyk / písmo, hrúbka, zoradenie,
- vzorový text sa dá zmeniť a všetky karty sa prekreslia,
- náhľad obsahuje vzorový text + abecedu + číslice a symboly,
- detail fontu: väčší náhľad, veľkosť, prepínanie hrúbky, kopírovanie CSS,
- svetlý / tmavý režim (uloží sa do `localStorage`),
- lazy-loading: fonty sa sťahujú až pri zobrazení karty.

## Obnovenie katalógu

```powershell
cd "C:\Users\Doma\Documents\fontmanager\0.12"
python build_data.py
```

Skript stiahne aktuálne zoznamy z `api.fontsource.org` a `api.fontshare.com`
a prepíše `data/fonts.js`. Font Squirrel má momentálne nedostupné verejné API,
preto v katalógu chýba.

## Nasadenie

Obsah priečinka `dist/` je možné nahrať na akýkoľvek statický hosting
(Netlify, GitHub Pages, Cloudflare Pages, Vercel…). Nevyžaduje server ani
databázu — stačí HTML, CSS, JS a JSON/JS s dátami.

### GitHub Pages (zadarmo)

1. Vytvorte si klasický token na
   <https://github.com/settings/tokens/new?scopes=public_repo&description=FontManager%20deploy>
   (expirácia napr. 30 dní, zaškrtnuté `public_repo`).
2. Spustite:

   ```powershell
   cd "C:\Users\Doma\Documents\fontmanager\0.12"
   $env:GITHUB_TOKEN = "ghp_váš_token"
   python deploy_github.py
   ```

3. Skript vytvorí verejný repozitár `fontmanager-web`, nahradí súbory,
   zapne GitHub Pages a vypíše adresu typu
   `https://používateľ.github.io/fontmanager-web/`.

Pri ďalšej úprave stačí zmeniť súbory a znova spustiť `python deploy_github.py`.
Token po nasadení môžete na GitHube zrušiť (Revoke) — stránka zostane funkčná.

Ak chcete iný názov repozitára:

```powershell
$env:GITHUB_REPO = "moj-fontmanager"
```
