---
title: Rapporten
description: Maak een rapport van je bedrijf per teeltjaar, zoals het bemestingsplan, als PDF en JSON, en deel het met een organisatie zonder toegang te geven.
section: Resultaten
order: 5
updated: 2026-12-01
aliases:
  - bemestingsplan
inApp:
  - Rapporten
routes:
  - farm.$b_id_farm.reports*
  - farm.$b_id_farm.bemestingsplan*
  - api.report.download.*
  - organization.$slug.reports*
watch:
  - fdm-app/app/components/blocks/reports/**
keywords:
  - rapport
  - bemestingsplan
  - PDF
  - JSON
  - mestplan
  - rapport delen
  - intrekken
related:
  - gebruiksruimte
  - bemestingsadvies
---

Een rapport is een momentopname van je bedrijf voor één teeltjaar: zo was het op de dag dat je het maakte. Je bewaart het als PDF, bijvoorbeeld om mee te geven aan een teler of controleur, en als JSON voor andere software. Je kunt een rapport ook delen met een organisatie, zonder dat die je bedrijf kan zien. Voor nu is er één soort rapport: het bemestingsplan. Heb je nog geen bemestingen ingevoerd? Laat dan [Gerrit](/manual/gerrit) een plan voorstellen.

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

Ben je lid van een organisatie, kies die dan in de zijbalk en ga naar **Rapporten**. Daar staan de rapporten die bedrijven met de organisatie hebben gedeeld, met de datum van de momentopname. Filter op soort rapport, teeltjaar of groep; bekijk de PDF of download de PDF of JSON. Een ingetrokken of vervangen rapport blijft in de lijst staan, zonder inhoud.

De naam van het bedrijf is geen link: je organisatie heeft alleen het rapport, niet het bedrijf. Je kunt een bedrijf dat een rapport deelt wel in een groep zetten bij **Groepen**; de groep geeft geen toegang tot het bedrijf. Trekt het bedrijf zijn laatste rapport in, dan gaat het uit de groepen van je organisatie.

Het bemestingsplan is gebaseerd op de gegevens die je zelf hebt ingevoerd en de regels op het moment van maken. De eindverantwoordelijkheid ligt bij de teler.

> De gebruiksnormen in {{appName}} zijn indicatief en alleen bedoeld ter informatie. Raadpleeg voor de definitieve normen en je verantwoording altijd de officiële publicaties van RVO en je adviseur.
