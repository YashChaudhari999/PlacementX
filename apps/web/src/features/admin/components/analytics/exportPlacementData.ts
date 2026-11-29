import type { Detail, Scope } from './workspaceData';
export async function exportPlacementData(data: Detail, scope: Scope) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Placement data');
  for (const row of [
    [data.title],
    [scope.academicYear, scope.department || 'All departments'],
    [data.note || ''],
    ['Generated', new Date().toISOString()],
    data.columns,
    ...data.rows,
  ])
    sheet.addRow(row);
  return book.xlsx.writeBuffer();
}
