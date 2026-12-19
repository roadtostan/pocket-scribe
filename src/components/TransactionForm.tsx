import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFinance, TransactionType } from '@/context/FinanceContext';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, parseISO } from "date-fns";
import { id } from "date-fns/locale";
import { CalendarIcon, ArrowLeftRight, ArrowDownLeft, ArrowUpRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import CategoryIcon from './CategoryIcon';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from 'sonner';
import AddMemberDialog from './AddMemberDialog';
import CategoryManager from './CategoryManager';
import TravelLinkSuggestion, { type TripLinkSelection } from '@/features/travel/TravelLinkSuggestion';
import { linkTransactionToTrip } from '@/features/travel/travelService';
import { loadLastUsedDefaults, saveLastUsedDefaults } from '@/lib/transactionFormDefaults';
import { evaluateArithmeticExpression } from '@/lib/safeCalculator';
import type { TransactionInitialValues } from '@/lib/transactionDeepLink';

type TransactionMode = 'income' | 'expense' | 'transfer';

interface TransactionFormProps {
  initialValues?: TransactionInitialValues;
}

const formatWithDots = (value: string): string => {
  const parts = value.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return parts.length > 1 ? parts[0] + ',' + parts[1] : parts[0];
};

type FormErrors = Partial<Record<
  'amount' | 'categoryId' | 'accountId' | 'toAccountId' | 'memberId',
  string
>>;

const TransactionForm = ({ initialValues }: TransactionFormProps) => {
  const {
    categories,
    members,
    accounts,
    transactions,
    currentBook,
    addTransaction,
    addTransferTransaction,
    deleteTransaction,
    user,
  } = useFinance();

  const initialDate = initialValues?.date ? parseISO(initialValues.date) : new Date();
  const [transactionType, setTransactionType] = useState<TransactionMode>(initialValues?.type ?? 'expense');
  const [date, setDate] = useState<Date>(Number.isNaN(initialDate.getTime()) ? new Date() : initialDate);
  const [amount, setAmount] = useState<string>(initialValues?.amount ?? '');
  const [displayAmount, setDisplayAmount] = useState<string>(initialValues?.amount ? formatWithDots(initialValues.amount) : '');
  const [categoryByType, setCategoryByType] = useState<Record<'expense' | 'income', string>>({
    expense: initialValues?.type === 'expense' ? initialValues.categoryId ?? '' : '',
    income: initialValues?.type === 'income' ? initialValues.categoryId ?? '' : '',
  });
  const [accountId, setAccountId] = useState<string>(initialValues?.accountId ?? '');
  const [toAccountId, setToAccountId] = useState<string>(initialValues?.toAccountId ?? '');
  const [memberId, setMemberId] = useState<string>(initialValues?.memberId ?? '');
  const [description, setDescription] = useState<string>(initialValues?.description ?? '');
  const [calculatorExpression, setCalculatorExpression] = useState<string>('');
  const [showCalculator, setShowCalculator] = useState<boolean>(false);
  const [tripLink, setTripLink] = useState<TripLinkSelection | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitInFlight = useRef(false);
  const undoInFlight = useRef(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const dateKey = format(date, 'yyyy-MM-dd');

  const categoryId = transactionType === 'transfer' ? '' : categoryByType[transactionType];

  const filteredCategories = useMemo(() => {
    return categories.filter(cat => {
      if (transactionType === 'income') {
        return cat.type === 'income' || cat.type === 'both';
      }
      return cat.type === 'expense' || cat.type === 'both';
    }).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [categories, transactionType]);

  const descriptionSuggestions = useMemo(() => {
    const values = new Set<string>();
    for (const transaction of transactions) {
      const value = transaction.description?.trim();
      if (value) values.add(value);
    }
    return Array.from(values).slice(0, 100);
  }, [transactions]);

  const clearError = (field: keyof FormErrors) => {
    setErrors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Drop a category that no longer belongs to the active transaction type.
  useEffect(() => {
    if (transactionType === 'transfer') return;

    const selected = categoryByType[transactionType];
    if (selected && !filteredCategories.some(category => category.id === selected)) {
      setCategoryByType(prev => ({ ...prev, [transactionType]: '' }));
    }
  }, [categoryByType, filteredCategories, transactionType]);

  // Smart defaults: keep a valid selection, restore the last used one, or auto-select the only option.
  useEffect(() => {
    if (!currentBook?.id) return;

    const saved = loadLastUsedDefaults(currentBook.id);

    setAccountId(prev => {
      if (prev && accounts.some(account => account.id === prev)) return prev;
      if (saved.accountId && accounts.some(account => account.id === saved.accountId)) {
        return saved.accountId;
      }
      return accounts.length === 1 ? accounts[0].id : '';
    });

    setMemberId(prev => {
      if (prev && members.some(member => member.id === prev)) return prev;
      if (saved.memberId && members.some(member => member.id === saved.memberId)) {
        return saved.memberId;
      }
      return members.length === 1 ? members[0].id : '';
    });

    if (transactionType === 'transfer') return;

    const categoryKey = transactionType;
    setCategoryByType(prev => {
      const current = prev[categoryKey];
      if (current && filteredCategories.some(category => category.id === current)) {
        return prev;
      }

      const savedId = saved.categoryIds?.[categoryKey];
      if (savedId && filteredCategories.some(category => category.id === savedId)) {
        return { ...prev, [categoryKey]: savedId };
      }

      return filteredCategories.length === 1
        ? { ...prev, [categoryKey]: filteredCategories[0].id }
        : prev;
    });
  }, [accounts, members, filteredCategories, transactionType, currentBook?.id]);

  const validateForm = (): FormErrors => {
    const nextErrors: FormErrors = {};
    const parsedAmount = parseFloat(amount);

    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = 'Enter an amount greater than zero.';
    }

    if (transactionType !== 'transfer') {
      if (!categoryId || !filteredCategories.some(category => category.id === categoryId)) {
        nextErrors.categoryId = 'Select a valid category.';
      }
    }

    if (!accountId || !accounts.some(account => account.id === accountId)) {
      nextErrors.accountId = transactionType === 'transfer'
        ? 'Select a source account.'
        : 'Select a valid account.';
    }

    if (transactionType === 'transfer') {
      if (!toAccountId || !accounts.some(account => account.id === toAccountId)) {
        nextErrors.toAccountId = 'Select a destination account.';
      } else if (toAccountId === accountId) {
        nextErrors.toAccountId = 'Source and destination accounts must be different.';
      }
    }

    if (!memberId || !members.some(member => member.id === memberId)) {
      nextErrors.memberId = 'Select a valid member.';
    }

    return nextErrors;
  };

  const resetAfterSuccess = () => {
    setAmount('');
    setDisplayAmount('');
    setDescription('');
    setShowCalculator(false);
    setCalculatorExpression('');
    setToAccountId('');
    setTripLink(null);
    setErrors({});
  };

  const persistLastUsedDefaults = () => {
    if (transactionType === 'transfer') {
      saveLastUsedDefaults(currentBook.id, { accountId, memberId });
      return;
    }
    saveLastUsedDefaults(currentBook.id, {
      accountId,
      memberId,
      categoryIds: { [transactionType]: categoryId },
    });
  };

  const handleUndo = async (id: string) => {
    if (undoInFlight.current) return;
    undoInFlight.current = true;
    try {
      const result = await deleteTransaction(id);
      if ('error' in result) {
        toast.error(result.error);
      } else {
        toast.success('Transaction removed');
      }
    } finally {
      undoInFlight.current = false;
    }
  };

  const showSavedToast = (
    message: string,
    id: string,
    variant: 'success' | 'warning' = 'success',
  ) => {
    toast[variant](message, {
      action: {
        label: 'Undo',
        onClick: () => void handleUndo(id),
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlight.current) return;

    const nextErrors = validateForm();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Please fix the highlighted fields.');
      return;
    }

    submitInFlight.current = true;
    setIsSubmitting(true);
    try {
      const parsedAmount = parseFloat(amount);

      if (transactionType === 'transfer') {
        const result = await addTransferTransaction({
          fromAccountId: accountId,
          toAccountId,
          amount: parsedAmount,
          memberId,
          date: dateKey,
          description,
          type: 'transfer'
        });

        if ('error' in result) {
          toast.error(result.error);
          return;
        }

        persistLastUsedDefaults();
        resetAfterSuccess();
        showSavedToast('Transfer added successfully', result.id);
        return;
      }

      const newTransaction: Omit<TransactionType, 'id' | 'bookId'> = {
        amount: parsedAmount,
        type: transactionType === 'income' ? 'income' : 'expense',
        categoryId,
        accountId,
        memberId,
        date: dateKey,
        description
      };

      const result = await addTransaction(newTransaction);

      if ('error' in result) {
        toast.error(result.error);
        return;
      }

      let tripLinkFailed = false;

      if (tripLink) {
        try {
          await linkTransactionToTrip({
            tripId: tripLink.tripId,
            transactionId: result.id,
            tripItemId: tripLink.itemId,
          });
        } catch {
          tripLinkFailed = true;
        }
      }

      persistLastUsedDefaults();
      resetAfterSuccess();

      if (tripLinkFailed) {
        showSavedToast(
          'Expense saved, but it could not be linked to the trip. You can link it later from the trip.',
          result.id,
          'warning',
        );
      } else {
        showSavedToast(`${transactionType === 'income' ? 'Income' : 'Expense'} added successfully`, result.id);
      }
    } catch (error) {
      toast.error('Could not save the transaction. Please try again.');
    } finally {
      submitInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\./g, '');
    if (raw === '' || /^\d*$/.test(raw)) {
      setAmount(raw);
      setDisplayAmount(raw ? formatWithDots(raw) : '');
      clearError('amount');
    }
  };

  const handleCategoryChange = (value: string) => {
    if (transactionType === 'transfer') return;
    const activeType = transactionType;
    setCategoryByType(prev => ({ ...prev, [activeType]: value }));
    clearError('categoryId');
  };

  const handleAccountChange = (value: string) => {
    setAccountId(value);
    clearError('accountId');
    if (toAccountId && toAccountId === value) {
      setToAccountId('');
    }
  };

  const handleCalcInput = (value: string) => {
    setCalculatorExpression(prev => prev + value);
  };

  const handleCalcClear = () => {
    setCalculatorExpression('');
  };

  const handleCalcDelete = () => {
    setCalculatorExpression(prev => prev.slice(0, -1));
  };

  const handleCalcCalculate = () => {
    try {
      const result = evaluateArithmeticExpression(calculatorExpression);
      const resultStr = Math.round(result).toString();
      setAmount(resultStr);
      setDisplayAmount(formatWithDots(resultStr));
      setCalculatorExpression('');
      setShowCalculator(false);
      clearError('amount');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Invalid expression');
    }
  };

  return (
    <Card className="w-full animate-fade-in">
      <CardHeader>
        <CardTitle>Add Transaction</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs
          value={transactionType}
          onValueChange={(value) => {
            setTransactionType(value as TransactionMode);
            setErrors({});
          }}
          className="mb-6"
        >
          <TabsList className="grid grid-cols-3">
            <TabsTrigger
              value="expense"
              disabled={isSubmitting}
              className={transactionType === 'expense' ? 'bg-expense text-white' : ''}
            >
              <ArrowUpRight className="mr-2 h-4 w-4" />
              Expense
            </TabsTrigger>
            <TabsTrigger
              value="income"
              disabled={isSubmitting}
              className={transactionType === 'income' ? 'bg-income text-white' : ''}
            >
              <ArrowDownLeft className="mr-2 h-4 w-4" />
              Income
            </TabsTrigger>
            <TabsTrigger
              value="transfer"
              disabled={isSubmitting}
              className={transactionType === 'transfer' ? 'bg-gray-800 text-white' : ''}
            >
              <ArrowLeftRight className="mr-2 h-4 w-4" />
              Transfer
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <form onSubmit={handleSubmit} noValidate>
          <fieldset disabled={isSubmitting} className="m-0 min-w-0 space-y-4 border-0 p-0">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount *</Label>
              <div className="flex gap-2">
                <Input
                  id="amount"
                  name="amount"
                  value={displayAmount}
                  onChange={handleAmountChange}
                  placeholder="0"
                  inputMode="numeric"
                  className="flex-1"
                  aria-invalid={errors.amount ? true : undefined}
                  aria-describedby={errors.amount ? 'amount-error' : undefined}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCalculator(!showCalculator)}
                >
                  Calc
                </Button>
              </div>
              {errors.amount && (
                <p id="amount-error" role="alert" className="text-sm text-destructive">
                  {errors.amount}
                </p>
              )}
              {showCalculator && (
                <div className="p-4 border rounded-md bg-white mt-2">
                  <div className="p-2 border rounded-md bg-gray-50 mb-3">
                    {calculatorExpression || '0'}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {['7', '8', '9', '/'].map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCalcInput(key)}
                      >
                        {key}
                      </Button>
                    ))}
                    {['4', '5', '6', '*'].map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCalcInput(key)}
                      >
                        {key}
                      </Button>
                    ))}
                    {['1', '2', '3', '-'].map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCalcInput(key)}
                      >
                        {key}
                      </Button>
                    ))}
                    {['0', '.', '+', '='].map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => key === '=' ? handleCalcCalculate() : handleCalcInput(key)}
                      >
                        {key}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCalcClear}
                      className="col-span-2"
                    >
                      Clear
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCalcDelete}
                      className="col-span-2"
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {transactionType !== 'transfer' && (
              <div className="space-y-2">
                <Label htmlFor="category">Category *</Label>
                <div className="flex gap-2 items-center">
                  <div className="flex-1">
                    <Select value={categoryId} onValueChange={handleCategoryChange}>
                      <SelectTrigger
                        id="category"
                        aria-invalid={errors.categoryId ? true : undefined}
                        aria-describedby={errors.categoryId ? 'category-error' : undefined}
                      >
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredCategories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            <div className="flex items-center gap-2">
                              <CategoryIcon iconName={category.icon} />
                              {category.name}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <CategoryManager
                    transactionType={transactionType}
                    onCategoryCreated={(newId) => handleCategoryChange(newId)}
                    onCategoryDeleted={(id) => {
                      if (transactionType === 'transfer') return;
                      const key = transactionType;
                      setCategoryByType(prev =>
                        prev[key] === id ? { ...prev, [key]: '' } : prev,
                      );
                    }}
                  />
                </div>
                {errors.categoryId && (
                  <p id="category-error" role="alert" className="text-sm text-destructive">
                    {errors.categoryId}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="account">{transactionType === 'transfer' ? 'From Account *' : 'Account *'}</Label>
              <Select value={accountId} onValueChange={handleAccountChange}>
                <SelectTrigger
                  id="account"
                  aria-invalid={errors.accountId ? true : undefined}
                  aria-describedby={errors.accountId ? 'account-error' : undefined}
                >
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name} ({account.type})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.accountId && (
                <p id="account-error" role="alert" className="text-sm text-destructive">
                  {errors.accountId}
                </p>
              )}
            </div>

            {transactionType === 'transfer' && (
              <div className="space-y-2">
                <Label htmlFor="toAccount">To Account *</Label>
                <Select
                  value={toAccountId}
                  onValueChange={(value) => {
                    setToAccountId(value);
                    clearError('toAccountId');
                  }}
                >
                  <SelectTrigger
                    id="toAccount"
                    aria-invalid={errors.toAccountId ? true : undefined}
                    aria-describedby={errors.toAccountId ? 'toAccount-error' : undefined}
                  >
                    <SelectValue placeholder="Select destination account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts
                      .filter(account => account.id !== accountId)
                      .map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.name} ({account.type})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {errors.toAccountId && (
                  <p id="toAccount-error" role="alert" className="text-sm text-destructive">
                    {errors.toAccountId}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="member">Member *</Label>
              <div className="flex gap-2 items-center">
                <div className="flex-1">
                  <Select
                    value={memberId}
                    onValueChange={(value) => {
                      setMemberId(value);
                      clearError('memberId');
                    }}
                  >
                    <SelectTrigger
                      id="member"
                      aria-invalid={errors.memberId ? true : undefined}
                      aria-describedby={errors.memberId ? 'member-error' : undefined}
                    >
                      <SelectValue placeholder="Select member" />
                    </SelectTrigger>
                    <SelectContent>
                      {members.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <AddMemberDialog onCreated={setMemberId} />
              </div>
              {errors.memberId && (
                <p id="member-error" role="alert" className="text-sm text-destructive">
                  {errors.memberId}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    id="date"
                    variant={"outline"}
                    className="w-full justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "eeee, dd MMMM yyyy", { locale: id }) : <span>Pick a date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(newDate) => newDate && setDate(newDate)}
                    initialFocus
                    locale={id}
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <TravelLinkSuggestion
              userId={user?.id}
              date={dateKey}
              enabled={transactionType === 'expense'}
              selection={tripLink}
              onSelectionChange={setTripLink}
              initialSelection={initialValues?.tripId ? {
                tripId: initialValues.tripId,
                itemId: initialValues.tripItemId ?? null,
              } : undefined}
            />

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                name="description"
                list="transaction-descriptions"
                autoComplete="off"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description"
              />
              <datalist id="transaction-descriptions">
                {descriptionSuggestions.map((suggestion) => (
                  <option key={suggestion} value={suggestion} />
                ))}
              </datalist>
            </div>

            <div className="sticky bottom-0 z-10 -mx-6 mt-4 border-t bg-background/95 px-6 py-4 backdrop-blur">
              <Button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className={cn(
                  'w-full',
                  transactionType === 'income' ? 'bg-income hover:bg-income/90' :
                  transactionType === 'expense' ? 'bg-expense hover:bg-expense/90' :
                  'bg-gray-800 hover:bg-gray-700'
                )}
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </span>
                ) : (
                  `Add ${transactionType === 'income' ? 'Income' : transactionType === 'expense' ? 'Expense' : 'Transfer'}`
                )}
              </Button>
            </div>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
};

export default TransactionForm;
