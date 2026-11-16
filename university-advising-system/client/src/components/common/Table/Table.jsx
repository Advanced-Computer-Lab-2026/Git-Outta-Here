import React from 'react';

export default function Table({
  columns = [],
  data = [],
  keyField = 'id',
  minWidth,
  className = '',
  onRowClick,
  rowClassName,
  emptyMessage = 'No records found.',
}) {
  return (
    <div className={`data-table ${className}`} style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px', background: '#FFFFFF' }}>
      <table className="data-table__table" style={{ width: '100%', minWidth, borderCollapse: 'collapse', textAlign: 'left', background: '#FFFFFF' }}>
        <thead>
          <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            {columns.map(col => (
              <th
                key={col.key}
                style={{
                  padding: '0.75rem 1rem',
                  fontSize: '0.85rem',
                  color: '#64748b',
                  textAlign: col.align || 'left',
                  whiteSpace: col.nowrap ? 'nowrap' : undefined,
                  minWidth: col.minWidth,
                }}
              >
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8' }}>{emptyMessage}</td>
            </tr>
          ) : (
            data.map(row => {
              const customRowClass = typeof rowClassName === 'function' ? rowClassName(row) : (rowClassName || '');
              const rowClasses = [onRowClick ? 'data-table__row is-clickable' : 'data-table__row', customRowClass].filter(Boolean).join(' ');
              return (
                <tr
                  key={row[keyField]}
                  className={rowClasses}
                  style={{ borderBottom: '1px solid #f1f5f9' }}
                  onClick={onRowClick ? (event) => {
                    if (event.target.closest('button, a, input, select, textarea, [role="button"]')) {
                      return;
                    }
                    onRowClick(row);
                  } : undefined}
                  onKeyDown={onRowClick ? (event) => {
                    if (event.target !== event.currentTarget) {
                      return;
                    }
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRowClick(row);
                    }
                  } : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-label={onRowClick ? `View ${row.fullName || 'record'} details` : undefined}
                >
                  {columns.map(col => (
                    <td
                      key={col.key}
                      style={{
                        padding: '0.75rem 1rem',
                        fontSize: '0.9rem',
                        background: 'inherit',
                        textAlign: col.align || 'left',
                        whiteSpace: col.nowrap ? 'nowrap' : undefined,
                        minWidth: col.minWidth,
                      }}
                    >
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
