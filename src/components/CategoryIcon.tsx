
import React, { Suspense, lazy } from 'react';
import { 
  Utensils, Car, ShoppingCart, Home, Smile, Wifi, 
  Gift, Heart, Shirt, Activity, Landmark, Folder,
  Briefcase, TrendingUp, Award, LucideIcon, Flower, Receipt,
  Loader
} from 'lucide-react';
import dynamicIconImports from 'lucide-react/dynamicIconImports';
import { cn } from '@/lib/utils';

interface CategoryIconProps {
  iconName: string;
  className?: string;
  size?: number;
}

// Static icons that we use frequently
const staticIconMap: Record<string, LucideIcon> = {
  utensils: Utensils,
  car: Car,
  'shopping-cart': ShoppingCart,
  home: Home,
  smile: Smile,
  wifi: Wifi,
  gift: Gift,
  heart: Heart,
  shirt: Shirt,
  'activity': Activity,
  landmark: Landmark,
  folder: Folder,
  briefcase: Briefcase,
  'trending-up': TrendingUp,
  award: Award,
  flower: Flower,
  receipt: Receipt,
};

// `lazy()` must be created once per icon. Creating it on every render made the
// icon grid remount constantly and re-trigger the loading fallback.
const dynamicIconCache = new Map<string, React.LazyExoticComponent<LucideIcon>>();

const getDynamicIcon = (iconName: string): React.LazyExoticComponent<LucideIcon> => {
  const cached = dynamicIconCache.get(iconName);
  if (cached) return cached;

  const loadIcon = dynamicIconImports[iconName as keyof typeof dynamicIconImports];
  if (!loadIcon) {
    return lazy(() => Promise.resolve({ default: Folder }));
  }

  const LazyIcon = lazy(() =>
    loadIcon().then((module) => ({ default: module.default })),
  );
  dynamicIconCache.set(iconName, LazyIcon);
  return LazyIcon;
};

const CategoryIcon: React.FC<CategoryIconProps> = ({ iconName, className, size = 20 }) => {
  const StaticIcon = staticIconMap[iconName];
  if (StaticIcon) {
    return <StaticIcon className={className} size={size} />;
  }

  const DynamicIcon = getDynamicIcon(iconName);
  return (
    <Suspense fallback={<Loader className={cn('animate-spin', className)} size={size} />}>
      <DynamicIcon className={className} size={size} />
    </Suspense>
  );
};

export default CategoryIcon;
