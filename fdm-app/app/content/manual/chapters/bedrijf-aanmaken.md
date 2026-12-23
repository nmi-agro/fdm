---
title: Een bedrijf aanmaken
description: Zet stap voor stap een bedrijf op, haal je percelen op via RVO en eHerkenning, een shapefile of de kaart, en upload je bodemanalyses.
section: Aan de slag
order: 3
updated: 2026-12-18
inApp:
  - Mijn bedrijven
  - Nieuw bedrijf
routes:
  - farm.create.*
  - farm.$b_id_farm.$calendar.rvo.tsx
  - farm.$b_id_farm.$calendar.upload.tsx
  - farm.$b_id_farm.$calendar.field.new.*
  - farm.$b_id_farm.settings*
watch:
  - fdm-app/app/components/blocks/header/create-farm.tsx
  - fdm-app/app/components/blocks/rvo/**
  - fdm-app/app/components/blocks/fields-new/**
  - fdm-app/app/components/blocks/mijnpercelen/**
  - fdm-app/app/components/blocks/portal-import/**
  - fdm-app/app/components/blocks/farm-settings/**
  - fdm-app/app/components/blocks/farm-dashboard/add-fields-menu.tsx
  - fdm-core/src/field.ts
keywords:
  - bedrijf aanmaken
  - percelen importeren
  - RVO eHerkenning
  - shapefile Mijn Percelen
  - BRP percelen kaart
  - bodemanalyses PDF
related:
  - aan-de-slag
  - bodem
  - bouwplan
  - samenwerken
---

Een bedrijf zet je op met een wizard van vijf stappen: bedrijfsgegevens, percelen, perceelseigenschappen en bodem, bouwplan en toegang. Je hoeft niet alles in één keer af te maken. Alles wat je in de wizard invult, kun je later aanvullen of aanpassen.

## Wat heb je nodig? {#voorbereiding}

Om te beginnen heb je alleen de naam van je bedrijf nodig en het jaar waarmee je wilt starten. Heb je je KvK-nummer bij de hand, dan vult {{appName}} je bedrijfsgegevens voor je in.

Voor je percelen kies je in stap 2 een van deze drie manieren:

- [Ophalen bij RVO](#rvo): je hebt je KvK-nummer en eHerkenning nodig, van het bedrijf zelf of van je eigen organisatie met een machtiging bij RVO. Zo neem je je registratie bij RVO in één keer compleet over.
- [Een shapefile uploaden](#shapefile): je hebt een shapefile van je percelen uit mijn.rvo.nl nodig. Handig als je geen eHerkenning bij de hand hebt.
- [Aanklikken op de kaart](#kaart): je hoeft alleen te weten waar je percelen liggen. Handig om snel te beginnen of als je maar een paar percelen hebt.

Heb je labrapporten van je bodemanalyses als PDF? Houd die ook bij de hand: in stap 3 upload je ze in één keer voor al je percelen.

## Je bedrijf importeren uit NMI Portal {#nmi-portal}

Werkte je al met NMI Portal? Dan hoef je je bedrijf niet opnieuw in te voeren. {{appName}} zoekt na het inloggen of er in NMI Portal een bedrijf bij je e-mailadres hoort. Is dat zo, dan zie je de naam van dat bedrijf met de knop **Importeer uit NMI Portal**: als hoofdkeuze op **Mijn bedrijven** als je nog geen bedrijven hebt, als melding boven je bedrijven als je er al wel hebt, en boven het formulier na **Nieuw bedrijf**. De melding op **Mijn bedrijven** kun je sluiten; boven het formulier blijft de knop staan tot je het bedrijf hebt geïmporteerd.

Zie je de knop niet, dan vond {{appName}} geen bedrijf bij je e-mailadres, heb je het al geïmporteerd, of is importeren uit NMI Portal hier niet beschikbaar. Gebruikte je in NMI Portal een ander e-mailadres? Neem dan contact op met de helpdesk via **Ondersteuning**.

1. Na een klik op **Importeer uit NMI Portal** zie je het bedrijf nog eens voordat je begint: de naam van het bedrijf, de jaren en hoeveel percelen, bemestingen en maatregelen het heeft. NMI Portal bewaart een perceel per jaar apart. Bij het importeren worden die jaren samengevoegd tot één perceel, dus je nieuwe bedrijf kan minder percelen hebben.
2. Klik op **Bedrijf importeren**. Je controleert eerst de gegevens van je bedrijf. De naam komt uit NMI Portal en kun je aanpassen. Vul je KvK-nummer in en klik op **Ophalen uit KvK** om het adres uit het Handelsregister over te nemen, of vul het adres en de postcode zelf in. Het adres en het KvK-nummer uit NMI Portal worden niet overgenomen.
3. Klik op **Verder**. {{appName}} vergelijkt je percelen met de BRP. Heb je in NMI Portal op een perceel gemaaid of beweid terwijl er dat jaar volgens de BRP geen grasland stond, dan vraagt {{appName}} per perceel en jaar of het grasland was. Kies **Grasland** om grasland als gewas van dat jaar te gebruiken, met het maaien en beweiden erbij. Kies **Geen grasland** om het gewas uit de BRP te houden; het maaien en beweiden worden dan niet overgenomen. Met **Alles grasland** of **Alles geen grasland** beantwoord je alles in één keer. Staan er in NMI Portal beweidingen zonder aantal dieren, dan vraagt {{appName}} één keer met hoeveel dieren je ongeveer hebt beweid. Vul bij **Aantal dieren** een schatting in; die geldt voor al die beweidingen. Laat je het veld leeg, dan worden ze niet overgenomen. Klik daarna op **Importeren starten**. Is er niets te vragen, dan begint het importeren meteen. Was de BRP even niet bereikbaar, klik dan eerst op **Opnieuw ophalen**: anders krijgen die percelen geen gewas.
4. {{appName}} maakt een nieuw bedrijf aan en neemt je percelen, oogsten, bemestingen, maatregelen, beweidingen en bodemanalyses over. De gewassen komen niet uit NMI Portal maar uit de BRP: elk perceel krijgt per jaar het gewas dat er volgens de BRP op stond, tot en met het jaar waarin je werkt. Een gewas dat meerdere jaren blijft staan, zoals grasland, wordt één teelt die doorloopt, en een wintergewas wordt in het najaar ervoor gezaaid. Een oogst, maaisnede of beweiding die niet bij het gewas uit de BRP past, wordt niet overgenomen. Staat er bij een beweiding geen diersoort, dan gaat {{appName}} uit van melkkoeien. Een maatregel die niet meer beschikbaar is, wordt wel overgenomen, maar telt niet mee in de scores van de jaren waarin die niet beschikbaar is. Van maatregelen die op een perceel niet samengaan, wordt alleen die met het meeste effect overgenomen. Bestaat een perceel uit meerdere losse delen, dan wordt alleen het grootste deel overgenomen. Bodemwaarden die je in NMI Portal zelf hebt ingevuld, komen als bodemanalyse bij het perceel, met 31 januari van dat jaar als datum en "Ander laboratorium" als bron; de overige waarden worden geschat. Metingen van het N-residu komen als bodemanalyse met de minerale stikstof bij het perceel, op de datum van bemonstering. Bij een groot bedrijf duurt dat enkele minuten; houd de pagina open tot het klaar is. Ga je toch weg, dan gaat het importeren door en vind je het bedrijf daarna bij **Mijn bedrijven**, maar zie je het overzicht van wat is overgenomen en de adviseurs uit NMI Portal niet meer. Lukt het importeren niet, klik dan op **Opnieuw proberen**: je gegevens staan dan nog ingevuld.
5. Je komt bij het overzicht van je nieuwe bedrijf. Bovenaan zie je wat er is overgenomen en wat niet. Het overzicht opent op het eerste jaar met percelen zonder hoofdteelt; kies een ander jaar om de percelen van dat jaar te zien, met hun gewassen, bemestingen en het aantal maatregelen. Achter elk jaar zie je hoeveel percelen nog geen hoofdteelt hebben, of een vinkje als ze allemaal een hoofdteelt hebben. Percelen zonder hoofdteelt staan bovenaan. Kon {{appName}} geen gewas in de BRP vinden, bijvoorbeeld omdat er voor dat jaar nog geen BRP is, klik dan op **Hoofdteelt toevoegen** en kies het gewas. De gebruikelijke zaai- en einddatum van dat gewas worden ingevuld; pas ze aan als ze niet kloppen, en klik op **Voeg toe**. Je blijft daarbij in het overzicht. Klik op **Volgende**.
6. Nodig de adviseurs uit die in NMI Portal aan je bedrijf gekoppeld waren. Ze staan al aangevinkt, met de rol die ze in NMI Portal hadden; wie daar eigenaar was, krijgt standaard de rol adviseur. Onder de rol staat wat die adviseur met je bedrijf mag; je kunt de rol per adviseur aanpassen. Wie nog geen account heeft, krijgt een e-mail om er een aan te maken. Doe je nu of deed je eerder mee aan het project BodemUp, vink dan ook de optie aan om BodemUp toegang te geven, zoals deelnemers doen. BodemUp krijgt de rol die het project daarvoor heeft gekozen; bij de optie staat welke dat is. Is die rol gewijzigd terwijl je de pagina open had, dan wordt BodemUp niet uitgenodigd en zie je dat. Klik op **Uitnodigen en voltooien**, of op **Overslaan** als je niemand wilt uitnodigen. Je komt dan bij je nieuwe bedrijf. Lukt een uitnodiging niet, dan staat je bedrijf toch klaar en zie je per adviseur wat er misging: uitgenodigd maar zonder e-mail, of niet uitgenodigd, met de reden. Kun je het meteen nog eens proberen, bijvoorbeeld omdat de e-mail niet verstuurd kon worden, dan nodig je die adviseurs met één knop opnieuw uit, met de rol die je koos. Na het maximum aantal uitnodigingen per uur probeer je het een uur later opnieuw. De adviseurs uit NMI Portal zie je alleen direct na het importeren, in hetzelfde browsertabblad; ben je die stap kwijt, nodig ze dan uit via [Toegang](/manual/samenwerken#toegang).

Gegevens die {{appName}} niet kan overnemen, worden overgeslagen, bijvoorbeeld een bemesting met een meststof die {{appName}} niet kent. In het overzicht zie je per soort hoeveel er is overgeslagen; vul aan wat ontbreekt. Later meer mensen uitnodigen kan bij [Toegang](/manual/samenwerken#toegang).

Een bedrijf kun je één keer importeren. Heb je het al geïmporteerd, dan brengt {{appName}} je naar dat bedrijf. Vindt {{appName}} geen bedrijf bij je e-mailadres? Log dan in met het e-mailadres dat je in NMI Portal gebruikte, maak je bedrijf zelf aan met **Bedrijf aanmaken**, of klik op **Naar ondersteuning**: het bericht aan de helpdesk staat dan al klaar.

### Als adviseur je telers uitnodigen {#nmi-portal-adviseurs}

Was je in NMI Portal adviseur van telers? Hun bedrijven kun je niet zelf importeren: dat doet de teler. Je kunt ze wel uitnodigen om over te stappen. Dat doe je op **Mijn bedrijven**, bij **Telers uit NMI Portal**. Heb je al bedrijven, dan staat dit blok onder je bedrijven, boven de Atlas, en wijst een melding bovenaan je erop zolang er telers zijn die je nog kunt uitnodigen. Heb je nog geen bedrijven, dan staat het direct onder het welkom. Ook bij **Nieuw bedrijf** zie je een melding die ernaar verwijst. Zie je het blok niet, dan vond {{appName}} geen telers bij je e-mailadres, is NMI Portal tijdelijk niet bereikbaar, of is importeren uit NMI Portal hier niet beschikbaar. Weet je zeker dat je adviseur was, laad de pagina dan later opnieuw.

De telers staan in drie tabbladen: **Nog niet uitgenodigd**, **Uitgenodigd** en **Overgestapt**. Achter elk tabblad staat het aantal, zodat je ziet hoeveel telers al zijn overgestapt. Bij een overgestapte teler staat de naam van het nieuwe bedrijf; klik erop om het bedrijf te openen. Staat er **Nog geen toegang**, vraag de teler dan om je toegang te geven. Heb je meer dan 10 telers, dan kun je zoeken op de naam van de teler of het bedrijf.

- Met de knop rechtsboven nodig je in één keer alle telers uit die je nog niet hebt uitgenodigd, hooguit 100 per keer. Je bevestigt dat eerst.
- Vink telers aan om alleen die telers uit te nodigen.
- Klik op **Uitnodigen** bij een teler om alleen die teler uit te nodigen.

De teler krijgt een e-mail met jouw naam en een knop om het bedrijf te importeren. De e-mail gaat naar het adres dat de teler in NMI Portal gebruikte; dat adres zie je niet en kun je niet aanpassen. Na het importeren kan de teler je toegang geven tot het bedrijf.

Een teler kan één keer per 7 dagen en in totaal 3 keer worden uitgenodigd; daarbij tellen ook de uitnodigingen van andere adviseurs van die teler mee. Bij de teler staat vanaf wanneer je opnieuw kunt uitnodigen met **Opnieuw uitnodigen**. Je kunt hooguit 100 uitnodigingen per 24 uur versturen. Een uitnodiging die niet kon worden verstuurd, telt niet mee.

Lukt het uitnodigen niet, dan helpt de helpdesk. Met deze knoppen staat er een bericht voor je klaar:

- **Adres doorgeven**: er is voor de teler geen e-mailadres bekend. Vul het juiste adres in.
- **Adres klopt niet?**: het adres kan geen e-mail ontvangen, of je uitnodiging kwam niet aan en je kunt de teler nog niet opnieuw uitnodigen. Vul het juiste adres in; de helpdesk controleert het bij de teler en past het aan.
- **Extra uitnodiging vragen**: de teler is al 3 keer uitgenodigd. Alleen de helpdesk kan dan nog een uitnodiging toestaan.

## Stap 1: Bedrijfsgegevens {#stappen}

Klik op **Mijn bedrijven** op **Nieuw bedrijf** (of **Bedrijf aanmaken** als je nog geen bedrijven hebt).

![De eerste stap van een nieuw bedrijf: het KvK-nummer invullen](screenshot:bedrijf-aanmaken-gegevens)

1. Vul het **KvK-nummer** in: 8 cijfers. Zie je de knop **Ophalen uit KvK**, klik er dan op: {{appName}} vult de naam en het adres in uit het Handelsregister. Controleer ze en pas ze zo nodig aan. Liever zelf invullen? Kies "Sla deze stap over en vul de gegevens zelf in".
2. Controleer de **Bedrijfsnaam** en vul eventueel **Adres** en **Postcode** in.
3. Kies het **Kalenderjaar**: het jaar waarmee je begint met invoeren.
4. Geef onder Instellingen aan wat voor je bedrijf geldt: derogatie (alleen voor jaren vóór 2026), een voornemen tot weiden en of het bedrijf biologisch gecertificeerd is. Bij biologisch vul je eventueel het **SKAL-nummer** en **TRACES-nummer** in.
5. Klik op **Volgende**.

![De bedrijfsgegevens, opgehaald uit het KvK Handelsregister (een testbedrijf)](screenshot:bedrijf-aanmaken-kvk-opgehaald)

## Stap 2: Percelen toevoegen {#percelen-importeren}

Je kiest hoe je de percelen van je bedrijf binnenhaalt. Bij alle drie de manieren krijgen je percelen een hoofdgewas, en vult {{appName}} de bodemgegevens alvast in met een schatting, zodat je direct verder kunt.

### Importeren vanuit RVO met eHerkenning {#rvo}

Met deze manier haal je je percelen op zoals ze bij RVO geregistreerd staan, met gewas, ingangsdatum en bufferstroken. De functie is nog in ontwikkeling.

1. Klik op **Importeren vanuit RVO**.
2. Kies met welke eHerkenning je inlogt: die van het bedrijf zelf, of die van je eigen organisatie als je een machtiging hebt.
3. Klik op **Verbinden met RVO** en log in met eHerkenning.
4. Je komt terug in {{appName}} met een overzicht van je percelen. Controleer het (zie [de vergelijking controleren](#vergelijking)) en klik op **Opslaan en verder**.

Heeft het bedrijf nog geen KvK-nummer, dan zie je eerst **KvK-nummer toevoegen**. Ververs de pagina niet tijdens de import: dan wordt de verbinding verbroken en moet je opnieuw inloggen. Zie je deze manier niet, dan is de koppeling met RVO in deze omgeving niet beschikbaar; gebruik dan de shapefile.

Voert RVO onderhoud uit, dan zie je dat bovenaan de kaart, met de tijden van het onderhoud. Tijdens het onderhoud kun je niet verbinden met RVO; probeer het daarna opnieuw. Gepland onderhoud zie je daar al van tevoren.

### RVO-shapefile uploaden {#shapefile}

Heb je geen eHerkenning bij de hand, download dan een shapefile uit mijn.rvo.nl:

1. Log in op mijn.rvo.nl.
2. Ga via "Registratie en meldingen doorgeven" naar "Percelen registreren".
3. Klik onder "Mijn percelen" op "Registreren en wijzigen" en ga naar "Wijzigen".
4. Klik op de datum en kies het jaar en de peildatum.
5. Klik op het pijltje naar beneden en kies "Shape". De download start.

Upload de shapefile daarna in {{appName}}:

1. Klik op **Bestand uploaden**.
2. Controleer het kalenderjaar bovenaan. Klopt het niet, kies dan een ander jaar.
3. Sleep de vier bestanden in het vak: .shp, .shx, .dbf en .prj. Ze zijn alle vier nodig, en elk bestand mag maximaal 5 MB zijn.
4. Klik op **Uploaden**, controleer de percelen en klik op **Opslaan en verder**.

![Het uploaden van een RVO-shapefile bij een nieuw bedrijf](screenshot:bedrijf-aanmaken-shapefile)

Een shapefile zegt niet welke percelen bufferstroken zijn. {{appName}} schat dat aan de hand van de vorm en de naam van het perceel. Controleer de kolom **Bufferstrook** dus even voordat je opslaat.

### Selecteren op de kaart {#kaart}

Op de kaart klik je je percelen aan uit de Basisregistratie Gewaspercelen (BRP). Je hebt niets nodig.

1. Klik op **Naar de kaart**.
2. Zoek je bedrijf op met **Zoek naar een locatie...** en zoom in. Pas als je ver genoeg bent ingezoomd, kun je percelen selecteren.
3. Klik de percelen aan die bij je bedrijf horen. Nog een keer klikken haalt een perceel weer weg.
4. Klik op **Sla geselecteerde percelen op**.

![Percelen selecteren op de kaart bij een nieuw bedrijf](screenshot:bedrijf-aanmaken-kaart)

De percelen krijgen de namen "Perceel 1", "Perceel 2" enzovoort; die pas je in de volgende stap aan. Het hoofdgewas komt uit de BRP van het gekozen jaar.

### De vergelijking met RVO controleren {#vergelijking}

Na een import via RVO of een shapefile zie je per perceel een status. Elke regel volgt standaard RVO; per regel kies je zo nodig iets anders:

| Status                | Wat betekent het?                             | Je kunt kiezen uit                                   |
| --------------------- | --------------------------------------------- | ---------------------------------------------------- |
| **Alleen bij RVO**    | Het perceel staat nog niet in {{appName}}     | **Toevoegen** of **Negeren**                         |
| **Verschil**          | De gegevens bij RVO wijken af                 | **Gebruik RVO** of de gegevens in {{appName}} houden |
| **Niet meer bij RVO** | Het perceel staat niet meer in je registratie | **Afsluiten** of **Behouden**                        |
| Alleen in {{appName}} | Het perceel staat niet bij RVO                | **Verwijderen** of **Behouden**                      |
| **Gelijk**            | Niets te doen                                 |                                                      |

Wil je een naam, gewas of bufferstrook zelf aanpassen, zet dan **Waarden zelf aanpassen** aan.

## Stap 3: Percelen en bodem controleren {#percelen-controleren}

Je ziet links al je percelen en bovenaan hoeveel er al een bodemanalyse hebben, bijvoorbeeld "8 van 12 met bodemanalyse". Een groen vinkje betekent dat er een gemeten analyse is; een oranje icoon dat de bodemgegevens geschat zijn of ontbreken.

1. Klik een perceel aan. Pas waar nodig de **Naam** aan, controleer het **Hoofdgewas** en vink **Bufferstrook** aan als het een bufferstrook is. Klik op **Bijwerken**.
2. Kijk naar de kaart **Bodem**. Staat er **Schatting**, dan rekent {{appName}} nog met geschatte waarden.
3. Heb je labrapporten? Klik dan op **Bodemanalyses uploaden (pdf)** en upload ze voor alle percelen tegelijk. {{appName}} leest ze uit en koppelt ze zelf aan de juiste percelen; zie [Bodemanalyses in één keer uploaden](/manual/bodem#bodemanalyses-uploaden). Een enkele analyse typ je over met **Handmatig invullen**.
4. Klik op **Doorgaan**.

![Stap 3: de percelen en hun bodemgegevens controleren](screenshot:bedrijf-aanmaken-percelen)

Eigen bodemanalyses maken de berekeningen een stuk nauwkeuriger. Je kunt ze ook later nog toevoegen.

## Stap 4: Bouwplan {#bouwplan}

Je ziet je gewassen op een rij. Vul zaaidata, oogsten en bemestingen in voor alle percelen met hetzelfde gewas tegelijk (zie [Bouwplan](/manual/bouwplan)). Klik op **Doorgaan**.

![Stap 4: het bouwplan van het nieuwe bedrijf](screenshot:bedrijf-aanmaken-bouwplan)

## Stap 5: Toegang instellen {#toegang}

Wil je een adviseur of collega laten meekijken? Nodig ze hier alvast uit (zie [Samenwerken](/manual/samenwerken)). Dit is optioneel. Klik op **Voltooien** en je bedrijf staat klaar.

![Stap 5: anderen toegang geven tot het nieuwe bedrijf](screenshot:bedrijf-aanmaken-toegang)

## Later percelen toevoegen {#percelen-toevoegen}

Komt er een perceel bij, of heb je je registratie bij RVO aangepast? Klik boven de lijst met percelen op **Percelen toevoegen** en kies:

- **Kiezen op de kaart**: percelen aanklikken op de kaart.
- **Ophalen bij RVO**: percelen opnieuw ophalen met eHerkenning.
- **RVO Shapefile uploaden**: een nieuwe shapefile uploaden.

Op het bedrijfsdashboard staan dezelfde keuzes als knoppen onder **Gegevens**: **Percelen kiezen op de kaart**, **Percelen ophalen bij RVO** en **Shapefile uploaden**.

Labrapporten voor meerdere percelen tegelijk upload je op het dashboard met de knop **Bodemanalyses uploaden** onder **Gegevens** (zie [Bodem](/manual/bodem)).

Bij RVO en de shapefile vergelijkt {{appName}} wat er al in de app staat met wat RVO heeft, met dezelfde [statussen](#vergelijking). Klik daarna op **Wijzigingen toepassen** en bevestig met **Bevestigen**. Verwijder je percelen, dan heet die knop **Bevestigen en verwijderen**.

> Let op: een perceel dat alleen in {{appName}} staat, staat standaard op **Verwijderen**. Kijk de lijst dus goed na voordat je bevestigt.

## Bedrijfsinstellingen {#bedrijfsinstellingen}

Met **Instellingen** rechtsboven op het bedrijfsdashboard pas je de bedrijfsgegevens aan. Klik je op het dashboard op een kenmerk, zoals de beweiding, dan kom je direct bij die instelling. Eigenaren en adviseurs kunnen hier wijzigen; onderzoekers kunnen alleen kijken.

Je begint op een overzicht. Daar zie je per onderdeel wat er nu is ingesteld, zoals het KvK-nummer, of het bedrijf biologisch is, of je dit jaar weidt en wie er toegang heeft. Klik op een regel om het te wijzigen. Links staat een menu met alle instellingen (op een telefoon boven de pagina); met **Overzicht** ga je terug naar het overzicht.

| Onderdeel               | Wat stel je in?                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Gegevens**            | Bedrijfsnaam, KvK-nummer, adres en postcode.                                                                                                                                         |
| **Bio-certificaat**     | Start- en einddatum, TRACES- en SKAL-nummer van je biologische certificaat.                                                                                                          |
| **Beweiding**           | Per jaar **Ja** of **Nee**: of je weidt of van plan bent te weiden. Dit telt mee voor de stikstofgebruiksruimte. Een jaar dat je nog niet hebt ingevuld, staat op **Niet ingevuld**. |
| **Toegang**             | Wie mag er meekijken of meewerken (zie [Samenwerken](/manual/samenwerken)).                                                                                                          |
| **Derogatie**           | Vanaf 2026 bestaat derogatie niet meer. Voor eerdere jaren kies je per jaar **Ja** of **Nee**; dat telt mee in de gebruiksruimte van die jaren.                                      |
| **Bedrijf verwijderen** | Het hele bedrijf verwijderen, inclusief alle percelen, gewassen, bemestingen, bodemanalyses en oogsten. Alleen de eigenaar kan dit, en het is definitief.                            |

![Het overzicht van de instellingen van een bedrijf](screenshot:bedrijfsinstellingen)
