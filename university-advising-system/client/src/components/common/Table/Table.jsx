import React from 'react';
import '../../../styles/components/table.css';

const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [role="button"]';

/** Builds the className and CSS-variable style for a header or body cell from its column definition. */
function getCellProps(col) {
  const classes = [col.nowrap && 'data-table__cell--nowrap', col.align === 'center' && 'data-table__cell--center'].filter(Boolean);
  return {
    className: classes.length ? classes.join(' ') : undefined,
    style: col.minWidth ? { '--cell-min-width': typeof col.minWidth === 'number' ? `${col.minWidth}px` : col.minWidth } : undefined,
  };
}

/**
 * Generic data table.
 *
 * columns: [{ key, title, render?(value, row), nowrap?, minWidth?, align?, width? }] (align: 'center' centres a column)
 * width: a column width ('20%' or a number of px). When any column sets one the table uses a fixed layout, so tables
 * stacked on one page can be given the same widths and their columns line up.
 * rowTitle: optional string or (row) => string, shown as the row's hover tooltip.
 * onRowHover: optional (row) => void, called when the pointer enters a row (for example to prefetch).
 * isRowClickable: optional (row) => boolean; with onRowClick, a row it returns false for does not open anything.
 * Looks are defined once in styles/components/table.css; cells are left-aligned unless the column sets align: 'center'.
 */
export default function Table({
  columns = [],
  data = [],
  keyField = 'id',
  minWidth,
  className = '',
  onRowClick,
  rowClassName,
  rowTitle,
  onRowHover,
  isRowClickable,
  emptyMessage = 'No records found.',
}) {
  const tableStyle = minWidth
    ? { '--table-min-width': typeof minWidth === 'number' ? `${minWidth}px` : minWidth }
    : undefined;

  const hasWidths = columns.some((col) => col.width);

  return (
    <div className={`data-table ${className}`}>
      <table className={`data-table__table${hasWidths ? ' data-table__table--fixed' : ''}`} style={tableStyle}>
        {hasWidths && (
          <colgroup>
            {columns.map((col) => (
              <col key={col.key} style={col.width ? { width: typeof col.width === 'number' ? `${col.width}px` : col.width } : undefined} />
            ))}
          </colgroup>
        )}
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} {...getCellProps(col)}>
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="data-table__empty">{emptyMessage}</td>
            </tr>
          ) : (
            data.map((row) => {
              const customRowClass = typeof rowClassName === 'function' ? rowClassName(row) : (rowClassName || '');
              const rowClick = onRowClick && (!isRowClickable || isRowClickable(row)) ? onRowClick : null;
              const rowClasses = [rowClick ? 'data-table__row is-clickable' : 'data-table__row', customRowClass]
                .filter(Boolean)
                .join(' ');
              return (
                <tr
                  key={row[keyField]}
                  className={rowClasses}
                  onClick={rowClick ? (event) => {
                    if (event.target.closest(INTERACTIVE_SELECTOR)) return;
                    rowClick(row);
                  } : undefined}
                  onKeyDown={rowClick ? (event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      rowClick(row);
                    }
                  } : undefined}
                  title={typeof rowTitle === 'function' ? rowTitle(row) : rowTitle}
                  onMouseEnter={onRowHover ? () => onRowHover(row) : undefined}
                  tabIndex={rowClick ? 0 : undefined}
                  aria-label={rowClick ? `View ${row.fullName || 'record'} details` : undefined}
                >
                  {columns.map((col) => (
                    <td key={col.key} {...getCellProps(col)}>
                      {col.render ? col.render(row[col.key], row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
