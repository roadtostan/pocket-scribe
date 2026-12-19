
import React, { useState, useEffect, useRef } from 'react';
import { useFinance, CategoryType } from '@/context/FinanceContext';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Check,
  GripVertical,
  Loader2,
  Settings,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from '@/lib/utils';
import CategoryIcon from './CategoryIcon';
import CategoryIconPicker from './CategoryIconPicker';
import AddCategoryDialog from './AddCategoryDialog';
import { toast } from 'sonner';
import { DragDropContext, Draggable, Droppable, DropResult } from '@hello-pangea/dnd';

interface CategoryManagerProps {
  transactionType: 'income' | 'expense' | 'transfer';
  onCategoryCreated?: (id: string) => void;
  onCategoryDeleted?: (id: string) => void;
}

const MiniAction = ({
  label,
  icon: Icon,
  onClick,
  disabled,
  destructive = false,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
    className={cn(
      'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50',
      destructive && 'hover:bg-destructive/10 hover:text-destructive',
    )}
  >
    <Icon className="h-4 w-4" />
  </button>
);

const CategoryManager: React.FC<CategoryManagerProps> = ({
  transactionType,
  onCategoryCreated,
  onCategoryDeleted,
}) => {
  const {
    categories,
    transactions,
    updateCategory,
    deleteCategory,
    updateCategoryOrder,
  } = useFinance();
  const [open, setOpen] = useState(false);
  const [localCategories, setLocalCategories] = useState<CategoryType[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftIcon, setDraftIcon] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const savingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Filter categories based on transaction type
  useEffect(() => {
    const filtered = categories
      .filter(cat => {
        if (transactionType === 'income') {
          return cat.type === 'income' || cat.type === 'both';
        }
        return cat.type === 'expense' || cat.type === 'both';
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);

    setLocalCategories(filtered);
  }, [categories, transactionType]);

  // Start at the top of the list every time the menu is opened.
  useEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [open]);

  const rowLocked = isSaving || editingId !== null || deletingId !== null;

  const handleDragEnd = (result: DropResult) => {
    if (savingRef.current || rowLocked) return;

    const { destination, source } = result;
    if (!destination) return; // Dropped outside the list

    if (destination.droppableId === source.droppableId &&
        destination.index === source.index) {
      return; // Dropped in same position
    }

    const previousOrder = [...localCategories];
    const newCategoryOrder = Array.from(previousOrder);
    const [movedItem] = newCategoryOrder.splice(source.index, 1);
    newCategoryOrder.splice(destination.index, 0, movedItem);

    setLocalCategories(newCategoryOrder);

    const updatedCategories = newCategoryOrder.map((category, index) => ({
      ...category,
      sortOrder: index
    }));

    savingRef.current = true;
    setIsSaving(true);
    updateCategoryOrder(updatedCategories)
      .then(() => {
        toast.success("Category order updated successfully");
      })
      .catch(() => {
        toast.error("Failed to update category order");
        setLocalCategories(previousOrder);
      })
      .finally(() => {
        savingRef.current = false;
        setIsSaving(false);
      });
  };

  const startEdit = (category: CategoryType) => {
    setDeletingId(null);
    setEditingId(category.id);
    setDraftName(category.name);
    setDraftIcon(category.icon);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftName('');
    setDraftIcon('');
  };

  const saveEdit = async () => {
    if (!editingId) return;

    const trimmedName = draftName.trim();
    if (!trimmedName) {
      toast.error('Category name is required');
      return;
    }
    if (!draftIcon) {
      toast.error('Please choose an icon');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateCategory(editingId, {
        name: trimmedName,
        icon: draftIcon,
      });
      if (!updated) {
        toast.error('Could not update the category');
        return;
      }
      setEditingId(null);
      toast.success('Category updated');
    } finally {
      setIsSaving(false);
    }
  };

  const startDelete = (category: CategoryType) => {
    const usageCount = transactions.filter(transaction =>
      'categoryId' in transaction && transaction.categoryId === category.id,
    ).length;

    if (usageCount > 0) {
      toast.error(
        `Category is used by ${usageCount} transaction${usageCount > 1 ? 's' : ''} and cannot be deleted.`,
      );
      return;
    }

    setEditingId(null);
    setDeletingId(category.id);
  };

  const confirmDelete = async () => {
    if (!deletingId) return;

    const idToDelete = deletingId;
    setIsSaving(true);
    try {
      const deleted = await deleteCategory(idToDelete);
      if (!deleted) {
        toast.error('Could not delete the category');
        return;
      }
      onCategoryDeleted?.(idToDelete);
      setDeletingId(null);
      toast.success('Category deleted');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCategoryCreated = (id: string) => {
    onCategoryCreated?.(id);
    requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (node) node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
    });
  };

  // Transfers use the expense category set, so show the same label for both.
  const managerLabel = transactionType === 'income' ? 'Income' : 'Expense';

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 w-8 p-0"
        aria-label="Manage categories"
      >
        <Settings className="h-4 w-4" />
        <span className="sr-only">Category Settings</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[min(85vh,42rem)] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 space-y-1.5 border-b px-6 py-4 pr-12">
            <DialogTitle className="flex items-center gap-2">
              Manage {managerLabel} Categories
              {isSaving && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </DialogTitle>
            <DialogDescription>
              Drag to reorder, click a name to edit, or use the trash icon to delete.
            </DialogDescription>
          </DialogHeader>

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4"
          >
            {localCategories.length === 0 ? (
              <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                No categories yet. Add one below to get started.
              </p>
            ) : (
              <DragDropContext onDragEnd={handleDragEnd} isDropDisabled={rowLocked}>
                <Droppable droppableId="categories">
                  {(provided) => (
                    <ul
                      {...provided.droppableProps}
                      ref={provided.innerRef}
                      className="space-y-2"
                      aria-busy={isSaving}
                    >
                      {localCategories.map((category, index) => (
                        <Draggable
                          key={category.id}
                          draggableId={category.id}
                          index={index}
                          isDragDisabled={rowLocked}
                        >
                          {(draggableProvided) => (
                            <li
                              ref={draggableProvided.innerRef}
                              {...draggableProvided.draggableProps}
                              className="group flex items-center gap-2 rounded-md border bg-background p-2 transition-colors hover:bg-muted/60"
                            >
                              <button
                                type="button"
                                {...draggableProvided.dragHandleProps}
                                disabled={rowLocked}
                                aria-label={`Drag to reorder ${category.name}`}
                                className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:cursor-not-allowed active:cursor-grabbing"
                              >
                                <GripVertical className="h-4 w-4" />
                              </button>

                              {editingId === category.id ? (
                                <>
                                  <Input
                                    autoFocus
                                    value={draftName}
                                    onChange={(e) => setDraftName(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void saveEdit();
                                      }
                                      if (e.key === 'Escape') {
                                        e.preventDefault();
                                        cancelEdit();
                                      }
                                    }}
                                    aria-label="Category name"
                                    maxLength={60}
                                    disabled={isSaving}
                                    className="h-8 flex-1"
                                  />
                                  <CategoryIconPicker
                                    compact
                                    value={draftIcon}
                                    onChange={setDraftIcon}
                                    disabled={isSaving}
                                  />
                                  <MiniAction
                                    label="Save category"
                                    icon={Check}
                                    onClick={() => void saveEdit()}
                                    disabled={isSaving}
                                  />
                                  <MiniAction
                                    label="Cancel edit"
                                    icon={X}
                                    onClick={cancelEdit}
                                    disabled={isSaving}
                                  />
                                </>
                              ) : deletingId === category.id ? (
                                <>
                                  <CategoryIcon iconName={category.icon} className="h-5 w-5 shrink-0" />
                                  <span className="min-w-0 flex-1 truncate text-sm">
                                    Delete “{category.name}”?
                                  </span>
                                  <MiniAction
                                    label="Confirm delete"
                                    icon={Check}
                                    onClick={() => void confirmDelete()}
                                    disabled={isSaving}
                                    destructive
                                  />
                                  <MiniAction
                                    label="Cancel delete"
                                    icon={X}
                                    onClick={() => setDeletingId(null)}
                                    disabled={isSaving}
                                  />
                                </>
                              ) : (
                                <>
                                  <CategoryIcon iconName={category.icon} className="h-5 w-5 shrink-0" />
                                  <button
                                    type="button"
                                    onClick={() => startEdit(category)}
                                    title="Edit category"
                                    className="min-w-0 flex-1 truncate text-left text-sm hover:underline"
                                  >
                                    {category.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startDelete(category)}
                                    aria-label={`Delete ${category.name}`}
                                    title="Delete category"
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </li>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </ul>
                  )}
                </Droppable>
              </DragDropContext>
            )}

            <div className="mt-6 border-t pt-5">
              <AddCategoryDialog
                inline
                transactionType={transactionType}
                onCreated={handleCategoryCreated}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CategoryManager;
