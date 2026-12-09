export const importColumnMappingStyles = {
  root: "flex min-w-0 flex-col gap-3",
  legend: "mb-1 flex flex-col gap-0.5",
  title: "text-sm font-medium",
  // Which columns are required decides whether the import works: in the info colour of the mapping hint beside Bank
  hint: "text-sm text-info-text",
  tableWrap: "overflow-x-auto rounded-xl border border-border",
  table: "w-full border-collapse text-sm",
  headCell: "min-w-40 border-r border-border-subtle p-2 text-left align-top font-normal last:border-r-0",
  columnName: "mb-1.5 block truncate text-xs text-muted-foreground",
  row: "border-t border-border-subtle",
  cell: "max-w-52 truncate border-r border-border-subtle px-3 py-2 last:border-r-0",
  // Date format and decimal separator side by side, as wide as the Settings' other half-width fields
  formats: "grid gap-4 sm:grid-cols-2",
  error: "text-sm text-destructive",
};
