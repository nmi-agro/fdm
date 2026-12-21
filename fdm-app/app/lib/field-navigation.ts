export function getFieldNavigationItems(
  b_id_farm: string,
  calendar: string,
  b_id: string,
  hasDeletePermission: boolean = false,
) {
  const items = [
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}`,
      title: "Overzicht",
      segment: "",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/cultivation`,
      title: "Gewassen",
      segment: "cultivation",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/fertilizer`,
      title: "Bemesting",
      segment: "fertilizer",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/soil`,
      title: "Bodem",
      segment: "soil",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/drainage`,
      title: "Drainage",
      segment: "drainage",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/bcs`,
      title: "BodemConditieScore",
      segment: "bcs",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/grazing`,
      title: "Beweiding",
      segment: "grazing",
    },
    {
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/settings`,
      title: "Gegevens",
      segment: "settings",
    },
  ]

  if (hasDeletePermission) {
    items.push({
      to: `/farm/${b_id_farm}/${calendar}/field/${b_id}/delete`,
      title: "Verwijderen",
      segment: "delete",
    })
  }

  return items
}
