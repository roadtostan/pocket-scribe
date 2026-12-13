import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  CircleDollarSign,
  ExternalLink,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Unlink,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useFinance } from '@/context/FinanceContext';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  compareTripItemsBySchedule,
  formatCurrency,
  getBookingPaymentStatus,
  sortTripItemsBySchedule,
  summarizeBookingPayments,
  validateBookingAmounts,
  type BookingPaymentStatus,
} from './travelUtils';
import { loadAvailableExpenses } from './travelService';
import {
  bookingCategories,
  type AvailableExpense,
  type LinkedExpense,
  type Trip,
  type TripBooking,
  type TripBookingItem,
  type TripDay,
  type TripItem,
} from './types';

export interface BookingDraft {
  name: string;
  category: string;
  supplier: string;
  booking_date: string;
  total_price: number;
  expected_deposit_amount: number | null;
  payment_arrangement: 'full' | 'split';
  notes: string;
  reference_number: string;
  receipt_url: string;
}

export interface ExpenseLinkDraft {
  transaction_id: string;
  booking_id: string | null;
  trip_item_id: string | null;
  payment_stage: 'direct' | 'deposit' | 'balance' | null;
}

interface TravelBookingsProps {
  trip: Trip;
  bookings: TripBooking[];
  bookingItems: TripBookingItem[];
  items: TripItem[];
  days: TripDay[];
  expenses: LinkedExpense[];
  ownedBookIds: string[];
  userId: string;
  onSaveBooking: (draft: BookingDraft, itemIds: string[], booking?: TripBooking) => Promise<void>;
  onDeleteBooking: (bookingId: string) => Promise<void>;
  onLinkExpense: (draft: ExpenseLinkDraft) => Promise<void>;
  onUnlinkExpense: (linkId: string) => Promise<void>;
}

const emptyBooking: BookingDraft = {
  name: '', category: 'hotel', supplier: '', booking_date: '', total_price: 0,
  expected_deposit_amount: null, payment_arrangement: 'full', notes: '', reference_number: '', receipt_url: '',
};

const stageLabels: Record<'deposit' | 'balance' | 'direct', string> = {
  deposit: 'Deposit',
  balance: 'Balance',
  direct: 'Direct',
};

const stageStyles: Record<'deposit' | 'balance' | 'direct', string> = {
  deposit: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  balance: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  direct: 'bg-muted text-muted-foreground',
};

type BookingFilter = 'all' | BookingPaymentStatus;

const bookingFilters: Array<{ value: BookingFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partial' },
  { value: 'deposit-paid', label: 'Deposit paid' },
  { value: 'overpaid', label: 'Overpaid' },
  { value: 'paid', label: 'Paid' },
];

const bookingStatusPriority: Record<BookingPaymentStatus, number> = {
  unpaid: 0,
  partial: 1,
  'deposit-paid': 2,
  overpaid: 3,
  paid: 4,
};

const bookingStatusMeta: Record<BookingPaymentStatus, {
  label: string;
  icon: LucideIcon;
  badge: string;
  accent: string;
  bar: string;
  dot: string;
}> = {
  unpaid: {
    label: 'Unpaid',
    icon: CircleDashed,
    badge: 'bg-muted text-muted-foreground',
    accent: 'border-l-muted-foreground/30',
    bar: 'bg-muted-foreground/40',
    dot: 'bg-muted-foreground/40',
  },
  partial: {
    label: 'Partially paid',
    icon: PiggyBank,
    badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    accent: 'border-l-amber-500/70',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  'deposit-paid': {
    label: 'Deposit paid',
    icon: CircleDollarSign,
    badge: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    accent: 'border-l-sky-500/70',
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
  },
  paid: {
    label: 'Paid',
    icon: CheckCircle2,
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    accent: 'border-l-emerald-500/70',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
  overpaid: {
    label: 'Overpaid',
    icon: AlertTriangle,
    badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
    accent: 'border-l-rose-500/70',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
  },
};

interface BookingCardProps {
  booking: TripBooking;
  summary: ReturnType<typeof summarizeBookingPayments>;
  status: BookingPaymentStatus;
  linkedExpenses: LinkedExpense[];
  linkedItemNames: string[];
  items: TripItem[];
  isMobile: boolean;
  canRecordPayment: boolean;
  onEdit: (booking: TripBooking) => void;
  onDelete: (booking: TripBooking) => void;
  onRecordPayment: (booking: TripBooking) => void;
  onOpenLinkDialog: (booking: TripBooking) => void;
  onUnlink: (expense: LinkedExpense) => void;
}

const BookingCard = ({
  booking,
  summary,
  status,
  linkedExpenses,
  linkedItemNames,
  items,
  isMobile,
  canRecordPayment,
  onEdit,
  onDelete,
  onRecordPayment,
  onOpenLinkDialog,
  onUnlink,
}: BookingCardProps) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [paymentsOpen, setPaymentsOpen] = useState<boolean | null>(null);
  const paymentsExpanded = paymentsOpen ?? !isMobile;

  const meta = bookingStatusMeta[status];
  const StatusIcon = meta.icon;
  const total = Number(booking.total_price);
  const paidRatio = total > 0 ? Math.min(summary.paid / total, 1) : 1;
  const paidPercent = Math.round(paidRatio * 100);
  const deposit = booking.expected_deposit_amount === null ? null : Number(booking.expected_deposit_amount);
  const depositTarget = booking.payment_arrangement === 'split'
    && deposit !== null
    && deposit > 0
    && deposit < total
    ? deposit
    : null;
  const depositReached = depositTarget !== null && summary.paid >= depositTarget;
  const depositShortfall = depositTarget !== null ? Math.max(0, depositTarget - summary.paid) : 0;
  const depositRatio = depositTarget !== null && total > 0 ? depositTarget / total : null;
  const bookingDateLabel = booking.booking_date ? format(parseISO(booking.booking_date), 'd MMM yyyy') : null;
  const metadata = [booking.supplier, bookingDateLabel].filter(Boolean).join(' · ');
  const settled = status === 'paid' || status === 'overpaid';
  const primaryLabel = status === 'paid' ? 'Paid in full' : status === 'overpaid' ? 'Overpaid by' : 'Remaining';
  const primaryAmount = status === 'paid' ? total : status === 'overpaid' ? summary.paid - total : summary.remaining;
  const primaryClass = status === 'paid'
    ? 'text-emerald-700 dark:text-emerald-400'
    : status === 'overpaid'
      ? 'text-rose-700 dark:text-rose-400'
      : status === 'partial'
        ? 'text-amber-700 dark:text-amber-400'
        : status === 'deposit-paid'
          ? 'text-sky-700 dark:text-sky-400'
          : 'text-foreground';

  const paymentItems = linkedExpenses.length ? (
    <ul className="mt-2 divide-y divide-border/60">
      {linkedExpenses.map((expense) => {
        const activity = items.find((candidate) => candidate.id === expense.trip_item_id);
        return (
          <li key={expense.id} className="flex flex-wrap items-start justify-between gap-2 py-2 first:pt-1 last:pb-0">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm">{expense.description || expense.category_name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>{expense.date}</span>
                {expense.payment_stage && (
                  <span className={`rounded-sm px-1.5 py-0.5 text-[11px] font-medium ${stageStyles[expense.payment_stage]}`}>
                    {stageLabels[expense.payment_stage]}
                  </span>
                )}
                {activity && <span>· {activity.name}</span>}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-sm font-medium">{formatCurrency(expense.amount)}</span>
              <Button variant="ghost" size="icon" aria-label={`Unlink ${expense.description || expense.category_name}`} onClick={() => onUnlink(expense)}>
                <Unlink className="h-4 w-4 text-muted-foreground" />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  ) : (
    <p className="mt-2 text-xs text-muted-foreground">No actual payment linked yet.</p>
  );

  return (
    <article className={`space-y-4 rounded-md border border-l-4 p-4 ${meta.accent}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-semibold">{booking.name}</h3>
            <span className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium ${meta.badge}`}>
              <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {meta.label}
            </span>
          </div>
          {metadata && <p className="mt-1 truncate text-sm text-muted-foreground">{metadata}</p>}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={`Edit ${booking.name}`} onClick={() => onEdit(booking)}><Pencil className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" aria-label={`Delete ${booking.name}`} onClick={() => onDelete(booking)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
        </div>
      </div>

      <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen} className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">{primaryLabel}</p>
              <p className={`mt-0.5 text-xl font-semibold tabular-nums ${primaryClass}`}>{formatCurrency(primaryAmount)}</p>
            </div>
            {!settled && <p className="text-sm font-medium tabular-nums text-muted-foreground">{paidPercent}% paid</p>}
          </div>
          {!settled && (
            <div className="relative">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={paidPercent}
                aria-label={`Payment progress for ${booking.name}`}
                className="h-1.5 overflow-hidden rounded-full bg-muted"
              >
                <div className={`h-full rounded-full transition-[width] ${meta.bar}`} style={{ width: `${paidRatio * 100}%` }} />
              </div>
              {depositRatio !== null && depositRatio > 0 && depositRatio < 1 && (
                <span
                  className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-foreground/50"
                  style={{ left: `${depositRatio * 100}%` }}
                  aria-hidden="true"
                />
              )}
            </div>
          )}
          {depositTarget !== null && !depositReached && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Deposit {formatCurrency(depositTarget)} · {formatCurrency(depositShortfall)} short
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => onRecordPayment(booking)} disabled={!canRecordPayment}><Plus className="mr-2 h-4 w-4" /> Record payment</Button>
          <CollapsibleTrigger asChild>
            <Button size="sm" variant="ghost" className="gap-1.5">
              Details
              <ChevronDown className={`h-4 w-4 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </Button>
          </CollapsibleTrigger>
        </div>

        <CollapsibleContent className="space-y-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">Category</dt><dd className="capitalize">{booking.category}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Payment plan</dt><dd>{booking.payment_arrangement === 'split' ? 'Deposit + balance' : 'Full payment'}</dd></div>
            {booking.reference_number && <div className="min-w-0"><dt className="text-xs text-muted-foreground">Reference</dt><dd className="truncate">{booking.reference_number}</dd></div>}
            <div><dt className="text-xs text-muted-foreground">Total</dt><dd className="tabular-nums">{formatCurrency(total)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Paid</dt><dd className="tabular-nums">{formatCurrency(summary.paid)}</dd></div>
          </dl>
          {depositTarget !== null && (
            <p className="text-xs text-muted-foreground">
              Deposit target {formatCurrency(depositTarget)} · {depositReached ? 'reached' : `${formatCurrency(depositShortfall)} short`}
            </p>
          )}
          {linkedItemNames.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Linked itinerary activities</p>
              <div className="flex flex-wrap gap-1.5">
                {linkedItemNames.map((name) => <span key={name} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{name}</span>)}
              </div>
            </div>
          )}
          {booking.notes && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
              <p className="text-sm text-muted-foreground">{booking.notes}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {booking.receipt_url && <Button asChild size="sm" variant="outline"><a href={booking.receipt_url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" /> View document</a></Button>}
            <Button size="sm" variant="ghost" onClick={() => onOpenLinkDialog(booking)}>Link payment</Button>
          </div>

          <div className="rounded-md bg-muted/30 p-3">
            {isMobile ? (
              <Collapsible open={paymentsExpanded} onOpenChange={setPaymentsOpen}>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="h-auto w-full justify-between gap-2 px-0 hover:bg-transparent">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Linked payments · {linkedExpenses.length}</span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {formatCurrency(summary.paid)}
                      <ChevronDown className={`h-4 w-4 transition-transform ${paymentsExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </span>
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>{paymentItems}</CollapsibleContent>
              </Collapsible>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Linked payments · {linkedExpenses.length}</p>
                  <span className="text-xs text-muted-foreground">{formatCurrency(summary.paid)}</span>
                </div>
                {paymentItems}
              </>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </article>
  );
};

const TravelBookings = ({ trip, bookings, bookingItems, items, days, expenses, ownedBookIds, userId, onSaveBooking, onDeleteBooking, onLinkExpense, onUnlinkExpense }: TravelBookingsProps) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<TripBooking | null>(null);
  const [bookingDraft, setBookingDraft] = useState<BookingDraft>(emptyBooking);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TripBooking | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkBooking, setLinkBooking] = useState<TripBooking | null>(null);
  const [paymentBooking, setPaymentBooking] = useState<TripBooking | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<LinkedExpense | null>(null);
  const [statusFilter, setStatusFilter] = useState<BookingFilter>('all');
  const isMobile = useIsMobile();

  const orderedItems = useMemo(() => sortTripItemsBySchedule(items, days), [items, days]);

  const bookingStates = useMemo(() => {
    const paidByBooking = new Map<string, number>();
    for (const expense of expenses) {
      if (!expense.booking_id) continue;
      paidByBooking.set(expense.booking_id, (paidByBooking.get(expense.booking_id) ?? 0) + expense.amount);
    }
    const states = new Map<string, { summary: ReturnType<typeof summarizeBookingPayments>; status: BookingPaymentStatus }>();
    for (const booking of bookings) {
      const summary = summarizeBookingPayments(Number(booking.total_price), [paidByBooking.get(booking.id) ?? 0]);
      states.set(booking.id, { summary, status: getBookingPaymentStatus(booking, summary.paid) });
    }
    return states;
  }, [bookings, expenses]);

  const expensesByBooking = useMemo(() => {
    const groups = new Map<string, LinkedExpense[]>();
    for (const expense of expenses) {
      if (!expense.booking_id) continue;
      groups.set(expense.booking_id, [...(groups.get(expense.booking_id) ?? []), expense]);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    }
    return groups;
  }, [expenses]);

  const otherExpenses = useMemo(
    () => expenses
      .filter((expense) => !expense.booking_id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    [expenses],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<BookingPaymentStatus, number> = {
      unpaid: 0,
      partial: 0,
      'deposit-paid': 0,
      paid: 0,
      overpaid: 0,
    };
    for (const state of bookingStates.values()) counts[state.status] += 1;
    return counts;
  }, [bookingStates]);

  const visibleBookings = useMemo(() => {
    return bookings
      .filter((booking) => statusFilter === 'all' || bookingStates.get(booking.id)?.status === statusFilter)
      .slice()
      .sort((a, b) => {
        const statusA = bookingStates.get(a.id)?.status ?? 'paid';
        const statusB = bookingStates.get(b.id)?.status ?? 'paid';
        return bookingStatusPriority[statusA] - bookingStatusPriority[statusB]
          || (a.booking_date ?? '9999-12-31').localeCompare(b.booking_date ?? '9999-12-31')
          || a.name.localeCompare(b.name);
      });
  }, [bookingStates, bookings, statusFilter]);

  const summaryFor = (booking: TripBooking) => bookingStates.get(booking.id)?.summary
    ?? summarizeBookingPayments(Number(booking.total_price), []);

  const openNewBooking = () => {
    setEditingBooking(null);
    setBookingDraft(emptyBooking);
    setSelectedItemIds([]);
    setFormError('');
    setFormOpen(true);
  };

  const openEditBooking = (booking: TripBooking) => {
    setEditingBooking(booking);
    setBookingDraft({
      name: booking.name,
      category: booking.category,
      supplier: booking.supplier ?? '',
      booking_date: booking.booking_date ?? '',
      total_price: Number(booking.total_price),
      expected_deposit_amount: booking.expected_deposit_amount === null ? null : Number(booking.expected_deposit_amount),
      payment_arrangement: booking.payment_arrangement,
      notes: booking.notes ?? '',
      reference_number: booking.reference_number ?? '',
      receipt_url: booking.receipt_url ?? '',
    });
    setSelectedItemIds(bookingItems.filter((link) => link.booking_id === booking.id).map((link) => link.trip_item_id));
    setFormError('');
    setFormOpen(true);
  };

  const submitBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!bookingDraft.name.trim()) return setFormError('Booking name is required.');
    const validation = validateBookingAmounts(Number(bookingDraft.total_price), bookingDraft.expected_deposit_amount);
    if (validation) return setFormError(validation);
    if (bookingDraft.receipt_url.trim()) {
      try {
        new URL(bookingDraft.receipt_url);
      } catch {
        return setFormError('Enter a valid supporting-document link.');
      }
    }
    try {
      await onSaveBooking({ ...bookingDraft, name: bookingDraft.name.trim(), total_price: Number(bookingDraft.total_price) }, selectedItemIds, editingBooking ?? undefined);
      setFormOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save this booking.');
    }
  };

  const openLinkDialog = (booking: TripBooking) => {
    setLinkBooking(booking);
    setLinkOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><WalletCards className="h-5 w-5 text-muted-foreground" /> Bookings &amp; expenses</h2>
          <p className="text-sm text-muted-foreground">Planned commitments and their actual payments in one place.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={openNewBooking}><Plus className="mr-2 h-4 w-4" /> Add booking</Button>
        </div>
      </div>

      {bookings.length ? (
        <section className="space-y-3">
          <div>
            <h3 className="text-base font-semibold">Bookings</h3>
            <p className="text-sm text-muted-foreground">Each booking shows its own linked payments. Colors and payment progress highlight what is still due.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bookings by payment status">
            {bookingFilters.map((filter) => {
              const active = statusFilter === filter.value;
              const count = filter.value === 'all' ? bookings.length : statusCounts[filter.value];
              return (
                <Button
                  key={filter.value}
                  type="button"
                  size="sm"
                  variant={active ? 'secondary' : 'outline'}
                  aria-pressed={active}
                  onClick={() => setStatusFilter(filter.value)}
                  className="h-8 gap-1.5"
                >
                  {filter.value !== 'all' && <span className={`h-2 w-2 rounded-full ${bookingStatusMeta[filter.value].dot}`} aria-hidden="true" />}
                  {filter.label}
                  <span className={`rounded-sm px-1 text-[11px] ${active ? 'bg-background/80 text-foreground' : 'bg-muted text-muted-foreground'}`}>{count}</span>
                </Button>
              );
            })}
          </div>
          <div className="space-y-3">
            {visibleBookings.length ? visibleBookings.map((booking) => {
              const state = bookingStates.get(booking.id);
              const summary = state?.summary ?? summarizeBookingPayments(Number(booking.total_price), []);
              const status = state?.status ?? getBookingPaymentStatus(booking, summary.paid);
              const linkedExpenses = expensesByBooking.get(booking.id) ?? [];
              const linkedItems = bookingItems.filter((link) => link.booking_id === booking.id).flatMap((link) => {
                const item = items.find((candidate) => candidate.id === link.trip_item_id);
                return item ? [item.name] : [];
              });
              return (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  summary={summary}
                  status={status}
                  linkedExpenses={linkedExpenses}
                  linkedItemNames={linkedItems}
                  items={items}
                  isMobile={isMobile}
                  canRecordPayment={ownedBookIds.length > 0}
                  onEdit={openEditBooking}
                  onDelete={setDeleteTarget}
                  onRecordPayment={setPaymentBooking}
                  onOpenLinkDialog={openLinkDialog}
                  onUnlink={setUnlinkTarget}
                />
              );
            }) : (
              <div className="rounded-md border border-dashed p-6 text-center">
                <p className="font-medium">No bookings match this filter.</p>
                <p className="mt-1 text-sm text-muted-foreground">Try another status or show all bookings.</p>
                <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setStatusFilter('all')}>Show all bookings</Button>
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className="rounded-md border border-dashed p-8 text-center">
          <p className="font-medium">No bookings yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a booking first. After saving it, link its actual payments from the booking card.</p>
        </div>
      )}

      {otherExpenses.length > 0 && (
        <section className="space-y-3">
          <div>
            <h3 className="text-base font-semibold">Other trip expenses</h3>
            <p className="text-sm text-muted-foreground">Expenses linked to the trip or an activity without a booking.</p>
          </div>
          <div className="divide-y rounded-md border">
            {otherExpenses.map((expense) => {
              const activity = items.find((candidate) => candidate.id === expense.trip_item_id);
              return (
                <article key={expense.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium">{expense.description || expense.category_name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {expense.date} · {expense.category_name}
                      {activity ? ` · ${activity.name}` : ' · Trip expense'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <p className="text-sm font-semibold">{formatCurrency(expense.amount)}</p>
                    <Button variant="ghost" size="icon" aria-label={`Unlink ${expense.description || expense.category_name}`} onClick={() => setUnlinkTarget(expense)}>
                      <Unlink className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <BookingFormDialog open={formOpen} onOpenChange={setFormOpen} trip={trip} items={orderedItems} draft={bookingDraft} setDraft={setBookingDraft} selectedItemIds={selectedItemIds} setSelectedItemIds={setSelectedItemIds} errorMessage={formError} editing={editingBooking} onSubmit={submitBooking} />
      <LinkExpenseDialog open={linkOpen} onOpenChange={setLinkOpen} userId={userId} items={orderedItems} days={days} expenses={expenses} initialBooking={linkBooking} onLink={onLinkExpense} />
      {paymentBooking && <BookingPaymentDialog booking={paymentBooking} trip={trip} paidAmount={summaryFor(paymentBooking).paid} ownedBookIds={ownedBookIds} onClose={() => setPaymentBooking(null)} onLinkExpense={onLinkExpense} />}

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this booking?</AlertDialogTitle><AlertDialogDescription>Its linked expenses will remain in your trip totals as direct expenses, and your financial records will not be deleted.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep booking</AlertDialogCancel><AlertDialogAction onClick={() => { if (deleteTarget) void onDeleteBooking(deleteTarget.id); setDeleteTarget(null); }}>Delete booking</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(unlinkTarget)} onOpenChange={(open) => !open && setUnlinkTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unlink this expense?</AlertDialogTitle>
            <AlertDialogDescription>The expense stays in your finance records and account balance. Only its connection to this trip is removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep linked</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (unlinkTarget) void onUnlinkExpense(unlinkTarget.id); setUnlinkTarget(null); }}>Unlink expense</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

interface BookingFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  items: TripItem[];
  draft: BookingDraft;
  setDraft: (draft: BookingDraft) => void;
  selectedItemIds: string[];
  setSelectedItemIds: (ids: string[]) => void;
  errorMessage: string;
  editing: TripBooking | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

const BookingFormDialog = ({ open, onOpenChange, trip, items, draft, setDraft, selectedItemIds, setSelectedItemIds, errorMessage, editing, onSubmit }: BookingFormDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{editing ? 'Edit booking' : 'Add booking'}</DialogTitle><DialogDescription>Create the booking details first, then link actual payments from its card.</DialogDescription></DialogHeader>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="booking-name">Booking name</Label><Input id="booking-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2"><Label>Category</Label><Select value={draft.category} onValueChange={(category) => setDraft({ ...draft, category })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{bookingCategories.map((category) => <SelectItem key={category} value={category} className="capitalize">{category}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label htmlFor="booking-date">Booking date</Label><Input id="booking-date" type="date" value={draft.booking_date} onChange={(event) => setDraft({ ...draft, booking_date: event.target.value })} /></div>
        </div>
        <div className="space-y-2"><Label htmlFor="booking-supplier">Supplier</Label><Input id="booking-supplier" value={draft.supplier} onChange={(event) => setDraft({ ...draft, supplier: event.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2"><Label htmlFor="booking-total">Total price (IDR)</Label><Input id="booking-total" type="number" min="0" step="1" inputMode="numeric" value={draft.total_price} onChange={(event) => setDraft({ ...draft, total_price: Number(event.target.value) })} required /></div>
          <div className="space-y-2"><Label>Payment plan</Label><Select value={draft.payment_arrangement} onValueChange={(value: 'full' | 'split') => setDraft({ ...draft, payment_arrangement: value, expected_deposit_amount: value === 'full' ? null : draft.expected_deposit_amount })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="full">Full payment</SelectItem><SelectItem value="split">Deposit + balance</SelectItem></SelectContent></Select></div>
        </div>
        {draft.payment_arrangement === 'split' && <div className="space-y-2"><Label htmlFor="booking-deposit">Expected deposit (IDR)</Label><Input id="booking-deposit" type="number" min="0" max={draft.total_price} step="1" inputMode="numeric" value={draft.expected_deposit_amount ?? ''} onChange={(event) => setDraft({ ...draft, expected_deposit_amount: event.target.value === '' ? null : Number(event.target.value) })} /></div>}
        <div className="space-y-2">
          <Label htmlFor="booking-reference">Booking reference (optional)</Label>
          <Input id="booking-reference" value={draft.reference_number} onChange={(event) => setDraft({ ...draft, reference_number: event.target.value })} placeholder="PNR, reservation, or order number" />
          <p className="text-xs text-muted-foreground">Useful for airline PNRs, hotel confirmations, or ticket order numbers.</p>
        </div>
        <div className="space-y-2"><Label htmlFor="booking-receipt">Supporting document URL</Label><Input id="booking-receipt" type="url" value={draft.receipt_url} onChange={(event) => setDraft({ ...draft, receipt_url: event.target.value })} placeholder="https://…" /></div>
        <div className="space-y-2"><Label htmlFor="booking-notes">Notes</Label><Input id="booking-notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></div>
        {items.length > 0 && <div className="space-y-2"><Label>Related itinerary activities</Label><div className="flex flex-wrap gap-2">{items.map((item) => {const selected = selectedItemIds.includes(item.id); return <Button key={item.id} type="button" size="sm" variant={selected ? 'secondary' : 'outline'} onClick={() => setSelectedItemIds(selected ? selectedItemIds.filter((id) => id !== item.id) : [...selectedItemIds, item.id])}>{item.name}</Button>;})}</div></div>}
        {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
        <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit">Save booking</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
);

interface LinkExpenseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  items: TripItem[];
  days: TripDay[];
  expenses: LinkedExpense[];
  initialBooking: TripBooking | null;
  onLink: (draft: ExpenseLinkDraft) => Promise<void>;
}

const LinkExpenseDialog = ({ open, onOpenChange, userId, items, days, expenses, initialBooking, onLink }: LinkExpenseDialogProps) => {
  const [available, setAvailable] = useState<AvailableExpense[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [tripItemId, setTripItemId] = useState('none');
  const [stage, setStage] = useState<'direct' | 'deposit' | 'balance'>('direct');
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingOverpayment, setPendingOverpayment] = useState<AvailableExpense | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedId('');
    setQuery('');
    setStartDate('');
    setEndDate('');
    setMinimum('');
    setMaximum('');
    setCategoryId('all');
    setTripItemId('none');
    setStage(initialBooking?.payment_arrangement === 'split' ? 'deposit' : 'direct');
    setErrorMessage('');
    setLoading(true);
    loadAvailableExpenses(userId)
      .then(setAvailable)
      .catch((error: unknown) => setErrorMessage(error instanceof Error ? error.message : 'Could not load expenses.'))
      .finally(() => setLoading(false));
  }, [open, userId, initialBooking]);

  const categoryOptions = useMemo(() => [...new Map(available.map((expense) => [expense.category_id, expense.category_name])).entries()], [available]);
  const dayGroups = useMemo(() => {
    const dateByDay = new Map(days.map((day) => [day.id, day.date]));
    return [...days]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => ({
        day,
        items: items
          .filter((item) => item.trip_day_id === day.id)
          .sort((a, b) => compareTripItemsBySchedule(a, b, dateByDay)),
      }))
      .filter((group) => group.items.length > 0);
  }, [days, items]);
  const filtered = useMemo(() => available.filter((expense) => {
    const searchText = `${expense.description} ${expense.category_name} ${expense.amount}`.toLowerCase();
    return (!query || searchText.includes(query.toLowerCase()))
      && (!startDate || expense.date >= startDate)
      && (!endDate || expense.date <= endDate)
      && (minimum === '' || expense.amount >= Number(minimum))
      && (maximum === '' || expense.amount <= Number(maximum))
      && (categoryId === 'all' || expense.category_id === categoryId);
  }), [available, categoryId, endDate, maximum, minimum, query, startDate]);

  const selectedExpense = available.find((expense) => expense.id === selectedId);
  const selectedBooking = initialBooking;
  const saveLink = async (expense: AvailableExpense, skipWarning = false) => {
    if (!initialBooking) {
      setErrorMessage('Add a booking before linking a payment.');
      return;
    }
    if (selectedBooking && !skipWarning) {
      const alreadyPaid = expenses.filter((entry) => entry.booking_id === selectedBooking.id).reduce((sum, entry) => sum + entry.amount, 0);
      if (alreadyPaid + expense.amount > Number(selectedBooking.total_price)) {
        setPendingOverpayment(expense);
        return;
      }
    }
    try {
      await onLink({
        transaction_id: expense.id,
        booking_id: initialBooking.id,
        trip_item_id: tripItemId === 'none' ? null : tripItemId,
        payment_stage: stage,
      });
      toast.success('Payment linked to this booking.');
      onOpenChange(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not link this expense.');
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Link an existing payment</DialogTitle><DialogDescription>Select an expense from a finance book you own. It is linked to this booking without creating a new transaction.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="expense-search">Description, category, or amount</Label><Input id="expense-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search expenses" /></div>
            <div className="space-y-2"><Label htmlFor="expense-from">From date</Label><Input id="expense-from" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="expense-to">To date</Label><Input id="expense-to" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="expense-min">Minimum amount</Label><Input id="expense-min" type="number" min="0" value={minimum} onChange={(event) => setMinimum(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="expense-max">Maximum amount</Label><Input id="expense-max" type="number" min="0" value={maximum} onChange={(event) => setMaximum(event.target.value)} /></div>
            <div className="space-y-2 sm:col-span-2"><Label>Category</Label><Select value={categoryId} onValueChange={setCategoryId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categoryOptions.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="max-h-60 divide-y overflow-y-auto rounded-md border">
            {loading ? <p className="p-4 text-sm text-muted-foreground">Loading expenses…</p> : filtered.length ? filtered.map((expense) => (
              <Button key={expense.id} variant="ghost" className={`h-auto w-full justify-start rounded-none px-3 py-3 text-left ${selectedId === expense.id ? 'bg-muted' : ''}`} onClick={() => setSelectedId(expense.id)}>
                <span className="flex min-w-0 w-full items-center justify-between gap-3">
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{expense.description || expense.category_name}</span><span className="block text-xs text-muted-foreground">{expense.date} · {expense.category_name}</span></span>
                  <span className="shrink-0 text-sm font-medium">{formatCurrency(expense.amount)}</span>
                </span>
              </Button>
            )) : <p className="p-4 text-sm text-muted-foreground">No unlinked expenses match these filters.</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Booking</Label>
              <p className="rounded-sm border bg-muted/30 px-3 py-2 text-sm">{initialBooking ? initialBooking.name : 'No booking selected'}</p>
              <p className="text-xs text-muted-foreground">Payments are always linked to this booking. Create the booking first if it does not exist yet.</p>
            </div>
            <div className="space-y-2">
              <Label>Itinerary activity (optional)</Label>
              <Select value={tripItemId} onValueChange={setTripItemId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No activity</SelectItem>
                  {dayGroups.map(({ day, items: dayItems }) => (
                    <SelectGroup key={day.id}>
                      <SelectLabel>{format(parseISO(day.date), 'EEE, d MMM')}</SelectLabel>
                      {dayItems.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.start_time ? `${item.start_time.slice(0, 5)} · ` : ''}{item.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Payment stage</Label>
              <Select value={stage} onValueChange={(value: 'direct' | 'deposit' | 'balance') => setStage(value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="deposit">Deposit</SelectItem><SelectItem value="balance">Remaining balance</SelectItem><SelectItem value="direct">Direct payment</SelectItem></SelectContent></Select>
            </div>
          </div>
          {selectedExpense && <p className="rounded-sm bg-muted p-3 text-sm">Selected: <span className="font-medium">{selectedExpense.description || selectedExpense.category_name}</span> · {selectedExpense.date} · {formatCurrency(selectedExpense.amount)}</p>}
          {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
          <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={!selectedExpense || loading || !initialBooking} onClick={() => selectedExpense && void saveLink(selectedExpense)}>Link payment</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(pendingOverpayment)} onOpenChange={(open) => !open && setPendingOverpayment(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>This payment exceeds the booking total</AlertDialogTitle><AlertDialogDescription>{pendingOverpayment && selectedBooking ? `${formatCurrency(pendingOverpayment.amount)} would put payments above ${formatCurrency(Number(selectedBooking.total_price))}. Link it anyway?` : 'This payment is above the remaining booking obligation. Link it anyway?'}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Review payment</AlertDialogCancel><AlertDialogAction onClick={() => { if (pendingOverpayment) void saveLink(pendingOverpayment, true); setPendingOverpayment(null); }}>Link anyway</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

interface BookingPaymentDialogProps {
  booking: TripBooking;
  trip: Trip;
  paidAmount: number;
  ownedBookIds: string[];
  onClose: () => void;
  onLinkExpense: (draft: ExpenseLinkDraft) => Promise<void>;
}

const BookingPaymentDialog = ({ booking, trip, paidAmount, ownedBookIds, onClose, onLinkExpense }: BookingPaymentDialogProps) => {
  const { currentBook, accounts, categories, members, user, addTransaction } = useFinance();
  const initialSummary = summarizeBookingPayments(Number(booking.total_price), [paidAmount]);
  const [amount, setAmount] = useState(String(initialSummary.remaining));
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [description, setDescription] = useState(`${trip.name} · ${booking.name}`);
  const [categoryId, setCategoryId] = useState(categories.find((category) => category.name.toLowerCase() === 'travel' && (category.type === 'expense' || category.type === 'both'))?.id ?? '');
  const [accountId, setAccountId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [stage, setStage] = useState<'direct' | 'deposit' | 'balance'>(
    booking.payment_arrangement !== 'split' ? 'direct' : paidAmount > 0 ? 'balance' : 'deposit',
  );
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmOverpayment, setConfirmOverpayment] = useState(false);
  const currentBookOwned = ownedBookIds.includes(currentBook.id);
  const expenseCategories = categories.filter((category) => category.type === 'expense' || category.type === 'both');

  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
    if (!memberId && members[0]) setMemberId(members[0].id);
    if (!categoryId && expenseCategories[0]) setCategoryId(expenseCategories[0].id);
  }, [accountId, accounts, categoryId, expenseCategories, memberId, members]);

  const savePayment = async (allowOverpayment = false) => {
    const numericAmount = Number(amount);
    if (!currentBookOwned) return setErrorMessage('Choose a finance book that you own before recording this payment.');
    if (!user || !accountId || !memberId || !categoryId || !Number.isFinite(numericAmount) || numericAmount <= 0 || !date) {
      return setErrorMessage('Choose an amount, date, expense category, account, and member.');
    }
    if (!allowOverpayment && numericAmount + paidAmount > Number(booking.total_price)) {
      setConfirmOverpayment(true);
      return;
    }
    setSaving(true);
    setErrorMessage('');
    const result = await addTransaction({
      amount: numericAmount,
      type: 'expense',
      categoryId,
      accountId,
      memberId,
      date,
      description,
    });
    if ('error' in result) {
      setSaving(false);
      return setErrorMessage(result.error || 'The expense could not be saved. No booking link was created.');
    }
    const transactionId = result.id;
    try {
      await onLinkExpense({
        transaction_id: transactionId,
        booking_id: booking.id,
        trip_item_id: null,
        payment_stage: stage,
      });
      toast.success('Payment recorded and linked to this booking.');
      onClose();
    } catch (error) {
      toast.error('The expense was saved, but its booking link could not be added. You can link it from this trip.');
      setErrorMessage(error instanceof Error ? error.message : 'The expense is saved but not linked.');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Record booking payment</DialogTitle><DialogDescription>This saves one expense in your existing finance book and links it here.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            {!currentBookOwned && <p className="rounded-sm bg-muted p-3 text-sm text-muted-foreground">The selected finance book is not owned by this account. Choose one of your own books before recording a travel payment.</p>}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label htmlFor="payment-amount">Amount (IDR)</Label><Input id="payment-amount" type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="payment-date">Date</Label><Input id="payment-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
            </div>
            {booking.payment_arrangement === 'split' && <div className="space-y-2"><Label>Payment stage</Label><Select value={stage} onValueChange={(value: 'direct' | 'deposit' | 'balance') => setStage(value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="deposit">Deposit</SelectItem><SelectItem value="balance">Remaining balance</SelectItem><SelectItem value="direct">Other payment</SelectItem></SelectContent></Select></div>}
            <div className="space-y-2"><Label>Expense category</Label><Select value={categoryId} onValueChange={setCategoryId}><SelectTrigger><SelectValue placeholder="Choose category" /></SelectTrigger><SelectContent>{expenseCategories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Account</Label><Select value={accountId} onValueChange={setAccountId}><SelectTrigger><SelectValue placeholder="Choose account" /></SelectTrigger><SelectContent>{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Member</Label><Select value={memberId} onValueChange={setMemberId}><SelectTrigger><SelectValue placeholder="Choose member" /></SelectTrigger><SelectContent>{members.map((member) => <SelectItem key={member.id} value={member.id}>{member.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="payment-description">Description</Label><Input id="payment-description" value={description} onChange={(event) => setDescription(event.target.value)} /></div>
            {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
            <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={saving || !currentBookOwned} onClick={() => void savePayment()}>{saving ? 'Saving…' : 'Save expense'}</Button></DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmOverpayment} onOpenChange={setConfirmOverpayment}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Payment is above the booking total</AlertDialogTitle><AlertDialogDescription>This amount is higher than the booking commitment. Save the expense anyway?</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Review amount</AlertDialogCancel><AlertDialogAction onClick={() => {setConfirmOverpayment(false); void savePayment(true);}}>Save payment</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default TravelBookings;