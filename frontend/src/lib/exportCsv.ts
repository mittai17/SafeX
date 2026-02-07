export type CsvColumn = {
    key: string;
    label?: string;
    format?: (value: any, row: any) => string;
};

const escapeCsv = (value: any) => {
    const str = (value ?? '').toString();
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
};

export const exportCsv = (filename: string, rows: any[], columns?: CsvColumn[]) => {
    if (!rows || rows.length === 0) {
        return;
    }
    const cols = columns && columns.length > 0
        ? columns
        : Object.keys(rows[0]).map((key) => ({ key, label: key }));

    const headers = cols.map((c) => escapeCsv(c.label || c.key));
    const lines = rows.map((row) =>
        cols
            .map((c) => {
                const raw = row?.[c.key];
                const value = c.format ? c.format(raw, row) : raw;
                return escapeCsv(value);
            })
            .join(',')
    );

    const csv = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
};
