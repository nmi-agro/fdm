---
title: Zo werkt {{appName}}
description: Wat {{appName}} doet, voor wie het is en hoe je je weg vindt via de kalender, de zijbalk en het bedrijfsdashboard.
section: Aan de slag
order: 1
updated: 2026-12-18
routes:
  - farm.tsx
  - farm.$b_id_farm.tsx
  - farm.$b_id_farm._index.tsx
watch:
  - fdm-app/app/components/blocks/sidebar/**
  - fdm-app/app/components/blocks/farm/**
  - fdm-app/app/components/blocks/farm-dashboard/**
  - fdm-app/app/lib/farm-attention.ts
  - fdm-app/app/lib/farm-dashboard.server.ts
keywords:
  - bedrijfsregistratie
  - stikstofbalans
  - gebruiksruimte
  - bemestingsadvies
related:
  - aan-de-slag
  - bedrijf-aanmaken
---

Met {{appName}} leg je de gegevens van een bedrijf één keer vast en krijg je er direct allerlei inzichten voor terug: van stikstofbalans en gebruiksruimte tot bemestingsadvies en bodemkwaliteit.

Het idee is simpel. Jij vult in wat je weet: welke percelen je hebt, wat erop groeit, wat je hebt geoogst, welke mest je hebt uitgereden en wat de bodemanalyse zegt. {{appName}} rekent de rest uit. Je hoeft dus nooit zelf een totaal of een balans uit te rekenen en in te typen. Hoe meer je invult, hoe completer het plaatje wordt.

## Van jouw gegevens naar inzicht

| Wat je invult       | Wat je ervoor terugkrijgt                                                                |
| ------------------- | ---------------------------------------------------------------------------------------- |
| Percelen            | [Stikstof-, organische-stof- en fosfaatbalans](/manual/balansen)                         |
| Gewassen en oogsten | [Gebruiksruimte](/manual/gebruiksruimte) volgens de mestregels                           |
| Bemestingen         | [Bemestingsadvies](/manual/bemestingsadvies) per perceel en nutriënt                     |
| Bodemanalyses       | [Bodemkwaliteit](/manual/bodemkwaliteit) volgens BLN3                                    |
| Maatregelen         | Een [bemestingsplan](/manual/rapporten) als PDF, en kaarten in de [Atlas](/manual/atlas) |

Alle uitkomsten rekenen met dezelfde gegevens. Vul je één keer een bemesting in, dan zie je die terug in de balans, de gebruiksruimte, het advies en het bemestingsplan. Je hoeft niet eens op te slaan om dat te zien: terwijl je een bemesting invult, laat {{appName}} [direct het effect zien](/manual/bemesting#effect) op de gebruiksruimte, het bemestingsadvies en de stikstofbalans.

## Voor wie is {{appName}}? {#voor-wie}

| Wie                         | Waar {{appName}} je bij helpt                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Teler                       | Je bedrijf bijhouden door het seizoen heen: percelen, bouwplan, bemestingen en oogsten. Zien hoeveel gebruiksruimte je nog over hebt, of je bemesting aansluit bij het advies en hoe je bodem ervoor staat. |
| Adviseur                    | Meerdere bedrijven beheren, terugkijken op het afgelopen seizoen en het plan voor volgend jaar maken. Percelen en jaren met elkaar vergelijken en een bemestingsplan als PDF meegeven aan je klant.         |
| Beleidsmaker of onderzoeker | Via een organisatie een overzicht krijgen over meerdere bedrijven: balansen, bodemkwaliteit (BLN3) en genomen maatregelen. Met de rol Onderzoeker kijk je mee zonder iets te wijzigen.                      |

## Wat {{appName}} niet doet {#wat-het-niet-doet}

{{appName}} is een hulpmiddel om je bedrijf te begrijpen en te plannen. Het is geen officiële aangifte: voor je verantwoording aan RVO gelden altijd de regels en publicaties van RVO. Niet elke situatie uit de mestregels zit erin, en sommige uitkomsten zijn schattingen als je nog geen eigen metingen hebt ingevuld. Waar dat zo is, zegt de app het.

## Je weg vinden {#je-weg-vinden}

Alles begint bij twee keuzes: welk bedrijf je bekijkt en welk jaar. Daarna vind je alles via de zijbalk aan de linkerkant.

### De kalender: kies eerst je jaar {#kalender}

Bovenin de zijbalk staat **Kalender**. Hier kies je het jaar waar je naar kijkt, van 2020 tot en met volgend jaar, of **Alle jaren**. Bijna elke pagina laat de gegevens van dat jaar zien: het bouwplan, de bemestingen, de balansen en de gebruiksruimte. Zie je niet wat je verwacht? Kijk dan eerst even of het juiste jaar is gekozen.

Handig om te weten: het jaar staat ook in het webadres. Stuur je een link naar een collega, dan ziet die precies hetzelfde jaar.

### De zijbalk {#zijbalk}

| Groep       | Wat je er vindt                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bedrijf     | **Mijn bedrijven**, **Kalender**, **Percelen**, **Bouwplan**, **Tijdlijn**, **Maatregelen**, **Meststoffen**, **Melkvee** (met **Beweidingskalender**, **Beweidingsplanner**, **Weidegang** en **Vee**) en de perceelkiezer **Kies een perceel** |
| Apps        | **Atlas**, **Balans** (Stikstof, Organische stof en Fosfaat), **Bemestingsadvies**, **Gebruiksruimte** en **Indicatoren**                                                                                                                        |
| Labs        | **Mineralisatie** en **Gerrit**: nieuwe, experimentele functies                                                                                                                                                                                  |
| Organisatie | **Mijn organisaties** en, als je een organisatie kiest, de overzichten over meerdere bedrijven                                                                                                                                                   |
| Onderaan    | **Handleiding**, **Ondersteuning**, de melding **Wat is er nieuw?** en het menu onder je naam (Account, Cookies, Organisaties, Uitloggen)                                                                                                        |

**Melkvee** verschijnt zodra je een bedrijf hebt gekozen dat een koppel heeft of heeft gehad. Heeft het bedrijf nog nooit een koppel gehad, dan staat er **Melkvee toevoegen**, als je het bedrijf mag aanpassen.

Is een onderdeel grijs? Dan heb je nog geen bedrijf gekozen. Klik erop en kies een bedrijf in het venster **Kies een bedrijf**.

De perceelkiezer onthoudt welke percelen je net hebt bekeken (**Onlangs bezocht**). Zo spring je snel heen en weer tussen een paar percelen.

Op veel pagina's staat rechtsboven een vraagteken. Daarmee open je het deel van deze handleiding dat over die pagina gaat.

### Het bedrijfsdashboard {#bedrijfsdashboard}

Klik je op een bedrijf, dan kom je op het dashboard. Het laat zien hoe het bedrijf er in het gekozen jaar voor staat en wat er nog moet gebeuren:

- Bovenaan staan de naam, je rol, het aantal productiepercelen en hun oppervlakte, en de kenmerken die de normen bepalen: **Biologisch** (alleen bij een biologisch bedrijf), de beweiding van het jaar en, tot en met 2025, derogatie. Klik op een kenmerk om het te wijzigen. Landschapselementen, natuur en bufferstroken staan er apart achter: de berekeningen laten ze buiten beschouwing, dus de tellingen op het dashboard ook. Is de beweiding voor het jaar nog niet ingevuld, dan staat er **Beweiding: niet ingevuld**; klik erop om het in te vullen. Rechts kies je het jaar en open je **Toegang** en **Instellingen**.
- **Dit vraagt aandacht** zet op een rij wat je nog moet doen, het dringendste eerst: een overschreden of bijna volle gebruiksruimte, een gebruiksruimte die niet voor alle percelen berekend kon worden, percelen zonder hoofdteelt, een stikstofoverschot boven de streefwaarde, een uitvraag die op je wacht, een gewas zonder oogst, percelen zonder gemeten bodemanalyse of met een analyse ouder dan 4 jaar, een verouderd bemestingsplan of, met melkvee, de beweiding van vandaag. Elke regel begint met een korte kop; de cijfers staan eronder. De punten uit berekeningen verschijnen zodra die klaar zijn; zolang ze nog lopen, staat dat in de lijst. Lukt een berekening niet, dan zegt de lijst dat er punten kunnen ontbreken, met **Opnieuw proberen**. Elke regel heeft één knop die je naar de plek brengt waar je het oplost. Mag je het bedrijf alleen bekijken, dan brengt de knop je naar het overzicht. Een regel ter info kun je met het kruisje verbergen voor dat jaar; dat onthoudt alleen je eigen browser. Is er niets te doen, dan staat er "Niets vraagt aandacht".
- De **Bedrijfskaart** toont de percelen op de luchtfoto, in de kleur van de gewasgroep van hun hoofdteelt, zoals grasland of maïs. Ernaast staat per gewas de oppervlakte, het grootste eerst. Bij veel gewassen staan de kleinere samen onder **Overige gewassen**; klik erop om ze te zien. Elk perceel heeft een witte stippellijn als rand; een perceel zonder hoofdteelt heeft geen kleur. Wijs een perceel aan om de naam, de oppervlakte en de hoofdteelt te zien, en klik erop om het te openen. Met **Bekijk in Atlas** open je de volledige kaart. Op een telefoon of tablet tik je op een perceel voor die gegevens en open je het met **Open perceel**; de kaart verschuif je daar met twee vingers, zodat je met één vinger gewoon langs de pagina scrolt.
- Daaronder kan een lijst met stappen staan. Een stap die klaar is, wordt afgevinkt, en met **Inklappen** maak je er één regel van.
  - Is het bedrijf nieuw, nog zonder bemesting of oogst, dan is dat **Aan de slag met dit bedrijf**: de stappen die nodig zijn voor de berekeningen, van percelen tot bemesting. Zolang de lijst er staat, horen ontbrekende hoofdteelten daar, en niet onder **Dit vraagt aandacht**. Ontbrekende bodemanalyses ook, tot de stap voor de bodemanalyses is afgevinkt; daarna staan percelen die nog een analyse missen weer onder **Dit vraagt aandacht**.
  - Is het bedrijf al in gebruik, dan zie je in een nieuw jaar _Klaar voor 2026_ (met het gekozen jaar): de hoofdteelten van dat jaar en, als je grasland en vee hebt, of je dat jaar gaat weiden. Die gegevens bepalen de normen en het advies van het jaar. Is alles ingevuld, dan verdwijnt de lijst.
- **Weidegang** verschijnt als het bedrijf [melkvee](/manual/veestapel) heeft: de voortgang naar Weidemelk met de geplande dagen (groen als het gehaald is of op schema ligt, oranje bij **Risico** als de ontbrekende dagen nog niet gepland zijn, rood bij **Niet meer haalbaar**), de weidedagen en het gemiddelde aantal uren. In het weideseizoen van het huidige jaar zie je ook de beweiding van de afgelopen en de komende week, en de knop **Beweiding vandaag**.
- **Gegevens** telt wat er dit jaar is vastgelegd op de productiepercelen: percelen met hun oppervlakte, bodemanalyses, bemestingen en oogsten, elk met een link naar het overzicht. Hebben percelen nog geen hoofdteelt, dan staat dat bij **Productiepercelen**, met daaronder de bufferstroken, natuurpercelen en landschapselementen die niet meetellen, met hun oppervlakte. Mag je het bedrijf aanpassen, dan staan eronder knoppen om percelen toe te voegen (**Percelen kiezen op de kaart**, **Percelen ophalen bij RVO** of **Shapefile uploaden**) en om **Bodemanalyses uploaden**.
- Daaronder staan de berekeningen van het jaar, in dezelfde tegels als op het dashboard van een perceel, elk met een link naar de pagina met alle details:
  - **Gebruiksruimte**: hoeveel stikstof, dierlijke mest en fosfaat je hebt gebruikt van de norm van het bedrijf, en hoeveel ruimte er nog is.
  - **Gebruikte meststoffen**: de meststoffen die je dit jaar hebt gebruikt, met de totale hoeveelheid op het bedrijf en de stikstof en fosfaat die ze aanvoerden. Klik op een meststof om te zien op welke percelen, bij welk gewas en hoeveel per hectare. Bij veel meststoffen staat de rest onder **Overige meststoffen**.
  - **BLN**: de bodemkwaliteit van het bedrijf, per thema (water, nutriëntenkringloop, klimaat en productie), met de indicatoren die op een of meer percelen onvoldoende scoren.
  - **Maatregelen**: hoeveel maatregelen je neemt en op hoeveel percelen, de maatregelen die op dit bedrijf het vaakst zijn gekozen (**Meest gekozen**) en de maatregelen die op de meeste percelen worden aangeraden (**Meest aanbevolen**). Klik op een aanbevolen maatregel om hem toe te voegen op de percelen waar hij wordt aangeraden. Scoort een indicator onvoldoende op percelen waar een aanbevolen maatregel hem kan verbeteren, dan staat dat ter info onder **Dit vraagt aandacht**.
  - **Mineralisatie**, als die voor je aanstaat (met het label **Labs**): de beschikbare stikstof door het jaar per gewasgroep, met vandaag gemarkeerd, en per gewasgroep een tabel met de beschikbare stikstof, de opname en de uitspoeling. De grootste drie gewasgroepen hebben een eigen lijn, de rest staat samen onder **Overige gewassen**. Wijs de lijnen aan om de waarden op een datum te zien. Daaronder staan de **Aandachtspunten**, zoals een verwacht stikstoftekort of hoge uitspoeling, en hoeveel percelen nog op een oogst wachten.
  - **Stikstofbalans**, **Organische stofbalans** en **Fosfaatbalans**: de balans van het bedrijf per hectare, met de aanvoer en afvoer of afbraak. Zonder oogst is de stikstofbalans nog onvolledig. Bij de fosfaatbalans zegt een label of het de goede kant op gaat of waar je moet bijsturen, met een balk van de oppervlakte per oordeel, zoals op de pagina van de fosfaatbalans.

  De berekeningen laden na de rest van de pagina. Een berekening die niet lukt, laat de andere gewoon staan; met **Opnieuw proberen** reken je hem nog eens uit.

- Onderaan staan de **Rapporten**: het bemestingsplan van het jaar, met wanneer het is gemaakt en of het nog klopt met je gegevens, en de uitvragen van organisaties waaraan je meedoet of die nieuw zijn voor je bedrijf. Klik op een uitvraag om hem te openen, of op **Bekijk rapporten** voor het overzicht.

![Het bedrijfsdashboard van een demobedrijf, met de punten die aandacht vragen en de bedrijfskaart](screenshot:bedrijf-dashboard)

Op een laptop of grotere monitor werkt {{appName}} het prettigst. Op je telefoon kun je ook veel, maar sommige onderdelen, zoals de kaarten en de tijdlijn, zijn daar beperkter.

## Over deze handleiding

Knoppen en menu's staan in deze handleiding zoals je ze in de app ziet, bijvoorbeeld **Bouwplan**. {{appName}} wordt nog volop doorontwikkeld, dus een label kan af en toe net anders heten. Onder **Wat is er nieuw?** in de app lees je wat er is veranderd.

Wil je weten hoe een uitkomst wordt berekend? Onder [Achtergrond](/manual/background) lees je wat er achter de stikstofbalans, de gebruiksruimte, het bemestingsadvies en de bodemkwaliteit zit.

{{appName}} is gebouwd op het open-source Farm Data Model ([nmi-agro/fdm](https://github.com/nmi-agro/fdm)). Daardoor zijn de berekeningen transparant en te controleren.
