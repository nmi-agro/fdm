---
title: Rapporten
description: Maak een rapport van je bedrijf per teeltjaar, zoals het bemestingsplan, deel het met een organisatie zonder toegang te geven, of dien het in bij een uitvraag.
section: Resultaten
order: 5
updated: 2026-12-03
aliases:
  - bemestingsplan
inApp:
  - Rapporten
routes:
  - farm.$b_id_farm.reports*
  - farm.$b_id_farm.bemestingsplan*
  - api.report.download.*
  - organization.$slug.reports*
  - organization.$slug.requests*
  - farm.$b_id_farm.requests*
  - farm.requests*
  - api.organization.$slug.requests*
watch:
  - fdm-app/app/components/blocks/reports/**
  - fdm-app/app/components/blocks/data-requests/**
keywords:
  - rapport
  - bemestingsplan
  - PDF
  - JSON
  - mestplan
  - rapport delen
  - intrekken
  - uitvraag
  - indienen
related:
  - gebruiksruimte
  - bemestingsadvies
---

Een rapport legt je bedrijf vast voor één teeltjaar: zo was het op de dag dat je het maakte. Je bewaart het als PDF, bijvoorbeeld om mee te geven aan een teler of controleur, en als JSON voor andere software. Je kunt een rapport ook delen met een organisatie, zonder dat die je bedrijf kan zien. Voor nu is er één soort rapport: het bemestingsplan. Heb je nog geen bemestingen ingevoerd? Laat dan [Gerrit](/manual/gerrit) een plan voorstellen.

|                     | Toegang                                  | Rapporten                                 |
| ------------------- | ---------------------------------------- | ----------------------------------------- |
| Wat de ander krijgt | Het bedrijf zelf: meekijken of meewerken | Eén document                              |
| Welke gegevens      | Alles van het bedrijf, alle jaren        | Alleen wat in het rapport staat           |
| Wanneer             | Live, ook latere wijzigingen             | Zoals het was op de datum van het rapport |
| Hoe lang            | Tot de rol wordt verwijderd              | Tot je het rapport intrekt                |
| Wat je doet         | Toegang geven, uitnodigen                | Delen, intrekken                          |

Rollen beheer je bij [Toegang](/manual/samenwerken#toegang); rapporten deel je hier.

## Een rapport maken {#maken}

1. Kies in de zijbalk **Rapporten**, of klik op het bedrijfsdashboard op **Rapporten**.
2. Kies het soort rapport en het teeltjaar, en klik op **Genereren**.
3. Klik op de naam van het rapport om het te bekijken, of download het als PDF of JSON.

## Wat staat in het bemestingsplan? {#inhoud}

- een samenvatting met de bedrijfsgegevens, de gebruiksruimte (gepland tegenover ruimte), het bemestingsadvies (gepland tegenover advies), de organische-stofbalans, een gewasoverzicht en de totale hoeveelheid meststoffen die je nodig hebt;
- een overzicht van alle percelen;
- per perceel een pagina met de bodem, het teeltplan, de normen, het advies en de geplande bemestingen;
- een lijst met bufferstroken.

De JSON bevat dezelfde cijfers, per perceel herkenbaar aan zijn ID, zonder de vorm van de percelen. Bemestingsplannen die je maakte voordat er rapporten waren, hebben alleen een PDF.

## Actueel houden {#actueel-houden}

Verander je daarna iets aan de gegevens, dan krijgt het rapport de status **Verouderd**. Klik op **Actualiseren** voor een nieuwe versie. Het oude rapport blijft staan tot je het verwijdert.

## Delen met een organisatie {#delen}

Deel je een rapport, dan krijgt de organisatie alleen dat rapport, zoals het nu is. Ze krijgt geen toegang tot je bedrijf en ziet geen latere wijzigingen. Alleen de eigenaar van het bedrijf kan delen, en alleen met een organisatie.

1. Klik in de rij van het rapport op het deelpictogram (**Delen**).
2. Zoek de organisatie op naam en klik op **Delen**.

De eigenaren en beheerders van de organisatie krijgen een e-mail. De kolom **Gedeeld met** laat zien met wie je het rapport hebt gedeeld, en bij [Toegang](/manual/samenwerken#toegang) staat hoeveel rapporten je met hoeveel organisaties deelt.

## Intrekken {#intrekken}

Open het deelvenster van het rapport en klik naast de organisatie op **Intrekken**. De organisatie kan het rapport dan niet meer openen. Ze houdt wel een regel met het bedrijf, het soort rapport, het teeltjaar en de datum, zonder inhoud.

Een gedeeld rapport kun je niet verwijderen: trek het eerst in bij alle organisaties.

## Een nieuwere versie delen {#opnieuw-delen}

Is een gedeeld rapport **Verouderd** en heb je een nieuwe versie gemaakt? Klik dan bij de nieuwe versie op **Opnieuw delen**. Elke organisatie die de vorige versie had, krijgt de nieuwe in de plaats. Bij de organisatie staat de vorige versie daarna als vervangen, zonder inhoud. Een organisatie ziet niet dat een gedeeld rapport verouderd is; ze ziet alleen een nieuwe versie als je die deelt.

## Rapporten van je organisatie {#organisatie}

Ben je lid van een organisatie, kies die dan in de zijbalk en ga naar **Rapporten**. Daar staan de rapporten die bedrijven met de organisatie hebben gedeeld, met de datum waarop het is vastgelegd (**Vastgelegd op**). Filter op soort rapport, teeltjaar of groep; bekijk de PDF of download de PDF of JSON. Een ingetrokken of vervangen rapport blijft in de lijst staan, zonder inhoud.

De naam van het bedrijf is geen link: je organisatie heeft alleen het rapport, niet het bedrijf. Je kunt een bedrijf dat een rapport deelt wel in een groep zetten bij **Groepen**; de groep geeft geen toegang tot het bedrijf. Trekt het bedrijf zijn laatste rapport in, dan gaat het uit de groepen van je organisatie.

## Uitvragen {#uitvragen}

Met een uitvraag vraagt een organisatie bedrijven om een rapport, bijvoorbeeld het bemestingsplan van 2026 voor een project in een waterwingebied. Hoort je bedrijf bij de doelgroep, dan staat de uitvraag onder **Uitvragen** op de pagina Rapporten van je bedrijf. Je kunt ook een uitnodigingslink van de organisatie krijgen. Een uitvraag die niet bij je bedrijf past, zie je niet.

Open de uitvraag om te zien wie het vraagt, waarvoor, welk rapport en welke gegevens daarin staan, voor welke jaren, en tot wanneer de organisatie de rapporten mag openen. Heeft de organisatie een logo, dan staat dat voor de naam; een zwart vinkje achter de naam betekent dat de organisatie geverifieerd is.

1. Klik op **Deelnemen**. De organisatie ziet vanaf dan de naam van je bedrijf, en verder alleen de rapporten die je indient.
2. Klik per jaar op **Genereren en indienen**. Heb je al een actueel rapport van dat jaar, dan heet de knop **Indienen**.
3. Verander je daarna iets aan je gegevens, maak dan een nieuwe versie en klik op **Opnieuw indienen**. Het nieuwe rapport vervangt het eerdere bij de organisatie.

Met **Intrekken** haal je een ingediend rapport terug. Met **Deelname beëindigen** stop je met de uitvraag; ingediende rapporten blijven gedeeld tot je ze intrekt of de toegang van de organisatie eindigt. Alleen de eigenaar van het bedrijf kan deelnemen en indienen.

Wijzigt de organisatie de uitvraag, dan zie je dat bij de uitvraag. Tot je op **Wijziging accepteren** klikt, dien je in volgens de versie die je eerder accepteerde. Een rapport dat na de deadline binnenkomt, neemt de organisatie nog aan; ze ziet dat het later kwam.

## Uitvragen van je organisatie {#uitvragen-organisatie}

Kies je organisatie in de zijbalk en ga naar **Uitvragen**. Alleen beheerders van een geverifieerde organisatie plaatsen een uitvraag. Is je organisatie nog niet geverifieerd, klik dan op **Verificatie aanvragen**; dat opent een bericht aan Ondersteuning.

1. Klik op **Nieuwe uitvraag**.
2. Vul de titel en het doel in, kies het soort rapport en de jaren. Per soort rapport en jaar heeft je organisatie één uitvraag.
3. Kies eventueel een deadline en het einde van de toegang. Na dat einde kan je organisatie de rapporten niet meer openen.
4. Kies de doelgroep: een gebied (een GeoJSON-bestand in WGS84), gewassen, gewasgroepen, diersoorten of een lijst met KvK-nummers. Laat je alles leeg, dan is de uitvraag voor alle bedrijven.
5. Wil je dat de uitvraag niet bij de rapporten van bedrijven staat, vink dan **Alleen via de uitnodigingslink** aan. Bedrijven komen er dan alleen via de link die je ze stuurt.
6. Klik op **Uitvraag plaatsen**.

De uitnodigingslink is voor alle bedrijven dezelfde. Stuurt een bedrijf hem door, dan kan een ander bedrijf dat bij de doelgroep hoort ook deelnemen. Wil je alleen bepaalde bedrijven, vul dan de KvK-nummers in.

Op de pagina van de uitvraag kopieer je de **Uitnodigingslink** om naar bedrijven te sturen. Daar zie je ook welke bedrijven deelnemen en welke rapporten ze hebben ingediend; een rapport dat te laat kwam, staat erbij als **Na de deadline**. Met **Alle rapporten downloaden (JSON)** download je de ingediende rapporten in één bestand. Bij **Rapporten** filter je de ontvangen rapporten per **Uitvraag**.

Met **Wijzigen** pas je een uitvraag aan. Dat wordt een nieuwe versie: bedrijven die al deelnemen, werken ermee zodra ze de wijziging accepteren.

Met **Verwijderen** haal je een uitvraag weg, met de deelnames van de bedrijven. Je organisatie kan de ingediende rapporten daarna niet meer openen; bij **Rapporten** blijven ze staan als "Uitvraag verwijderd", zonder inhoud. De bedrijven houden hun rapporten. Dit kun je niet ongedaan maken.

Het bemestingsplan is gebaseerd op de gegevens die je zelf hebt ingevoerd en de regels op het moment van maken. De eindverantwoordelijkheid ligt bij de teler.

> De gebruiksnormen in {{appName}} zijn indicatief en alleen bedoeld ter informatie. Raadpleeg voor de definitieve normen en je verantwoording altijd de officiële publicaties van RVO en je adviseur.
