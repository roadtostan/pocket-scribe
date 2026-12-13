 
import React, { useState, useEffect, useRef } from 'react';
import { useFinance, TransactionType, TransferTransactionType } from '@/context/FinanceContext';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { CalendarIcon, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import CategoryIcon from './CategoryIcon';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

interface EditTransactionDialogProps {
  transaction: TransactionType | TransferTransactionType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EditTransactionDialog = ({ transaction, open, onOpenChange }: EditTransactionDialogProps) => {
  const { categories, members, accounts, updateTransaction, updateTransferTransaction } = useFinance();

  const isTransfer = transaction.type === 'transfer';
  const [transactionType, setTransactionType] = useState<'income' | 'expense' | 'transfer'>(transaction.type);
  const [date, setDate] = useState<Date>(parseISO(transaction.date));
  const [amount, setAmount] = useState<string>(transaction.amount.toString());
  const [displayAmount, setDisplayAmount] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>(!isTransfer ? (transaction as TransactionType).categoryId : '');
  const [accountId, setAccountId] = useState<string>(
    isTransfer ? (transaction as TransferTransactionType).fromAccountId : (transaction as TransactionType).accountId
  );
  const [toAccountId, setToAccountId] = useState<string>(
    isTransfer ? (transaction as TransferTransactionType).toAccountId : ''
  );
  const [memberId, setMemberId] = useState<string>(transaction.memberId);
  const [description, setDescription] = useState<string>(transaction.description || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const submitInFlight = useRef(false);

  const formatWithDots = (value: string): string => {
    const parts = value.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return parts.length > 1 ? parts[0] + ',' + parts[1] : parts[0];
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\./g, '');
    if (raw === '' || /^\d*$/.test(raw)) {
      setAmount(raw);
      setDisplayAmount(raw ? formatWithDots(raw) : '');
      setErrorMessage('');
    }
  };

  useEffect(() => {
    setTransactionType(transaction.type);
    setDate(parseISO(transaction.date));
    const amtStr = transaction.amount.toString();
    setAmount(amtStr);
    setDisplayAmount(formatWithDots(amtStr));
    setCategoryId(!isTransfer ? (transaction as TransactionType).categoryId : '');
    setAccountId(isTransfer ? (transaction as TransferTransactionType).fromAccountId : (transaction as TransactionType).accountId);
    setToAccountId(isTransfer ? (transaction as TransferTransactionType).toAccountId : '');
    setMemberId(transaction.memberId);
    setDescription(transaction.description || '');
    setErrorMessage('');
  }, [transaction, open, isTransfer]);

  const filteredCategories = categories.filter(cat => {
    if (transactionType === 'income') return cat.type === 'income' || cat.type === 'both';
    return cat.type === 'expense' || cat.type === 'both';
  }).sort((a, b) => a.sortOrder - b.sortOrder);

  const handleTypeChange = (value: 'income' | 'expense') => {
    setTransactionType(value);
    setErrorMessage('');
    const selected = categories.find(cat => cat.id === categoryId);
    if (!selected || (selected.type !== value && selected.type !== 'both')) {
      setCategoryId('');
    }
  };

  const handleAccountChange = (value: string) => {
    setAccountId(value);
    setErrorMessage('');
    if (toAccountId && toAccountId === value) {
      setToAccountId('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlight.current) return;

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Enter an amount greater than zero.');
      return;
    }

    if (isTransfer) {
      if (!accountId || !toAccountId || !memberId) {
        setErrorMessage('Select the from account, to account, and member.');
        return;
      }
      if (accountId === toAccountId) {
        setErrorMessage('Source and destination accounts must be different.');
        return;
      }
    } else {
      if (!categoryId || !filteredCategories.some(cat => cat.id === categoryId)) {
        setErrorMessage('Select a valid category for this transaction type.');
        return;
      }
      if (!accountId || !memberId) {
        setErrorMessage('Select an account and a member.');
        return;
      }
    }

    submitInFlight.current = true;
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const result = isTransfer
        ? await updateTransferTransaction(transaction.id, {
            fromAccountId: accountId,
            toAccountId,
            amount: parsedAmount,
            memberId,
            date: format(date, 'yyyy-MM-dd'),
            description,
            type: 'transfer'
          })
        : await updateTransaction(transaction.id, {
            amount: parsedAmount,
            type: transactionType as 'income' | 'expense',
            categoryId,
            accountId,
            memberId,
            date: format(date, 'yyyy-MM-dd'),
            description
          });

      if ('error' in result) {
        setErrorMessage(result.error);
        return;
      }

      toast.success(isTransfer ? 'Transfer updated successfully' : 'Transaction updated successfully');
      onOpenChange(false);
    } catch (error) {
      setErrorMessage('Could not update the transaction. Please try again.');
    } finally {
      submitInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!isSubmitting) onOpenChange(nextOpen); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isTransfer ? 'Edit Transfer' : 'Edit Transaction'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} noValidate>
          <fieldset disabled={isSubmitting} className="m-0 min-w-0 space-y-4 border-0 p-0">
            {!isTransfer && (
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={transactionType} onValueChange={(v) => handleTypeChange(v as 'income' | 'expense')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense">Expense</SelectItem>
                    <SelectItem value="income">Income</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>Amount</Label>
              <Input value={displayAmount} onChange={handleAmountChange} placeholder="0" inputMode="numeric" />
            </div>

            {!isTransfer && (
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={categoryId} onValueChange={(value) => { setCategoryId(value); setErrorMessage(''); }}>
                  <SelectTrigger>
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
            )}

            <div className="space-y-2">
              <Label>{isTransfer ? 'From Account' : 'Account'}</Label>
              <Select value={accountId} onValueChange={handleAccountChange}>
                <SelectTrigger>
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
            </div>

            {isTransfer && (
              <div className="space-y-2">
                <Label>To Account</Label>
                <Select value={toAccountId} onValueChange={(value) => { setToAccountId(value); setErrorMessage(''); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select destination account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.filter(a => a.id !== accountId).map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name} ({account.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>Member</Label>
              <Select value={memberId} onValueChange={(value) => { setMemberId(value); setErrorMessage(''); }}>
                <SelectTrigger>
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

            <div className="space-y-2">
              <Label>Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(date, "eeee, dd MMMM yyyy", { locale: idLocale })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => d && setDate(d)}
                    initialFocus
                    locale={idLocale}
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" />
            </div>

            {errorMessage && (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className={cn(
                "w-full",
                transactionType === 'income' ? 'bg-income hover:bg-income/90' :
                transactionType === 'expense' ? 'bg-expense hover:bg-expense/90' :
                'bg-gray-800 hover:bg-gray-700'
              )}
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </span>
              ) : (
                isTransfer ? 'Update Transfer' : 'Update Transaction'
              )}
            </Button>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EditTransactionDialog;
