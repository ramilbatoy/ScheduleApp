import { useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { View, type LayoutRectangle } from 'react-native';

import { SearchFieldPopup } from '@/ui/components/SearchFieldPopup';
import { Sheet } from '@/ui/components/Pickers';
import { ViewLayoutToggle, type ListLayout } from '@/ui/components/ViewLayoutToggle';
import { AppText, Button, IconButton, ListRow } from '@/ui/components/primitives';
import { useTheme } from '@/ui/hooks';
import { spacing } from '@/ui/theme';

export type FilterRow = {
  testID?: string;
  icon?: ComponentProps<typeof ListRow>['icon'];
  label: string;
  value: string;
  onPress: () => void;
};

/**
 * Optional leading title + today icon, then search → filter → listing.
 * Search opens as a field under the icon. A tap outside that field closes it.
 */
export function CompactFilterToolbar({
  testID,
  searchValue,
  searchOpen,
  onSearchOpenChange,
  onSearchChange,
  searchPlaceholder,
  filtersOpen,
  onFiltersOpenChange,
  filterRows,
  layout,
  onLayoutChange,
  leading,
  ruled,
  beforeSearch,
  trailing,
  filterResultCount,
  onClearFilters,
}: {
  testID: string;
  searchValue: string;
  searchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
  onSearchChange: (text: string) => void;
  searchPlaceholder: string;
  filtersOpen: boolean;
  onFiltersOpenChange: (open: boolean) => void;
  filterRows: FilterRow[];
  layout?: ListLayout;
  onLayoutChange?: (next: ListLayout) => void;
  /** Left-side heading / week title (inline with the icon row). */
  leading?: ReactNode;
  /** Hairline above and below the title row (Day toolbar). */
  ruled?: boolean;
  /** Controls immediately before search (e.g. Today icon). */
  beforeSearch?: ReactNode;
  /** Extra controls after the filter/search icons (before layout). */
  trailing?: ReactNode;
  /** Shown inside the filter sheet as `Filter result: N`. */
  filterResultCount?: number;
  /** Restores the screen's default filters. Search text is left as-is. */
  onClearFilters?: () => void;
}) {
  const p = useTheme();
  const searchRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<LayoutRectangle | null>(null);

  function toggleSearch() {
    if (searchOpen) {
      onSearchOpenChange(false);
      return;
    }
    const node = searchRef.current as ({ measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void } | null);
    if (node?.measureInWindow) {
      node.measureInWindow((x, y, width, height) => {
        setAnchor({ x, y, width, height });
        onSearchOpenChange(true);
      });
      return;
    }
    onSearchOpenChange(true);
  }

  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <View
        style={[
          { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
          ruled
            ? { borderTopWidth: 1, borderBottomWidth: 1, borderColor: p.border, paddingVertical: 6, marginHorizontal: -2 }
            : null,
        ]}>
        {leading ? <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 168, maxWidth: '100%' }}>{leading}</View> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: leading ? undefined : 'auto' }}>
          {beforeSearch}
          <View ref={searchRef} collapsable={false}>
            <IconButton
              testID={`${testID}-search-open`}
              icon="search"
              label={searchOpen ? 'Hide search' : 'Search'}
              onPress={toggleSearch}
              color={searchOpen ? p.primary : undefined}
            />
          </View>
          <IconButton testID={`${testID}-filters`} icon="options-outline" label="Filters" onPress={() => onFiltersOpenChange(true)} />
          {trailing}
          {layout && onLayoutChange ? <ViewLayoutToggle testID={`${testID}-layout`} layout={layout} onChange={onLayoutChange} /> : null}
        </View>
      </View>
      <SearchFieldPopup
        visible={searchOpen}
        value={searchValue}
        onChangeText={onSearchChange}
        onClose={() => onSearchOpenChange(false)}
        placeholder={searchPlaceholder}
        testID={`${testID}-search`}
        anchor={anchor}
      />
      <Sheet visible={filtersOpen} title="Filters" onClose={() => onFiltersOpenChange(false)}>
        {filterRows.map((row) => (
          <ListRow
            key={row.label}
            testID={row.testID}
            icon={row.icon}
            label={row.label}
            value={row.value}
            onPress={() => {
              onFiltersOpenChange(false);
              row.onPress();
            }}
          />
        ))}
        {typeof filterResultCount === 'number' ? (
          <AppText variant="label" testID={`${testID}-filter-result`} style={{ paddingTop: spacing.sm }}>
            {`Filter result: ${filterResultCount}`}
          </AppText>
        ) : null}
        {onClearFilters ? (
          <Button
            testID={`${testID}-clear-filter`}
            label="Clear Filter"
            tone="secondary"
            onPress={onClearFilters}
          />
        ) : null}
      </Sheet>
    </View>
  );
}
