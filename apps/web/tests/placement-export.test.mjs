import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { exportPlacementData } from '../src/features/admin/components/analytics/exportPlacementData.ts';

test('Excel reproduces every displayed detail row and preserves measured zero', async () => {
  const detail = {title:'Annual fixed pay', note:'Imported register',columns:['Student','Pay'], rows:[['A',0],['B',5]]};
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await exportPlacementData(detail,{academicYear:'All Years',department:'CS'}));
  const rows=workbook.worksheets[0].getSheetValues().slice(1).map(row=>row.slice(1));
  assert.deepEqual(rows[1],['All Years','CS']);
  assert.equal(rows[2][0],detail.note);
  assert.ok(Number.isFinite(Date.parse(rows[3][1])));
  assert.deepEqual(rows.slice(4),[detail.columns,...detail.rows]);
});
