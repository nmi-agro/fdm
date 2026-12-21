---
title: Percelen beheren
description: Open een perceel, voeg gewassen en oogsten toe, pas de perceelgegevens aan of verwijder een perceel dat je niet meer gebruikt.
section: Gegevens vastleggen
order: 1
updated: 2026-12-17
inApp:
  - Percelen
routes:
  - farm.$b_id_farm.$calendar.field.tsx
  - farm.$b_id_farm.$calendar.field.$b_id.tsx
  - farm.$b_id_farm.$calendar.field.$b_id._index.tsx
  - farm.$b_id_farm.$calendar.field.$b_id.cultivation*
  - farm.$b_id_farm.$calendar.field.$b_id.drainage.tsx
  - farm.$b_id_farm.$calendar.field.$b_id.settings.tsx
  - farm.$b_id_farm.$calendar.field.$b_id.delete.tsx
watch:
  - fdm-app/app/components/blocks/field/**
  - fdm-app/app/components/blocks/fields/**
  - fdm-app/app/components/blocks/field-dashboard/**
  - fdm-app/app/components/blocks/cultivation/**
  - fdm-app/app/components/blocks/harvest/**
  - fdm-app/app/components/blocks/drainage/**
keywords:
  - perceel
  - gewas toevoegen
  - oogst
  - snede
  - bufferstrook
  - drainage
  - peilgestuurde drainage
  - onderbemaling
related:
  - bouwplan
  - bodem
  - bemesting
---

Elk perceel heeft een eigen pagina met alles wat erbij hoort: gewassen, oogsten, bemestingen, bodem en de resultaten van de berekeningen. Werk je aan één perceel tegelijk, dan ben je hier op de goede plek. Wil je meerdere percelen tegelijk aanpassen, kijk dan bij het [Bouwplan](/manual/bouwplan).

## Een perceel openen {#perceel-openen}

Ga naar **Percelen** in de zijbalk en klik op een perceel, of kies het via **Kies een perceel**. In de percelentabel kun je zoeken op naam, gewas of meststof. Via de drie puntjes achter een perceel ga je direct naar bijvoorbeeld de gewassen, de bemesting of de drainage. Wil je de drainage van alle percelen naast elkaar zien, zet dan onder **Bekijk** de kolom **Drainage** aan.

Een perceel erbij? Klik boven de tabel op **Percelen toevoegen** en kies op de kaart, haal ze op bij RVO of upload een shapefile (zie [Later percelen toevoegen](/manual/bedrijf-aanmaken#percelen-toevoegen)).

![De percelentabel van een bedrijf](screenshot:percelen-lijst)

## Wat staat er op de perceelpagina? {#perceelpagina}

| Onderdeel              | Wat je er vindt                                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overzicht**          | Een dashboard met tegels: kaart, perceeldetails, hoofdgewas, gewashistorie, bemestingen, bemestingsadvies, gebruiksruimte, bodem, BLN-bodemkwaliteit, maatregelen, drainage en de stikstof-, organische-stof- en fosfaatbalans. Is een tegel nog leeg, dan staat er direct een knop bij, zoals **Gewas toevoegen** of **Bodemanalyse toevoegen**. |
| **Gewassen**           | De gewassen op dit perceel en hun oogsten.                                                                                                                                                                                                                                                                                                        |
| **Bemesting**          | Alle bemestingen op dit perceel, plus het Bemestingsdashboard.                                                                                                                                                                                                                                                                                    |
| **Bodem**              | De bodemanalyses en de meest recente waarde per bodemparameter.                                                                                                                                                                                                                                                                                   |
| **Drainage**           | Of het perceel gedraineerd is en hoe, het peil, het doorspuiten en onderbemaling.                                                                                                                                                                                                                                                                 |
| **BodemConditieScore** | Je visuele bodembeoordelingen in het veld, zie [BodemConditieScore](/manual/bodemconditiescore).                                                                                                                                                                                                                                                  |
| **Gegevens**           | Naam, eigendom of pacht, bufferstrook en de periode dat het perceel in gebruik is.                                                                                                                                                                                                                                                                |
| **Verwijderen**        | Het perceel verwijderen, met alles wat erbij hoort.                                                                                                                                                                                                                                                                                               |

![Het overzicht van een graslandperceel, met tegels voor gewas, bemesting, bodem en resultaten](screenshot:perceel-pagina)

Het Overzicht is een fijne plek om te zien wat er nog ontbreekt. Een lege tegel betekent meestal dat er een stukje informatie mist voor een berekening.

In de gewashistorie klik je op een jaar met een ingevuld gewas om het perceel in dat jaar te openen. Jaren uit het BRP zijn alleen ter informatie.

## Een gewas toevoegen {#gewas-toevoegen}

1. Ga naar **Gewassen** en klik op **Gewas toevoegen**.
2. Kies het **Gewas** en vul de **Zaaidatum** in. Een **Einddatum** is optioneel.
3. Klik op **Voeg toe**.

![De gewassen van een perceel, met de knop om een gewas toe te voegen](screenshot:gewas-toevoegen)

Soms doet {{appName}} al een voorstel op basis van de BRP-registratie, bijvoorbeeld "We denken dat hier wintertarwe geteeld werd". Klopt dat? Klik dan op **Voorstel toevoegen** en bevestig.

Klik daarna op het gewas om meer in te vullen, zoals de **Variëteit** of, bij granen, of je de **Gewasresten** op het land achterlaat.

## Een oogst toevoegen {#oogst-toevoegen}

Klik bij het gewas op **Oogst toevoegen**. Bij grasland heet dit **Snede toevoegen**, omdat je daar meerdere keren per jaar maait.

- Vul de **Oogstdatum** in (bij gras: **Maaidatum**). Die moet binnen de teeltperiode van het gewas liggen.
- Vul de opbrengst en de kwaliteitsgegevens in die de app vraagt. Welke dat zijn, hangt af van het gewas: bij gras bijvoorbeeld de opbrengst in kg droge stof per ha en het ruw-eiwitgehalte, bij aardappelen de opbrengst aan versproduct en het onderwatergewicht.

Waarom die gegevens? Ze bepalen hoeveel stikstof er met de oogst van het perceel afgaat, en dat is nodig voor de [stikstofbalans](/manual/background/stikstofbalans).

## Drainage en onderbemaling {#drainage}

Onder **Drainage** leg je vast of het perceel gedraineerd is en hoe. Bij peilgestuurde drainage houd je hier ook het peil bij, en voor elk perceel of het in een gebied met onderbemaling ligt. Weet {{appName}} dat een perceel gedraineerd is, dan krijg je bij de [bodemkwaliteit](/manual/background/bln3-bodemkwaliteit) ook de maatregelen die alleen bij drainage passen.

Is er nog niets vastgelegd, dan vraagt de pagina of het perceel gedraineerd is:

- Niet gedraineerd? Klik op **Geen drainage**.
- Wel gedraineerd? Klik op **Drainage toevoegen**, kies het type en vul in wat je weet: **Aangelegd op**, **Diepte** (in cm onder maaiveld) en **Drainafstand** (in m). Onder **Meer gegevens** staan de **Omhulling**, de **Ligging** (lozen de drains elk op de sloot, of via een verzameldrain), de **Diameter**, het **Afschot** en het **KOMO-keurmerk**. Weet je iets niet, laat het dan leeg. Laat je **Aangelegd op** alleen leeg bij de eerste drainage van een perceel; had het perceel eerder drainage, dan is de datum nodig. Klik op **Opslaan**.

| Type                                    | Wanneer kies je dit                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| Geen drainage                           | Het perceel is niet gedraineerd.                                                    |
| Conventionele drainage                  | Drains die elk met een eigen uitmonding op de sloot lozen.                          |
| Peilgestuurde drainage                  | Drains op een regelput, zodat je het peil kunt instellen.                           |
| Peilgestuurde drainage met subirrigatie | Peilgestuurde drainage die in droge perioden ook water aanvoert.                    |
| Onderwaterdrainage                      | Drains onder het slootpeil die het veen nat houden. Kies dit ook voor drukdrainage. |
| Molgangen                               | Ongeleide kanalen die een molploeg door de grond trekt.                             |
| Overig                                  | Een ander systeem.                                                                  |

Ligt dezelfde drainage op meer percelen? Klik dan in het venster op **Ook voor andere percelen** en vink de percelen aan; achter elk perceel staat welke drainage het al heeft. Een perceel dat in die periode al drainage heeft, wordt overgeslagen. Je ziet daarna hoeveel percelen er zijn bijgekomen en hoeveel zijn overgeslagen. Je kunt ook beginnen bij **Percelen**: vink de percelen aan en kies **Toevoegen** en dan **Drainage**.

Een perceel heeft op elke datum één drainage. Klopt een gegeven niet, klik dan op **Bewerken**; het type pas je daar niet aan. Is de drainage echt veranderd, bijvoorbeeld omdat er nieuwe drains liggen of een ander type? Klik dan op **Meer** en **Vervangen**, en vul in vanaf wanneer de nieuwe drainage er ligt. De oude drainage loopt dan tot de dag ervoor en blijft zichtbaar onder **Eerdere drainage**. Zijn de drains verwijderd zonder vervanging, of werken ze niet meer, klik dan op **Meer** en **Buiten gebruik stellen**, en vul de **Einddatum** in. Liggen er daarna nieuwe drains, dan kun je weer drainage toevoegen. Klopt de einddatum niet, kies dan bij **Meer** voor **Einddatum wijzigen**; werkt de drainage toch nog, kies dan **Weer in gebruik nemen**.

### Peil en doorspuiten {#drainage-peil}

Bij peilgestuurde drainage klik je op **Peil instellen** als je het peil in de regelput verandert. Vul in **Vanaf** wanneer het geldt en het **Peil** in cm onder maaiveld. Een peil geldt tot het volgende, en kan niet dieper liggen dan de drains. De grafiek toont het peil over het hele jaar, met de diepte van de drains als stippellijn.

Spuit je de drains door, klik dan op **Doorspuiten vastleggen** en vul de datum in.

### Onderbemaling {#onderbemaling}

Bij onderbemaling houdt een gemaal het slootpeil rond het perceel lager dan in de omgeving. Klik op **Onderbemaling vastleggen**, kies Ja of Nee en vul in vanaf wanneer dat geldt. Verandert het, leg dan een nieuwe status vast vanaf die datum; de vorige blijft bewaard. Onderbemaling geldt meestal voor de hele polder: kies onder **Ook voor andere percelen** de andere percelen die erin liggen. Een perceel dat op die datum al een status heeft, wordt overgeslagen.

## Perceelgegevens aanpassen {#perceelgegevens}

Onder **Gegevens** wijzig je de **Perceelsnaam**, geef je aan of het perceel in **Eigendom of pacht** is, of het een **Bufferstrook** is, en vanaf wanneer (en eventueel tot wanneer) je het perceel in gebruik hebt. Klik op **Bijwerken**.

Een bufferstrook telt in de meeste berekeningen bewust niet mee, zoals in de balansen, het bemestingsadvies en de bodemindicatoren.

## Een perceel verwijderen {#perceel-verwijderen}

Onder **Verwijderen** klik je op **Perceel verwijderen**. Daarmee verdwijnen ook de gewassen, bemestingen, bodemanalyses en oogsten van dat perceel. Dit kun je niet ongedaan maken. Is een perceel alleen niet meer in gebruik? Vul dan liever onder Gegevens een einddatum in, dan blijft de geschiedenis bewaard.
