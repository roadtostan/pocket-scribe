
import React from 'react';
import { useFinance } from '@/context/FinanceContext';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Loader2, Plus } from "lucide-react";
import { toast } from 'sonner';
import CategoryIconPicker from './CategoryIconPicker';
import { cn } from '@/lib/utils';

interface AddCategoryDialogProps {
  transactionType?: 'income' | 'expense' | 'transfer';
  buttonLabel?: string;
  buttonVariant?: 'outline' | 'default' | 'secondary' | 'ghost';
  buttonSize?: 'sm' | 'default';
  fullWidth?: boolean;
  onCreated?: (id: string) => void;
  /** Render only the form, e.g. inside the Manage Categories dialog. */
  inline?: boolean;
}

const AddCategoryDialog: React.FC<AddCategoryDialogProps> = ({
  transactionType = 'expense',
  buttonLabel = 'Add',
  buttonVariant = 'outline',
  buttonSize = 'sm',
  fullWidth = false,
  onCreated,
  inline = false,
}) => {
  const [name, setName] = React.useState('');
  const [selectedIcon, setSelectedIcon] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const { addCategory } = useFinance();

  const resetForm = React.useCallback(() => {
    setName('');
    setSelectedIcon('');
  }, []);

  React.useEffect(() => {
    if (!open) resetForm();
  }, [open, resetForm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName || !selectedIcon) {
      toast.error('Please fill all required fields');
      return;
    }

    setIsSaving(true);
    try {
      const newId = await addCategory({
        name: trimmedName,
        icon: selectedIcon,
        type: transactionType === 'income' ? 'income' : 'expense'
      });

      if (!newId) {
        toast.error('Could not add the category. Please try again.');
        return;
      }

      onCreated?.(newId);
      resetForm();
      if (!inline) setOpen(false);
      toast.success('Category added successfully');
    } finally {
      setIsSaving(false);
    }
  };

  const form = (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={inline ? 'inline-category-name' : 'category-name'}>Category Name</Label>
        <Input
          id={inline ? 'inline-category-name' : 'category-name'}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter category name"
          maxLength={60}
          disabled={isSaving}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={inline ? 'inline-category-icon' : 'category-icon'}>Icon</Label>
        <CategoryIconPicker
          id={inline ? 'inline-category-icon' : 'category-icon'}
          value={selectedIcon}
          onChange={setSelectedIcon}
          disabled={isSaving}
        />
      </div>

      <Button type="submit" className="w-full" disabled={isSaving}>
        {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Add Category
      </Button>
    </form>
  );

  if (inline) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">Add New Category</p>
        {form}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={buttonVariant}
          size={buttonSize}
          className={cn(fullWidth && "w-full")}
        >
          <Plus className="mr-2 h-4 w-4" />
          {buttonLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Category</DialogTitle>
          <DialogDescription>
            Add a {transactionType === 'income' ? 'income' : 'expense'} category and choose its icon.
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
};

export default AddCategoryDialog;
