
import React from 'react';
import dynamicIconImports from 'lucide-react/dynamicIconImports';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Check, ChevronDown } from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { cn } from '@/lib/utils';

const ALL_ICONS = Object.keys(dynamicIconImports).sort();

const COMMON_ICONS = [
  'utensils', 'car', 'shopping-cart', 'home', 'smile', 'wifi',
  'gift', 'heart', 'shirt', 'activity', 'landmark', 'folder',
  'briefcase', 'trending-up', 'award', 'flower', 'receipt',
  'wallet', 'credit-card', 'piggy-bank', 'plane', 'train',
  'book', 'camera', 'coffee', 'dollar-sign', 'droplet', 'film',
  'globe', 'headphones', 'map', 'music', 'package', 'phone',
  'settings', 'shopping-bag', 'tag', 'tv', 'user', 'zap',
].filter((iconName) => iconName in dynamicIconImports);

const PAGE_SIZE = 48;

const formatIconLabel = (iconName: string) =>
  iconName
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

interface CategoryIconPickerProps {
  value: string;
  onChange: (icon: string) => void;
  id?: string;
  disabled?: boolean;
  /** Show only the current icon, for inline editing rows. */
  compact?: boolean;
}

const CategoryIconPicker: React.FC<CategoryIconPickerProps> = ({
  value,
  onChange,
  id,
  disabled = false,
  compact = false,
}) => {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [showAll, setShowAll] = React.useState(false);
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);

  const matches = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term) {
      return ALL_ICONS.filter((iconName) => iconName.toLowerCase().includes(term));
    }
    return showAll ? ALL_ICONS : COMMON_ICONS;
  }, [query, showAll]);

  const visibleIcons = React.useMemo(() => {
    const page = matches.slice(0, visibleCount);
    if (value && !page.includes(value)) return [value, ...page];
    return page;
  }, [matches, visibleCount, value]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
      setShowAll(false);
      setVisibleCount(PAGE_SIZE);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {compact ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label="Change icon"
            title="Change icon"
            className="h-8 w-8 shrink-0"
          >
            <CategoryIcon iconName={value || 'folder'} size={18} />
          </Button>
        ) : (
          <Button
            type="button"
            id={id}
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="w-full justify-start font-normal"
          >
            {value ? (
              <>
                <CategoryIcon iconName={value} className="mr-2 h-4 w-4" />
                <span className="truncate">{formatIconLabel(value)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">Select an icon</span>
            )}
            <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align={compact ? 'end' : 'start'}
        collisionPadding={8}
        className={cn(
          'p-2',
          compact
            ? 'w-80'
            : 'w-[var(--radix-popover-trigger-width)] min-w-[20rem]',
        )}
      >
        <Input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder={`Search ${ALL_ICONS.length} Lucide icons`}
          aria-label="Search icons"
          className="mb-2 h-8"
        />
        <p className="px-1 pb-2 text-[11px] text-muted-foreground">
          {query
            ? `${matches.length} icon${matches.length === 1 ? '' : 's'} found`
            : showAll
              ? `${ALL_ICONS.length} Lucide icons`
              : `Common icons · ${ALL_ICONS.length} available`}
        </p>
        <div className="max-h-64 overflow-y-auto overscroll-contain pr-1">
          {visibleIcons.length > 0 ? (
            <div className="grid grid-cols-5 gap-1">
              {visibleIcons.map((iconName) => {
                const isSelected = value === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    aria-label={`Use ${iconName} icon`}
                    aria-pressed={isSelected}
                    title={iconName}
                    onClick={() => {
                      onChange(iconName);
                      handleOpenChange(false);
                    }}
                    className={cn(
                      'flex min-w-0 flex-col items-center gap-1 rounded-md border p-2 text-[10px] leading-tight transition-colors hover:bg-accent',
                      isSelected
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-transparent',
                    )}
                  >
                    <CategoryIcon iconName={iconName} size={20} />
                    <span className="w-full truncate text-center">
                      {formatIconLabel(iconName)}
                    </span>
                    {isSelected && <Check className="h-3 w-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No icons found
            </p>
          )}
        </div>

        {!query && !showAll && (
          <button
            type="button"
            onClick={() => {
              setShowAll(true);
              setVisibleCount(PAGE_SIZE);
            }}
            className="mt-2 w-full rounded-md py-2 text-xs font-medium text-primary transition-colors hover:bg-accent"
          >
            Show all {ALL_ICONS.length} Lucide icons
          </button>
        )}
        {matches.length > visibleIcons.length && (
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="mt-2 w-full rounded-md py-2 text-xs font-medium text-primary transition-colors hover:bg-accent"
          >
            Show more ({matches.length - visibleIcons.length} left)
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default CategoryIconPicker;
