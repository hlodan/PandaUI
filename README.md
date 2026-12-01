# PandaUI 2.3.3

Opravené účtování cen: vážení podle gramů, pokrytí známou cenou, označený odhad ze současného ceníku a žádné automatické doplnění průměru malé oceněné části na celou spotřebu. Rozpis druhů obsahuje opravu historické ceny s náhledem dopadu a vrácením poslední opravy. Zpětné úpravy historie umožňují evidovat dva skutečně užité druhy v jednom záznamu. Grafy uvádějí jednotky a období; výhled je označený jako scénář při stejném tempu. Nové soubory accounting.js a accounting.css patří do offline balíčku. 

Barevně rozlišené karty, sjednocené ikony a ovládání, větší množství s jednotkou g a výrazné rychlé volby. Barevné rozlišení widgetů lze přepnout v Nastavení.

Neutrální úvod s přístupem po podržení loga na 3 sekundy a zadání původního PINu. Zámek a automatické zamčení zůstávají; úvodní hra je odstraněná. Záznamy nejsou šifrované.

Zápis dávky je přímo na přehledu (druh, čas, žaludek, −/+ a rychlé volby). Po uložení se množství vyčistí proti nechtěnému dvojímu zápisu. Série v limitu, celkový denní průměr, kalendář, vlastní rozložení widgetů a nákupní statistiky zůstávají. Nákupy jsou oddělené od spotřeby.

U osobního hodnocení tolerance je trend spotřeby a připomenutí k přehodnocení. Z gramů se neodvozuje změřená osobní tolerance a vlastní hodnocení nemění modelový poločas. Váha slouží k popisným přepočtům na kg. Model neurčuje střízlivost ani bezpečný čas další dávky.

Verze je definovaná v version.json. Pro vydání se zvyšuje verze a označení offline souborů a spouští scripts/build-widget-preview.cjs. Publikují se pouze produkční soubory a běhové assets; náhledy, preview-data.js, zálohy a osobní data se nezveřejňují. Původní adresa i úložiště kratom-denik-v1 a bp jsou zachované.
