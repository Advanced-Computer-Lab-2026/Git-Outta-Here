import React from 'react';

export default function Table({ columns = [], data = [], keyField = 'id', minWidth }) {
  return (
    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px', background: '#FFFFFF' }}>
      <table style={{ width: '100%', minWidth, borderCollapse: 'collapse', textAlign: 'left', background: '#FFFFFF' }}>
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
              <td colSpan={columns.length} style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8' }}>No records found.</td>
            </tr>
          ) : (
            data.map(row => (
              <tr key={row[keyField]} style={{ borderBottom: '1px solid #f1f5f9' }}>
                {columns.map(col => (
                  <td
                    key={col.key}
                    style={{
                      padding: '0.75rem 1rem',
                      fontSize: '0.9rem',
                      background: '#FFFFFF',
                      textAlign: col.align || 'left',
                      whiteSpace: col.nowrap ? 'nowrap' : undefined,
                      minWidth: col.minWidth,
                    }}
                  >
                    {col.render ? col.render(row[col.key], row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
