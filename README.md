# PandaUI 2.3.7

Cena ve výhledu má samostatnou volbu období: výchozí je celá historie, volitelně pouze vybrané období statistik. Průměr gramů za den nadále odpovídá období statistik. Rozpis uvádí počet záznamů, gramy, cenu a mezisoučet pro každý druh i celkový podíl. Pokud starý záznam odkazuje na neplatné ID, lze druh dohledat podle jednoznačného normalizovaného názvu; nejednoznačné názvy se automaticky nepřiřazují. Použití uložené historické ceny je výrazně označené. Příklad 50 × 6 g po 3 Kč/g a 5 × 6 g po 8 Kč/g dává 1 140 Kč / 330 g = 3,45 Kč/g. Skutečná příčina odlišného výsledku na uživatelově zařízení zatím nebyla potvrzena jeho daty.

Náklady ve widgetech vycházejí ze zapsaných dávek a ceny za gram u jejich konkrétních druhů. Vážený průměr je součet (gramy × cena druhu) dělený součtem gramů; nezapsané druhy se nezapočítávají. Stejná logika platí pro výhled, denní souhrn, celou historii, týdenní porovnání a nákladový graf. Dva druhy v jednom záznamu se ocení samostatně. Změna ceny druhu přepočítá widgety bez přepisování uložených historických cen. Pro nedostupný druh se použije uložená cena, při chybějící ceně se zobrazí neúplnost a výhled se nevymýšlí. V Nastavení lze přepnout na ceny uložené při zápisu. Pevná cena z předchozího místního návrhu je odstraněna.

Dva druhy lze zaznamenat také při vytváření nového záznamu již užité dávky. Tlačítko na přehledu otevře příslušná pole; skutečná množství se ukládají společně jako jeden záznam.

Barevně rozlišené karty, sjednocené ikony a ovládání, větší množství s jednotkou g a výrazné rychlé volby. Barevné rozlišení widgetů lze přepnout v Nastavení.

Po otevření se okamžitě zobrazí zadání původního PINu. Úvodní logo a gesto podržení jsou odstraněné. Zámek a automatické zamčení zůstávají; úvodní hra je odstraněná. Záznamy nejsou šifrované.

Zápis dávky je přímo na přehledu (druh, čas, žaludek, −/+ a rychlé volby). Po uložení se množství vyčistí proti nechtěnému dvojímu zápisu. Série v limitu, celkový denní průměr, kalendář, vlastní rozložení widgetů a nákupní statistiky zůstávají. Nákupy jsou oddělené od spotřeby.

U osobního hodnocení tolerance je trend spotřeby a připomenutí k přehodnocení. Z gramů se neodvozuje změřená osobní tolerance a vlastní hodnocení nemění modelový poločas. Váha slouží k popisným přepočtům na kg. Model neurčuje střízlivost ani bezpečný čas další dávky.

Verze je definovaná v version.json. Pro vydání se zvyšuje verze a označení offline souborů a spouští scripts/build-widget-preview.cjs. Publikují se pouze produkční soubory a běhové assets; náhledy, preview-data.js, zálohy a osobní data se nezveřejňují. Původní adresa i úložiště kratom-denik-v1 a bp jsou zachované.
