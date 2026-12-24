import { PHOSPHATE_STATUS_RULES as R } from "@nmi-agro/fdm-calculator/browser"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import { getHelpHref } from "~/lib/manual/help-targets"
import { PHOSPHATE_VERDICT_TEXT } from "./phosphate-format"

const references: { text: string; href: string }[] = [
  {
    text: "van Doorn, M. (2026). Phostering sustainability. Proefschrift, Wageningen University.",
    href: "https://doi.org/10.18174/681704",
  },
  {
    text: "van Doorn, M. et al. (2025). Using the phosphorus saturation degree as a guide for sustainable phosphorus management. Journal of Environmental Management 384, 125617.",
    href: "https://doi.org/10.1016/j.jenvman.2025.125617",
  },
  {
    text: "van Doorn, M. et al. (2024). The phosphorus saturation degree as a universal agronomic and environmental soil P test. Critical Reviews in Environmental Science and Technology 54(5), 385–404.",
    href: "https://doi.org/10.1080/10643389.2023.2240211",
  },
  {
    text: "van Doorn, M. et al. (2026). Phosphorus leaching and runoff risks from non-calcareous sandy soils with a low sorption capacity and high hydrological connectivity. Journal of Environmental Quality 55, e70180.",
    href: "https://doi.org/10.1002/jeq2.70180",
  },
  {
    text: "Schoumans, O.F., van der Salm, C. & Groenendijk, P. (2013). PLEASE: a simple model to determine P losses by leaching. Soil Use and Management 29(S1), 138–146.",
    href: "https://doi.org/10.1111/sum.12008",
  },
  {
    text: "van der Salm, C., van Middelkoop, J.C. & Ehlert, P.A.I. (2017). Changes in soil phosphorus pools of grasslands following 17 yrs of balanced application of manure and fertilizer. Soil Use and Management 33(1), 2–12.",
    href: "https://doi.org/10.1111/sum.12333",
  },
  {
    text: "Handboek Bodem en Bemesting: bodemgericht fosfaatadvies op basis van P-AL.",
    href: "https://www.handboekbodemenbemesting.nl/bemestingsadviezen/fosfaat/bodemgericht-advies-op-basis-van-p-al/",
  },
]

/** The text with only its first letter in lower case, so P-AL and PSD keep their capitals. */
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/**
 * Help dialog explaining why the phosphate balance is read differently from the nitrogen balance:
 * the soil stock decides whether a surplus or a deficit is desirable. Explains the target zone, the
 * three verdicts and their margins and horizons (taken from the calculator rules).
 */
export function PhosphateHelpDialog() {
  return (
    <Dialog>
      <DialogTrigger
        render={
          // No "?" icon: the help link next to the title already carries it (one per screen)
          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
            Hoe lees ik de fosfaatbalans?
          </Button>
        }
      />
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Hoe lees ik de fosfaatbalans?</DialogTitle>
        </DialogHeader>
        <div className="text-muted-foreground space-y-4 text-sm">
          <div className="space-y-1.5">
            <p className="text-foreground font-medium">Fosfaat is een voorraad</p>
            <p>
              Fosfaat verdwijnt niet naar de lucht. Een klein deel spoelt met het grondwater uit
              naar sloot en greppel; wat niet met de oogst wordt afgevoerd of uitspoelt, blijft in
              de bodem. De balans van één jaar verandert de P-AL maar weinig; over meerdere jaren
              bepaalt de balans de voorraad. Daarom telt de vastlegging alleen mee voor die lange
              termijn: het overschot dat nodig is om de fosfaatvoorraad op peil te houden, omdat de
              bodem een deel van het fosfaat vastlegt. Op minerale gronden is dat 20 kg P₂O₅ per ha
              per jaar, afgeleid uit meerjarige proeven waarin de fosfaattoestand gelijk bleef; op
              veen 0. Ook bij een balans van nul daalt de P-AL dus langzaam, en bij een kleine
              positieve balans kan de trend nog dalen.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-foreground font-medium">De streefzone</p>
            <p>
              Elk perceel wordt beoordeeld tegen een streefzone met twee grenzen. De ondergrens is
              landbouwkundig: P-AL {R.p_al_min}, genoeg voor de opbrengst. De bovengrens is de
              milieugrens voor de fosfaatverzadiging (PSD), per perceel berekend uit P-CaCl₂ en de
              gemiddeld hoogste grondwaterstand (zonder P-CaCl₂ geldt 25%). Onder de zone is{" "}
              <strong className="text-foreground">opbouwen</strong> nodig, in de zone{" "}
              <strong className="text-foreground">onderhouden</strong>, erboven{" "}
              <strong className="text-foreground">afbouwen</strong>. In de zone is een negatieve
              balans geen probleem zolang het perceel in de zone blijft.
            </p>
            <p>
              Ligt de PSD boven de milieugrens terwijl P-AL voor de opbrengst op peil is, dan gaat
              het milieu voor: afbouwen kost dan geen opbrengst zolang P-AL boven {R.p_al_min}{" "}
              blijft. Zonder bruikbare PSD (bijvoorbeeld kalkrijk zand) is P-AL {R.p_al_min}–
              {R.p_al_high} de zone en is het oordeel indicatief.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-foreground font-medium">Waar, welke kant, hoe lang</p>
            <p>
              Het oordeel gebruikt de gemiddelde balans van de afgelopen jaren (tot 5 jaar, zodat
              een vruchtwisseling meetelt), min de vastlegging: de netto balans na vastlegging.
              Alleen jaren met geregistreerde bemesting of oogst tellen mee; zonder die gegevens
              gebruikt het oordeel de balans van dit jaar. Precies op de grens komen is niet nodig:
              binnen {R.psd_margin} procentpunt van de PSD-grens of {R.p_al_margin} eenheden P-AL
              telt als bereikt.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {(["good", "attention", "adjust"] as const).map((verdict) => (
                <li key={verdict}>
                  <span className="text-foreground font-medium">
                    {PHOSPHATE_VERDICT_TEXT[verdict].label}
                  </span>
                  : {lowerFirst(PHOSPHATE_VERDICT_TEXT[verdict].description)}.
                </li>
              ))}
            </ul>
            <p>
              Voorbeeld: PSD 26% bij een grens van 20%, P-AL 37 en geen fosfaatbemesting. De PSD
              daalt, maar trager dan {R.reach_horizon} jaar tot de grens: <em>Aandacht</em>. Minder
              bemesten kan niet; alleen meer afvoer versnelt het afbouwen.
            </p>
            <p>
              Het advies noemt de gemiddelde balans die nodig is om het doel op tijd te halen. Is
              daarvoor meer fosfaat nodig dan de fosfaatgebruiksnorm van het perceel, dan staat daar
              een melding bij: de gebruiksnorm geldt op bedrijfsniveau.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-foreground font-medium">Mineralisatie, depositie en uitspoeling</p>
            <p>
              Bij de afbraak van organische stof komt fosfaat vrij. Op veen is dat veel meer en
              hangt het af van de grondwatertrap. Uit de lucht komt jaarlijks ongeveer 0,7 kg P₂O₅
              per ha. Beide tellen mee als aanvoer. Uitspoeling is fosfaat dat opgelost met het
              grondwater naar sloot en greppel stroomt. Het wordt per perceel geschat: het
              neerslagoverschot (mm) neemt fosfaat mee uit het bodemvocht. De concentratie volgt uit
              P-CaCl₂ en de fosfaatverzadiging en neemt af met de diepte; de grondwaterstanden (GHG
              en GLG) bepalen op welke diepte het water stroomt. Uitspoeling is een afvoerpost, net
              als de oogst, en telt ook bij een tekort mee, want ze komt uit de voorraad in de
              bodem. De berekening van fosfaatverliezen is een eerste benadering en wordt nog verder
              ontwikkeld.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-foreground font-medium">Wat niet is meegenomen</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Het vrijkomen van fosfaat bij vernatting van veen (wel een melding).</li>
              <li>
                Afspoeling en erosie: fosfaat dat met water en grond over het oppervlak wegspoelt.
              </li>
            </ul>
            <p>
              De uitkomsten zijn indicatief. Opbrengsten en mestgehalten variëren, waardoor de
              balans van één perceel al gauw 15 tot 25 kg P₂O₅ per ha onzeker is. De fosfaatbalans
              is experimenteel: de rekenregels worden nog met de onderzoekers afgestemd. Feedback is
              welkom via Ondersteuning.
            </p>
          </div>

          <p>
            Hoe de balans, de fosfaattoestand en het oordeel worden berekend, staat in de{" "}
            {/* New tab, like the help link next to the title, so the page keeps its place */}
            <a
              href={getHelpHref("achtergrond-fosfaatbalans")}
              target="_blank"
              rel="noopener"
              className="hover:text-foreground underline underline-offset-4"
            >
              achtergrond bij de fosfaatbalans
              <span className="sr-only"> (opent in een nieuw tabblad)</span>
            </a>
            .
          </p>

          <div className="space-y-1.5">
            <p className="text-foreground font-medium">Bronnen</p>
            <ul className="space-y-1.5 text-xs">
              {references.map((reference) => (
                <li key={reference.href}>
                  <a
                    href={reference.href}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-foreground underline"
                  >
                    {reference.text}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
