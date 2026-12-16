import { FlexRender, type Row, RowSelectionState, useTable } from "@tanstack/react-table"
import { cn } from "cn"
import fuzzysort from "fuzzysort"
import { ChevronDown, Plus } from "lucide-react"
import { useEffect, useMemo, useState, useRef } from "react"
import { NavLink, useNavigate, useParams } from "react-router"
import type { DrainageOptions } from "~/components/blocks/drainage/format"
import { useFieldFilterStore } from "@/app/store/field-filter"
import { useFieldSelectionStore } from "@/app/store/field-selection"
import { dataTableRowCN, dataTableStickyCellCN } from "~/components/blocks/data-table/row"
import { DrainageFormDialog } from "~/components/blocks/drainage/drainage-form"
import { FieldFilterToggle } from "~/components/custom/field-filter-toggle"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Input } from "~/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { useIsMobile } from "~/hooks/use-mobile"
import type { buildColumns, FieldExtended } from "./columns"
import { fieldsTableFeatures } from "./table-features"

interface DataTableProps<TData extends FieldExtended> {
  columns: ReturnType<typeof buildColumns>
  data: TData[]
  canAddItem: boolean
  /** To add a drainage to the selected fields; without it, the option is left out. */
  drainage?: { options: DrainageOptions; defaultDate: string }
}

export function DataTable<TData extends FieldExtended>({
  columns,
  data,
  canAddItem,
  drainage,
}: DataTableProps<TData>) {
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  // The fields the drainage dialog adds to, fixed when it opens
  const [drainageFor, setDrainageFor] = useState<{ b_id: string; b_name: string }[] | null>(null)
  const [columnVisibility, setColumnVisibility] = useKeyedState<boolean, Record<string, boolean>>(
    isMobile,
    (mobile): Record<string, boolean> =>
      // Drainage is hidden until chosen under Bekijk
      mobile
        ? { a_som_loi: false, b_soiltype_agr: false, b_area: false, drainage: false }
        : { drainage: false },
  )
  const fieldIds = useFieldSelectionStore((state) => state.fieldIds)
  const setFieldIds = useFieldSelectionStore((state) => state.setFieldIds)
  const syncFarm = useFieldSelectionStore((state) => state.syncFarm)
  const fieldFilter = useFieldFilterStore()

  const rowSelection = useMemo(
    () => Object.fromEntries(fieldIds.map((id) => [id, true])) as RowSelectionState,
    [fieldIds],
  )

  const params = useParams()
  const b_id_farm = params.b_id_farm
  const calendar = params.calendar

  const fieldFilterSyncFarm = fieldFilter.syncFarm
  useEffect(() => {
    if (b_id_farm) {
      syncFarm(b_id_farm)
      fieldFilterSyncFarm(b_id_farm)
    }
  }, [b_id_farm, syncFarm, fieldFilterSyncFarm])

  const handleRowClick = (
    row: Row<typeof fieldsTableFeatures, FieldExtended>,
    event: React.MouseEvent<HTMLTableRowElement>,
  ) => {
    // Ignore clicks on interactive elements inside the row
    const isInteractive = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false
      return !!target.closest(
        'a,button,input,label,select,textarea,[role="button"],[role="link"],[role="checkbox"],[data-prevent-row-click="true"]',
      )
    }

    if (isInteractive(event.target)) {
      // If a link was clicked, let the default navigation happen
      return
    }

    document.getSelection()?.removeAllRanges()

    row.getToggleSelectedHandler()({
      ...event,
      target: { checked: !row.getIsSelected() },
    })
  }

  const memoizedData = useMemo(() => {
    return data.map((item) => ({
      ...item,
      searchTarget: `${item.b_name} ${item.cultivations.map((c) => c.b_lu_name).join(" ")} ${item.fertilizers.map((f) => f.p_name_nl).join(" ")} ${item.b_soiltype_agr}`,
    }))
  }, [data])

  const table = useTable({
    data: memoizedData,
    features: fieldsTableFeatures,
    columns,
    getRowId: (row) => row.b_id,
    onColumnVisibilityChange: setColumnVisibility,
    onGlobalFilterChange: (fn) => {
      const result = typeof fn === "function" ? fn(fieldFilter) : fn
      // Ensure we are dealing with the store object structure before updating
      const newSearchTerms = typeof result === "string" ? result : result?.searchTerms
      if ((newSearchTerms ?? "") !== fieldFilter.searchTerms) {
        fieldFilter.setSearchTerms(newSearchTerms ?? "")
      }
    },
    onRowSelectionChange: (fn) => {
      const selection = typeof fn === "function" ? fn(rowSelection) : fn
      setFieldIds(Object.keys(selection).filter((k) => selection[k]))
    },
    globalFilterFn: (row, _columnId, { searchTerms }) => {
      if (searchTerms === "") return true
      const result = fuzzysort.go(searchTerms, [(row.original as any).searchTarget])
      return result.length > 0
    },
    state: {
      columnVisibility,
      globalFilter: fieldFilter,
      rowSelection: rowSelection,
    },
  })

  const selectedRows = table.getFilteredSelectedRowModel().rows
  const selectedFieldIds = selectedRows.map((row) => row.original.b_id)
  const fertilizerHref = `/farm/${b_id_farm}/${calendar}/field/fertilizer?fieldIds=${selectedFieldIds.map(encodeURIComponent).join(",")}`

  const isFertilizerButtonDisabled = selectedFieldIds.length === 0
  const fertilizerTooltipContent = isFertilizerButtonDisabled
    ? "Selecteer één of meerdere percelen om bemesting toe te voegen"
    : "Bemesting toevoegen aan geselecteerde percelen"

  const tableScrollContainerRef = useRef<HTMLDivElement>(null)

  // Whether the sticky table cells on the left and right may be in a stuck state.
  const [stuck, setStuck] = useState({ left: false, right: false })

  // Add scroll and resize listeners to the scroll container of the table which will
  // adjust the styles of sticky cells.
  useEffect(() => {
    const table = tableScrollContainerRef.current?.querySelector("table")
    const scroller = table?.parentElement
    if (!table || !scroller) return

    const update = () => {
      const left = scroller.scrollLeft > 0
      const right = Math.ceil(scroller.scrollLeft + scroller.clientWidth) < scroller.scrollWidth
      setStuck((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
    }

    update()
    scroller.addEventListener("scroll", update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    observer.observe(table)
    return () => {
      scroller.removeEventListener("scroll", update)
      observer.disconnect()
    }
  }, [])

  const isCellStuck = (columnId: string) =>
    (columnId === "select" && stuck.left) || (columnId === "actions" && stuck.right)

  return (
    <div className="flex h-full w-full flex-col">
      <div className="bg-background sticky top-0 z-10 flex flex-col items-center gap-2 py-4 sm:flex-row">
        <Input
          placeholder="Zoek op naam, gewas of meststof"
          value={fieldFilter.searchTerms ?? ""}
          onChange={(event) => fieldFilter.setSearchTerms(event.target.value)}
          className="w-full sm:w-auto sm:flex-grow"
        />
        <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:w-auto sm:justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline">
                  Bekijk
                  <ChevronDown className="ml-2 h-4 w-4" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              {table
                .getAllColumns()
                .filter((column) => column.getCanHide())
                .map((column) => {
                  const columnNames: Record<string, string> = {
                    b_name: "Naam",
                    cultivations: "Gewassen",
                    fertilizerApplications: "Bemesting",
                    bcs: "BodemConditieScore",
                    d_n_supply_base: "NLV",
                    a_som_loi: "Organische stof",
                    b_soiltype_agr: "Bodemtype",
                    b_area: "Oppervlakte",
                    b_bufferstrip: "Bufferstrook",
                    drainage: "Drainage",
                  }
                  return (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      className="capitalize"
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) => column.toggleVisibility(!!value)}
                    >
                      {columnNames[column.id] ?? column.id}
                    </DropdownMenuCheckboxItem>
                  )
                })}
            </DropdownMenuContent>
          </DropdownMenu>
          <FieldFilterToggle />
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                render={
                  // On a phone, this sits in the Toevoegen menu
                  <div className={cn("hidden", canAddItem && "sm:block")}>
                    {isFertilizerButtonDisabled ? (
                      <Button disabled={isFertilizerButtonDisabled}>
                        <Plus className="mr-2 h-4 w-4" />
                        Bemesting
                      </Button>
                    ) : (
                      <NavLink to={fertilizerHref}>
                        <Button>
                          <Plus className="mr-2 h-4 w-4" />
                          Bemesting
                        </Button>
                      </NavLink>
                    )}
                  </div>
                }
              />
              <TooltipContent>
                <p>{fertilizerTooltipContent}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          {canAddItem && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    <span>Toevoegen</span>
                    <ChevronDown className="ml-1 h-4 w-4" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    {selectedFieldIds.length === 0
                      ? "Selecteer eerst percelen in de tabel"
                      : `Voor ${selectedFieldIds.length === 1 ? "1 geselecteerd perceel" : `${selectedFieldIds.length} geselecteerde percelen`}`}
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    className="sm:hidden"
                    disabled={selectedFieldIds.length === 0}
                    onClick={() => navigate(fertilizerHref)}
                  >
                    <span>Bemesting</span>
                  </DropdownMenuItem>
                  {drainage && (
                    <DropdownMenuItem
                      disabled={selectedFieldIds.length === 0}
                      onClick={() =>
                        setDrainageFor(
                          selectedRows.map((row) => ({
                            b_id: row.original.b_id,
                            b_name: row.original.b_name,
                          })),
                        )
                      }
                    >
                      <span>Drainage</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="sm:hidden" />
                <DropdownMenuItem className="sm:hidden" onClick={() => navigate("./new")}>
                  <span>Nieuw perceel</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                render={
                  <NavLink to={"./new"} className={cn("hidden", canAddItem && "sm:inline-flex")}>
                    <Button>
                      <Plus className="mr-2 h-4 w-4" />
                      Nieuw perceel
                    </Button>
                  </NavLink>
                }
              />
              <TooltipContent>
                <p>Voeg een nieuw perceel toe</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
      {drainage && drainageFor && drainageFor.length > 0 && (
        <DrainageFormDialog
          open
          onOpenChange={(open) => !open && setDrainageFor(null)}
          mode="add"
          options={drainage.options}
          defaultStart={drainage.defaultDate}
          forFields={drainageFor}
          action={`/farm/${b_id_farm}/${calendar}/field/${drainageFor[0].b_id}/drainage`}
        />
      )}
      <div
        ref={tableScrollContainerRef}
        className="relative grow overflow-x-auto rounded-md border"
      >
        <Table>
          <TableHeader className="bg-background sticky top-0 z-10">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      data-stuck={isCellStuck(header.column.id) ? "" : undefined}
                      className={cn("transition-colors", {
                        "data-stuck:bg-background sticky left-0 z-10":
                          header.column.id === "select",
                        "data-stuck:bg-background sticky right-0 z-10":
                          header.column.id === "actions",
                      })}
                    >
                      <FlexRender header={header} />
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  onClick={(event) => handleRowClick(row, event)}
                  className={dataTableRowCN(row)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      data-stuck={isCellStuck(cell.column.id) ? "" : undefined}
                      className={cn({
                        [`${dataTableStickyCellCN(row)} sticky left-0 z-10`]:
                          cell.column.id === "select",
                        [`${dataTableStickyCellCN(row)} sticky right-0 z-10`]:
                          cell.column.id === "actions",
                      })}
                    >
                      <FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  Geen resultaten.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
