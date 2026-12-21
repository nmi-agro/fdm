---
title: Koppelen met de API
description: Koppel je eigen software of dashboard aan {{appName}} met een API-sleutel, en vind de documentatie, rechten en limieten van de API.
section: Samenwerken en account
order: 3
inApp:
  - Account
  - API-sleutels
routes:
  - user.settings.api-keys.tsx
watch:
  - fdm-app/app/components/blocks/api-keys/**
  - fdm-core/src/api-key-scope.ts
  - fdm-api/src/app.ts
  - fdm-api/src/auth.ts
  - fdm-api/src/rate-limit.ts
  - fdm-api/src/limits.ts
  - fdm-api/src/routes/**
keywords:
  - API
  - API-sleutel
  - koppeling
  - REST API
  - integratie
related:
  - account
  - samenwerken
  - ai-assistenten
---

Met de API van {{appName}} koppel je je eigen software aan je bedrijfsgegevens: een eigen dashboard, een adviessysteem of een koppeling met een ander pakket. Dit hoofdstuk is bedoeld voor technische gebruikers en ontwikkelaars. Gebruik je alleen de app, dan heb je de API niet nodig.

## Wat kun je met de API? {#mogelijkheden}

De API geeft je dezelfde gegevens en berekeningen als de app:

- bedrijven en percelen (met perceelsgrenzen), gewassen en oogsten;
- meststoffen, bemestingen en maatregelen;
- bodemanalyses, ook het uploaden en uitlezen van PDF-rapporten;
- bedrijfsinstellingen zoals biologische certificering, derogatie en beweiding;
- berekeningen zoals de stikstofbalans, de organische-stofbalans, de gebruiksruimte en het bemestingsadvies;
- het bemestingsplan als PDF.

## Een API-sleutel maken {#api-sleutels}

1. Klik op je naam onderaan de zijbalk, kies **Account** en ga naar **API-sleutels**.
2. Klik op **Nieuwe sleutel**.
3. Geef de sleutel bij **Naam** een herkenbare naam, bijvoorbeeld de naam van je dashboard.
4. Kies bij **Toegang** wat de sleutel mag: **Alleen lezen** of **Lezen en schrijven**.
5. Kies bij **Bereik** wat de sleutel mag zien: **Volledige toegang**, **Geselecteerde bedrijven**, **Geselecteerde bedrijfsgroepen** of **Geselecteerde organisaties**. Kies je een van de laatste drie, selecteer dan de bedrijven, bedrijfsgroepen of organisaties in de lijst eronder.
6. Klik op **Aanmaken**.
7. Klik op **Kopiëren** en bewaar de sleutel op een veilige plek. Je ziet hem maar één keer; daarna is hij niet meer op te vragen.

Geef een sleutel niet meer toegang dan de koppeling nodig heeft. Een dashboard dat alleen cijfers toont, heeft genoeg aan **Alleen lezen**. Het venster met de sleutel sluit alleen met de knop, zodat je de sleutel niet per ongeluk kwijtraakt. In het overzicht zie je per sleutel wat hij mag: **Volledige toegang**, of het aantal bedrijven, bedrijfsgroepen of organisaties. Klik op dat aantal om te zien om welke het gaat. Sleutels die je maakte voordat je dit kon kiezen, hebben **Volledige toegang**.

## Een API-sleutel bewerken {#sleutel-bewerken}

Je kunt de naam, de toegang en het bereik van een sleutel later nog wijzigen:

1. Klik in het overzicht op het potlood naast de sleutel (**Sleutel bewerken**).
2. Pas **Naam**, **Toegang** of **Bereik** aan.
3. Klik op **Opslaan**.

De sleutel zelf blijft hetzelfde, dus je hoeft hem in je koppeling niet te vervangen. De nieuwe toegang en het nieuwe bereik gelden direct, bij het volgende verzoek. Bedrijven, bedrijfsgroepen of organisaties waar je zelf geen toegang meer toe hebt, vallen bij het opslaan uit het bereik.

![De pagina API-sleutels in het account](screenshot:api-sleutels)

Behandel een sleutel als een wachtwoord: deel hem niet en zet hem niet in code die anderen kunnen zien. Gebruik je een sleutel niet meer, of vertrouw je het niet? Klik dan op **Sleutel intrekken** en bevestig met **Intrekken**. Koppelingen die die sleutel gebruiken, werken daarna direct niet meer.

## Inloggen met je sleutel {#authenticatie}

Stuur de sleutel mee in de header van elk verzoek, op een van deze twee manieren:

- `X-API-Key: fdm_…`
- `Authorization: Bearer fdm_…`

Gebruik er maar één tegelijk.

## Wat mag een sleutel? {#rechten}

Een sleutel kan nooit meer dan jij. Hij werkt met jouw rechten, beperkt tot wat je bij het maken hebt gekozen:

- **Alleen lezen**: de sleutel kan gegevens en berekeningen opvragen, maar niets toevoegen, wijzigen of verwijderen.
- **Lezen en schrijven**: de sleutel kan ook gegevens wijzigen, op de bedrijven waar jouw rol dat toestaat.
- **Volledige toegang**: alle bedrijven en organisaties die je in de app ziet, ook die welke later bijkomen.
- **Geselecteerde bedrijven**: alleen de gekozen bedrijven, met hun percelen, gewassen, bemestingen, bodemanalyses en berekeningen. Bedrijven die je later krijgt, horen er niet bij.
- **Geselecteerde bedrijfsgroepen**: de gekozen bedrijfsgroepen zelf en de bedrijven die erin zitten. Komt er later een bedrijf bij in een groep, dan hoort het er ook bij; gaat een bedrijf eruit, dan niet meer.
- **Geselecteerde organisaties**: de gekozen organisaties zelf, met hun bedrijfsgroepen, en de bedrijven die met die organisaties zijn gedeeld, ook als dat later gebeurt. Bedrijven die alleen rechtstreeks met jou zijn gedeeld, horen er niet bij.

Op de bedrijven en bedrijfsgroepen binnen het bereik werkt de sleutel met jouw eigen rol. Een sleutel die beperkt is tot bedrijven, bedrijfsgroepen of organisaties kan geen nieuwe bedrijven maken, geen uitnodigingen bekijken of accepteren, en niet bij de leden van een organisatie. Een bedrijfsgroep hernoemen of verwijderen, en berekeningen over een hele organisatie, kan alleen met een sleutel die de organisatie in zijn bereik heeft. Een sleutel die beperkt is tot bedrijfsgroepen kan wel bedrijven uit zijn groepen halen, en er bedrijven aan toevoegen die al binnen zijn bereik vallen. Een bedrijf daarbuiten voegt hij niet toe, ook niet als je zelf toegang tot dat bedrijf hebt. Organisaties en bedrijfsgroepen buiten het bereik ziet de sleutel niet. Verlies je zelf de toegang tot een bedrijf, of ga je uit een organisatie, dan verliest de sleutel die toegang ook.

Vraag je met een sleutel een lijst op, zoals de bedrijven, de organisaties of de bedrijfsgroepen van een organisatie, dan krijg je alleen wat binnen het bereik valt. Valt niets binnen het bereik, dan krijg je een lege lijst en geen foutmelding. Dat geldt ook voor de bedrijfsgroepen van een organisatie waar je lid van bent, maar die buiten het bereik van de sleutel valt. Vraag je met een sleutel één bedrijf, perceel of bedrijfsgroep op, of wijzig je iets, dat buiten zijn bereik valt of waar je zelf geen toegang toe hebt, dan krijg je de foutmelding `forbidden`.

## Limieten {#limieten}

Per sleutel geldt een maximaal aantal verzoeken per minuut:

| Soort verzoek                                              | Per minuut |
| ---------------------------------------------------------- | ---------- |
| Gegevens opvragen                                          | 120        |
| Gegevens wijzigen                                          | 120        |
| Berekeningen, zoals balansen en gebruiksruimte             | 10         |
| Diensten van NMI, zoals bodemschattingen en PDF's uitlezen | 10         |

Kom je boven een limiet, dan krijg je een foutmelding en probeer je het even later opnieuw.

Om misbruik te voorkomen gelden via de API ook deze grenzen:

- Een bedrijf kan via de API maximaal 500 percelen hebben. Bij een groter bedrijf werken overzichten en berekeningen van het hele bedrijf en het importeren van percelen niet via de API. Gegevens van een los perceel kun je wel opvragen.
- Je kunt via de API maximaal 10 nieuwe bedrijven per 24 uur aanmaken, met al je sleutels samen.

In {{appName}} zelf gelden deze grenzen niet.

## Documentatie {#documentatie}

- [De API-documentatie]({{apiDocsUrl}}) beschrijft alle verzoeken en velden, en je kunt er verzoeken uitproberen. Je komt er ook via **API-documentatie** op de pagina **API-sleutels**.
- De [handleiding voor ontwikkelaars](https://nmi-agro.github.io/fdm/docs/rest-api/overview) legt uit hoe inloggen, rechten, paginering en foutmeldingen werken. Die is in het Engels.

{{appName}} is gebouwd op het open-source Farm Data Model ([nmi-agro/fdm](https://github.com/nmi-agro/fdm)). Vragen over de API stel je via **Ondersteuning**.
