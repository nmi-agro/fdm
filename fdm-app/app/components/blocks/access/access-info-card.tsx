import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card"

export interface AccessVerificationProvider {
  principal_id: string
  display_name: string
  verified_at: Date
  verification_id: string
}

export const AccessInfoCard = () => {
  return (
    <Card aria-labelledby="access-roles-title" aria-describedby="access-roles-description">
      <CardHeader>
        <CardTitle id="access-roles-title">Hoe werkt toegang tot een bedrijf?</CardTitle>
      </CardHeader>
      <CardContent>
        <p id="access-roles-description" className="text-muted-foreground text-sm">
          Bij het beheren van de toegang tot een bedrijf, zijn er verschillende rollen die
          toegewezen kunnen worden. Hieronder een overzicht van deze rollen en hun bevoegdheden:
        </p>
        {/* One role per entry: its name, then what it may do */}
        <dl className="mt-4 space-y-3 text-sm">
          <div className="space-y-0.5">
            <dt className="text-foreground font-medium">Eigenaar</dt>
            <dd className="text-muted-foreground text-pretty">
              Deze rol heeft volledige toegang tot het bedrijf. Eigenaren kunnen gebruikers
              uitnodigen, hun rol aanpassen en gebruikers verwijderen. Ze kunnen alle gegevens
              bekijken en bewerken.
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-foreground font-medium">Adviseur</dt>
            <dd className="text-muted-foreground text-pretty">
              Adviseurs hebben toegang tot alle gegevens en kunnen deze bewerken. Ze kunnen echter
              geen gebruikers uitnodigen, rollen aanpassen of gebruikers verwijderen.
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-foreground font-medium">Onderzoeker</dt>
            <dd className="text-muted-foreground text-pretty">
              Onderzoekers hebben leesrechten tot alle gegevens. Ze kunnen geen gegevens wijzigen en
              geen gebruikers beheren.
            </dd>
          </div>
        </dl>
        <p className="text-muted-foreground mt-4 text-sm">
          <b className="text-foreground font-medium">Let op:</b> Een bedrijf heeft minimaal één{" "}
          <i>Eigenaar</i> nodig.
        </p>
        {/* FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
        <br />
        <p className="text-muted-foreground text-sm">
          <b>Geverifieerd bedrijf:</b> Een bedrijf wordt geverifieerd zodra u met eHerkenning
          minimaal één perceel ophaalt bij RVO en het KvK-nummer daarvan overeenkomt met het
          KvK-nummer van dit bedrijf. Verwijdert u de enige gebruiker die dit bedrijf zo heeft
          geverifieerd, dan verliest het bedrijf de geverifieerde status.
        </p>
        */}
      </CardContent>
    </Card>
  )
}
