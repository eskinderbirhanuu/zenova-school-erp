/**
 * ZENOVA UI — barrel export.
 *
 * Import from `@/components/ui` for anything shared. New code must use these
 * primitives instead of hand-rolled markup so spacing, radius, colour and
 * interaction states stay identical across the whole product.
 */

// Layout & structure
export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent, CardToolbar } from "./card"
export { PageHeader, crumbsFromPath, type Crumb } from "./page-header"
export { SectionHeader } from "./section-header"
export { Separator } from "./separator"

// Data display
export { DataTable, type Column, type DataTableProps } from "./data-table"
export { Pagination } from "./pagination"
export { MetricCard, MetricGrid, type MetricCardProps } from "./metric-card"
export { KPICard, type KPICardProps } from "./kpi-card"
export { StatCard } from "./stat-card"
export { StatusBadge, MappedStatusBadge } from "./status-badge"
export { Badge, badgeVariants } from "./badge"
export { TrendIndicator } from "./trend-indicator"
export { Progress } from "./progress"

// States
export { EmptyState } from "./empty-state"
export { ErrorState } from "./error-state"
export {
  LoadingState,
  InlineSpinner,
  TableSkeleton,
  CardsSkeleton,
  PageSkeleton,
} from "./loading-state"
export { Skeleton, SkeletonText } from "./skeleton"
export { ErrorFallback } from "./error-fallback"

// Controls
export { Button, buttonVariants, type ButtonProps } from "./button"
export { Input } from "./input"
export { Textarea } from "./textarea"
export { Label } from "./label"
export { Checkbox } from "./checkbox"
export { Switch, SwitchRow } from "./switch"
export { Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectItem } from "./select"
export { SearchInput, ListToolbar, SegmentToggle } from "./toolbar"
export { FormField, FieldGrid, FieldSection } from "./form-field"
export { Form, FormField as RhfFormField } from "./form"

// Overlays
export { Dialog, DialogPortal, DialogOverlay, DialogClose, DialogTrigger, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription } from "./dialog"
export { Sheet, SheetTrigger, SheetClose, SheetContent } from "./sheet"
export { ConfirmDialog } from "./confirm-dialog"
export { Tooltip } from "./tooltip"
export { Tabs } from "./tabs"
export { DropdownMenu } from "./dropdown-menu"
export { Avatar } from "./avatar"
export { Drawer, type DrawerProps, type DrawerSide } from "./drawer"
export { Stepper, type StepperProps, type StepperStep } from "./stepper"
export { Timeline, type TimelineProps, type TimelineItem, type TimelineTone } from "./timeline"
export { QRBlock, type QRBlockProps } from "./qr-block"
export { DigitalCard, type DigitalCardProps } from "./digital-card"
export { ErrorPage, errorPageActionClass, type ErrorPageProps } from "./error-page"
