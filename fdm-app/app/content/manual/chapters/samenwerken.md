---
title: Samenwerken
description: Geef je adviseur, een collega of een organisatie toegang tot je bedrijf, kies de juiste rol en werk samen in organisaties.
section: Samenwerken en account
order: 1
updated: 2026-12-18
inApp:
  - Instellingen
  - Toegang
routes:
  - farm.$b_id_farm.settings.access.tsx
  - farm.create.$b_id_farm.$calendar.access.tsx
  - organization*
watch:
  - fdm-app/app/components/blocks/access/**
  - fdm-app/app/components/blocks/organization/**
  - fdm-app/app/components/blocks/farm-groups/**
keywords:
  - toegang geven
  - adviseur uitnodigen
  - rollen
  - organisatie
related:
  - bedrijf-aanmaken
  - account
---

Je hoeft een bedrijf niet alleen te beheren. Je kunt je adviseur, een collega of een hele organisatie toegang geven. De rol die je iemand geeft, bepaalt wat diegene mag. Wil een organisatie alleen één document, zoals je bemestingsplan? Deel dan een rapport in plaats van toegang te geven.

|                     | Toegang                                  | Rapporten                                 |
| ------------------- | ---------------------------------------- | ----------------------------------------- |
| Wat de ander krijgt | Het bedrijf zelf: meekijken of meewerken | Eén document                              |
| Welke gegevens      | Alles van het bedrijf, alle jaren        | Alleen wat in het rapport staat           |
| Wanneer             | Live, ook latere wijzigingen             | Zoals het was op de datum van het rapport |
| Hoe lang            | Tot de rol wordt verwijderd              | Tot je het rapport intrekt                |
| Wat je doet         | Toegang geven, uitnodigen                | Indienen bij een uitvraag, intrekken      |

Toegang regel je hieronder; rapporten dien je in bij een uitvraag (zie [Rapporten](/manual/rapporten#indienen)). Heb je rapporten ingediend, dan staat bij **Toegang** hoeveel, met een link naar **Rapporten**.

## Rollen bij een bedrijf {#rollen}

| Rol             | Wat mag je?                                                                                | Voor wie?                                   |
| --------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- |
| **Eigenaar**    | Alles bekijken en wijzigen, mensen uitnodigen, rollen aanpassen en het bedrijf verwijderen | Meestal de teler zelf                       |
| **Adviseur**    | Alles bekijken en wijzigen, maar geen mensen beheren                                       | De adviseur die het bedrijf bijhoudt        |
| **Onderzoeker** | Alleen bekijken                                                                            | Onderzoekers en beleidsmakers die meekijken |

Een bedrijf heeft altijd minstens één eigenaar.

## Iemand toegang geven {#toegang}

1. Open het bedrijf, ga naar **Instellingen** en kies **Toegang**. Alleen een eigenaar kan dit.
2. Zoek de persoon of organisatie onder **Zoek naar een gebruiker of organisatie**. Heeft diegene nog geen account? Typ dan het e-mailadres; er gaat een uitnodiging naartoe.
3. Kies de rol en klik op **Uitnodigen**.

![Toegang tot een bedrijf delen met een gebruiker of organisatie](screenshot:toegang-delen)

De ander ziet de uitnodiging op **Mijn bedrijven** en klikt op **Accepteren**. Wil je iemand later een andere rol geven of de toegang intrekken? Dat doe je in de lijst **Wie heeft toegang**. Wat elke rol mag, staat ernaast onder **Hoe werkt toegang tot een bedrijf?**; op een smal scherm staat dat onder de lijst.

Een organisatie kan kiezen welke rollen ze aanneemt en welke rol standaard gekozen staat (zie [Welke rollen je organisatie aanneemt](#rollen-organisatie)). Kies je zo'n organisatie, dan staat haar standaardrol al gekozen. Rollen die ze niet aanneemt, staan grijs; beweeg erover om te zien waarom. Neemt de organisatie geen enkele rol aan, dan kun je haar niet uitnodigen en staat dat onder het zoekveld. Vraagt ze om een rapport, dan kun je dat wel indienen (zie [Rapporten](/manual/rapporten#indienen)).

## Organisaties {#organisaties}

Werk je met meerdere mensen aan meerdere bedrijven, bijvoorbeeld als adviesbureau, studieclub of overheid? Maak dan een organisatie aan. Je geeft een bedrijf dan toegang aan de hele organisatie in plaats van aan elke collega apart.

1. Ga via je naam onderaan de zijbalk naar **Organisaties** en klik op **Nieuwe organisatie**.
2. Vul de **Naam organisatie**, een **Organisatie ID** (alleen kleine letters, cijfers en streepjes) en een korte **Beschrijving** in. Een logo is optioneel.
3. Kies onder **Rollen die bedrijven uw organisatie mogen geven** welke rollen je organisatie aanneemt, en bij **Standaardrol** welke rol al gekozen staat als een bedrijf je organisatie uitnodigt. Standaard staan **Adviseur** en **Onderzoeker** aan, **Eigenaar** uit, en is **Adviseur** de standaardrol; je kunt dit later aanpassen (zie [Welke rollen je organisatie aanneemt](#rollen-organisatie)).
4. Klik op **Aanmaken**.
5. Ga naar **Leden** en nodig collega's uit met hun e-mailadres en een rol: **Eigenaar**, **Beheerder** of **Lid**.

Eigenaren en beheerders kunnen leden uitnodigen, rollen aanpassen en de instellingen wijzigen.

Een vinkje achter de naam van een organisatie betekent dat de beheerder van {{appName}} de organisatie heeft geverifieerd. Je ziet het vinkje overal waar de organisatie staat, bijvoorbeeld bij **Toegang**, bij het delen van een rapport en bij een uitvraag. Wil je je organisatie laten verifiëren, klik dan bij **Uitvragen** van je organisatie op **Verificatie aanvragen**.

## Welke rollen je organisatie aanneemt {#rollen-organisatie}

Met een rol bij een bedrijf ziet je organisatie alle gegevens van dat bedrijf, en met **Adviseur** of **Eigenaar** kan ze ze ook wijzigen. Niet elke organisatie wil dat. Daarom kies je zelf welke rollen bedrijven je organisatie mogen geven.

1. Kies in de zijbalk je organisatie en ga naar **Instellingen**.
2. Zet onder **Toegang van bedrijven** de rollen aan die je organisatie aanneemt. Zet je ze allemaal uit, dan kunnen bedrijven je organisatie geen toegang meer geven, maar wel rapporten met haar delen.
3. Kies bij **Standaardrol** de rol die al gekozen staat als een bedrijf je organisatie uitnodigt. Het bedrijf kan nog een andere rol kiezen die je organisatie aanneemt. Neemt je organisatie maar één rol aan, dan is dat de standaardrol.
4. Klik op **Opslaan**.

Rollen die je organisatie al heeft, blijven staan. De bedrijven waar je organisatie een rol heeft die ze niet meer aanneemt, staan onder de rollen. Wil je zo'n rol niet houden, klik dan op **Rol opgeven**; je organisatie ziet het bedrijf daarna niet meer. Is je organisatie de enige eigenaar van het bedrijf, dan kan dat niet. Je kunt de eigenaar van het bedrijf ook vragen je organisatie een andere rol te geven. Een uitnodiging voor een rol die je organisatie niet meer aanneemt, kun je niet accepteren.

Alleen eigenaren en beheerders van de organisatie kunnen dit aanpassen.

## Overzichten voor organisaties {#overzichten}

Kies je in de zijbalk een organisatie, dan krijg je overzichten over alle bedrijven waar de organisatie toegang toe heeft, per jaar:

- **Bedrijven**: alle bedrijven met eigenaar, gewassen, gebruikte meststoffen en oppervlakte.
- **Balans**: de stikstof-, organische-stof- en fosfaatbalans over alle bedrijven, en per bedrijf de afwijking van het gemiddelde.
- **Indicatoren**: de BLN3-bodemkwaliteit over alle bedrijven, ook op de kaart.
- **Maatregelen**: welke bodemmaatregelen er op welke bedrijven worden genomen.

Bedrijven die alleen een rapport met de organisatie delen, staan niet in deze overzichten. Hun rapporten vind je bij **Rapporten** (zie [Rapporten van je organisatie](/manual/rapporten#organisatie)). Wil je organisatie een rapport van veel bedrijven tegelijk, plaats dan een uitvraag (zie [Uitvragen van je organisatie](/manual/rapporten#uitvragen-organisatie)).

Dit is vooral handig voor adviseurs die hun klanten willen vergelijken, en voor beleidsmakers en onderzoekers die een groep bedrijven volgen.
