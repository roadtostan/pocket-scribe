import { useState, type FormEvent } from 'react';
import { Check, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import type { TripPreparation } from './types';

interface PreparationDraft {
  title: string;
  due_date: string;
  notes: string;
}

interface TravelPreparationProps {
  tasks: TripPreparation[];
  onSave: (draft: PreparationDraft, task?: TripPreparation) => Promise<void>;
  onToggle: (task: TripPreparation) => Promise<void>;
  onDelete: (taskId: string) => Promise<void>;
}

const TravelPreparation = ({ tasks, onSave, onToggle, onDelete }: TravelPreparationProps) => {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TripPreparation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TripPreparation | null>(null);
  const [draft, setDraft] = useState<PreparationDraft>({ title: '', due_date: '', notes: '' });
  const [errorMessage, setErrorMessage] = useState('');

  const openForm = (task?: TripPreparation) => {
    setEditing(task ?? null);
    setDraft({ title: task?.title ?? '', due_date: task?.due_date ?? '', notes: task?.notes ?? '' });
    setErrorMessage('');
    setOpen(true);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.title.trim()) return setErrorMessage('Add a preparation item name.');
    try {
      await onSave({ ...draft, title: draft.title.trim(), notes: draft.notes.trim() }, editing ?? undefined);
      setOpen(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save this item.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ListChecks className="h-5 w-5 text-muted-foreground" /> Preparation checklist</h2>
          <p className="text-sm text-muted-foreground">Keep the essentials together before departure.</p>
        </div>
        <Button onClick={() => openForm()}><Plus className="mr-2 h-4 w-4" /> Add prep item</Button>
      </div>
      {tasks.length ? (
        <div className="divide-y rounded-md border">
          {tasks.map((task) => (
            <div key={task.id} className="flex items-center gap-3 p-3">
              <Button variant={task.is_complete ? 'secondary' : 'outline'} size="icon" className="h-8 w-8 shrink-0" aria-label={task.is_complete ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`} onClick={() => void onToggle(task)}>
                {task.is_complete && <Check className="h-4 w-4" />}
              </Button>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${task.is_complete ? 'text-muted-foreground line-through' : ''}`}>{task.title}</p>
                <p className="text-xs text-muted-foreground">{task.due_date || 'No due date'}{task.notes ? ` · ${task.notes}` : ''}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Edit ${task.title}`} onClick={() => openForm(task)}><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${task.title}`} onClick={() => setDeleteTarget(task)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-dashed p-8 text-center">
          <p className="font-medium">Nothing to prepare yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add travel documents, packing, or reminders.</p>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? 'Edit preparation item' : 'Add preparation item'}</DialogTitle><DialogDescription>Track what needs to be ready.</DialogDescription></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="preparation-title">Item</Label><Input id="preparation-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} required /></div>
            <div className="space-y-2"><Label htmlFor="preparation-date">Due date</Label><Input id="preparation-date" type="date" value={draft.due_date} onChange={(event) => setDraft({ ...draft, due_date: event.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="preparation-notes">Notes</Label><Input id="preparation-notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></div>
            {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Save item</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(value) => !value && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete preparation item?</AlertDialogTitle><AlertDialogDescription>This removes it from this trip’s checklist.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep item</AlertDialogCancel><AlertDialogAction onClick={() => { if (deleteTarget) void onDelete(deleteTarget.id); setDeleteTarget(null); }}>Delete item</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TravelPreparation;